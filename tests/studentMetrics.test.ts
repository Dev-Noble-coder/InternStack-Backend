import mongoose, { Types } from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { Application, Listing, StudentProfile } from "../src/models";
import { findSuggestedListings } from "../src/services/metrics/listingMatching";
import {
  getLastEightLagosWeeks,
  getStudentMetrics,
} from "../src/services/metrics/studentMetrics";

jest.setTimeout(120_000);

let mongo: MongoMemoryServer | undefined;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});

beforeEach(async () => {
  if (mongoose.connection.readyState === 1)
    await mongoose.connection.db?.dropDatabase();
});

afterAll(async () => {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

function listingInput(
  title: string,
  createdAt: Date,
  location: string,
  applicationDeadline?: Date,
) {
  return {
    companyId: new Types.ObjectId(),
    title,
    description: `${title} description for student metrics testing.`,
    locations: [location],
    workMode: "onsite" as const,
    internshipType: "SIWES" as const,
    status: "published" as const,
    createdAt,
    ...(applicationDeadline ? { applicationDeadline } : {}),
  };
}

describe("shared suggested listing rule", () => {
  it("keeps the location-or-period match and replaces a short result with newest five", async () => {
    const now = Date.now();
    await Listing.create([
      listingInput("Old Lagos match", new Date(now - 10_000), "Lagos"),
      listingInput("New remote period match", new Date(now - 9_000), "Abuja"),
      listingInput("Newest unmatched one", new Date(now - 8_000), "Kano"),
      listingInput("Newest unmatched two", new Date(now - 7_000), "Kano"),
      listingInput("Newest unmatched three", new Date(now - 6_000), "Kano"),
      listingInput("Newest unmatched four", new Date(now - 5_000), "Kano"),
      listingInput("Newest unmatched five", new Date(now - 4_000), "Kano"),
    ]);

    const result = await findSuggestedListings({
      preferredLocations: ["Lagos"],
      internshipType: "SIWES",
    });

    expect(result).toHaveLength(5);
    expect(result.map((listing: any) => listing.title)).toEqual([
      "Newest unmatched five",
      "Newest unmatched four",
      "Newest unmatched three",
      "Newest unmatched two",
      "Newest unmatched one",
    ]);
  });
});

describe("student metrics", () => {
  it("returns eight Monday-based Lagos buckets and student-scoped activity and response metrics", async () => {
    const studentId = new Types.ObjectId();
    const now = new Date();
    const profile = await StudentProfile.create({
      userId: studentId,
      institution: "University",
      preferredLocations: ["Lagos"],
      skills: ["one", "two", "three", "four", "five"],
    });
    const { weeks } = getLastEightLagosWeeks(now);
    const appliedAt = new Date(weeks[3].start.getTime() + 12 * 60 * 60 * 1000);
    const reviewedAt = new Date(appliedAt.getTime() + 2 * 24 * 60 * 60 * 1000);
    const decisionAppliedAt = new Date(weeks[4].start.getTime() + 12 * 60 * 60 * 1000);
    const decidedAt = new Date(decisionAppliedAt.getTime() + 4 * 24 * 60 * 60 * 1000);
    const applicationBase = {
      studentId,
      listingId: new Types.ObjectId(),
      companyId: new Types.ObjectId(),
      cvSnapshot: { url: "https://example.test/cv.pdf", filename: "cv.pdf" },
    };
    await Application.create([
      { ...applicationBase, status: "reviewed", appliedAt, reviewedAt },
      { ...applicationBase, status: "accepted", appliedAt: decisionAppliedAt, decidedAt },
      {
        ...applicationBase,
        status: "applied",
        appliedAt: new Date(weeks[5].start.getTime() + 12 * 60 * 60 * 1000),
      },
      {
        ...applicationBase,
        status: "withdrawn",
        appliedAt: new Date(weeks[5].start.getTime() + 12 * 60 * 60 * 1000),
        reviewedAt,
      },
    ]);
    const today = new Date();
    const deadline = new Date(today.getTime() + 24 * 60 * 60 * 1000);
    const [unappliedDeadline, appliedDeadline] = await Listing.create([
      listingInput("Unapplied deadline", new Date(), "Lagos", deadline),
      listingInput("Applied deadline", new Date(), "Lagos", deadline),
    ]);
    await Application.create({
      ...applicationBase,
      listingId: appliedDeadline._id,
      status: "rejected",
      appliedAt,
    });

    const result = await getStudentMetrics(studentId.toString());
    const reviewWeek = result.activity.find(
      (item) => item.week === weeks[3].week,
    );

    expect(result.activity).toHaveLength(8);
    expect(result.activity.map((item) => item.week)).toEqual(
      result.activity.map((item) => item.week).slice().sort(),
    );
    expect(reviewWeek?.applications).toBe(1);
    expect(reviewWeek?.responses).toBe(1);
    expect(result.responseRate).toBe(0.75);
    expect(result.medianResponseDays).toBe(3);
    expect(result.matchingListings).toBe(2);
    expect(result.deadlinesThisWeek).toBe(1);
    expect(result.profileChecklist).toHaveLength(15);
    expect(unappliedDeadline).toBeDefined();
    expect(profile).toBeDefined();
  });

  it("returns null matching listing count without preferences", async () => {
    const studentId = new Types.ObjectId();
    await StudentProfile.create({ userId: studentId });
    const result = await getStudentMetrics(studentId.toString());
    expect(result.matchingListings).toBeNull();
    expect(result.deadlinesThisWeek).toBe(0);
    expect(result.responseRate).toBeNull();
    expect(result.medianResponseDays).toBeNull();
  });
});
