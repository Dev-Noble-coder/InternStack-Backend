import "dotenv/config";
import mongoose from "mongoose";
import { Institution, InstitutionProposal, StudentProfile } from "../src/models";
import { normalizeInstitution } from "../src/services/institutions";
import { assertVerifyDatabase } from "./lib/databaseGuard";
import { configureDns, preflightMongoSrv } from "./lib/dnsSetup";

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI must be set in the environment.");
  const databaseName = assertVerifyDatabase(uri);
  const apply = process.argv.includes("--apply");
  console.log(`Institution migration database: ${databaseName} (${apply ? "apply" : "dry-run"})`);
  configureDns();
  if (!(await preflightMongoSrv(uri)).ok) {
    process.exitCode = 1;
    return;
  }
  await mongoose.connect(uri, { autoIndex: false, autoCreate: false });
  try {
    const [institutions, profiles] = await Promise.all([
      Institution.find({ active: true }).select("name normalizedName aliases").lean(),
      StudentProfile.find({ institution: { $type: "string", $ne: "" } }).select("userId institution institutionId").lean(),
    ]);
    const matches = new Map<string, typeof institutions[number]>();
    const ambiguous = new Set<string>();
    for (const institution of institutions) {
      for (const value of [institution.name, institution.normalizedName, ...(institution.aliases ?? [])]) {
        const normalized = normalizeInstitution(value);
        if (!normalized) continue;
        if (matches.has(normalized)) ambiguous.add(normalized);
        else matches.set(normalized, institution);
      }
    }
    let matched = 0;
    let unmatched = 0;
    let ambiguousCount = 0;
    for (const profile of profiles) {
      const normalized = normalizeInstitution(profile.institution ?? "");
      if (!normalized) {
        unmatched += 1;
        if (apply) await StudentProfile.updateOne({ _id: profile._id }, { $set: { institutionSource: "other", institutionStatus: "pending_review" }, $unset: { institutionId: 1 } });
        continue;
      }
      const institution = matches.get(normalized);
      if (institution && !ambiguous.has(normalized)) {
        matched += 1;
        if (apply) await StudentProfile.updateOne({ _id: profile._id }, { $set: { institutionId: institution._id, institutionSource: "catalog", institutionStatus: "matched" } });
      } else {
        if (ambiguous.has(normalized)) ambiguousCount += 1;
        else unmatched += 1;
        if (apply) {
          await StudentProfile.updateOne({ _id: profile._id }, { $set: { institutionSource: "other", institutionStatus: "pending_review" }, $unset: { institutionId: 1 } });
          await InstitutionProposal.updateOne(
            { normalizedText: normalized, submittedBy: profile.userId, status: "pending" },
            { $setOnInsert: { submittedText: profile.institution, normalizedText: normalized, submittedBy: profile.userId, status: "pending" } },
            { upsert: true },
          );
        }
      }
    }
    console.log(`Matched: ${matched}`);
    console.log(`Ambiguous: ${ambiguousCount}`);
    console.log(`Unmatched: ${unmatched}`);
    if (!apply) console.log("Dry run: no profiles or proposals were written.");
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
