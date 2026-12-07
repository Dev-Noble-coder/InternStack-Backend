import { Types } from "mongoose";
import { Application, Listing, StudentProfile } from "../../models";
import { buildProfileChecklist, calculateCompletion } from "../profile";
import { matchingListingsFilter } from "./listingMatching";

const LAGOS_TIME_ZONE = "Africa/Lagos";
const LAGOS_OFFSET_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

type WeekCount = { week: string; count: number };

export function calculateStudentMetricsCompletion(profile: any) {
  return calculateCompletion(profile).completionPercentage;
}

function dateKey(date: Date) {
  return new Date(date.getTime() + LAGOS_OFFSET_MS).toISOString().slice(0, 10);
}

function lagosMidnightUtc(date: Date) {
  const lagosDate = new Date(date.getTime() + LAGOS_OFFSET_MS);
  return (
    Date.UTC(
      lagosDate.getUTCFullYear(),
      lagosDate.getUTCMonth(),
      lagosDate.getUTCDate(),
    ) - LAGOS_OFFSET_MS
  );
}

export function getLastEightLagosWeeks(now = new Date()) {
  const lagosNow = new Date(now.getTime() + LAGOS_OFFSET_MS);
  const daysSinceMonday = (lagosNow.getUTCDay() + 6) % 7;
  const thisMonday =
    Date.UTC(
      lagosNow.getUTCFullYear(),
      lagosNow.getUTCMonth(),
      lagosNow.getUTCDate() - daysSinceMonday,
    ) - LAGOS_OFFSET_MS;
  const end = new Date(thisMonday + WEEK_MS);
  const start = new Date(end.getTime() - 8 * WEEK_MS);
  const weeks = Array.from({ length: 8 }, (_, index) => {
    const monday = new Date(start.getTime() + index * WEEK_MS);
    return {
      start: monday,
      end: new Date(monday.getTime() + WEEK_MS),
      week: dateKey(monday),
    };
  });
  return { start, end, weeks };
}

function median(values: number[]) {
  if (values.length === 0) return null;
  values.sort((left, right) => left - right);
  const middle = Math.floor(values.length / 2);
  const value =
    values.length % 2 === 0
      ? (values[middle - 1] + values[middle]) / 2
      : values[middle];
  return Number(value.toFixed(1));
}

export async function getStudentMetrics(studentId: string) {
  const studentObjectId = new Types.ObjectId(studentId);
  const [{ start, end, weeks }, profile, totalApplications, respondedApplications] =
    await Promise.all([
      Promise.resolve(getLastEightLagosWeeks()),
      StudentProfile.findOne({ userId: studentObjectId }).lean(),
      Application.countDocuments({
        studentId: studentObjectId,
        status: { $ne: "withdrawn" },
      }),
      Application.countDocuments({
        studentId: studentObjectId,
        status: { $in: ["reviewed", "accepted", "rejected"] },
      }),
    ]);

  const [applicationWeeks, responseWeeks, responseSamples] = await Promise.all([
    Application.aggregate([
      {
        $match: {
          studentId: studentObjectId,
          appliedAt: { $gte: start, $lt: end },
        },
      },
      {
        $group: {
          _id: {
            $dateTrunc: {
              date: "$appliedAt",
              unit: "week",
              startOfWeek: "monday",
              timezone: LAGOS_TIME_ZONE,
            },
          },
          count: { $sum: 1 },
        },
      },
      {
        $project: {
          _id: 0,
          week: {
            $dateToString: {
              format: "%Y-%m-%d",
              date: "$_id",
              timezone: LAGOS_TIME_ZONE,
            },
          },
          count: 1,
        },
      },
    ]),
    Application.aggregate([
      {
        $match: {
          studentId: studentObjectId,
          status: { $ne: "withdrawn" },
        },
      },
      {
        $project: {
          firstResponseAt: { $ifNull: ["$reviewedAt", "$decidedAt"] },
        },
      },
      { $match: { firstResponseAt: { $gte: start, $lt: end } } },
      {
        $group: {
          _id: {
            $dateTrunc: {
              date: "$firstResponseAt",
              unit: "week",
              startOfWeek: "monday",
              timezone: LAGOS_TIME_ZONE,
            },
          },
          count: { $sum: 1 },
        },
      },
      {
        $project: {
          _id: 0,
          week: {
            $dateToString: {
              format: "%Y-%m-%d",
              date: "$_id",
              timezone: LAGOS_TIME_ZONE,
            },
          },
          count: 1,
        },
      },
    ]),
    Application.find({
      studentId: studentObjectId,
      status: { $ne: "withdrawn" },
      $or: [
        { reviewedAt: { $exists: true, $ne: null } },
        { decidedAt: { $exists: true, $ne: null } },
      ],
    })
      .select("appliedAt +reviewedAt +decidedAt")
      .lean(),
  ]);

  const applicationCounts = new Map(
    (applicationWeeks as WeekCount[]).map((item) => [item.week, item.count]),
  );
  const responseCounts = new Map(
    (responseWeeks as WeekCount[]).map((item) => [item.week, item.count]),
  );
  const activity = weeks.map(({ week }) => ({
    week,
    applications: applicationCounts.get(week) ?? 0,
    responses: responseCounts.get(week) ?? 0,
  }));

  const responseDays = responseSamples.map((application: any) => {
    const firstResponseAt = application.reviewedAt ?? application.decidedAt;
    return (firstResponseAt.getTime() - application.appliedAt.getTime()) / DAY_MS;
  });
  const profileChecklist = buildProfileChecklist(profile ?? {});
  const completionPercentage = calculateStudentMetricsCompletion(profile ?? {});
  const hasPreferences = Boolean(
    profile?.preferredLocations?.length || profile?.internshipType,
  );
  const matchingFilter = matchingListingsFilter(profile);
  const matchingListings = hasPreferences
    ? await Listing.countDocuments(matchingFilter)
    : null;

  let deadlinesThisWeek = 0;
  if (hasPreferences) {
    const now = new Date();
    const deadlineEnd = new Date(lagosMidnightUtc(now) + 8 * DAY_MS);
    const [upcomingListings, appliedListingIds] = await Promise.all([
      Listing.find({
        ...matchingFilter,
        applicationDeadline: { $gte: now, $lt: deadlineEnd },
      })
        .select("_id")
        .lean(),
      Application.distinct("listingId", {
        studentId: studentObjectId,
        status: { $ne: "withdrawn" },
      }),
    ]);
    const listingIds = upcomingListings.map((listing) => listing._id);
    if (listingIds.length > 0) {
      const applied = new Set(appliedListingIds.map((id) => id.toString()));
      deadlinesThisWeek = listingIds.filter((id) => !applied.has(id.toString())).length;
    }
  }

  return {
    activity,
    responseRate:
      totalApplications === 0
        ? null
        : Number((respondedApplications / totalApplications).toFixed(2)),
    medianResponseDays: median(responseDays),
    matchingListings,
    deadlinesThisWeek,
    completionPercentage,
    profileChecklist,
  };
}
