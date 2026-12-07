import mongoose, { Types } from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { applicationAction, unconfirmPlacement } from "../src/controllers/adminController";
import { AuthRequest } from "../src/middleware/auth";
import { Application, AuditLog, Notification, User } from "../src/models";
import { backfillApplicationTimestamps } from "../scripts/backfill-application-timestamps";
import { buildProfileChecklist, calculateCompletion } from "../src/services/profile";
import { calculateStudentMetricsCompletion } from "../src/services/metrics/studentMetrics";

jest.mock("../src/services/notifications", () => {
  const actual = jest.requireActual("../src/services/notifications");
  return {
    ...actual,
    sendNotificationEmail: jest.fn().mockResolvedValue(undefined),
  };
});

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

async function createApplication(status = "applied", fields = {}) {
  return Application.create({
    studentId: new Types.ObjectId(),
    listingId: new Types.ObjectId(),
    companyId: new Types.ObjectId(),
    status,
    cvSnapshot: { url: "https://example.test/cv.pdf", filename: "cv.pdf" },
    ...fields,
  });
}

async function addAudit(
  targetId: Types.ObjectId,
  performedBy: Types.ObjectId,
  action: string,
  timestamp: Date,
) {
  return AuditLog.create({
    action,
    performedBy,
    targetType: "Application",
    targetId,
    timestamp,
  });
}

describe("application status timestamps", () => {
  it.each([
    ["accept", "accepted", "APPLICATION_ACCEPTED"],
    ["reject", "rejected", "APPLICATION_REJECTED"],
  ])("sets decidedAt for direct applied-to-%s without reviewedAt", async (action, status, notice) => {
    const student = await User.create({
      firstName: "Test",
      lastName: "Student",
      email: `${action}@example.test`,
      passwordHash: "unused-test-hash",
    });
    const application = await createApplication();
    const response = { json: jest.fn() } as any;
    const next = jest.fn();

    await applicationAction(
      {
        params: { id: application._id.toString(), action },
        body: {},
        identity: { userId: student._id.toString(), role: "admin" },
      } as unknown as AuthRequest,
      response,
      next,
    );

    expect(next).not.toHaveBeenCalled();
    const updated = await Application.findById(application._id).select(
      "+reviewedAt +decidedAt",
    );
    expect(updated?.status).toBe(status);
    expect(updated?.reviewedAt).toBeUndefined();
    expect(updated?.decidedAt).toBeInstanceOf(Date);
    expect(await AuditLog.findOne({ targetId: application._id, action: `APPLICATION_${status.toUpperCase()}` })).not.toBeNull();
    expect(await Notification.findOne({ userId: student._id, type: notice })).not.toBeNull();
  });

  it("sets reviewedAt once when reviewed and keeps existing audit and notice behavior", async () => {
    const student = await User.create({
      firstName: "Review",
      lastName: "Student",
      email: "review@example.test",
      passwordHash: "unused-test-hash",
    });
    const application = await createApplication();
    const response = { json: jest.fn() } as any;
    const next = jest.fn();

    await applicationAction(
      {
        params: { id: application._id.toString(), action: "review" },
        body: { adminNote: "Seen" },
        identity: { userId: student._id.toString(), role: "admin" },
      } as unknown as AuthRequest,
      response,
      next,
    );

    const updated = await Application.findById(application._id).select(
      "+reviewedAt +decidedAt",
    );
    expect(next).not.toHaveBeenCalled();
    expect(updated?.status).toBe("reviewed");
    expect(updated?.reviewedAt).toBeInstanceOf(Date);
    expect(updated?.decidedAt).toBeUndefined();
    expect(await AuditLog.findOne({ targetId: application._id, action: "APPLICATION_REVIEWED" })).not.toBeNull();
    expect(await Notification.findOne({ userId: student._id, type: "APPLICATION_REVIEWED" })).not.toBeNull();
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({ success: true, data: expect.objectContaining({ status: "reviewed" }) }),
    );
    const responseData = response.json.mock.calls[0][0].data;
    expect(responseData).not.toHaveProperty("reviewedAt");
    expect(responseData).not.toHaveProperty("decidedAt");
  });

  it("blocks rejection while placement is confirmed", async () => {
    const application = await createApplication("accepted", {
      placement: { confirmed: true },
    });
    const response = { json: jest.fn() } as any;
    const next = jest.fn();

    await applicationAction(
      {
        params: { id: application._id.toString(), action: "reject" },
        body: {},
        identity: { userId: new Types.ObjectId().toString(), role: "admin" },
      } as unknown as AuthRequest,
      response,
      next,
    );

    expect(response.json).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 409,
        code: "PLACEMENT_CONFIRMED",
      }),
    );
    expect((await Application.findById(application._id))?.status).toBe("accepted");
  });

  it("unconfirms a placement and clears confirmation fields", async () => {
    const application = await createApplication("accepted", {
      placement: {
        confirmed: true,
        startDate: new Date("2026-10-01T00:00:00.000Z"),
        endDate: new Date("2027-01-01T00:00:00.000Z"),
        confirmedAt: new Date("2026-09-20T00:00:00.000Z"),
        note: "Confirmed",
      },
    });
    const response = { json: jest.fn() } as any;
    const next = jest.fn();

    await unconfirmPlacement(
      {
        params: { id: application._id.toString() },
        body: {},
        identity: { userId: new Types.ObjectId().toString(), role: "admin" },
      } as unknown as AuthRequest,
      response,
      next,
    );

    expect(next).not.toHaveBeenCalled();
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        data: expect.objectContaining({ placement: { confirmed: false } }),
      }),
    );
    const updated = await Application.findById(application._id);
    expect(updated?.placement).toMatchObject({ confirmed: false });
    expect(updated?.placement?.startDate).toBeUndefined();
    expect(updated?.placement?.endDate).toBeUndefined();
    expect(updated?.placement?.confirmedAt).toBeUndefined();
    expect(updated?.placement?.note).toBeUndefined();
    expect(await AuditLog.findOne({ targetId: application._id, action: "PLACEMENT_UNCONFIRMED" })).not.toBeNull();
  });
});

