import { Listing } from "../../models";

export function matchingListingsFilter(profile: any) {
  const filter: any = { status: "published" };
  if (profile?.preferredLocations?.length || profile?.internshipType) {
    filter.$or = [
      { locations: { $in: profile.preferredLocations ?? [] } },
      { internshipType: profile.internshipType },
    ];
  }
  return filter;
}

export async function findSuggestedListings(profile: any, limit = 5) {
  let suggested = await Listing.find(matchingListingsFilter(profile))
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate("companyId", "name logo website")
    .lean();
  if (suggested.length < limit) {
    suggested = await Listing.find({ status: "published" })
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate("companyId", "name logo website")
      .lean();
  }
  return suggested;
}
