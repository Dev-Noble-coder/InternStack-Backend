import { NextFunction, Request, Response } from "express";
import { AuthRequest } from "../middleware/auth";
import { Institution, InstitutionProposal } from "../models";
import { AppError } from "../errors";
import {
  approveInstitutionProposal,
  mergeInstitutionProposal,
  saveInstitutionProposal,
  suggestedInstitutionMatches,
} from "../services/institutions";
import { invalidateAdminMetrics } from "../services/metrics/cache";

export async function listInstitutions(request: Request, response: Response, next: NextFunction) {
  try {
    const search = typeof request.query.search === "string" ? request.query.search.trim() : "";
    const filter: Record<string, unknown> = { active: true };
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { name: { $regex: escaped, $options: "i" } },
        { shortName: { $regex: escaped, $options: "i" } },
        { aliases: { $regex: escaped, $options: "i" } },
      ];
    }
    const institutions = await Institution.find(filter)
      .select("name shortName aliases type active")
      .sort({ name: 1 })
      .limit(50)
      .lean();
    response.json({ success: true, data: institutions });
  } catch (error) {
    next(error);
  }
}

export async function listProposals(_request: Request, response: Response, next: NextFunction) {
  try {
    const proposals = await InstitutionProposal.find({ status: "pending" })
      .populate("submittedBy", "firstName lastName email")
      .sort({ createdAt: 1 })
      .lean();
    const data = await Promise.all(
      proposals.map(async (proposal) => ({
        ...proposal,
        suggestedMatches: await suggestedInstitutionMatches(proposal.submittedText),
      })),
    );
    response.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function approveProposal(request: AuthRequest, response: Response, next: NextFunction) {
  try {
    const proposal = await approveInstitutionProposal(
      String(request.params.id),
      request.identity!.userId,
      request.body,
    );
    invalidateAdminMetrics();
    response.json({ success: true, data: proposal });
  } catch (error) {
    next(error);
  }
}

export async function mergeProposal(request: AuthRequest, response: Response, next: NextFunction) {
  try {
    const proposal = await mergeInstitutionProposal(
      String(request.params.id),
      request.identity!.userId,
      request.body.institutionId,
      request.body.saveAsAlias,
    );
    invalidateAdminMetrics();
    response.json({ success: true, data: proposal });
  } catch (error) {
    next(error);
  }
}

export async function rejectProposal(request: AuthRequest, response: Response, next: NextFunction) {
  try {
    const proposal = await InstitutionProposal.findOneAndUpdate(
      { _id: request.params.id, status: "pending" },
      { $set: { status: "rejected", reviewedBy: request.identity!.userId, reviewedAt: new Date() } },
      { new: true },
    );
    if (!proposal) throw new AppError(404, "Pending institution proposal not found.", "NOT_FOUND");
    response.json({ success: true, data: proposal });
  } catch (error) {
    next(error);
  }
}

export async function proposeOtherInstitution(request: AuthRequest, response: Response, next: NextFunction) {
  try {
    const result = await saveInstitutionProposal(request.identity!.userId, request.body.institution);
    response.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}
