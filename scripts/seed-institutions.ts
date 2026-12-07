import "dotenv/config";
import mongoose, { Types } from "mongoose";
import { Institution } from "../src/models";
import { normalizeInstitution } from "../src/services/institutions";
import { CANONICAL_INSTITUTIONS, CanonicalInstitution, NEEDS_VERIFICATION } from "./data/institutions-canonical";
import { assertInstitutionSeedDatabase, databaseNameFromUri } from "./lib/databaseGuard";
import { configureDns, preflightMongoSrv } from "./lib/dnsSetup";

type InstitutionType = "university" | "polytechnic" | "college_of_education" | "college";
type ExistingRecord = {
  _id: Types.ObjectId;
  name: string;
  aliases?: string[];
  normalizedName?: string;
  normalizedAliases?: string[];
  type?: InstitutionType;
  active?: boolean;
};
type Match = { canonical: CanonicalInstitution; records: ExistingRecord[] };

function uniqueNormalized(values: string[]) {
  return [...new Set(values.map(normalizeInstitution).filter(Boolean))];
}

function mergeAliases(canonicalName: string, current: string[], additions: string[]) {
  const seen = new Set<string>([normalizeInstitution(canonicalName)]);
  const merged: string[] = [];
  for (const value of [...current, ...additions]) {
    const alias = value.trim();
    const key = normalizeInstitution(alias);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(alias);
  }
  return merged;
}

function inferType(name: string): { type: InstitutionType; defaulted: boolean } {
  if (/college of education/i.test(name)) return { type: "college_of_education", defaulted: false };
  if (/polytechnic|institute of technology/i.test(name)) return { type: "polytechnic", defaulted: false };
  if (/university/i.test(name)) return { type: "university", defaulted: false };
  return { type: "college", defaulted: true };
}

function recordSearchValues(record: ExistingRecord) {
  return new Set([
    normalizeInstitution(record.name),
    ...(record.normalizedName ? [normalizeInstitution(record.normalizedName)] : []),
    ...(record.aliases ?? []).map(normalizeInstitution),
    ...(record.normalizedAliases ?? []).map(normalizeInstitution),
  ]);
}

function matchingRecords(canonical: CanonicalInstitution, records: ExistingRecord[]) {
  const lookup = new Set([
    normalizeInstitution(canonical.name),
    ...canonical.aliases.map(normalizeInstitution),
  ]);
  return records.filter((record) => {
    for (const value of recordSearchValues(record)) {
      if (lookup.has(value)) return true;
    }
    return false;
  });
}

function buildMatches(records: ExistingRecord[]): Match[] {
  return CANONICAL_INSTITUTIONS.map((canonical) => ({
    canonical,
    records: matchingRecords(canonical, records),
  }));
}

function matchedRecordIds(matches: Match[]) {
  return new Set(
    matches
      .flatMap((match) => match.records.map((record) => record._id.toString())),
  );
}

function printList(title: string, values: string[]) {
  console.log(`${title}: ${values.length}`);
  for (const value of values) console.log(`- ${value}`);
}

function printReport(records: ExistingRecord[], matches: Match[]) {
  const renamed: string[] = [];
  const aliasMatched: string[] = [];
  const aliasesAdded: string[] = [];
  const newInstitutions: string[] = [];
  const mergeConflicts: string[] = [];
  const defaultedTypes: string[] = [];
  for (const match of matches) {
    const canonicalKey = normalizeInstitution(match.canonical.name);
    if (match.records.length > 1) {
      mergeConflicts.push(`${match.canonical.name} <= ${match.records.map((record) => record.name).join(" | ")}`);
      continue;
    }
    if (match.records.length === 1) {
      const existing = match.records[0];
      if (normalizeInstitution(existing.name) !== canonicalKey) {
        renamed.push(`${existing.name} -> ${match.canonical.name}`);
        aliasMatched.push(`${existing.name} -> ${match.canonical.name}`);
      }
      const aliases = mergeAliases(
        match.canonical.name,
        [...(existing.aliases ?? []), existing.name],
        match.canonical.aliases,
      );
      for (const alias of aliases) {
        const existingAliases = new Set((existing.aliases ?? []).map(normalizeInstitution));
        if (!existingAliases.has(normalizeInstitution(alias))) {
          aliasesAdded.push(`${match.canonical.name} <= ${alias}`);
        }
      }
      continue;
    }
    const inferred = inferType(match.canonical.name);
    if (inferred.defaulted) defaultedTypes.push(match.canonical.name);
    newInstitutions.push(`${match.canonical.name} (${inferred.type}${inferred.defaulted ? ", defaulted" : ""})`);
  }

  const matchedIds = matchedRecordIds(matches);
  const existingOnly = records
    .filter((record) => !matchedIds.has(record._id.toString()))
    .map((record) => record.name);
  const creatableNewCount = newInstitutions.length;

  console.log(`Canonical institutions: ${CANONICAL_INSTITUTIONS.length}`);
  printList("Existing records renamed", renamed);
  printList("Existing records matched via alias", aliasMatched);
  printList("New institutions created", newInstitutions);
  printList("Aliases added", aliasesAdded);
  printList("Merge conflicts", mergeConflicts);
  printList("Existing-only records (kept active and unchanged)", existingOnly);
  printList("Defaulted-type institutions (college)", defaultedTypes);
  console.log(`Final catalog total: ${records.length + creatableNewCount}`);
  console.log("NEEDS_VERIFICATION (reported, but included in this full canonical dry-run):");
  for (const entry of NEEDS_VERIFICATION) console.log(`- ${entry.name}: ${entry.note}`);
}

async function applyPlan(records: ExistingRecord[], matches: Match[]) {
  const matchedIds = matchedRecordIds(matches);
  for (const match of matches) {
    const canonicalKey = normalizeInstitution(match.canonical.name);
    if (match.records.length > 1) continue;
    if (match.records.length === 1) {
      const existing = match.records[0];
      const aliases = mergeAliases(
        match.canonical.name,
        [...(existing.aliases ?? []), existing.name],
        match.canonical.aliases,
      );
      await Institution.updateOne(
        { _id: existing._id },
        {
          $set: {
            name: match.canonical.name,
            normalizedName: canonicalKey,
            aliases,
            normalizedAliases: uniqueNormalized(aliases),
          },
        },
      );
      continue;
    }
    const inferred = inferType(match.canonical.name);
    await Institution.create({
      name: match.canonical.name,
      normalizedName: canonicalKey,
      aliases: match.canonical.aliases,
      normalizedAliases: uniqueNormalized(match.canonical.aliases),
      type: inferred.type,
      active: true,
    });
  }
  return matchedIds;
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI must be set in the environment.");
  const apply = process.argv.includes("--apply");
  const databaseName = apply
    ? assertInstitutionSeedDatabase(uri, process.argv.includes("--allow-production"))
    : databaseNameFromUri(uri);
  console.log(`Institution seed ${apply ? "apply" : "dry-run"} database: ${databaseName}`);
  configureDns();
  if (!(await preflightMongoSrv(uri)).ok) {
    process.exitCode = 1;
    return;
  }
  await mongoose.connect(uri, { autoIndex: false, autoCreate: false });
  try {
    const records = (await Institution.find().lean()) as ExistingRecord[];
    const matches = buildMatches(records);
    if (apply) await applyPlan(records, matches);
    printReport(records, matches);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
