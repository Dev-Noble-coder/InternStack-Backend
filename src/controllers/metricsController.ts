import { NextFunction, Request, Response } from "express";
import { MetricsRange } from "../validation";
import {
  getAdminOverview,
  getAdminPipeline,
  getAdminReviewSpeed,
  getAdminTopCompanies,
  getAdminExpiringListings,
} from "../services/metrics/adminMetrics";
import { getStudentMetrics } from "../services/metrics/studentMetrics";
import { getAdminBreakdown } from "../services/metrics/breakdown";
import { AuthRequest } from "../middleware/auth";

type MetricsResponse = Response & {
  locals: { query: { range: MetricsRange } };
};
type TopCompaniesResponse = Response & {
  locals: { query: { range: MetricsRange; limit: number } };
};
type ExpiringListingsResponse = Response & {
  locals: { query: { days: number } };
};

export async function adminPipeline(
  _request: Request,
  response: MetricsResponse,
  next: NextFunction,
) {
  try {
    const data = await getAdminPipeline(response.locals.query.range);
    response.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function adminOverview(
  _request: Request,
  response: MetricsResponse,
  next: NextFunction,
) {
  try {
    const data = await getAdminOverview(response.locals.query.range);
    response.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function adminReviewSpeed(
  _request: Request,
  response: MetricsResponse,
  next: NextFunction,
) {
  try {
    const data = await getAdminReviewSpeed(response.locals.query.range);
    response.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function adminTopCompanies(
  _request: Request,
  response: TopCompaniesResponse,
  next: NextFunction,
) {
  try {
    const { range, limit } = response.locals.query;
    const data = await getAdminTopCompanies(range, limit);
    response.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function adminExpiringListings(
  _request: Request,
  response: ExpiringListingsResponse,
  next: NextFunction,
) {
  try {
    const data = await getAdminExpiringListings(response.locals.query.days);
    response.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function studentMetrics(
  request: AuthRequest,
  response: Response,
  next: NextFunction,
) {
  try {
    const data = await getStudentMetrics(request.identity!.userId);
    response.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function adminBreakdown(
  _request: Request,
  response: Response & { locals: { query: { by: "location" | "category" | "institution"; range: MetricsRange } } },
  next: NextFunction,
) {
  try {
    const { by, range } = response.locals.query;
    const data = await getAdminBreakdown(by, range);
    response.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}