describe("application timestamp backfill", () => {
  it("dry-runs candidates without changing fields or updatedAt", async () => {
    const actor = new Types.ObjectId();
    const reviewedAt = new Date("2026-01-01T00:00:00.000Z");
    const decidedAt = new Date("2026-01-02T00:00:00.000Z");
    const application = await createApplication("accepted");
    const before = (application.get("updatedAt") as Date).getTime();
    await addAudit(application._id, actor, "APPLICATION_REVIEWED", reviewedAt);
    await addAudit(application._id, actor, "APPLICATION_ACCEPTED", decidedAt);
    const logs: string[] = [];

    const summary = await backfillApplicationTimestamps(false, (line) => logs.push(line));
    const unchanged = await Application.findById(application._id).select(
      "+reviewedAt +decidedAt",
    );

    expect(summary.applicationsScanned).toBe(1);
    expect(summary.wouldUpdateReviewedAt).toBe(1);
    expect(summary.wouldUpdateDecidedAt).toBe(1);
    expect(summary.appliedFieldUpdates).toBe(0);
    expect(unchanged?.reviewedAt).toBeUndefined();
    expect(unchanged?.decidedAt).toBeUndefined();
    expect((unchanged?.get("updatedAt") as Date | undefined)?.getTime()).toBe(before);
    expect(logs.some((line) => line.includes("Dry run complete"))).toBe(true);
  });

  it("applies only matching missing audit dates, preserves existing values and updatedAt, and is idempotent", async () => {
    const actor = new Types.ObjectId();
    const reviewedFirst = new Date("2026-02-01T00:00:00.000Z");
    const reviewedLater = new Date("2026-02-02T00:00:00.000Z");
    const acceptedAt = new Date("2026-02-03T00:00:00.000Z");
    const rejectedAt = new Date("2026-02-04T00:00:00.000Z");
    const existingReviewedAt = new Date("2025-12-31T00:00:00.000Z");
    const accepted = await createApplication("accepted", {
      reviewedAt: existingReviewedAt,
    });
    const rejected = await createApplication("rejected");
    const mismatch = await createApplication("accepted");
    const updatedAtBefore = new Map(
      [accepted, rejected, mismatch].map((item) => [
        item._id.toString(),
        (item.get("updatedAt") as Date).getTime(),
      ]),
    );

    await addAudit(accepted._id, actor, "APPLICATION_ACCEPTED", acceptedAt);
    await addAudit(rejected._id, actor, "APPLICATION_REVIEWED", reviewedLater);
    await addAudit(rejected._id, actor, "APPLICATION_REVIEWED", reviewedFirst);
    await addAudit(rejected._id, actor, "APPLICATION_ACCEPTED", acceptedAt);
    await addAudit(rejected._id, actor, "APPLICATION_REJECTED", rejectedAt);
    await addAudit(mismatch._id, actor, "APPLICATION_REJECTED", rejectedAt);

    const summary = await backfillApplicationTimestamps(true, () => undefined);
    const secondRun = await backfillApplicationTimestamps(true, () => undefined);
    const [acceptedAfter, rejectedAfter, mismatchAfter] = await Promise.all(
      [accepted, rejected, mismatch].map((item) =>
        Application.findById(item._id).select("+reviewedAt +decidedAt"),
      ),
    );

    expect(summary.wouldUpdateReviewedAt).toBe(1);
    expect(summary.wouldUpdateDecidedAt).toBe(2);
    expect(summary.skippedDecidedAtStatusMismatch).toBe(1);
    expect(summary.appliedFieldUpdates).toBe(3);
    expect(acceptedAfter?.reviewedAt?.getTime()).toBe(existingReviewedAt.getTime());
    expect(acceptedAfter?.decidedAt?.getTime()).toBe(acceptedAt.getTime());
    expect(rejectedAfter?.reviewedAt?.getTime()).toBe(reviewedFirst.getTime());
    expect(rejectedAfter?.decidedAt?.getTime()).toBe(rejectedAt.getTime());
    expect(mismatchAfter?.decidedAt).toBeUndefined();
    for (const item of [acceptedAfter, rejectedAfter, mismatchAfter]) {
      expect((item?.get("updatedAt") as Date | undefined)?.getTime()).toBe(
        updatedAtBefore.get(item!._id.toString()),
      );
    }
    expect(secondRun.wouldUpdateReviewedAt).toBe(0);
    expect(secondRun.wouldUpdateDecidedAt).toBe(0);
    expect(secondRun.appliedFieldUpdates).toBe(0);
  });
});

