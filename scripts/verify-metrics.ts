import { configureDns, preflightMongoSrv } from "./lib/dnsSetup";

configureDns();

// Runtime imports intentionally happen after dns.setServers(). Static imports are
// hoisted by ESM and could initialize mongoose/config before the resolver is set.
let mongoose: typeof import("mongoose").default;
let Types: typeof import("mongoose").Types;
let Application: typeof import("../src/models").Application;
let Company: typeof import("../src/models").Company;
let Listing: typeof import("../src/models").Listing;
let ListingSubmission: typeof import("../src/models").ListingSubmission;
let StudentProfile: typeof import("../src/models").StudentProfile;
let User: typeof import("../src/models").User;
let getAdminExpiringListings: typeof import("../src/services/metrics/adminMetrics").getAdminExpiringListings;
let getAdminOverview: typeof import("../src/services/metrics/adminMetrics").getAdminOverview;
let getAdminPipeline: typeof import("../src/services/metrics/adminMetrics").getAdminPipeline;
let getAdminReviewSpeed: typeof import("../src/services/metrics/adminMetrics").getAdminReviewSpeed;
let getAdminTopCompanies: typeof import("../src/services/metrics/adminMetrics").getAdminTopCompanies;
let getStudentMetrics: typeof import("../src/services/metrics/studentMetrics").getStudentMetrics;
let metricsCache: typeof import("../src/services/metricsCache").metricsCache;
let config: typeof import("../src/config").config;

async function loadRuntime() {
  const [mongooseModule, mongooseModels, adminMetrics, studentMetrics, metricsCacheModule, configModule] =
    await Promise.all([
      import("mongoose"),
      import("../src/models"),
      import("../src/services/metrics/adminMetrics"),
      import("../src/services/metrics/studentMetrics"),
      import("../src/services/metricsCache"),
      import("../src/config"),
    ]);
  mongoose = mongooseModule.default;
  ({ Types } = mongooseModule);
  ({ Application, Company, Listing, ListingSubmission, StudentProfile, User } = mongooseModels);
  ({ getAdminExpiringListings, getAdminOverview, getAdminPipeline, getAdminReviewSpeed, getAdminTopCompanies } = adminMetrics);
  ({ getStudentMetrics } = studentMetrics);
  ({ metricsCache } = metricsCacheModule);
  ({ config } = configModule);
}

const DAY_MS = 24 * 60 * 60 * 1000;
const LAGOS_OFFSET_MS = 60 * 60 * 1000;
const RANGES = ["7d", "30d", "90d"] as const;
type Range = (typeof RANGES)[number];
type Check = { name: string; passed: boolean };
const checks: Check[] = [];
let summaryPrinted = false;

const checklistKeys = [
  "cv", "institution", "matricNumber", "department", "level", "skills",
  "preferredLocations", "internshipStartPeriod", "internshipEndPeriod",
  "internshipType", "faculty", "phone", "address", "bio", "profilePictureUrl",
];

function printValue(value: unknown) {
  return JSON.stringify(value, (_key, item) =>
    item instanceof Types.ObjectId ? item.toString() : item instanceof Date ? item.toISOString() : item,
  );
}

function redact(value: string) {
  return value.replace(/(mongodb(?:\+srv)?:\/\/)([^/@\s]+)@/gi, "$1<redacted>@");
}

function describeError(error: unknown) {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: redact(error.message),
      stack: redact(error.stack ?? ""),
    };
  }
  return { name: "UnknownError", message: redact(String(error)), stack: "" };
}

function reportError(context: string, error: unknown) {
  const details = describeError(error);
  console.error(`ERROR while running ${context}: ${details.name}: ${details.message}`);
  if (details.stack) console.error(details.stack);
}

function check(
  name: string,
  expected: unknown,
  actual: unknown,
  compare: (expected: unknown, actual: unknown) => boolean = (left, right) =>
    printValue(left) === printValue(right),
) {
  const passed = compare(expected, actual);
  checks.push({ name, passed });
  console.log(`[${passed ? "PASS" : "FAIL"}] ${name} | expected: ${printValue(expected)} | actual: ${printValue(actual)}`);
}

