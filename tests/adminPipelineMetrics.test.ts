import mongoose, { Types } from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import {
  Application,
  Company,
  Listing,
  ListingSubmission,
  User,
} from "../src/models";
import { getMetricsRangeDates } from "../src/validation";
import { getAdminReviewSpeed } from "../src/services/metrics/adminMetrics";
import { config } from "../src/config";
import {
  getAdminOverview,
  getAdminPipeline,
  getAdminTopCompanies,
  getAdminExpiringListings,
} from "../src/services/metrics/adminMetrics";
import { invalidateAdminMetrics } from "../src/services/metrics/cache";

jest.setTimeout(120_000);

let mongo: MongoMemoryServer | undefined;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});

beforeEach(async () => {
  if (mongoose.connection.readyState === 1)
    await mongoose.connection.db?.dropDatabase();
  invalidateAdminMetrics();
});

afterAll(async () => {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

const listingInput = (status: "published" | "closed" | "expired") => ({
  companyId: new Types.ObjectId(),
  title: `Listing ${status}`,
  description: "A seeded metrics listing description.",
  locations: ["Lagos"],
  workMode: "onsite" as const,
  internshipType: "SIWES" as const,
  status,
});

describe("admin pipeline metrics", () => {
  it("zero-fills status buckets, filters range counts, separates placements, and reports anomalies", async () => {
    const { start, end } = getMetricsRangeDates("30d");
    const inRange = new Date((start.getTime() + end.getTime()) / 2);
    const outsideRange = new Date(start.getTime() - 24 * 60 * 60 * 1000);
    const base = {
      studentId: new Types.ObjectId(),
      listingId: new Types.ObjectId(),
      companyId: new Types.ObjectId(),
      cvSnapshot: { url: "https://example.test/cv.pdf", filename: "cv.pdf" },
      appliedAt: inRange,
    };
    await Application.create([
      { ...base, status: "applied", placement: { confirmed: true } },
      { ...base, status: "accepted", placement: { confirmed: true } },
      { ...base, status: "accepted", placement: { confirmed: false } },
      { ...base, status: "rejected", placement: { confirmed: true } },
      { ...base, status: "withdrawn" },
      { ...base, status: "accepted", appliedAt: outsideRange },
    ]);

    const submittedBy = new Types.ObjectId();
    await ListingSubmission.create(
      ["pending", "processing", "failed", "reviewed", "approved", "rejected"].map(
        (status) => ({ submittedBy, type: "manual", status, createdAt: inRange }),
      ),
    );
    await ListingSubmission.create({
      submittedBy,
      type: "manual",
      status: "pending",
      createdAt: outsideRange,
    });
    await Listing.create([
      listingInput("published"),
      listingInput("published"),
      listingInput("closed"),
      listingInput("expired"),
    ]);

    const result = await getAdminPipeline("30d");

    expect(result.applications).toEqual({
      applied: 1,
      reviewed: 0,
      accepted: 1,
      rejected: 1,
      withdrawn: 1,
      "placement confirmed": 1,
    });
    expect(result.placementAnomalies).toBe(2);
    expect(result.placementRate).toBe(0.5);
    expect(result.submissions).toEqual({
      pending: 1,
      processing: 1,
      failed: 1,
      reviewed: 1,
      approved: 1,
      rejected: 1,
    });
    expect(result.listings).toEqual({ published: 2, closed: 1, expired: 1 });
  });

  it("returns a null placement rate when there are no accepted applications", async () => {
    const result = await getAdminPipeline("7d");
    expect(result.placementRate).toBeNull();
    expect(result.applications).toEqual({
      applied: 0,
      reviewed: 0,
      accepted: 0,
      rejected: 0,
      withdrawn: 0,
      "placement confirmed": 0,
    });
  });
});

describe("admin overview metrics", () => {
  it("returns period totals, previous-period deltas and zero-filled Lagos day series", async () => {
    const { start, end, previousStart, previousEnd } =
      getMetricsRangeDates("7d");
    const currentDay = new Date(start.getTime() + 2 * 24 * 60 * 60 * 1000 + 12 * 60 * 60 * 1000);
    const previousDay = new Date(
      previousStart.getTime() + 2 * 24 * 60 * 60 * 1000 + 12 * 60 * 60 * 1000,
    );
    expect(currentDay.getTime()).toBeLessThan(end.getTime());
    expect(previousDay.getTime()).toBeLessThan(previousEnd.getTime());

    await User.create([
      {
        firstName: "Current",
        lastName: "Student",
        email: "current-metrics@example.test",
        passwordHash: "unused-test-hash",
        role: "student",
        createdAt: currentDay,
      },
      {
        firstName: "Previous",
        lastName: "Student",
        email: "previous-metrics@example.test",
        passwordHash: "unused-test-hash",
        role: "student",
        createdAt: previousDay,
      },
      {
        firstName: "Admin",
        lastName: "User",
        email: "admin-metrics@example.test",
        passwordHash: "unused-test-hash",
        role: "admin",
        createdAt: currentDay,
      },
    ]);
    const applicationBase = {
      studentId: new Types.ObjectId(),
      listingId: new Types.ObjectId(),
      companyId: new Types.ObjectId(),
      cvSnapshot: { url: "https://example.test/cv.pdf", filename: "cv.pdf" },
    };
    await Application.create([
      { ...applicationBase, appliedAt: currentDay },
      { ...applicationBase, appliedAt: previousDay },
      {
        ...applicationBase,
        appliedAt: currentDay,
        placement: { confirmed: true, confirmedAt: currentDay },
      },
      {
        ...applicationBase,
        appliedAt: previousDay,
        placement: { confirmed: true, confirmedAt: previousDay },
      },
    ]);
    await Listing.create([
      { ...listingInput("closed"), createdAt: currentDay },
      { ...listingInput("published"), createdAt: previousDay },
    ]);

    const result = await getAdminOverview("7d");
    const seriesDay = new Date(currentDay.getTime() + 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    expect(result.totals).toEqual({
      signups: { value: 1, delta: 0 },
      applications: { value: 2, delta: 100 },
      placements: { value: 1, delta: 0 },
      newListings: { value: 1, delta: 0 },
    });
    expect(result.series).toHaveLength(7);
    expect(result.series.map((item) => item.date)).toEqual(
      [...result.series.map((item) => item.date)].sort(),
    );
    expect(result.series.find((item) => item.date === seriesDay)).toEqual({
      date: seriesDay,
      signups: 1,
      applications: 2,
      placements: 1,
    });
  });

  it("returns null deltas when the previous windows contain no records", async () => {
    const result = await getAdminOverview("7d");
    expect(result.totals).toEqual({
      signups: { value: 0, delta: null },
      applications: { value: 0, delta: null },
      placements: { value: 0, delta: null },
      newListings: { value: 0, delta: null },
    });
    expect(result.series).toHaveLength(7);
    expect(result.series.every((item) => item.signups === 0 && item.applications === 0 && item.placements === 0)).toBe(true);
  });
});

describe("admin review speed metrics", () => {
  it("computes wall-clock summaries, SLA count and missing response count", async () => {
    const { start, end } = getMetricsRangeDates("30d");
    const appliedAt = new Date((start.getTime() + end.getTime()) / 2);
    const oldAppliedAt = new Date(
      Date.now() - (config.REVIEW_SLA_HOURS + 10) * 60 * 60 * 1000,
    );
    const base = {
      studentId: new Types.ObjectId(),
      listingId: new Types.ObjectId(),
      companyId: new Types.ObjectId(),
      cvSnapshot: { url: "https://example.test/cv.pdf", filename: "cv.pdf" },
    };
    await Application.create([
      {
        ...base,
        status: "reviewed",
        appliedAt,
        reviewedAt: new Date(appliedAt.getTime() + 2 * 60 * 60 * 1000),
        decidedAt: new Date(appliedAt.getTime() + 10 * 60 * 60 * 1000),
      },
      {
        ...base,
        status: "accepted",
        appliedAt,
        decidedAt: new Date(appliedAt.getTime() + 6 * 60 * 60 * 1000),
      },
      { ...base, status: "rejected", appliedAt },
      { ...base, status: "applied", appliedAt: oldAppliedAt },
      { ...base, status: "withdrawn", appliedAt },
    ]);
    const createdAt = new Date(appliedAt.getTime() - 3 * 60 * 60 * 1000);
    await ListingSubmission.create({
      submittedBy: new Types.ObjectId(),
      type: "manual",
      status: "approved",
      createdAt,
      reviewedAt: new Date(appliedAt.getTime() + 5 * 60 * 60 * 1000),
    });

    const result = await getAdminReviewSpeed("30d");
    expect(result.applicationToReviewHours).toEqual({ median: 4, p90: 6 });
    expect(result.reviewToDecisionHours).toEqual({ median: 8, p90: 8 });
    expect(result.submissionToApprovalHours).toEqual({ median: 8, p90: 8 });
    expect(result.awaitingReviewOverSla).toBe(1);
    expect(result.slaHours).toBe(config.REVIEW_SLA_HOURS);
    expect(result.missingResponseCount).toBe(1);
  });

  it("returns null percentiles for empty ranges", async () => {
    const result = await getAdminReviewSpeed("7d");
    expect(result.applicationToReviewHours).toEqual({ median: null, p90: null });
    expect(result.reviewToDecisionHours).toEqual({ median: null, p90: null });
    expect(result.submissionToApprovalHours).toEqual({ median: null, p90: null });
    expect(result.awaitingReviewOverSla).toBe(0);
    expect(result.missingResponseCount).toBe(0);
  });
});

describe("admin top companies metrics", () => {
  it("ranks companies by in-range applications, counts in-range placements and open listings", async () => {
    const { start, end } = getMetricsRangeDates("30d");
    const appliedAt = new Date((start.getTime() + end.getTime()) / 2);
    const companyA = await Company.create({
      name: "Alpha Labs",
      website: "https://alpha.example.test",
    });
    const companyB = await Company.create({
      name: "Beta Works",
      website: "https://beta.example.test",
      logo: "https://beta.example.test/logo.png",
    });
    await Listing.create([
      { ...listingInput("published"), title: "Alpha published", companyId: companyA._id },
      { ...listingInput("closed"), title: "Alpha closed", companyId: companyA._id },
      { ...listingInput("published"), title: "Beta published", companyId: companyB._id },
    ]);
    const base = {
      studentId: new Types.ObjectId(),
      listingId: new Types.ObjectId(),
      cvSnapshot: { url: "https://example.test/cv.pdf", filename: "cv.pdf" },
      appliedAt,
    };
    await Application.create([
      { ...base, companyId: companyA._id, status: "applied" },
      { ...base, companyId: companyA._id, status: "rejected" },
      { ...base, companyId: companyB._id, status: "accepted" },
      {
        ...base,
        companyId: companyB._id,
        appliedAt: new Date(start.getTime() - 1),
        status: "accepted",
        placement: { confirmed: true, confirmedAt: appliedAt },
      },
    ]);

    const result = await getAdminTopCompanies("30d", 5);
    expect(result).toEqual([
      {
        companyId: companyA._id,
        name: "Alpha Labs",
        logo: null,
        openListings: 1,
        applications: 2,
        placements: 0,
      },
      {
        companyId: companyB._id,
        name: "Beta Works",
        logo: "https://beta.example.test/logo.png",
        openListings: 1,
        applications: 1,
        placements: 1,
      },
    ]);
    await expect(getAdminTopCompanies("30d", 1)).resolves.toHaveLength(1);
  });
});

describe("admin expiring listing metrics", () => {
  it("filters to published future deadlines through the requested Lagos day and counts every application", async () => {
    const company = await Company.create({
      name: "Deadline Company",
      website: "https://deadline.example.test",
    });
    const now = Date.now();
    const [soon, sameDayLater, past, tooLate, closed] = await Listing.create([
      {
        ...listingInput("published"),
        title: "Soon",
        createdAt: new Date(now),
        companyId: company._id,
        locations: ["Lagos"],
        applicationDeadline: new Date(now + 60 * 60 * 1000),
      },
      {
        ...listingInput("published"),
        title: "Same day later",
        createdAt: new Date(now),
        companyId: company._id,
        locations: ["Lagos"],
        applicationDeadline: new Date(now + 2 * 60 * 60 * 1000),
      },
      {
        ...listingInput("published"),
        title: "Past",
        createdAt: new Date(now),
        companyId: company._id,
        locations: ["Lagos"],
        applicationDeadline: new Date(now - 1000),
      },
      {
        ...listingInput("published"),
        title: "Too late",
        createdAt: new Date(now),
        companyId: company._id,
        locations: ["Lagos"],
        applicationDeadline: new Date(now + 9 * 24 * 60 * 60 * 1000),
      },
      {
        ...listingInput("closed"),
        title: "Closed",
        createdAt: new Date(now),
        companyId: company._id,
        locations: ["Lagos"],
        applicationDeadline: new Date(now + 60 * 60 * 1000),
      },
    ]);
    const applicationBase = {
      studentId: new Types.ObjectId(),
      companyId: company._id,
      cvSnapshot: { url: "https://example.test/cv.pdf", filename: "cv.pdf" },
      appliedAt: new Date(now),
    };
    await Application.create([
      { ...applicationBase, listingId: soon._id, status: "applied" },
      { ...applicationBase, listingId: soon._id, status: "withdrawn" },
      { ...applicationBase, listingId: sameDayLater._id, status: "accepted" },
      { ...applicationBase, listingId: closed._id, status: "applied" },
    ]);

    const result = await getAdminExpiringListings(7);
    expect(result.map((item) => item.title)).toContain("Soon");
    expect(result.map((item) => item.title)).toContain("Same day later");
    expect(result.map((item) => item.title)).not.toContain("Past");
    expect(result.map((item) => item.title)).not.toContain("Too late");
    expect(result.map((item) => item.title)).not.toContain("Closed");
    expect(result.find((item) => item.listingId.equals(soon._id))).toMatchObject({
      companyName: "Deadline Company",
      applications: 2,
    });
    expect(result).toEqual(
      [...result].sort(
        (left, right) =>
          left.deadline.localeCompare(right.deadline) ||
          left.title.localeCompare(right.title),
      ),
    );
  });
});
