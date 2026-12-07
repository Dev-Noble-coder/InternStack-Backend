import {
  Application,
  Company,
  Listing,
  ListingSubmission,
  User,
} from "../../models";
import {
  getMetricsRangeDates,
  MetricsRange,
} from "../../validation";
import { metricsCache } from "../metricsCache";
import { config } from "../../config";
import {
  ADMIN_METRICS_TTL_MS,
} from "./cache";

const APPLICATION_BUCKETS = [
  "applied",
  "reviewed",
  "accepted",
  "rejected",
  "withdrawn",
  "placement confirmed",
] as const;
const SUBMISSION_STATUSES = [
  "pending",
  "processing",
  "failed",
  "reviewed",
  "approved",
  "rejected",
] as const;
const LAGOS_TIME_ZONE = "Africa/Lagos";
const LAGOS_OFFSET_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const zeroFilled = (keys: readonly string[]) =>
  Object.fromEntries(keys.map((key) => [key, 0])) as Record<string, number>;

export async function getAdminPipeline(range: MetricsRange) {
  const key = `admin:metrics:pipeline:${range}`;
  return metricsCache.getOrSet(key, ADMIN_METRICS_TTL_MS, async () => {
    const { start, end } = getMetricsRangeDates(range);
    const [applicationRows, submissionRows, listingRows, anomalyRows] = await Promise.all([
      Application.aggregate([
        { $match: { appliedAt: { $gte: start, $lt: end } } },
        {
          $group: {
            _id: {
              $cond: [
                {
                  $and: [
                    { $eq: ["$status", "accepted"] },
                    { $eq: ["$placement.confirmed", true] },
                  ],
                },
                "placement confirmed",
                "$status",
              ],
            },
            count: { $sum: 1 },
            anomalies: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$placement.confirmed", true] },
                      { $ne: ["$status", "accepted"] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ]),
      ListingSubmission.aggregate([
        { $match: { createdAt: { $gte: start, $lt: end } } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      Listing.aggregate([
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      Application.find({
        appliedAt: { $gte: start, $lt: end },
        "placement.confirmed": true,
        status: { $ne: "accepted" },
      })
        .sort({ appliedAt: -1, _id: -1 })
        .limit(50)
        .select("_id")
        .lean(),
    ]);

    const applications = zeroFilled(APPLICATION_BUCKETS);
    let anomalies = 0;
    for (const row of applicationRows) {
      if (Object.hasOwn(applications, row._id)) applications[row._id] = row.count;
      anomalies += row.anomalies;
    }
    const submissions = zeroFilled(SUBMISSION_STATUSES);
    for (const row of submissionRows) {
      if (Object.hasOwn(submissions, row._id)) submissions[row._id] = row.count;
    }
    const listings = zeroFilled(["published", "closed", "expired"]);
    for (const row of listingRows) {
      if (Object.hasOwn(listings, row._id)) listings[row._id] = row.count;
    }

    const confirmed = applications["placement confirmed"];
    const placementDenominator = applications.accepted + confirmed;
    return {
      applications,
      submissions,
      listings,
      placementAnomalies: anomalies,
      placementAnomalyIds: anomalyRows.map((row) => String(row._id)),
      placementRate:
        placementDenominator === 0
          ? null
          : Number((confirmed / placementDenominator).toFixed(3)),
    };
  });
}

type DailyCount = { _id: string; count: number };

async function dailyCounts(
  model: typeof User | typeof Application,
  filter: Record<string, unknown>,
  field: string,
): Promise<DailyCount[]> {
  return model.aggregate([
    { $match: filter },
    {
      $group: {
        _id: {
          $dateToString: {
            format: "%Y-%m-%d",
            date: `$${field}`,
            timezone: LAGOS_TIME_ZONE,
          },
        },
        count: { $sum: 1 },
      },
    },
  ]);
}

const deltaPercent = (value: number, previous: number) =>
  previous === 0 ? null : Number((((value - previous) / previous) * 100).toFixed(1));

function dateKey(date: Date) {
  return new Date(date.getTime() + LAGOS_OFFSET_MS).toISOString().slice(0, 10);
}

export async function getAdminOverview(range: MetricsRange) {
  const key = `admin:metrics:overview:${range}`;
  return metricsCache.getOrSet(key, ADMIN_METRICS_TTL_MS, async () => {
    const { start, end, previousStart, previousEnd } =
      getMetricsRangeDates(range);
    const currentDates = { $gte: start, $lt: end };
    const previousDates = { $gte: previousStart, $lt: previousEnd };
    const [
      signups,
      previousSignups,
      applications,
      previousApplications,
      placements,
      previousPlacements,
      newListings,
      previousNewListings,
      signupDays,
      applicationDays,
      placementDays,
    ] = await Promise.all([
      User.countDocuments({ role: "student", createdAt: currentDates }),
      User.countDocuments({ role: "student", createdAt: previousDates }),
      Application.countDocuments({ appliedAt: currentDates }),
      Application.countDocuments({ appliedAt: previousDates }),
      Application.countDocuments({
        "placement.confirmed": true,
        status: "accepted",
        "placement.confirmedAt": currentDates,
      }),
      Application.countDocuments({
        "placement.confirmed": true,
        status: "accepted",
        "placement.confirmedAt": previousDates,
      }),
      Listing.countDocuments({ createdAt: currentDates }),
      Listing.countDocuments({ createdAt: previousDates }),
      dailyCounts(User, { role: "student", createdAt: currentDates }, "createdAt"),
      dailyCounts(Application, { appliedAt: currentDates }, "appliedAt"),
      Application.aggregate([
        {
          $match: {
            "placement.confirmed": true,
            status: "accepted",
            "placement.confirmedAt": currentDates,
          },
        },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: "$placement.confirmedAt",
                timezone: LAGOS_TIME_ZONE,
              },
            },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const signupCounts = new Map(signupDays.map((row) => [row._id, row.count]));
    const applicationCounts = new Map(
      applicationDays.map((row) => [row._id, row.count]),
    );
    const placementCounts = new Map(
      placementDays.map((row: DailyCount) => [row._id, row.count]),
    );
    const series = [];
    for (let day = start.getTime(); day < end.getTime(); day += DAY_MS) {
      const date = dateKey(new Date(day));
      series.push({
        date,
        signups: signupCounts.get(date) ?? 0,
        applications: applicationCounts.get(date) ?? 0,
        placements: placementCounts.get(date) ?? 0,
      });
    }

    return {
      range,
      totals: {
        signups: { value: signups, delta: deltaPercent(signups, previousSignups) },
        applications: {
          value: applications,
          delta: deltaPercent(applications, previousApplications),
        },
        placements: {
          value: placements,
          delta: deltaPercent(placements, previousPlacements),
        },
        newListings: {
          value: newListings,
          delta: deltaPercent(newListings, previousNewListings),
        },
      },
      series,
    };
  });
}

export async function getAdminReviewSpeed(range: MetricsRange) {
  const key = `admin:metrics:review-speed:${range}`;
  return metricsCache.getOrSet(key, ADMIN_METRICS_TTL_MS, async () => {
    const { start, end } = getMetricsRangeDates(range);
    const now = new Date();
    const slaStart = new Date(now.getTime() - config.REVIEW_SLA_HOURS * 60 * 60 * 1000);
    const [applications, submissions, awaitingReviewOver48h, missingResponseCount] =
      await Promise.all([
        Application.find({
          appliedAt: { $gte: start, $lt: end },
          status: { $ne: "withdrawn" },
        })
          .select("appliedAt +reviewedAt +decidedAt")
          .lean(),
        ListingSubmission.find({
          status: "approved",
          createdAt: { $gte: start, $lt: end },
        })
          .select("createdAt reviewedAt")
          .lean(),
        Application.countDocuments({
          status: "applied",
          appliedAt: { $lt: slaStart },
        }),
        Application.countDocuments({
          appliedAt: { $gte: start, $lt: end },
          status: { $in: ["reviewed", "accepted", "rejected"] },
          reviewedAt: null,
          decidedAt: null,
        }),
      ]);

    const applicationToReviewHours: number[] = [];
    const reviewToDecisionHours: number[] = [];
    for (const application of applications as Array<{
      appliedAt: Date;
      reviewedAt?: Date;
      decidedAt?: Date;
    }>) {
      const firstResponseAt = application.reviewedAt ?? application.decidedAt;
      if (firstResponseAt) {
        applicationToReviewHours.push(
          (firstResponseAt.getTime() - application.appliedAt.getTime()) /
            (60 * 60 * 1000),
        );
      }
      if (application.reviewedAt && application.decidedAt) {
        reviewToDecisionHours.push(
          (application.decidedAt.getTime() - application.reviewedAt.getTime()) /
            (60 * 60 * 1000),
        );
      }
    }

    const submissionToApprovalHours = (
      submissions as Array<{ createdAt: Date; reviewedAt?: Date }>
    )
      .filter((submission) => submission.reviewedAt)
      .map(
        (submission) =>
          (submission.reviewedAt!.getTime() - submission.createdAt.getTime()) /
          (60 * 60 * 1000),
      );

    return {
      applicationToReviewHours: percentileSummary(applicationToReviewHours),
      reviewToDecisionHours: percentileSummary(reviewToDecisionHours),
      submissionToApprovalHours: percentileSummary(submissionToApprovalHours),
      awaitingReviewOver48h,
      slaHours: config.REVIEW_SLA_HOURS,
      missingResponseCount,
    };
  });
}

export async function getAdminTopCompanies(range: MetricsRange, limit: number) {
  const key = `admin:metrics:top-companies:${range}:${limit}`;
  return metricsCache.getOrSet(key, ADMIN_METRICS_TTL_MS, async () => {
    const { start, end } = getMetricsRangeDates(range);
    const [groupedApplications, groupedPlacements] = await Promise.all([
      Application.aggregate([
        { $match: { appliedAt: { $gte: start, $lt: end } } },
        { $group: { _id: "$companyId", applications: { $sum: 1 } } },
      ]),
      Application.aggregate([
        {
          $match: {
            "placement.confirmed": true,
            status: "accepted",
            "placement.confirmedAt": { $gte: start, $lt: end },
          },
        },
        { $group: { _id: "$companyId", placements: { $sum: 1 } } },
      ]),
    ]);
    if (groupedApplications.length === 0) return [];

    const companyIds = groupedApplications.map((row) => row._id);
    const placementsByCompany = new Map(
      groupedPlacements.map((row) => [row._id.toString(), row.placements]),
    );
    const [companies, openListingCounts] = await Promise.all([
      Company.find({ _id: { $in: companyIds } })
        .select("name logo")
        .lean(),
      Listing.aggregate([
        { $match: { companyId: { $in: companyIds }, status: "published" } },
        { $group: { _id: "$companyId", openListings: { $sum: 1 } } },
      ]),
    ]);
    const companiesById = new Map(
      companies.map((company) => [company._id.toString(), company]),
    );
    const openListingsByCompany = new Map(
      openListingCounts.map((row) => [row._id.toString(), row.openListings]),
    );
    return groupedApplications
      .map((row) => {
        const company = companiesById.get(row._id.toString());
        if (!company) return null;
        return {
          companyId: row._id,
          name: company.name,
          logo: company.logo ?? null,
          openListings: openListingsByCompany.get(row._id.toString()) ?? 0,
          applications: row.applications,
          placements: placementsByCompany.get(row._id.toString()) ?? 0,
        };
      })
      .filter((company): company is NonNullable<typeof company> => company !== null)
      .sort(
        (left, right) =>
          right.applications - left.applications ||
          left.name.localeCompare(right.name),
      )
      .slice(0, limit);
  });
}

export async function getAdminExpiringListings(days: number) {
  const key = `admin:metrics:expiring-listings:${days}`;
  return metricsCache.getOrSet(key, ADMIN_METRICS_TTL_MS, async () => {
    const now = new Date();
    const end = new Date(lagosMidnightUtc(now) + (days + 1) * DAY_MS);
    const listings = await Listing.aggregate([
      { $match: { status: "published", applicationDeadline: { $gte: now, $lt: end } } },
      {
        $lookup: {
          from: "companies",
          localField: "companyId",
          foreignField: "_id",
          as: "company",
        },
      },
      { $unwind: { path: "$company", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "applications",
          localField: "_id",
          foreignField: "listingId",
          as: "applications",
        },
      },
      {
        $project: {
          listingId: "$_id",
          title: 1,
          companyName: { $ifNull: ["$company.name", null] },
          deadline: "$applicationDeadline",
          applications: { $size: "$applications" },
        },
      },
    ]);
    return listings
      .map((listing) => ({
        listingId: listing.listingId,
        title: listing.title,
        companyName: listing.companyName ?? null,
        deadline: dateKey(listing.deadline),
        applications: listing.applications,
      }))
      .sort(
        (left, right) =>
          left.deadline.localeCompare(right.deadline) ||
          left.title.localeCompare(right.title),
      );
  });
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

function percentileSummary(values: number[]) {
  if (values.length === 0) return { median: null, p90: null };
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  const medianValue =
    sorted.length % 2 === 0
      ? (sorted[middle - 1] + sorted[middle]) / 2
      : sorted[middle];
  // Nearest-rank percentile: select rank ceil(p * n), with ranks starting at 1.
  const p90Value = sorted[Math.max(0, Math.ceil(0.9 * sorted.length) - 1)];
  return {
    median: Number(medianValue.toFixed(1)),
    p90: Number(p90Value.toFixed(1)),
  };
}