function rangeDates(range: Range, now: Date) {
  const local = new Date(now.getTime() + LAGOS_OFFSET_MS);
  const todayStart = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - LAGOS_OFFSET_MS;
  const end = new Date(todayStart + DAY_MS);
  const days = Number(range.slice(0, -1));
  const start = new Date(end.getTime() - days * DAY_MS);
  return { start, end, previousStart: new Date(start.getTime() - days * DAY_MS), previousEnd: start };
}

function lagosDay(date: Date) {
  return new Date(date.getTime() + LAGOS_OFFSET_MS).toISOString().slice(0, 10);
}

function lagosMidnightUtc(date: Date) {
  const local = new Date(date.getTime() + LAGOS_OFFSET_MS);
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - LAGOS_OFFSET_MS;
}

function dateRange(start: Date, end: Date) {
  return { $gte: start, $lt: end };
}

function roundedDelta(current: number, previous: number) {
  return previous === 0 ? null : Number((((current - previous) / previous) * 100).toFixed(1));
}

function percentile(values: number[]) {
  if (values.length === 0) return { median: null, p90: null };
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  return {
    median: Number(median.toFixed(1)),
    p90: Number(sorted[Math.ceil(0.9 * sorted.length) - 1].toFixed(1)),
  };
}

function durationDays(start: Date, end: Date) {
  return Math.round((end.getTime() - start.getTime()) / DAY_MS);
}

const timings: Array<{ service: string; ms: number }> = [];
async function timed<T>(service: string, run: () => Promise<T>): Promise<T | undefined> {
  let correctnessResult: T;
  try {
    correctnessResult = await run();
  } catch (error) {
    reportError(service, error);
    const details = describeError(error);
    check(`${service} returns successfully`, "success", `${details.name}: ${details.message}`);
    return undefined;
  }
  const started = Date.now();
  try {
    await run();
  } catch (error) {
    reportError(`${service} steady-state call`, error);
    const details = describeError(error);
    check(`${service} steady-state call returns successfully`, "success", `${details.name}: ${details.message}`);
  } finally {
    const ms = Date.now() - started;
    timings.push({ service, ms });
    console.log(`[TIME${ms > 1500 ? " SLOW" : ""}] ${service} steady-state: ${ms} ms${ms > 1500 ? " (over 1500 ms)" : ""}`);
  }
  return correctnessResult;
}

async function runCheck(name: string, run: () => Promise<void>) {
  try {
    await run();
  } catch (error) {
    reportError(name, error);
    const details = describeError(error);
    check(name, "success", `${details.name}: ${details.message}`);
  }
}

async function verifyPipeline(range: Range, now: Date) {
  const actual = await timed(`getAdminPipeline(${range})`, () => getAdminPipeline(range));
  if (!actual) return;
  const { start, end } = rangeDates(range, now);
  const appliedAt = dateRange(start, end);
  const appCount = (filter: Record<string, unknown> = {}) =>
    Application.countDocuments({ ...filter, appliedAt });
  const statuses = ["applied", "reviewed", "rejected", "withdrawn"] as const;
  const [expectedBuckets, confirmed, accepted, expectedSubmissions, totalSubmissions,
    expectedListings, totalListings, anomalies, totalApplications] = await Promise.all([
    Promise.all(statuses.map((status) => appCount({ status }))),
    appCount({ status: "accepted", "placement.confirmed": true }),
    appCount({ status: "accepted", "placement.confirmed": { $ne: true } }),
    Promise.all(["pending", "processing", "failed", "reviewed", "approved", "rejected"].map((status) =>
      ListingSubmission.countDocuments({ status, createdAt: appliedAt }))),
    ListingSubmission.countDocuments({ createdAt: appliedAt }),
    Promise.all(["published", "closed", "expired"].map((status) => Listing.countDocuments({ status }))),
    Listing.countDocuments({}),
    appCount({ "placement.confirmed": true, status: { $ne: "accepted" } }),
    appCount(),
  ]);
  const expectedApplicationSum = expectedBuckets.reduce((sum, count) => sum + count, 0) + confirmed + accepted;
  check(`pipeline ${range}: application bucket sum`, totalApplications, Object.values(actual.applications).reduce((sum, n) => sum + n, 0));
  check(`pipeline ${range}: application count equals independent count`, await appCount(), Object.values(actual.applications).reduce((sum, n) => sum + n, 0));
  check(`pipeline ${range}: placement-confirmed bucket`, confirmed, actual.applications["placement confirmed"]);
  check(`pipeline ${range}: accepted-not-confirmed bucket`, accepted, actual.applications.accepted);
  check(`pipeline ${range}: all application bucket counts`, expectedApplicationSum, totalApplications);
  check(`pipeline ${range}: submission bucket sum`, totalSubmissions, Object.values(actual.submissions).reduce((sum, n) => sum + n, 0));
  check(`pipeline ${range}: independent submission buckets`, expectedSubmissions.reduce((sum, n) => sum + n, 0), Object.values(actual.submissions).reduce((sum, n) => sum + n, 0));
  check(`pipeline ${range}: listing bucket sum`, totalListings, Object.values(actual.listings).reduce((sum, n) => sum + n, 0));
  check(`pipeline ${range}: independent listing buckets`, expectedListings.reduce((sum, n) => sum + n, 0), Object.values(actual.listings).reduce((sum, n) => sum + n, 0));
  check(`pipeline ${range}: placement rate`, accepted + confirmed === 0 ? null : Number((confirmed / (accepted + confirmed)).toFixed(3)), actual.placementRate);
  check(`pipeline ${range}: placement anomalies`, anomalies, actual.placementAnomalies);
  return actual;
}

