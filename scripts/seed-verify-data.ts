import "dotenv/config";
import { configureDns, preflightMongoSrv } from "./lib/dnsSetup";

let mongoose: typeof import("mongoose").default;
let Application: typeof import("../src/models").Application;
let AuditLog: typeof import("../src/models").AuditLog;
let Company: typeof import("../src/models").Company;
let Listing: typeof import("../src/models").Listing;
let ListingSubmission: typeof import("../src/models").ListingSubmission;
let StudentProfile: typeof import("../src/models").StudentProfile;
let User: typeof import("../src/models").User;

async function loadRuntime() {
  const [{ default: mongooseModule }, models] = await Promise.all([
    import("mongoose"),
    import("../src/models"),
  ]);
  mongoose = mongooseModule;
  ({ Application, AuditLog, Company, Listing, ListingSubmission, StudentProfile, User } = models);
}

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const LAGOS_OFFSET_MS = HOUR_MS;
const statuses = ["pending", "processing", "failed", "reviewed", "approved", "rejected"] as const;
const applicationStatuses = ["applied", "reviewed", "accepted", "rejected", "withdrawn"] as const;

function seededModels() {
  return [User, StudentProfile, Company, Listing, Application, ListingSubmission, AuditLog];
}

function redact(value: string) {
  return value.replace(/(mongodb(?:\+srv)?:\/\/)([^/@\s]+)@/gi, "$1<redacted>@");
}

function describeError(error: unknown) {
  const source = error instanceof Error ? error : new Error(String(error));
  const candidate = error as { code?: unknown } | null;
  return {
    name: source.name,
    code: typeof candidate?.code === "string" ? candidate.code : source.name,
    message: redact(source.message),
    stack: redact(source.stack ?? ""),
  };
}

function databaseNameFromUri(uri: string) {
  const pathname = new URL(uri).pathname.replace(/^\/+/, "");
  return decodeURIComponent(pathname.split("/")[0] ?? "");
}

function guardedDatabaseName(uri: string) {
  let databaseName: string;
  try {
    databaseName = databaseNameFromUri(uri);
  } catch {
    throw new Error("MONGODB_URI is not a valid MongoDB connection string.");
  }
  const normalized = databaseName.toLowerCase();
  if (!databaseName || !normalized.endsWith("_verify") || ["prod", "production", "dev"].includes(normalized)) {
    throw new Error(`Refusing to seed database "${databaseName || "(missing)"}". The database name must end with "_verify".`);
  }
  return databaseName;
}

function daysAgo(now: Date, days: number, hours = 0) {
  return new Date(now.getTime() - days * DAY_MS - hours * HOUR_MS);
}

function daysFrom(now: Date, days: number, hours = 0) {
  return new Date(now.getTime() + days * DAY_MS + hours * HOUR_MS);
}

function lagosMidnightUtc(date: Date) {
  const local = new Date(date.getTime() + LAGOS_OFFSET_MS);
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - LAGOS_OFFSET_MS;
}

async function clearSeededCollections() {
  for (const model of seededModels()) await model.deleteMany({});
}

async function cleanSeededCollections() {
  const db = mongoose.connection.db;
  if (!db) throw new Error("MongoDB connection is not available.");
  const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((item) => item.name));
  for (const model of seededModels()) {
    const collectionName = model.collection.name;
    if (existing.has(collectionName)) await db.dropCollection(collectionName);
  }
}

