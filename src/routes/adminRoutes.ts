import { Router } from "express";
import { authenticate, authorize } from "../middleware/auth";
import { validate, schemas } from "../validation";
import { validateQuery } from "../validation";
import * as c from "../controllers/adminController";
import {
  adminOverview,
  adminPipeline,
  adminReviewSpeed,
  adminTopCompanies,
  adminExpiringListings,
  adminBreakdown,
} from "../controllers/metricsController";
import * as institutionController from "../controllers/institutionController";
import * as categoryController from "../controllers/categoryController";
export const createAdminRouter = () => {
  const r = Router();
  r.use(authenticate, authorize("admin", "super_admin"));
  r.get(
    "/metrics/pipeline",
    validateQuery(schemas.metricsRangeQuery),
    adminPipeline,
  );
  r.get(
    "/metrics/overview",
    validateQuery(schemas.metricsRangeQuery),
    adminOverview,
  );
  r.get(
    "/metrics/review-speed",
    validateQuery(schemas.metricsRangeQuery),
    adminReviewSpeed,
  );
  r.get(
    "/metrics/top-companies",
    validateQuery(schemas.metricsTopCompaniesQuery),
    adminTopCompanies,
  );
  r.get(
    "/metrics/expiring-listings",
    validateQuery(schemas.metricsExpiringListingsQuery),
    adminExpiringListings,
  );
  r.get(
    "/metrics/breakdown",
    validateQuery(schemas.metricsBreakdownQuery),
    adminBreakdown,
  );
  r.get("/institution-proposals", institutionController.listProposals);
  r.patch(
    "/institution-proposals/:id/approve",
    validate(schemas.institutionProposalApprove),
    institutionController.approveProposal,
  );
  r.patch(
    "/institution-proposals/:id/merge",
    validate(schemas.institutionProposalMerge),
    institutionController.mergeProposal,
  );
  r.patch("/institution-proposals/:id/reject", institutionController.rejectProposal);
  r.post("/categories", authorize("super_admin"), validate(schemas.categoryCreate), categoryController.createCategory);
  r.patch("/categories/:key", authorize("super_admin"), validate(schemas.categoryUpdate), categoryController.updateCategory);
  r.get("/dashboard", c.dashboard);
  r.get("/users", c.users);
  r.get("/users/:id", c.user);
  r.patch("/users/:id/suspend", validate(schemas.reason), c.suspend);
  r.patch("/users/:id/reactivate", c.reactivate);
  r.patch("/users/:id/deactivate", c.deactivate);
  r.get("/students/:id/profile", c.studentProfile);
  r.post("/students/:id/flag", validate(schemas.flag), c.flag);
  r.get("/companies", c.companies);
  r.post("/companies", validate(schemas.companyCreate), c.createCompany);
  r.get("/companies/:id", c.getCompany);
  r.put("/companies/:id", validate(schemas.companyUpdate), c.updateCompany);
  r.get("/listings", c.listings);
  r.post("/listings", validate(schemas.listingCreate), c.createListing);
  r.get("/listings/:id", c.getListing);
  r.put("/listings/:id", validate(schemas.listingUpdate), c.updateListing);
  r.patch("/listings/:id/category", validate(schemas.listingCategory), c.confirmListingCategory);
  r.patch("/listings/:id/close", validate(schemas.closeListing), c.closeListing);
  r.patch(
    "/listings/:id/expire",
    validate(schemas.expireListing),
    c.expireListing,
  );
  r.get("/submissions", c.submissions);
  r.get("/submissions/:id", c.submission);
  r.patch(
    "/submissions/:id/approve",
    validate(schemas.approveSubmission),
    c.submissionAction,
  );
  r.patch(
    "/submissions/:id/reject",
    validate(schemas.action),
    c.submissionAction,
  );
  r.get("/applications", c.applications);
  r.get("/applications/:id", c.application);
  r.patch(
    "/applications/:id/confirm-placement",
    validate(schemas.placement),
    c.confirmPlacement,
  );
  r.patch(
    "/applications/:id/unconfirm-placement",
    validate(schemas.unconfirmPlacement),
    c.unconfirmPlacement,
  );
  r.patch(
    "/applications/:id/review",
    validate(schemas.action),
    c.applicationAction,
  );
  r.patch(
    "/applications/:id/accept",
    validate(schemas.action),
    c.applicationAction,
  );
  r.patch(
    "/applications/:id/reject",
    validate(schemas.action),
    c.applicationAction,
  );
  r.get("/audit-logs", c.auditLogs);
  return r;
};