async function verifyOverview(
  range: Range,
  now: Date,
  pipelineResult?: Awaited<ReturnType<typeof getAdminPipeline>>,
) {
  const actual = await timed(`getAdminOverview(${range})`, () => getAdminOverview(range));
  if (!actual) return;
  const dates = rangeDates(range, now);
  const current = dateRange(dates.start, dates.end);
  const previous = dateRange(dates.previousStart, dates.previousEnd);
  const [signups, previousSignups, applications, previousApplications, placements,
    previousPlacements, newListings, previousNewListings] = await Promise.all([
    User.countDocuments({ role: "student", createdAt: current }),
    User.countDocuments({ role: "student", createdAt: previous }),
    Application.countDocuments({ appliedAt: current }),
    Application.countDocuments({ appliedAt: previous }),
    Application.countDocuments({ status: "accepted", "placement.confirmed": true, "placement.confirmedAt": current }),
    Application.countDocuments({ status: "accepted", "placement.confirmed": true, "placement.confirmedAt": previous }),
    Listing.countDocuments({ createdAt: current }),
    Listing.countDocuments({ createdAt: previous }),
  ]);
  const expectedLength = durationDays(dates.start, dates.end);
  const expectedDates = Array.from({ length: expectedLength }, (_, i) => lagosDay(new Date(dates.start.getTime() + i * DAY_MS)));
  const actualDates = actual.series.map((item) => item.date);
  check(`overview ${range}: response range`, range, actual.range);
  check(`overview ${range}: Lagos day count`, expectedLength, actual.series.length);
  check(`overview ${range}: ascending contiguous Lagos dates`, expectedDates, actualDates);
  check(`overview ${range}: each series date is Lagos midnight`, true, actualDates.every((date) => /^\d{4}-\d{2}-\d{2}$/.test(date)));
  const totals = {
    signups: { value: signups, delta: roundedDelta(signups, previousSignups) },
    applications: { value: applications, delta: roundedDelta(applications, previousApplications) },
    placements: { value: placements, delta: roundedDelta(placements, previousPlacements) },
    newListings: { value: newListings, delta: roundedDelta(newListings, previousNewListings) },
  };
  for (const [name, expected] of Object.entries(totals)) {
    check(`overview ${range}: ${name} independent total`, expected.value, actual.totals[name as keyof typeof totals].value);
    check(`overview ${range}: ${name} delta`, expected.delta, actual.totals[name as keyof typeof totals].delta);
  }
  for (const column of ["signups", "applications", "placements"] as const) {
    const sum = actual.series.reduce((total, item) => total + item[column], 0);
    check(`overview ${range}: ${column} series sum`, actual.totals[column].value, sum);
  }
  if (pipelineResult) {
    // Both endpoints use accepted + confirmed. Counts can differ because pipeline
    // filters the range by appliedAt, while overview filters it by confirmedAt.
    const pipelinePlacement = pipelineResult.applications["placement confirmed"];
    const independentPipelinePlacement = await Application.countDocuments({
      appliedAt: current,
      status: "accepted",
      "placement.confirmed": true,
    });
    check(`overview ${range}: pipeline placement bucket uses the same definition`, independentPipelinePlacement, pipelinePlacement);
  }
}

