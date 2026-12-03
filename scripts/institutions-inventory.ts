import "dotenv/config";
import mongoose from "mongoose";
import { StudentProfile } from "../src/models";
import { databaseNameFromUri } from "./lib/databaseGuard";
import { configureDns, preflightMongoSrv } from "./lib/dnsSetup";

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI must be set in the environment.");
  const databaseName = databaseNameFromUri(uri);
  console.log(`Institution inventory database: ${databaseName}`);
  configureDns();
  if (!(await preflightMongoSrv(uri)).ok) {
    process.exitCode = 1;
    return;
  }
  await mongoose.connect(uri, { autoIndex: false, autoCreate: false });
  try {
    const rows = await StudentProfile.aggregate([
      { $match: { institution: { $type: "string", $ne: "" } } },
      { $group: { _id: "$institution", count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
    ]);
    console.log("Institution text inventory:");
    for (const row of rows) console.log(`- ${row.count}: ${row._id}`);
    console.log(`Total distinct values: ${rows.length}`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
