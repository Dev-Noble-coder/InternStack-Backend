import "dotenv/config";
import mongoose from "mongoose";
import { Listing } from "../src/models";
import { assertInstitutionSeedDatabase } from "./lib/databaseGuard";

const rules: Array<[string, RegExp]> = [
  ["software-engineering", /software|frontend|backend|full[- ]?stack|developer|programming|javascript|typescript|python|java|react|node/i],
  ["data-analytics", /data|analytics|machine learning|artificial intelligence|sql|statistics|business intelligence/i],
  ["product-ui-ux-design", /product|ui|ux|design|figma|user experience|user interface/i],
  ["it-support-networking", /it support|network|help desk|systems? administrator|technical support/i],
  ["cybersecurity", /cyber|security|penetration|soc|threat|infosec/i],
  ["cloud-devops", /cloud|devops|dev ops|aws|azure|gcp|docker|kubernetes|site reliability/i],
  ["electrical-electronics-engineering", /electrical|electronics|embedded|telecom/i],
  ["mechanical-manufacturing", /mechanical|manufacturing|production|industrial engineering/i],
  ["civil-construction", /civil|construction|structural|quantity surveying|architecture/i],
  ["finance-accounting", /finance|accounting|audit|banking|investment|tax/i],
  ["marketing-communications", /marketing|communications|public relations|content|social media|brand/i],
];

function suggest(title: string, description: string) {
  const text = `${title} ${description}`;
  return rules.find(([, pattern]) => pattern.test(text))?.[0] ?? "other";
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI must be set in the environment.");
  const apply = process.argv.includes("--apply");
  const databaseName = assertInstitutionSeedDatabase(uri, process.argv.includes("--allow-production"));
  console.log(`Listing category suggestion database: ${databaseName} (${apply ? "apply" : "dry-run"})`);
  await mongoose.connect(uri, { autoIndex: false, autoCreate: false });
  try {
    const listings = await Listing.find({ $or: [{ category: { $exists: false } }, { category: null }, { category: "" }] })
      .select("_id title description")
      .lean();
    const counts = new Map<string, number>();
    for (const listing of listings) {
      const category = suggest(listing.title, listing.description);
      counts.set(category, (counts.get(category) ?? 0) + 1);
      if (apply) await Listing.updateOne({ _id: listing._id }, { $set: { category, categoryStatus: "suggested" } });
      console.log(`${listing._id} -> ${category} (${listing.title})`);
    }
    console.log(`Processed ${listings.length} listings. Counts: ${JSON.stringify(Object.fromEntries(counts))}`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