async function verifyReviewSpeed(range: Range, now: Date) {
  const actual = await timed(`getAdminReviewSpeed(${range})`, () => getAdminReviewSpeed(range));
  if (!actual) return;
  const { start, end } = rangeDates(range, now);
  const applications = await Application.find({ appliedAt: dateRange(start, end), status: { $ne: "withdrawn" } })
    .select("appliedAt +reviewedAt +decidedAt").lean();
  const submissions = await ListingSubmission.find({ status: "approved", createdAt: dateRange(start, end) })
    .select("createdAt reviewedAt").lean();
  const hours = (from: Date, to: Date) => (to.getTime() - from.getTime()) / 3_600_000;
  const toReview: number[] = [];
  const toDecision: number[] = [];
  for (const app of applications as Array<{ appliedAt: Date; reviewedAt?: Date; decidedAt?: Date }>) {
    const firstResponse = app.reviewedAt ?? app.decidedAt;
    if (firstResponse) toReview.push(hours(app.appliedAt, firstResponse));
    if (app.reviewedAt && app.decidedAt) toDecision.push(hours(app.reviewedAt, app.decidedAt));
  }
  const toApproval = (submissions as Array<{ createdAt: Date; reviewedAt?: Date }>)
    .filter((item) => item.reviewedAt).map((item) => hours(item.createdAt, item.reviewedAt!));
  check(`review speed ${range}: application-to-review nearest-rank summary`, percentile(toReview), actual.applicationToReviewHours);
  check(`review speed ${range}: review-to-decision nearest-rank summary`, percentile(toDecision), actual.reviewToDecisionHours);
  check(`review speed ${range}: submission-to-approval nearest-rank summary`, percentile(toApproval), actual.submissionToApprovalHours);
  const cutoff = new Date(Date.now() - config.REVIEW_SLA_HOURS * 3_600_000);
  const [awaiting, missing] = await Promise.all([
    Application.countDocuments({ status: "applied", appliedAt: { $lt: cutoff } }),
    Application.countDocuments({ appliedAt: dateRange(start, end), status: { $in: ["reviewed", "accepted", "rejected"] }, reviewedAt: null, decidedAt: null }),
  ]);
  check(`review speed ${range}: awaiting review over SLA`, awaiting, actual.awaitingReviewOver48h);
  check(`review speed ${range}: configured SLA hours`, config.REVIEW_SLA_HOURS, actual.slaHours);
  check(`review speed ${range}: missing response count`, missing, actual.missingResponseCount);
}

async function verifyTopCompanies(range: Range, limit = 5) {
  const actual = await timed(`getAdminTopCompanies(${range}, ${limit})`, () => getAdminTopCompanies(range, limit));
  if (!actual) return;
  const { start, end } = rangeDates(range, new Date());
  check(`top companies ${range}: limit respected`, true, actual.length <= limit);
  check(`top companies ${range}: ordered by applications descending`, true, actual.every((item, i) => i === 0 || actual[i - 1].applications >= item.applications));
  for (const company of actual) {
    const [expectedApplications, expectedPlacements, expectedOpenListings, expectedCompany] = await Promise.all([
      Application.countDocuments({ companyId: company.companyId, appliedAt: dateRange(start, end) }),
      Application.countDocuments({ companyId: company.companyId, "placement.confirmedAt": dateRange(start, end), status: "accepted", "placement.confirmed": true }),
      Listing.countDocuments({ companyId: company.companyId, status: "published" }),
      Company.findById(company.companyId).select("name logo").lean(),
    ]);
    check(`top companies ${range}: ${company.name} application count`, expectedApplications, company.applications);
    check(`top companies ${range}: ${company.name} placement count`, expectedPlacements, company.placements);
    check(`top companies ${range}: ${company.name} open listings`, expectedOpenListings, company.openListings);
    check(`top companies ${range}: ${company.name} name`, expectedCompany?.name ?? null, company.name);
    check(`top companies ${range}: ${company.name} logo`, expectedCompany?.logo ?? null, company.logo);
  }
}

