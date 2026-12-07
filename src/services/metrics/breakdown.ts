import { Application } from "../../models";
import { getMetricsRangeDates, MetricsRange } from "../../validation";
import { metricsCache } from "../metricsCache";
import { ADMIN_METRICS_TTL_MS } from "./cache";

type BreakdownBy = "location" | "category" | "institution";

export async function getAdminBreakdown(by: BreakdownBy, range: MetricsRange) {
  const key = `admin:metrics:breakdown:${by}:${range}`;
  return metricsCache.getOrSet(key, ADMIN_METRICS_TTL_MS, async () => {
    const { start, end } = getMetricsRangeDates(range);
    const institutionKey = {
      $cond: [
        { $eq: [{ $arrayElemAt: ["$profile.institutionStatus", 0] }, "pending_review"] },
        "pending_review",
        { $ifNull: [{ $toString: { $arrayElemAt: ["$profile.institutionId", 0] } }, "other"] },
      ],
    };
    const institutionLabel = {
      $cond: [
        { $eq: [{ $arrayElemAt: ["$profile.institutionStatus", 0] }, "pending_review"] },
        "Pending review",
        { $ifNull: [{ $arrayElemAt: ["$institution.name", 0] }, "Other"] },
      ],
    };
    const keyExpression = by === "location"
      ? { $ifNull: ["$listing.locations", "Other"] }
      : by === "category"
        ? { $ifNull: ["$listing.category", "other"] }
        : institutionKey;
    const labelExpression = by === "location"
      ? keyExpression
      : by === "category"
        ? { $ifNull: [{ $arrayElemAt: ["$category.label", 0] }, "Other"] }
        : institutionLabel;
    const lookup = by === "institution"
      ? [
          { $lookup: { from: "studentprofiles", localField: "studentId", foreignField: "userId", as: "profile" } },
          { $lookup: { from: "institutions", localField: "profile.institutionId", foreignField: "_id", as: "institution" } },
        ]
      : by === "category"
        ? [{ $lookup: { from: "categories", localField: "listing.category", foreignField: "key", as: "category" } }]
        : [];
    const listingLookup = by === "institution"
      ? []
      : [
          { $lookup: { from: "listings", localField: "listingId", foreignField: "_id", as: "listing" } },
          { $unwind: { path: "$listing", preserveNullAndEmptyArrays: true } },
        ];
    const locationUnwind = by === "location"
      ? [{ $unwind: { path: "$listing.locations", preserveNullAndEmptyArrays: true } }]
      : [];
    const projectAndGroup = (countField: "applications" | "placements") => [
      { $project: { key: keyExpression, label: labelExpression } },
      { $group: { _id: "$key", label: { $first: "$label" }, [countField]: { $sum: 1 } } },
    ];
    const [applicationRows, placementRows] = await Promise.all([
      Application.aggregate([
        { $match: { appliedAt: { $gte: start, $lt: end } } },
        ...listingLookup,
        ...lookup,
        ...locationUnwind,
        ...projectAndGroup("applications"),
      ]),
      Application.aggregate([
        { $match: { status: "accepted", "placement.confirmed": true, "placement.confirmedAt": { $gte: start, $lt: end } } },
        ...listingLookup,
        ...lookup,
        ...locationUnwind,
        ...projectAndGroup("placements"),
      ]),
    ]);
    const placements = new Map(placementRows.map((row) => [row._id || "other", row.placements]));
    const ordered = applicationRows
      .map((row) => ({
        key: row._id || "other",
        label: row.label || (row._id === "pending_review" ? "Pending review" : "Other"),
        applications: row.applications,
        placements: placements.get(row._id || "other") ?? 0,
      }))
      .sort((left, right) => right.applications - left.applications || left.key.localeCompare(right.key));
    const top = ordered.slice(0, 8);
    const remainder = ordered.slice(8);
    if (remainder.length > 0) {
      const other = top.find((row) => row.key === "other");
      const applications = remainder.reduce((sum, row) => sum + row.applications, 0);
      const placementsCount = remainder.reduce((sum, row) => sum + row.placements, 0);
      if (other) {
        other.applications += applications;
        other.placements += placementsCount;
      } else {
        top.push({ key: "other", label: "Other", applications, placements: placementsCount });
      }
    }
    return top.sort((left, right) => right.applications - left.applications || left.key.localeCompare(right.key));
  });
}