async function seed(now: Date) {
  await clearSeededCollections();

  const admin = await User.create({
    firstName: "Verify",
    lastName: "Admin",
    email: "verify-admin@seed.invalid",
    passwordHash: "verify-seed-password-hash",
    role: "admin",
    status: "active",
    emailVerified: true,
    createdAt: daysAgo(now, 100),
    updatedAt: daysAgo(now, 100),
  });

  const students = await User.create(Array.from({ length: 25 }, (_, index) => ({
    firstName: `VerifyStudent${index + 1}`,
    lastName: "Seed",
    email: `verify-student-${String(index + 1).padStart(2, "0")}@seed.invalid`,
    passwordHash: `verify-seed-password-${index + 1}`,
    role: "student",
    status: "active",
    emailVerified: true,
    createdAt: daysAgo(now, 90 - (index % 30)),
    updatedAt: daysAgo(now, 90 - (index % 30)),
  })));

  await StudentProfile.create(students.map((student, index) => ({
    userId: student._id,
    ...(index % 5 === 1 ? { institution: "Verify University", skills: ["JavaScript"] } : {}),
    ...(index % 5 === 2 ? { institution: "Verify University", department: "Computer Science", skills: ["JavaScript", "Node.js", "MongoDB", "Testing", "TypeScript"] } : {}),
    ...(index % 5 === 3 ? { preferredLocations: ["Lagos", "Abuja"], internshipType: "SIWES", skills: ["Python", "SQL", "Analytics", "Git", "Excel", "Research"] } : {}),
    ...(index % 5 === 4 ? { institution: "Verify University", matricNumber: `V${index + 1}`, faculty: "Engineering", department: "Computer Science", level: "300L", phone: `080000000${index}`, bio: "A seeded verification student.", profilePictureUrl: `https://seed.invalid/student-${index + 1}.png`, preferredLocations: ["Lagos"], internshipType: "Industrial Training", skills: ["JavaScript", "React", "Node.js", "MongoDB", "Testing"] } : {}),
    createdAt: daysAgo(now, 89 - (index % 20)),
    updatedAt: daysAgo(now, 89 - (index % 20)),
  })));

  const companies = await Company.create([
    { name: "Verify Labs", website: "https://verify-labs.seed.invalid", industry: "Technology", state: "Lagos", createdAt: daysAgo(now, 80), updatedAt: daysAgo(now, 80) },
    { name: "Verify Health", website: "https://verify-health.seed.invalid", industry: "Healthcare", state: "Abuja", createdAt: daysAgo(now, 70), updatedAt: daysAgo(now, 70) },
    { name: "Verify Finance", website: "https://verify-finance.seed.invalid", industry: "Finance", state: "Rivers", createdAt: daysAgo(now, 60), updatedAt: daysAgo(now, 60) },
  ]);

  const endOfLagosDaySeven = new Date(lagosMidnightUtc(now) + 8 * DAY_MS - 60_000);
  const listingInputs = [
    ["published", 0, ["Lagos", "Abuja"], "SIWES", daysFrom(now, 1)],
    ["published", 1, ["Lagos"], "Industrial Training", daysFrom(now, 3)],
    ["published", 2, ["Port Harcourt", "Lagos"], "General Internship", endOfLagosDaySeven],
    ["published", 0, ["Abuja"], "School Internship", daysAgo(now, 1)],
    ["published", 1, ["Lagos"], "Other", daysFrom(now, 10)],
    ["published", 2, ["Ibadan", "Lagos"], "SIWES", daysFrom(now, 20)],
    ["closed", 0, ["Lagos"], "SIWES", daysAgo(now, 10)],
    ["closed", 1, ["Abuja", "Kaduna"], "Industrial Training", daysAgo(now, 20)],
    ["closed", 2, ["Lagos"], "General Internship", daysAgo(now, 30)],
    ["expired", 0, ["Enugu"], "School Internship", daysAgo(now, 40)],
    ["expired", 1, ["Lagos", "Ibadan"], "Other", daysAgo(now, 50)],
    ["expired", 2, ["Abuja"], "SIWES", daysAgo(now, 60)],
  ] as const;
  const listings = await Listing.create(listingInputs.map(([status, companyIndex, locations, internshipType, deadline], index) => ({
    companyId: companies[companyIndex]._id,
    title: `Verify Listing ${index + 1}`,
    description: "Deterministic listing used by metrics verification.",
    locations,
    workMode: index % 3 === 0 ? "onsite" : index % 3 === 1 ? "remote" : "hybrid",
    internshipType,
    category: index % 2 === 0 ? "Engineering" : "Business",
    applicationDeadline: deadline,
    requirements: "Verification requirements",
    skills: ["JavaScript", "Research"],
    openings: 2,
    status,
    createdAt: daysAgo(now, 85 - index * 3),
    updatedAt: daysAgo(now, 85 - index * 3),
  })));

  const submissions = await ListingSubmission.create(Array.from({ length: 30 }, (_, index) => {
    const status = statuses[index % statuses.length];
    const createdAt = daysAgo(now, 2 + (index * 3) % 88, index % 12);
    return {
      submittedBy: students[index % students.length]._id,
      type: index % 2 === 0 ? "manual" : "url",
      sourceUrl: index % 2 ? `https://seed.invalid/submission-${index + 1}` : undefined,
      status,
      reviewedAt: status === "approved" ? new Date(createdAt.getTime() + 6 * HOUR_MS) : undefined,
      createdAt,
      updatedAt: createdAt,
    };
  }));

  const boundaryUtcMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 10);
  const missingResponseIndexes = new Set([1, 2, 3, 6, 7, 8]);
  const applications = await Application.create(Array.from({ length: 150 }, (_, index) => {
    const status = applicationStatuses[index % applicationStatuses.length];
    const missingResponse = missingResponseIndexes.has(index);
    const appliedAt = missingResponse
      ? daysAgo(now, index < 6 ? index + 1 : index + 9)
      : index === 146
      ? new Date(boundaryUtcMidnight - 30 * 60 * 1000)
      : index === 147
        ? new Date(boundaryUtcMidnight + 30 * 60 * 1000)
        : daysAgo(now, 1 + (index * 7) % 89, index % 18);
    const hasReview = !missingResponse && (status === "reviewed" || status === "withdrawn" || (status === "accepted" && index % 2 === 0) || (status === "rejected" && index % 2 === 0));
    const reviewedAt = hasReview ? new Date(appliedAt.getTime() + (12 + (index % 18)) * HOUR_MS) : undefined;
    const hasDecision = !missingResponse && ["accepted", "rejected"].includes(status);
    const decidedAt = hasDecision ? new Date((reviewedAt ?? appliedAt).getTime() + 10 * HOUR_MS) : undefined;
    const anomalousPlacement = (status === "rejected" || status === "withdrawn") && index % 10 === 3;
    const confirmed = (status === "accepted" && index % 3 === 0) || anomalousPlacement;
    const placementConfirmedAt = confirmed ? new Date(appliedAt.getTime() + 2 * DAY_MS) : undefined;
    return {
      studentId: students[index % students.length]._id,
      listingId: listings[index % listings.length]._id,
      companyId: listings[index % listings.length].companyId,
      status,
      reviewedAt,
      decidedAt,
      cvSnapshot: { url: `https://seed.invalid/cv-${index + 1}.pdf`, filename: `cv-${index + 1}.pdf` },
      appliedAt,
      withdrawnAt: status === "withdrawn" ? new Date(appliedAt.getTime() + 2 * DAY_MS) : undefined,
      placement: { confirmed, confirmedAt: placementConfirmedAt },
      createdAt: appliedAt,
      updatedAt: decidedAt ?? reviewedAt ?? appliedAt,
    };
  }));

  const auditRows = applications.flatMap((application, index) => {
    if (missingResponseIndexes.has(index)) return [];
    const rows = [{ action: "APPLICATION_SUBMITTED", timestamp: application.appliedAt }];
    if (application.reviewedAt) rows.push({ action: "APPLICATION_REVIEWED", timestamp: application.reviewedAt });
    if (application.status === "accepted") rows.push({ action: "APPLICATION_ACCEPTED", timestamp: application.decidedAt ?? application.appliedAt });
    if (application.status === "rejected") rows.push({ action: "APPLICATION_REJECTED", timestamp: application.decidedAt ?? application.appliedAt });
    if (application.status === "withdrawn") rows.push({ action: "APPLICATION_WITHDRAWN", timestamp: application.withdrawnAt ?? application.appliedAt });
    return rows.map((row) => ({ ...row, performedBy: admin._id, targetType: "Application", targetId: application._id, metadata: { seeded: true, index }, createdAt: row.timestamp, updatedAt: row.timestamp }));
  });
  await AuditLog.create(auditRows);

  return {
    User: students.length + 1,
    StudentProfile: students.length,
    Company: companies.length,
    Listing: listings.length,
    ListingSubmission: submissions.length,
    Application: applications.length,
    AuditLog: auditRows.length,
  };
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI must be set in the environment.");
  const databaseName = guardedDatabaseName(uri);
  console.log(`Verify seed database: ${databaseName}`);
  configureDns();
  const preflight = await preflightMongoSrv(uri);
  if (!preflight.ok) {
    if (preflight.error) {
      console.error(`Seed DNS preflight error: ${preflight.error.name} [${preflight.error.code}]: ${preflight.error.message}`);
    }
    process.exitCode = 1;
    return;
  }
  await loadRuntime();
  await mongoose.connect(uri, { autoIndex: false, autoCreate: false });
  try {
    if (process.argv.includes("--clean")) {
      await cleanSeededCollections();
      console.log("Cleaned seeded collections: users, studentprofiles, companies, listings, applications, listingsubmissions, auditlogs.");
      return;
    }
    const counts = await seed(new Date());
    console.log("Seeded counts:");
    for (const [collection, count] of Object.entries(counts)) console.log(`- ${collection}: ${count}`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error: unknown) => {
  const details = describeError(error);
  console.error(`Seed verification failed: ${details.name} [${details.code}]: ${details.message}`);
  if (details.stack) console.error(details.stack);
  process.exitCode = 1;
});