async function verifyExpiringListings(now: Date) {
  const days = 7;
  const actual = await timed("getAdminExpiringListings(7)", () => getAdminExpiringListings(days));
  if (!actual) return;
  const local = new Date(now.getTime() + LAGOS_OFFSET_MS);
  const todayStart = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - LAGOS_OFFSET_MS;
  const end = new Date(todayStart + (days + 1) * DAY_MS);
  const expectedListings = await Listing.find({ status: "published", applicationDeadline: { $gte: now, $lt: end } })
    .select("_id title companyId applicationDeadline").lean();
  const expectedIds = expectedListings.map((item) => item._id.toString()).sort();
  const actualIds = actual.map((item) => item.listingId.toString()).sort();
  check("expiring listings: published items inside seven-day window", expectedIds, actualIds);
  check("expiring listings: ordered by deadline", true, actual.every((item, i) => i === 0 || actual[i - 1].deadline <= item.deadline));
  for (const item of actual) {
    const source = expectedListings.find((listing) => listing._id.toString() === item.listingId.toString());
    const [expectedApplications, company] = await Promise.all([
      Application.countDocuments({ listingId: item.listingId }),
      source ? Company.findById(source.companyId).select("name").lean() : Promise.resolve(null),
    ]);
    check(`expiring listing ${item.listingId}: published and deadline in window`, true,
      Boolean(source && item.deadline === lagosDay(source.applicationDeadline!)));
    check(`expiring listing ${item.listingId}: title`, source?.title ?? null, item.title);
    check(`expiring listing ${item.listingId}: company name`, company?.name ?? null, item.companyName);
    check(`expiring listing ${item.listingId}: deadline format`, true, /^\d{4}-\d{2}-\d{2}$/.test(item.deadline));
    check(`expiring listing ${item.listingId}: application count`, expectedApplications, item.applications);
  }
}

async function selectStudents(userId?: string) {
  if (userId) {
    if (!Types.ObjectId.isValid(userId)) {
      check("--userId is a valid ObjectId", true, false);
      return [];
    }
    const user = await User.findOne({ _id: new Types.ObjectId(userId), role: "student" }).select("_id").lean();
    check("--userId identifies a student", true, Boolean(user));
    return user ? [user._id.toString()] : [];
  }
  const [top, random] = await Promise.all([
    Application.aggregate([
      { $group: { _id: "$studentId", applications: { $sum: 1 } } },
      { $sort: { applications: -1, _id: 1 } },
      { $limit: 5 },
      { $project: { _id: 1 } },
    ]),
    User.aggregate([{ $match: { role: "student" } }, { $sample: { size: 5 } }, { $project: { _id: 1 } }]),
  ]);
  return [...new Set([...top, ...random].map((item) => item._id.toString()))].slice(0, 10);
}

function independentChecklist(profile: any) {
  return [
    Boolean(profile?.cv?.url), Boolean(profile?.institution), Boolean(profile?.matricNumber),
    Boolean(profile?.department), Boolean(profile?.level), Array.isArray(profile?.skills) && profile.skills.length >= 5,
    Array.isArray(profile?.preferredLocations) && profile.preferredLocations.length > 0,
    Boolean(profile?.internshipStartPeriod), Boolean(profile?.internshipEndPeriod), Boolean(profile?.internshipType),
    Boolean(profile?.faculty), Boolean(profile?.phone), Boolean(profile?.address), Boolean(profile?.bio), Boolean(profile?.profilePictureUrl),
  ];
}

