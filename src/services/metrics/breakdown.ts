import { Application } from "../../models";
import { getMetricsRangeDates, MetricsRange } from "../../validation";
import { metricsCache } from "../metricsCache";
import { ADMIN_METRICS_TTL_MS } from "./cache";

type BreakdownBy = "location" | "category" | "institution";

export async function getAdminBreakdown(by: BreakdownBy, range: MetricsRange) {
  const key = `admin:metrics:breakdown:${by}:${range}`;
  return metricsCache.getOrSet(key, ADMIN_METRICS_TTL_MS, async () => {
    const { start, end } = getMetricsRangeDates(range);
    const keyExpression = by === "location"
      ? { $ifNull: ["$listing.locations", "Other"] }
      : by === "category"
        ? { $ifNull: ["$listing.category", "Other"] }
        : { $ifNull: [{ $arrayElemAt: ["$institution.name", 0] }, "Other"] };
    const lookup = by === "institution"
      ? [
          { $lookup: { from: "studentprofiles", localField: "studentId", foreignField: "userId", as: "profile" } },
          { $lookup: { from: "institutions", localField: "profile.institutionId", foreignField: "_id", as: "institution" } },
        ]
      : [];
    const listingLookup = by === "institution"
      ? []
      : [
          { $lookup: { from: "listings", localField: "listingId", foreignField: "_id", as: "listing" } },
          { $unwind: { path: "$listing", preserveNullAndEmptyArrays: true } },
        ];
    const locationUnwind = by === "location" ? [{ $unwind: { path: "$listing.locations", preserveNullAndEmptyArrays: true } }] : [];
    const [applicationRows, placementRows] = await Promise.all([
      Application.aggregate([
        { $match: { appliedAt: { $gte: start, $lt: end } } },
        ...listingLookup,
        ...lookup,
        ...locationUnwind,
        { $project: { key: keyExpression } },
        { $group: { _id: "$key", applications: { $sum: 1 } } },
      ]),
      Application.aggregate([
        { $match: { status: "accepted", "placement.confirmed": true, "placement.confirmedAt": { $gte: start, $lt: end } } },
        ...listingLookup,
        ...lookup,
        ...locationUnwind,
        { $project: { key: keyExpression } },
        { $group: { _id: "$key", placements: { $sum: 1 } } },
      ]),
    ]);
    const placements = new Map(placementRows.map((row) => [row._id || "Other", row.placements]));
    const ordered = applicationRows
      .map((row) => ({ key: row._id || "Other", applications: row.applications, placements: placements.get(row._id || "Other") ?? 0 }))
      .sort((left, right) => right.applications - left.applications || left.key.localeCompare(right.key));
    const top = ordered.slice(0, 8);
    const remainder = ordered.slice(8);
    if (remainder.length > 0) {
      const other = top.find((row) => row.key === "Other");
      if (other) {
        other.applications += remainder.reduce((sum, row) => sum + row.applications, 0);
        other.placements += remainder.reduce((sum, row) => sum + row.placements, 0);
      } else {
        top.push({
          key: "Other",
          applications: remainder.reduce((sum, row) => sum + row.applications, 0),
          placements: remainder.reduce((sum, row) => sum + row.placements, 0),
        });
      }
    }
    return top.sort((left, right) => right.applications - left.applications || left.key.localeCompare(right.key));
  });
}

