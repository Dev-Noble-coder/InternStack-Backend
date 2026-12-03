import "dotenv/config";
import mongoose from "mongoose";
import { Institution } from "../src/models";
import { normalizeInstitution } from "../src/services/institutions";
import { InstitutionSeed, nigerianUniversities } from "../src/data/nigerianInstitutions";
import { assertInstitutionSeedDatabase } from "./lib/databaseGuard";
import { configureDns, preflightMongoSrv } from "./lib/dnsSetup";

const additionalInstitutions: InstitutionSeed[] = [
  { name: "Yaba College of Technology", shortName: "YABATECH", type: "polytechnic", aliases: ["YABATECH"] },
  { name: "Federal Polytechnic, Nekede", shortName: "FPNO", type: "polytechnic", aliases: ["Nekede Polytechnic"] },
  { name: "Adeniran Ogunsanya College of Education", shortName: "AOCOED", type: "college_of_education", aliases: ["AOCOED"] },
];

const catalog: InstitutionSeed[] = [...nigerianUniversities, ...additionalInstitutions];

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI must be set in the environment.");
  const allowProduction = process.argv.includes("--allow-production");
  const databaseName = assertInstitutionSeedDatabase(uri, allowProduction);
  console.log(`Institution seed database: ${databaseName}`);
  if (databaseName.toLowerCase() === "prod") {
    console.warn("Production catalog seed explicitly enabled.");
  }
  configureDns();
  if (!(await preflightMongoSrv(uri)).ok) {
    process.exitCode = 1;
    return;
  }
  await mongoose.connect(uri, { autoIndex: false, autoCreate: false });
  try {
    for (const { name, shortName, type, aliases } of catalog) {
      await Institution.updateOne(
        { normalizedName: normalizeInstitution(name) },
        {
          $set: { name, shortName, aliases: [...new Set([shortName, ...aliases].filter(Boolean).map(normalizeInstitution))], type, active: true },
          $setOnInsert: { normalizedName: normalizeInstitution(name) },
        },
        { upsert: true },
      );
    }
    console.log(`Seeded ${catalog.length} institutions.`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