async function verifyStudent(studentId: string) {
  const actual = await timed(`getStudentMetrics(${studentId})`, () => getStudentMetrics(studentId));
  if (!actual) return;
  const id = new Types.ObjectId(studentId);
  const [profile, allApplications] = await Promise.all([
    StudentProfile.findOne({ userId: id }).lean(),
    Application.find({ studentId: id }).select("status appliedAt +reviewedAt +decidedAt").lean(),
  ]);
  const nonWithdrawn = allApplications.filter((app: any) => app.status !== "withdrawn").length;
  const responded = allApplications.filter((app: any) => ["reviewed", "accepted", "rejected"].includes(app.status)).length;
  const expectedRate = nonWithdrawn === 0 ? null : Number((responded / nonWithdrawn).toFixed(2));
  check(`student ${studentId}: response rate`, expectedRate, actual.responseRate);
  const responseDays = allApplications
    .filter((app: any) => app.status !== "withdrawn" && (app.reviewedAt || app.decidedAt))
    .map((app: any) => ((app.reviewedAt ?? app.decidedAt).getTime() - app.appliedAt.getTime()) / DAY_MS);
  check(`student ${studentId}: median response days`, percentile(responseDays).median, actual.medianResponseDays);

  const checklist = actual.profileChecklist;
  check(`student ${studentId}: 15 checklist items in documented order`, checklistKeys, checklist.map((item: any) => item.key));
  const expectedDone = independentChecklist(profile ?? {});
  check(`student ${studentId}: checklist completion flags`, expectedDone, checklist.map((item: any) => item.done));
  const completionPercentage = Math.round((checklist.filter((item: any) => item.done).length / 15) * 100);
  const independentlyDerived = Math.round((expectedDone.filter(Boolean).length / 15) * 100);
  check(`student ${studentId}: checklist completion percentage`, independentlyDerived, completionPercentage);

  const now = new Date();
  const local = new Date(now.getTime() + LAGOS_OFFSET_MS);
  const daysSinceMonday = (local.getUTCDay() + 6) % 7;
  const mondayThisWeek = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - daysSinceMonday) - LAGOS_OFFSET_MS;
  const activityEnd = new Date(mondayThisWeek + 7 * DAY_MS);
  const activityStart = new Date(activityEnd.getTime() - 8 * 7 * DAY_MS);
  const expectedWeeks = Array.from({ length: 8 }, (_, i) => lagosDay(new Date(activityStart.getTime() + i * 7 * DAY_MS)));
  const activityWeeks = actual.activity.map((item: any) => item.week);
  check(`student ${studentId}: eight ascending Monday-start weeks`, expectedWeeks, activityWeeks);
  check(`student ${studentId}: activity week count`, 8, actual.activity.length);
  const expectedApplicationsByWeek = expectedWeeks.map((_, index) => {
    const start = new Date(activityStart.getTime() + index * 7 * DAY_MS);
    const end = new Date(start.getTime() + 7 * DAY_MS);
    return allApplications.filter((app: any) => app.appliedAt >= start && app.appliedAt < end).length;
  });
  check(`student ${studentId}: zero-filled weekly application counts`, expectedApplicationsByWeek,
    actual.activity.map((item: any) => item.applications));
  check(`student ${studentId}: activity entries have numeric zero-filled counts`, true,
    actual.activity.every((item: any) => Number.isFinite(item.applications) && Number.isFinite(item.responses)));
  const expectedResponsesByWeek = expectedWeeks.map((_, index) => {
    const start = new Date(activityStart.getTime() + index * 7 * DAY_MS);
    const end = new Date(start.getTime() + 7 * DAY_MS);
    return allApplications.filter((app: any) => {
      const firstResponse = app.reviewedAt ?? app.decidedAt;
      return app.status !== "withdrawn" && firstResponse && firstResponse >= start && firstResponse < end;
    }).length;
  });
  check(`student ${studentId}: weekly response counts`, expectedResponsesByWeek,
    actual.activity.map((item: any) => item.responses));
  check(`student ${studentId}: activity applications equal independent eight-week count`,
    allApplications.filter((app: any) => app.appliedAt >= activityStart && app.appliedAt < activityEnd).length,
    actual.activity.reduce((sum: number, item: any) => sum + item.applications, 0));

  const hasPreferences = Boolean(profile?.preferredLocations?.length || profile?.internshipType);
  let matchingCount: number | null = null;
  let expectedDeadlinesThisWeek = 0;
  if (hasPreferences) {
    const matchingFilter: Record<string, unknown> = { status: "published" };
    matchingFilter.$or = [
      { locations: { $in: profile?.preferredLocations ?? [] } },
      { internshipType: profile?.internshipType },
    ];
    matchingCount = await Listing.countDocuments(matchingFilter);
    const deadlineEnd = new Date(lagosMidnightUtc(now) + 8 * DAY_MS);
    const [upcoming, appliedListingIds] = await Promise.all([
      Listing.find({ ...matchingFilter, applicationDeadline: { $gte: now, $lt: deadlineEnd } }).select("_id").lean(),
      Application.distinct("listingId", { studentId: id, status: { $ne: "withdrawn" } }),
    ]);
    const applied = new Set(appliedListingIds.map((listingId) => listingId.toString()));
    expectedDeadlinesThisWeek = upcoming.filter((listing) => !applied.has(listing._id.toString())).length;
  }
  check(`student ${studentId}: matching listings`, matchingCount, actual.matchingListings);
  check(`student ${studentId}: deadlines this week`, expectedDeadlinesThisWeek, actual.deadlinesThisWeek);
}

