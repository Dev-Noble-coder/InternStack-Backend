import { Types } from "mongoose";
import { Institution, InstitutionProposal, StudentProfile } from "../models";
import { AppError } from "../errors";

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
  return Institution.findOne({
    active: true,
    $or: [
      { normalizedName: normalized },
      { aliases: normalized },
      { name: value },
      { shortName: value },
    ],
  }).lean();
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
  input: { institutionId?: string; name?: string; shortName?: string; type?: "university" | "polytechnic" | "college_of_education" },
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
      institution = await Institution.create({
        name,
        shortName: input.shortName?.trim(),
        aliases: [normalizeInstitution(proposal.submittedText)],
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
  await StudentProfile.updateOne(
    { userId: proposal.submittedBy },
    { $set: { institutionId: institution._id, institution: institution.name, institutionSource: "catalog" } },
  );
  return proposal;
}