describe("profile checklist completion", () => {
  it("derives checklist and percentage from the same ordered rules, with five skills required", () => {
    const profile = {
      cv: { url: "https://example.test/cv.pdf" },
      institution: "University",
      matricNumber: "ABC/1",
      skills: ["one", "two", "three", "four"],
    };
    const checklist = buildProfileChecklist(profile);
    expect(checklist.map(({ key, label }) => [key, label])).toEqual([
      ["cv", "Upload your CV"],
      ["institution", "Add your institution"],
      ["matricNumber", "Add your matric number"],
      ["departmentAndLevel", "Add your department and level"],
      ["skills", "Add at least 5 skills"],
      ["preferredLocations", "Add preferred locations"],
      ["internshipPeriod", "Set your internship period"],
    ]);
    expect(checklist[4].done).toBe(false);
    expect(calculateCompletion(profile)).toEqual({
      completionPercentage: 43,
      isReadyToApply: true,
    });
    expect(calculateStudentMetricsCompletion(profile)).toBe(
      calculateCompletion(profile).completionPercentage,
    );
    expect(buildProfileChecklist({ ...profile, skills: [...profile.skills, "five"] })[4].done).toBe(true);
    expect(buildProfileChecklist({ ...profile, department: "Computer Science" })[3].done).toBe(false);
    expect(buildProfileChecklist({ ...profile, department: "Computer Science", level: "400L" })[3].done).toBe(true);
    expect(buildProfileChecklist({ ...profile, internshipStartPeriod: "2026-01-01" })[6].done).toBe(false);
    expect(buildProfileChecklist({ ...profile, internshipStartPeriod: "2026-01-01", internshipEndPeriod: "2026-03-31" })[6].done).toBe(true);
  });
});