function printSummary() {
  if (summaryPrinted) return;
  summaryPrinted = true;
  console.log("\nService timings:");
  for (const timing of timings) console.log(`| ${timing.service} | ${timing.ms} ms | ${timing.ms > 1500 ? "SLOW" : "OK"} |`);
  const passed = checks.filter((item) => item.passed).length;
  const failed = checks.length - passed;
  console.log("\nSummary:");
  console.log("| Result | Checks | Count |");
  console.log("|---|---|---:|");
  console.log(`| PASS | Completed checks | ${passed} |`);
  console.log(`| FAIL | Failed checks | ${failed} |`);
  console.log(`| TOTAL | All checks | ${checks.length} |`);
  if (failed > 0) process.exitCode = 1;
}

async function main() {
  await loadRuntime();
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI must be set in the environment");
  const databaseName = new URL(uri).pathname.replace(/^\//, "").split("/")[0] || "default";
  console.log(`Metrics verification database: ${decodeURIComponent(databaseName)}`);

  // Replace the singleton cache entry point for this process so service calls execute
  // their loaders directly and cannot read or write Redis/in-memory cache state.
  const cacheDescriptor = Object.getOwnPropertyDescriptor(metricsCache, "getOrSet");
  Object.defineProperty(metricsCache, "getOrSet", {
    configurable: true,
    value: (_key: string, ttlOrLoader: unknown, maybeLoader?: () => unknown) => {
      const loader = typeof ttlOrLoader === "function" ? ttlOrLoader as () => unknown : maybeLoader;
      if (!loader) throw new Error("Metrics cache loader missing");
      return Promise.resolve().then(loader);
    },
  });

  try {
    const preflight = await preflightMongoSrv(uri);
    if (uri.toLowerCase().startsWith("mongodb+srv://")) check("MongoDB SRV preflight", true, preflight.ok);
    if (!preflight.ok) {
      process.exitCode = 1;
      return;
    }
    try {
      await mongoose.connect(uri, {
        autoIndex: false,
        autoCreate: false,
        serverSelectionTimeoutMS: config.MONGODB_SERVER_SELECTION_TIMEOUT_MS,
      });
    } catch (error) {
      const details = describeError(error);
      console.error(`could not connect to MongoDB: ${details.message}`);
      reportError("MongoDB connection", error);
      check("MongoDB connection", "success", `${details.name}: ${details.message}`);
      process.exitCode = 1;
      return;
    }
    await runCheck("MongoDB warm-up read", async () => {
      const warmupStarted = Date.now();
      await User.findOne().select("_id").lean();
      console.log(`[WARMUP] MongoDB read completed in ${Date.now() - warmupStarted} ms`);
    });
    const now = new Date();
    for (const range of RANGES) {
      let pipelineResult: Awaited<ReturnType<typeof getAdminPipeline>> | undefined;
      await runCheck(`pipeline ${range}`, async () => {
        pipelineResult = await verifyPipeline(range, now);
      });
      await runCheck(`overview ${range}`, () => verifyOverview(range, now, pipelineResult));
      await runCheck(`review speed ${range}`, () => verifyReviewSpeed(range, now));
      await runCheck(`top companies ${range}`, () => verifyTopCompanies(range));
    }
    await runCheck("expiring listings (7 days)", () => verifyExpiringListings(now));
    const userIdArg = process.argv.find((arg) => arg.startsWith("--userId="))?.slice("--userId=".length);
    let studentIds: string[] = [];
    await runCheck("student selection", async () => {
      studentIds = await selectStudents(userIdArg);
    });
    for (const studentId of studentIds) {
      await runCheck(`student metrics ${studentId}`, () => verifyStudent(studentId));
    }
  } finally {
    if (cacheDescriptor) Object.defineProperty(metricsCache, "getOrSet", cacheDescriptor);
    else delete (metricsCache as any).getOrSet;
    if (mongoose.connection.readyState !== 0) {
      try {
        await mongoose.disconnect();
      } catch {
        check("MongoDB disconnected cleanly", true, false);
      }
    }
    printSummary();
  }
}

main().catch((error: unknown) => {
  reportError("verification startup", error);
  const details = describeError(error);
  check("verification startup", "success", `${details.name}: ${details.message}`);
  printSummary();
  process.exitCode = 1;
});
