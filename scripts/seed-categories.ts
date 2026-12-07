import "dotenv/config";
import mongoose from "mongoose";
import { Category } from "../src/models";
import { listingCategories } from "../src/data/listingCategories";
import { assertInstitutionSeedDatabase } from "./lib/databaseGuard";

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI must be set in the environment.");
  const databaseName = assertInstitutionSeedDatabase(uri, process.argv.includes("--allow-production"));
  console.log(`Category seed database: ${databaseName}`);
  await mongoose.connect(uri, { autoIndex: false, autoCreate: false });
  try {
    for (const category of listingCategories) {
      await Category.updateOne({ key: category.key }, { $set: { ...category, active: true } }, { upsert: true });
    }
    console.log(`Seeded ${listingCategories.length} categories.`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
