import { Types } from "mongoose";
import { Institution, InstitutionProposal, StudentProfile } from "../models";
import { AppError } from "../errors";

export type InstitutionStatus = "matched" | "pending_review";

export const normalizeInstitution = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");

export async function findActiveInstitution(value: string) {
  const normalized = normalizeInstitution(value);
  if (!normalized) return null;
  return Institution.findOne({
    active: true,
    $or: [
      { normalizedName: normalized },
      { aliases: normalized },
      { normalizedAliases: normalized },
    ],
  }).lean();
}

export async function resolveInstitutionText(value: string) {
  const normalized = normalizeInstitution(value);
  if (!normalized) return null;
  return findActiveInstitution(value);
}

export function institutionStatusFor(institutionId?: unknown, institutionText?: unknown): InstitutionStatus | undefined {
  if (institutionId) return "matched";
  if (typeof institutionText === "string" && normalizeInstitution(institutionText)) return "pending_review";
  return undefined;
}

export async function saveInstitutionProposal(submittedBy: string, submittedText: string) {
  const normalizedText = normalizeInstitution(submittedText);
  if (!normalizedText) throw new AppError(400, "Institution text is required.", "VALIDATION_ERROR");
  const existing = await findActiveInstitution(submittedText);
  if (existing) return { institution: existing, proposal: null };
  const proposal = await InstitutionProposal.findOneAndUpdate(
    { normalizedText, submittedBy: new Types.ObjectId(submittedBy), status: "pending" },
    { $setOnInsert: { submittedText: submittedText.trim(), normalizedText, submittedBy: new Types.ObjectId(submittedBy), status: "pending" } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  return { institution: null, proposal };
}

export async function assertActiveInstitution(institutionId: string) {
  if (!Types.ObjectId.isValid(institutionId)) {
    throw new AppError(400, "Invalid institution ID.", "VALIDATION_ERROR");
  }
  const institution = await Institution.findOne({ _id: institutionId, active: true });
  if (!institution) throw new AppError(400, "Institution is not active or does not exist.", "VALIDATION_ERROR");
  return institution;
}

export async function approveInstitutionProposal(
  proposalId: string,
  reviewerId: string,
  input: { institutionId?: string; name?: string; shortName?: string; aliases?: string[]; type?: "university" | "polytechnic" | "college_of_education" },
) {
  const proposal = await InstitutionProposal.findById(proposalId);
  if (!proposal || proposal.status !== "pending") throw new AppError(404, "Pending institution proposal not found.", "NOT_FOUND");
  let institution;
  if (input.institutionId) {
    institution = await assertActiveInstitution(input.institutionId);
  } else {
    const name = input.name?.trim() || proposal.submittedText;
    const normalizedName = normalizeInstitution(name);
    institution = await Institution.findOne({ normalizedName });
    if (!institution) {
      const rawAliases = [proposal.submittedText, ...(input.aliases ?? [])]
        .map((alias) => alias.trim())
        .filter(Boolean);
      institution = await Institution.create({
        name,
        shortName: input.shortName?.trim(),
        aliases: rawAliases,
        normalizedAliases: [...new Set(rawAliases.map(normalizeInstitution))],
        normalizedName,
        type: input.type ?? "university",
        active: true,
      });
    } else if (!institution.active) {
      institution.active = true;
      await institution.save();
    }
  }
  proposal.set({
    status: "approved",
    institutionId: institution._id,
    reviewedBy: new Types.ObjectId(reviewerId),
    reviewedAt: new Date(),
  });
  await proposal.save();
  await backfillInstitutionProfiles(proposal.normalizedText, institution._id);
  return proposal;
}

export async function mergeInstitutionProposal(
  proposalId: string,
  reviewerId: string,
  institutionId: string,
  saveAsAlias = false,
) {
  const proposal = await InstitutionProposal.findById(proposalId);
  if (!proposal || proposal.status !== "pending") {
    throw new AppError(404, "Pending institution proposal not found.", "NOT_FOUND");
  }
  const institution = await assertActiveInstitution(institutionId);
  if (saveAsAlias) {
    const alias = normalizeInstitution(proposal.submittedText);
    if (
      alias &&
      alias !== institution.normalizedName &&
      !(institution.normalizedAliases ?? []).includes(alias)
    ) {
      institution.aliases = [...institution.aliases, proposal.submittedText.trim()];
      institution.normalizedAliases = [...(institution.normalizedAliases ?? []), alias];
      await institution.save();
    }
  }
  proposal.set({
    status: "approved",
    institutionId: institution._id,
    reviewedBy: new Types.ObjectId(reviewerId),
    reviewedAt: new Date(),
  });
  await proposal.save();
  await backfillInstitutionProfiles(proposal.normalizedText, institution._id);
  return proposal;
}

export async function backfillInstitutionProfiles(normalizedText: string, institutionId: Types.ObjectId) {
  const profiles = await StudentProfile.find({ institution: { $type: "string", $ne: "" } })
    .select("_id institution")
    .lean();
  const matchingIds = profiles
    .filter((profile) => normalizeInstitution(profile.institution ?? "") === normalizedText)
    .map((profile) => profile._id);
  if (matchingIds.length === 0) return 0;
  const result = await StudentProfile.updateMany(
    { _id: { $in: matchingIds } },
    { $set: { institutionId, institutionSource: "catalog", institutionStatus: "matched" } },
  );
  return result.modifiedCount;
}

function similarity(left: string, right: string) {
  const leftTokens = new Set(normalizeInstitution(left).split(" ").filter(Boolean));
  const rightTokens = new Set(normalizeInstitution(right).split(" ").filter(Boolean));
  if (leftTokens.size === 0 || rightTokens.size === 0) return 0;
  const intersection = [...leftTokens].filter((token) => rightTokens.has(token)).length;
  return intersection / new Set([...leftTokens, ...rightTokens]).size;
}

export async function suggestedInstitutionMatches(value: string, limit = 3) {
  const institutions = await Institution.find({ active: true })
    .select("name shortName aliases type active")
    .lean();
  return institutions
    .map((institution) => ({
      ...institution,
      score: Math.max(
        similarity(value, institution.name),
        similarity(value, institution.shortName ?? ""),
        ...(institution.aliases ?? []).map((alias) => similarity(value, alias)),
      ),
    }))
    .filter((institution) => institution.score > 0)
    .sort((left, right) => right.score - left.score || left.name.localeCompare(right.name))
    .slice(0, limit);
}

