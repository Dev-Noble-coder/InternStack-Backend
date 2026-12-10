import { ApiDoc, apiDocs } from "./apiDocs";

type OpenApiRecord = Record<string, unknown>;

const methodNames = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"]);
const id = { type: "string", pattern: "^[a-fA-F0-9]{24}$" };
const dateTime = { type: "string", format: "date-time" };
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const arrayOf = (schema: OpenApiRecord) => ({ type: "array", items: schema });

const pagination = {
  type: "object",
  required: ["page", "limit", "total", "pages", "hasNext", "hasPrevious"],
  properties: {
    page: { type: "integer", minimum: 1 },
    limit: { type: "integer", minimum: 1, maximum: 100 },
    total: { type: "integer", minimum: 0 },
    pages: { type: "integer", minimum: 0 },
    hasNext: { type: "boolean" },
    hasPrevious: { type: "boolean" },
  },
};

const schemas: Record<string, OpenApiRecord> = {
  ErrorResponse: {
    type: "object",
    required: ["error"],
    properties: {
      error: {
        type: "object",
        required: ["code", "message", "fix"],
        properties: {
          code: { type: "string" },
          message: { type: "string" },
          fix: { type: "string" },
          details: arrayOf({
            type: "object",
            required: ["path", "message", "fix", "code"],
            properties: {
              path: { type: "string" },
              message: { type: "string" },
              fix: { type: "string" },
              code: { type: "string" },
            },
          }),
        },
      },
    },
  },
  JsonResponse: {
    type: "object",
    description: "Fallback response envelope for endpoints whose data is operation-specific.",
    additionalProperties: true,
  },
  HealthResponse: { type: "object", required: ["status"], properties: { status: { const: "ok" } } },
  ReadyResponse: { type: "object", required: ["status"], properties: { status: { enum: ["ready", "not_ready"] } } },
  CsrfResponse: { type: "object", required: ["csrfToken"], properties: { csrfToken: { type: "string" } } },
  MessageResponse: { type: "object", required: ["message"], properties: { message: { type: "string" } } },
  User: {
    type: "object",
    required: ["_id", "firstName", "lastName", "email", "role", "status", "emailVerified"],
    properties: {
      _id: id, firstName: { type: "string" }, lastName: { type: "string" },
      email: { type: "string", format: "email" },
      role: { enum: ["student", "admin", "super_admin"] },
      status: { enum: ["active", "suspended", "deactivated"] },
      emailVerified: { type: "boolean" }, profilePicture: { type: ["string", "null"] },
      lastLoginAt: { ...dateTime, nullable: true }, createdAt: dateTime, updatedAt: dateTime,
    },
  },
  Institution: {
    type: "object",
    required: ["_id", "name", "aliases", "normalizedName", "type", "active"],
    properties: {
      _id: id, name: { type: "string" }, shortName: { type: ["string", "null"] },
      aliases: arrayOf({ type: "string" }), normalizedAliases: arrayOf({ type: "string" }), normalizedName: { type: "string" },
      type: { enum: ["university", "polytechnic", "college_of_education"] }, active: { type: "boolean" },
      createdAt: dateTime, updatedAt: dateTime,
    },
  },
  InstitutionProposal: {
    type: "object",
    required: ["_id", "submittedText", "normalizedText", "submittedBy", "status"],
    properties: {
      _id: id, submittedText: { type: "string" }, normalizedText: { type: "string" }, submittedBy: id,
      status: { enum: ["pending", "approved", "rejected"] }, institutionId: { ...id, nullable: true },
      reviewedBy: { ...id, nullable: true }, reviewedAt: { ...dateTime, nullable: true },
      suggestedMatches: arrayOf({ type: "object", properties: { _id: id, name: { type: "string" }, shortName: { type: ["string", "null"] }, aliases: arrayOf({ type: "string" }), type: { type: "string" }, active: { type: "boolean" }, score: { type: "number" } } }),
      createdAt: dateTime, updatedAt: dateTime,
    },
  },
  StudentProfile: {
    type: "object",
    required: ["userId", "preferredLocations", "skills", "completionPercentage", "isReadyToApply"],
    properties: {
      _id: id, userId: id, phone: { type: ["string", "null"] }, bio: { type: ["string", "null"] },
      address: { type: ["string", "null"] }, institution: { type: ["string", "null"] }, institutionId: { ...id, nullable: true },
      institutionSource: { enum: ["catalog", "other", null] }, institutionStatus: { enum: ["matched", "pending_review", null] }, matricNumber: { type: ["string", "null"] },
      faculty: { type: ["string", "null"] }, department: { type: ["string", "null"] },
      level: { enum: ["100L", "200L", "300L", "400L", "500L", "HND1", "HND2", "Other", null] },
      internshipType: { enum: ["SIWES", "Industrial Training", "General Internship", "School Internship", "Other", null] },
      internshipStartPeriod: { ...dateTime, nullable: true }, internshipEndPeriod: { ...dateTime, nullable: true },
      preferredLocations: arrayOf({ type: "string" }), skills: arrayOf({ type: "string" }),
      cv: { type: ["object", "null"], properties: { url: { type: "string", format: "uri" }, filename: { type: "string" }, uploadedAt: { ...dateTime, nullable: true } }, additionalProperties: false }, profilePictureUrl: { type: ["string", "null"] },
      completionPercentage: { type: "number" }, isReadyToApply: { type: "boolean" }, createdAt: dateTime, updatedAt: dateTime,
    },
  },
  Company: {
    type: "object", required: ["_id", "name", "website"],
    properties: {
      _id: id, name: { type: "string" }, website: { type: "string", format: "uri" }, logo: { type: ["string", "null"] },
      industry: { type: ["string", "null"] }, description: { type: ["string", "null"] }, address: { type: ["string", "null"] },
      state: { type: ["string", "null"] }, email: { type: ["string", "null"], format: "email" }, phone: { type: ["string", "null"] },
      createdAt: dateTime, updatedAt: dateTime,
    },
  },
  Listing: {
    type: "object", required: ["_id", "companyId", "title", "description", "locations", "workMode", "internshipType", "status"],
    properties: {
      _id: id, companyId: { oneOf: [id, ref("Company")] }, title: { type: "string" }, description: { type: "string" },
      locations: arrayOf({ type: "string" }), workMode: { enum: ["onsite", "remote", "hybrid"] },
      internshipType: { enum: ["SIWES", "Industrial Training", "General Internship", "School Internship", "Other"] },
      category: { type: ["string", "null"] }, categoryStatus: { enum: ["suggested", "confirmed", null] }, startDate: { ...dateTime, nullable: true }, endDate: { ...dateTime, nullable: true },
      applicationDeadline: { ...dateTime, nullable: true }, requirements: { type: ["string", "null"] }, skills: arrayOf({ type: "string" }),
      openings: { type: ["integer", "null"], minimum: 1 }, applicationUrl: { type: ["string", "null"], format: "uri" },
      submissionId: { ...id, nullable: true }, closeReason: { type: ["string", "null"] }, status: { enum: ["published", "closed", "expired"] },
      applicationCount: { type: "integer", minimum: 0 }, createdAt: dateTime, updatedAt: dateTime,
    },
  },
  Application: {
    type: "object", required: ["_id", "studentId", "listingId", "companyId", "status", "cvSnapshot", "appliedAt", "placement"],
    properties: {
      _id: id, studentId: { oneOf: [id, ref("User")] }, listingId: { oneOf: [id, ref("Listing")] }, companyId: { oneOf: [id, ref("Company")] },
      status: { enum: ["applied", "reviewed", "accepted", "rejected", "withdrawn"] }, reviewedAt: { ...dateTime, nullable: true }, decidedAt: { ...dateTime, nullable: true },
      cvSnapshot: { type: "object", required: ["url", "filename"], properties: { url: { type: "string", format: "uri" }, filename: { type: "string" } } },
      appliedAt: dateTime, withdrawnAt: { ...dateTime, nullable: true }, adminNote: { type: ["string", "null"] }, forwardedToCompany: { type: "boolean" }, companyAccepted: { type: "boolean" },
      vettingScore: { type: ["number", "null"] }, vettingBreakdown: { type: ["object", "null"], additionalProperties: { type: "number" } },
      placement: { type: "object", properties: { confirmed: { type: "boolean" }, startDate: { ...dateTime, nullable: true }, endDate: { ...dateTime, nullable: true }, confirmedAt: { ...dateTime, nullable: true }, note: { type: ["string", "null"] } } },
      canWithdraw: { type: "boolean" }, createdAt: dateTime, updatedAt: dateTime,
    },
  },
  Submission: {
    type: "object", required: ["_id", "submittedBy", "type", "status"],
    properties: {
      _id: id, submittedBy: id, type: { enum: ["url", "manual"] }, sourceUrl: { type: ["string", "null"], format: "uri" },
      extractedData: { type: ["object", "null"], additionalProperties: true }, manualData: { type: ["object", "null"], additionalProperties: true },
      status: { enum: ["pending", "processing", "failed", "reviewed", "approved", "rejected"] }, adminNote: { type: ["string", "null"] }, reviewedAt: { ...dateTime, nullable: true },
      idempotencyKey: { type: ["string", "null"] }, extractionJobId: { type: ["string", "null"] }, extractionStatus: { enum: ["queued", "processing", "completed", "failed", null] },
      extractionAttempts: { type: "integer" }, processingStartedAt: { ...dateTime, nullable: true }, completedAt: { ...dateTime, nullable: true }, lastAttemptAt: { ...dateTime, nullable: true },
      createdAt: dateTime, updatedAt: dateTime,
    },
  },
  Notification: {
    type: "object", required: ["_id", "userId", "type", "title", "message", "isRead"],
    properties: { _id: id, userId: id, type: { enum: ["APPLICATION_SUBMITTED", "APPLICATION_REVIEWED", "APPLICATION_ACCEPTED", "APPLICATION_REJECTED", "APPLICATION_WITHDRAWN", "PLACEMENT_CONFIRMED", "LISTING_CLOSED", "LISTING_EXPIRED", "ADMIN_INVITATION", "PROFILE_CV_ISSUE"] }, title: { type: "string" }, message: { type: "string" }, isRead: { type: "boolean" }, metadata: {}, createdAt: dateTime, updatedAt: dateTime },
  },
  Invitation: {
    type: "object", required: ["_id", "email", "status", "invitedBy", "expiresAt"],
    properties: { _id: id, email: { type: "string", format: "email" }, status: { enum: ["pending", "accepted", "expired", "revoked"] }, invitedBy: id, expiresAt: dateTime, usedAt: { ...dateTime, nullable: true }, createdAt: dateTime, updatedAt: dateTime },
  },
  AuditLog: {
    type: "object", required: ["_id", "action", "performedBy", "targetType", "targetId", "timestamp"],
    properties: { _id: id, action: { type: "string" }, performedBy: id, targetType: { enum: ["Application", "User", "Listing", "Company", "Invitation", "Submission"] }, targetId: id, metadata: {}, timestamp: dateTime, createdAt: dateTime, updatedAt: dateTime },
  },
  Error: { type: "object", required: ["code", "message", "fix"], properties: { code: { type: "string" }, message: { type: "string" }, fix: { type: "string" }, details: arrayOf({ type: "object", additionalProperties: true }) } },
  RegisterRequest: { type: "object", additionalProperties: false, required: ["firstName", "lastName", "email", "password"], properties: { firstName: { type: "string", minLength: 1, maxLength: 80 }, lastName: { type: "string", minLength: 1, maxLength: 80 }, email: { type: "string", format: "email" }, password: { type: "string", minLength: 8, maxLength: 128 }, role: { const: "student" } } },
  EmailRequest: { type: "object", additionalProperties: false, required: ["email"], properties: { email: { type: "string", format: "email" } } },
  EmailCodeRequest: { type: "object", additionalProperties: false, required: ["email", "code"], properties: { email: { type: "string", format: "email" }, code: { type: "string", pattern: "^\\d{6}$" } } },
  LoginRequest: { type: "object", additionalProperties: false, required: ["email", "password"], properties: { email: { type: "string", format: "email" }, password: { type: "string", minLength: 1 } } },
  ResetRequest: { type: "object", additionalProperties: false, required: ["email", "code", "password"], properties: { email: { type: "string", format: "email" }, code: { type: "string", pattern: "^\\d{6}$" }, password: { type: "string", minLength: 8, maxLength: 128 } } },
  AcceptInvitationRequest: { type: "object", additionalProperties: false, required: ["token", "firstName", "lastName", "password", "confirmPassword"], properties: { token: { type: "string", minLength: 1 }, firstName: { type: "string", minLength: 1, maxLength: 80 }, lastName: { type: "string", minLength: 1, maxLength: 80 }, password: { type: "string", minLength: 8, maxLength: 128 }, confirmPassword: { type: "string", minLength: 8 } } },
  ApplicationRequest: { type: "object", additionalProperties: false, required: ["listingId"], properties: { listingId: { type: "string", minLength: 1 } } },
  UnconfirmPlacementRequest: { type: "object", additionalProperties: false, required: ["reason"], properties: { reason: { type: "string", minLength: 1, maxLength: 500 } } },
  StudentProfileRequest: { type: "object", additionalProperties: false, properties: { phone: { type: "string" }, bio: { type: "string" }, address: { type: "string" }, institution: { type: "string", maxLength: 200 }, institutionId: id, matricNumber: { type: "string" }, faculty: { type: "string" }, department: { type: "string" }, level: { enum: ["100L", "200L", "300L", "400L", "500L", "HND1", "HND2", "Other"] }, internshipType: { enum: ["SIWES", "Industrial Training", "General Internship", "School Internship", "Other"] }, internshipStartPeriod: dateTime, internshipEndPeriod: dateTime, preferredLocations: arrayOf({ type: "string" }), skills: arrayOf({ type: "string" }), profilePictureUrl: { type: "string" } } },
  InstitutionProposalRequest: { type: "object", additionalProperties: false, required: ["institution"], properties: { institution: { type: "string", minLength: 1, maxLength: 200 } } },
  InstitutionProposalApproveRequest: { type: "object", additionalProperties: false, properties: { institutionId: id, name: { type: "string", minLength: 2, maxLength: 200 }, shortName: { type: "string", maxLength: 80 }, aliases: arrayOf({ type: "string", minLength: 1, maxLength: 200 }), type: { enum: ["university", "polytechnic", "college_of_education"] } } },
  InstitutionProposalMergeRequest: { type: "object", additionalProperties: false, required: ["institutionId"], properties: { institutionId: id, saveAsAlias: { type: "boolean", default: false } } },
  CategoryCreateRequest: { type: "object", additionalProperties: false, required: ["key", "label", "order"], properties: { key: { type: "string", pattern: "^[a-z0-9]+(?:-[a-z0-9]+)*$" }, label: { type: "string", minLength: 1, maxLength: 100 }, order: { type: "integer", minimum: 0 }, active: { type: "boolean", default: true } } },
  CategoryUpdateRequest: { type: "object", additionalProperties: false, properties: { label: { type: "string", minLength: 1, maxLength: 100 }, order: { type: "integer", minimum: 0 }, active: { type: "boolean" } } },
  ListingCategoryRequest: { type: "object", additionalProperties: false, required: ["category"], properties: { category: { type: "string", minLength: 1 } } },
  SubmissionRequest: { oneOf: [{ type: "object", additionalProperties: false, required: ["type", "sourceUrl"], properties: { type: { const: "url" }, sourceUrl: { type: "string", format: "uri" }, applicationUrl: { type: "string" }, company: { type: "string" }, title: { type: "string" }, description: { type: "string" }, location: { type: "string" }, internshipType: { type: "string" }, startPeriod: { type: "string" }, endPeriod: { type: "string" }, deadline: { type: "string" }, requirements: { type: "string" }, skills: arrayOf({ type: "string" }) } }, { type: "object", additionalProperties: false, required: ["type", "company", "title"], properties: { type: { const: "manual" }, company: { type: "string" }, title: { type: "string" }, description: { type: "string" }, location: { type: "string" }, internshipType: { enum: ["SIWES", "Industrial Training", "General Internship", "School Internship", "Other"] }, startPeriod: { type: "string" }, endPeriod: { type: "string" }, deadline: { type: "string" }, requirements: { type: "string" }, skills: arrayOf({ type: "string" }), applicationUrl: { type: "string" } } }] },
  FlagRequest: { type: "object", additionalProperties: false, required: ["issue", "type"], properties: { issue: { type: "string", minLength: 1 }, type: { enum: ["cv", "profile"] } } },
  CompanyCreateRequest: { type: "object", additionalProperties: false, required: ["name"], properties: { name: { type: "string", minLength: 2, maxLength: 100 }, website: { type: "string", format: "uri" }, industry: { type: "string" }, description: { type: "string" }, email: { type: "string", format: "email" }, phone: { type: "string" }, address: { type: "string" }, state: { type: "string" }, logo: { type: "string", format: "uri" } } },
  CompanyUpdateRequest: { type: "object", additionalProperties: false, properties: { name: { type: "string", minLength: 2, maxLength: 100 }, website: { type: "string", format: "uri" }, industry: { type: "string" }, description: { type: "string" }, email: { type: "string", format: "email" }, phone: { type: "string" }, address: { type: "string" }, state: { type: "string" }, logo: { type: "string", format: "uri" } } },
  ListingCreateRequest: { type: "object", additionalProperties: false, required: ["companyId", "title", "description", "category"], properties: { companyId: id, title: { type: "string", minLength: 3, maxLength: 200 }, description: { type: "string", minLength: 10 }, locations: arrayOf({ type: "string" }), workMode: { enum: ["onsite", "remote", "hybrid"] }, internshipType: { enum: ["SIWES", "Industrial Training", "General Internship", "School Internship", "Other"] }, category: { type: "string", minLength: 1 }, startDate: dateTime, endDate: dateTime, applicationDeadline: dateTime, requirements: arrayOf({ type: "string" }), skills: arrayOf({ type: "string" }), openings: { type: "integer", minimum: 1 }, applicationUrl: { type: "string", format: "uri" } } },
  ListingUpdateRequest: { type: "object", additionalProperties: false, properties: { companyId: id, title: { type: "string", minLength: 3, maxLength: 200 }, description: { type: "string", minLength: 10 }, locations: arrayOf({ type: "string" }), workMode: { enum: ["onsite", "remote", "hybrid"] }, internshipType: { type: "string" }, category: { type: "string" }, startDate: dateTime, endDate: dateTime, applicationDeadline: dateTime, requirements: arrayOf({ type: "string" }), skills: arrayOf({ type: "string" }), openings: { type: "integer", minimum: 1 }, applicationUrl: { type: "string", format: "uri" } } },
  ActionRequest: { type: "object", additionalProperties: false, properties: { adminNote: { type: "string" }, note: { type: "string" } } },
  PlacementRequest: { type: "object", additionalProperties: false, required: ["startDate", "endDate"], properties: { startDate: dateTime, endDate: dateTime, note: { type: "string" } }, description: "startDate must be before endDate. A placement is valid only when the application status is accepted and placement.confirmed is true." },
  CloseReasonRequest: { type: "object", additionalProperties: false, properties: { reason: { type: "string" } } },
  ApproveSubmissionRequest: { type: "object", additionalProperties: false, required: ["companyId"], properties: { companyId: id, adminNote: { type: "string" } } },
  InvitationRequest: { type: "object", additionalProperties: false, required: ["email"], properties: { email: { type: "string", format: "email" } } },
  PipelineMetrics: { type: "object", properties: { applications: { type: "object", additionalProperties: { type: "integer" } }, submissions: { type: "object", additionalProperties: { type: "integer" } }, listings: { type: "object", additionalProperties: { type: "integer" } }, placementAnomalies: { type: "integer" }, placementAnomalyIds: arrayOf(id), placementRate: { type: ["number", "null"] } } },
  OverviewMetrics: { type: "object", properties: { range: { enum: ["7d", "30d", "90d"] }, totals: { type: "object", additionalProperties: true }, series: arrayOf({ type: "object", required: ["date", "signups", "applications", "placements"], properties: { date: { type: "string", format: "date" }, signups: { type: "integer" }, applications: { type: "integer" }, placements: { type: "integer" } } }) } },
  ReviewSpeedMetrics: { type: "object", properties: { applicationToReviewHours: { type: "object", additionalProperties: true }, reviewToDecisionHours: { type: "object", additionalProperties: true }, submissionToApprovalHours: { type: "object", additionalProperties: true }, awaitingReviewOverSla: { type: "integer" }, slaHours: { type: "number" }, missingResponseCount: { type: "integer" } } },
  TopCompany: { type: "object", properties: { companyId: id, name: { type: "string" }, logo: { type: ["string", "null"] }, openListings: { type: "integer" }, applications: { type: "integer" }, placements: { type: "integer" } } },
  ExpiringListing: { type: "object", properties: { listingId: id, title: { type: "string" }, companyName: { type: ["string", "null"] }, deadline: { type: "string", format: "date" }, applications: { type: "integer" } } },
  BreakdownRow: { type: "object", required: ["key", "label", "applications", "placements"], properties: { key: { type: "string" }, label: { type: "string" }, applications: { type: "integer", minimum: 0 }, placements: { type: "integer", minimum: 0 } } },
  Category: { type: "object", required: ["_id", "key", "label", "active", "order"], properties: { _id: id, key: { type: "string" }, label: { type: "string" }, active: { type: "boolean" }, order: { type: "integer" } } },
  StudentMetrics: { type: "object", properties: { activity: arrayOf({ type: "object", properties: { week: { type: "string", format: "date" }, applications: { type: "integer" }, responses: { type: "integer" } } }), responseRate: { type: ["number", "null"] }, medianResponseDays: { type: ["number", "null"] }, matchingListings: { type: ["integer", "null"] }, deadlinesThisWeek: { type: "integer" }, profileChecklist: arrayOf({ type: "object", properties: { key: { type: "string" }, label: { type: "string" }, done: { type: "boolean" } } }) } },
  AdminDashboard: { type: "object", properties: { stats: { type: "object", additionalProperties: { type: "integer" } }, recentUsers: arrayOf(ref("User")), recentApplications: arrayOf(ref("Application")), notifications: { type: "object", properties: { unreadCount: { type: "integer" } } }, pendingSubmissions: { type: "integer" } } },
  StudentDashboard: { type: "object", properties: { profile: { type: "object", additionalProperties: true }, applications: { type: "object", properties: { active: { type: "integer" }, total: { type: "integer" } } }, suggestedListings: arrayOf(ref("Listing")), notifications: { type: "object", properties: { unreadCount: { type: "integer" } } } } },
  LogList: { type: "object", properties: { logs: arrayOf({ type: "object", properties: { level: { type: "string" }, message: { type: "string" }, request: {}, createdAt: dateTime } }), page: { type: "integer" }, limit: { type: "integer" }, total: { type: "integer" }, pages: { type: "integer" } } },
};

const envelope = (data: OpenApiRecord) => ({ type: "object", required: ["success", "data"], properties: { success: { const: true }, data } });
const paginated = (item: OpenApiRecord) => envelope({ type: "object", required: ["items", "pagination"], properties: { items: arrayOf(item), pagination } });

const responseSchemas: Record<string, OpenApiRecord> = {
  "GET /health": schemas.HealthResponse,
  "GET /ready": schemas.ReadyResponse,
  "GET /api/auth/csrf": schemas.CsrfResponse,
  "POST /api/auth/register": { type: "object", properties: { user: ref("User") } },
  "POST /api/auth/verify-email": { type: "object", properties: { user: ref("User") } },
  "POST /api/auth/login": { type: "object", properties: { user: ref("User") } },
  "GET /api/auth/me": { type: "object", properties: { user: ref("User") } },
  "POST /api/auth/refresh": schemas.MessageResponse,
  "POST /api/auth/logout": schemas.MessageResponse,
  "POST /api/auth/resend-verification": schemas.MessageResponse,
  "POST /api/auth/forgot-password": schemas.MessageResponse,
  "POST /api/auth/reset-password": schemas.MessageResponse,
  "POST /api/auth/accept-invitation": envelope({ type: "object", properties: { email: { type: "string", format: "email" } } }),
  "GET /api/listings": paginated(ref("Listing")),
  "GET /api/listings/:id": envelope(ref("Listing")),
  "POST /api/applications": envelope(ref("Application")),
  "GET /api/student/profile": envelope(ref("StudentProfile")),
  "POST /api/student/profile/cv": envelope(ref("StudentProfile")),
  "DELETE /api/student/profile/cv": envelope(ref("StudentProfile")),
  "PUT /api/student/profile": envelope(ref("StudentProfile")),
  "GET /api/student/institutions": envelope(arrayOf(ref("Institution"))),
  "POST /api/student/institutions/proposals": envelope({ type: "object", properties: { institution: { oneOf: [ref("Institution"), { type: "null" }] }, proposal: { oneOf: [ref("InstitutionProposal"), { type: "null" }] } } }),
  "GET /api/student/dashboard": envelope(ref("StudentDashboard")),
  "GET /api/student/metrics": envelope(ref("StudentMetrics")),
  "GET /api/categories": envelope(arrayOf(ref("Category"))),
  "GET /api/student/applications": paginated(ref("Application")),
  "GET /api/student/applications/:id": envelope(ref("Application")),
  "DELETE /api/student/applications/:id": envelope(ref("Application")),
  "POST /api/submissions": envelope({ type: "object", properties: { submissionId: id, status: { type: "string" } } }),
  "POST /api/student/submissions": envelope({ type: "object", properties: { submissionId: id, status: { type: "string" } } }),
  "GET /api/student/submissions": paginated(ref("Submission")),
  "GET /api/notifications": paginated(ref("Notification")),
  "GET /api/notifications/unread-count": envelope({ type: "object", properties: { count: { type: "integer" } } }),
  "PATCH /api/notifications/read-all": envelope({ type: "object" }),
  "PATCH /api/notifications/:id/read": envelope(ref("Notification")),
  "GET /api/admin/dashboard": envelope(ref("AdminDashboard")),
  "GET /api/admin/metrics/pipeline": envelope(ref("PipelineMetrics")),
  "GET /api/admin/metrics/overview": envelope(ref("OverviewMetrics")),
  "GET /api/admin/metrics/review-speed": envelope(ref("ReviewSpeedMetrics")),
  "GET /api/admin/metrics/top-companies": envelope(arrayOf(ref("TopCompany"))),
  "GET /api/admin/metrics/expiring-listings": envelope(arrayOf(ref("ExpiringListing"))),
  "GET /api/admin/metrics/breakdown": envelope(arrayOf(ref("BreakdownRow"))),
  "GET /api/admin/institution-proposals": envelope(arrayOf(ref("InstitutionProposal"))),
  "PATCH /api/admin/institution-proposals/:id/approve": envelope(ref("InstitutionProposal")),
  "PATCH /api/admin/institution-proposals/:id/merge": envelope(ref("InstitutionProposal")),
  "PATCH /api/admin/institution-proposals/:id/reject": envelope(ref("InstitutionProposal")),
  "POST /api/admin/categories": envelope(ref("Category")),
  "PATCH /api/admin/categories/:key": envelope(ref("Category")),
  "GET /api/admin/users": paginated(ref("User")),
  "GET /api/admin/users/:id": envelope({ type: "object", allOf: [ref("User")], properties: { profile: ref("StudentProfile"), applicationCount: { type: "integer" }, activeApplications: { type: "integer" } } }),
  "PATCH /api/admin/users/:id/suspend": envelope(ref("User")),
  "PATCH /api/admin/users/:id/reactivate": envelope(ref("User")),
  "PATCH /api/admin/users/:id/deactivate": envelope(ref("User")),
  "GET /api/admin/students/:id/profile": envelope(ref("StudentProfile")),
  "POST /api/admin/students/:id/flag": envelope({ type: "object" }),
  "GET /api/admin/companies": paginated(ref("Company")),
  "POST /api/admin/companies": envelope(ref("Company")),
  "GET /api/admin/companies/:id": envelope({ type: "object", allOf: [ref("Company")], properties: { listings: arrayOf(ref("Listing")) } }),
  "PUT /api/admin/companies/:id": envelope(ref("Company")),
  "GET /api/admin/listings": paginated(ref("Listing")),
  "POST /api/admin/listings": envelope(ref("Listing")),
  "GET /api/admin/listings/:id": envelope(ref("Listing")),
  "PUT /api/admin/listings/:id": envelope(ref("Listing")),
  "PATCH /api/admin/listings/:id/category": envelope(ref("Listing")),
  "PATCH /api/admin/listings/:id/close": envelope(ref("Listing")),
  "PATCH /api/admin/listings/:id/expire": envelope(ref("Listing")),
  "GET /api/admin/submissions": paginated(ref("Submission")),
  "GET /api/admin/submissions/:id": envelope(ref("Submission")),
  "PATCH /api/admin/submissions/:id/approve": envelope(ref("Submission")),
  "PATCH /api/admin/submissions/:id/reject": envelope(ref("Submission")),
  "GET /api/admin/applications": paginated(ref("Application")),
  "GET /api/admin/applications/:id": envelope(ref("Application")),
  "PATCH /api/admin/applications/:id/confirm-placement": envelope(ref("Application")),
  "PATCH /api/admin/applications/:id/unconfirm-placement": envelope(ref("Application")),
  "PATCH /api/admin/applications/:id/review": envelope(ref("Application")),
  "PATCH /api/admin/applications/:id/accept": envelope(ref("Application")),
  "PATCH /api/admin/applications/:id/reject": envelope(ref("Application")),
  "GET /api/admin/audit-logs": paginated(ref("AuditLog")),
  "POST /api/admin/invitations": envelope({ type: "object", properties: { id, status: { type: "string" } } }),
  "GET /api/admin/invitations": paginated(ref("Invitation")),
  "POST /api/admin/invitations/:id/resend": envelope({ type: "object", properties: { invitation: ref("Invitation") } }),
  "DELETE /api/admin/invitations/:id": envelope(ref("Invitation")),
  "GET /api/logs": schemas.LogList,
};

const requestSchemas: Record<string, string> = {
  "POST /api/auth/register": "RegisterRequest", "POST /api/auth/verify-email": "EmailCodeRequest", "POST /api/auth/resend-verification": "EmailRequest", "POST /api/auth/login": "LoginRequest", "POST /api/auth/accept-invitation": "AcceptInvitationRequest", "POST /api/auth/forgot-password": "EmailRequest", "POST /api/auth/reset-password": "ResetRequest",
  "POST /api/applications": "ApplicationRequest", "PUT /api/student/profile": "StudentProfileRequest", "POST /api/student/institutions/proposals": "InstitutionProposalRequest", "POST /api/submissions": "SubmissionRequest", "POST /api/student/submissions": "SubmissionRequest",
  "PATCH /api/admin/institution-proposals/:id/approve": "InstitutionProposalApproveRequest", "PATCH /api/admin/institution-proposals/:id/merge": "InstitutionProposalMergeRequest", "POST /api/admin/students/:id/flag": "FlagRequest", "POST /api/admin/companies": "CompanyCreateRequest", "PUT /api/admin/companies/:id": "CompanyUpdateRequest", "POST /api/admin/listings": "ListingCreateRequest", "PUT /api/admin/listings/:id": "ListingUpdateRequest", "PATCH /api/admin/listings/:id/category": "ListingCategoryRequest", "PATCH /api/admin/listings/:id/close": "CloseReasonRequest", "PATCH /api/admin/listings/:id/expire": "CloseReasonRequest", "PATCH /api/admin/submissions/:id/approve": "ApproveSubmissionRequest", "PATCH /api/admin/submissions/:id/reject": "ActionRequest", "PATCH /api/admin/applications/:id/confirm-placement": "PlacementRequest", "PATCH /api/admin/applications/:id/review": "ActionRequest", "PATCH /api/admin/applications/:id/accept": "ActionRequest", "PATCH /api/admin/applications/:id/reject": "ActionRequest", "POST /api/admin/categories": "CategoryCreateRequest", "PATCH /api/admin/categories/:key": "CategoryUpdateRequest", "POST /api/admin/invitations": "InvitationRequest",
  "PATCH /api/admin/users/:id/suspend": "ReasonRequest",
  "PATCH /api/admin/applications/:id/unconfirm-placement": "UnconfirmPlacementRequest",
};
schemas.ReasonRequest = { type: "object", additionalProperties: false, required: ["reason"], properties: { reason: { type: "string", minLength: 1 } } };

const pageParams = (defaultLimit = 20): OpenApiRecord[] => [
  { name: "page", in: "query", required: false, schema: { type: "integer", minimum: 1, default: 1 } },
  { name: "limit", in: "query", required: false, schema: { type: "integer", minimum: 1, maximum: 100, default: defaultLimit } },
];
const queryParameters: Record<string, OpenApiRecord[]> = {
  "/api/listings": [...pageParams(), { name: "location", in: "query", schema: { type: "string" } }, { name: "internshipType", in: "query", schema: { enum: ["SIWES", "Industrial Training", "General Internship", "School Internship", "Other"] } }, { name: "workMode", in: "query", schema: { enum: ["onsite", "remote", "hybrid"] } }, { name: "category", in: "query", schema: { type: "string" } }, { name: "search", in: "query", schema: { type: "string" } }],
  "/api/student/institutions": [{ name: "search", in: "query", schema: { type: "string" }, description: "Case-insensitive name, short-name, or alias search." }],
  "/api/student/applications": [...pageParams(), { name: "status", in: "query", schema: { enum: ["applied", "reviewed", "accepted", "rejected", "withdrawn"] } }],
  "/api/student/submissions": [...pageParams(), { name: "status", in: "query", schema: { enum: ["pending", "processing", "failed", "reviewed", "approved", "rejected"] } }],
  "/api/notifications": [...pageParams(), { name: "isRead", in: "query", schema: { type: "boolean" } }],
  "/api/admin/users": [...pageParams(), { name: "role", in: "query", schema: { enum: ["student", "admin", "super_admin"] } }, { name: "status", in: "query", schema: { enum: ["active", "suspended", "deactivated"] } }, { name: "search", in: "query", schema: { type: "string" } }],
  "/api/admin/companies": [...pageParams(), { name: "search", in: "query", schema: { type: "string" } }, { name: "state", in: "query", schema: { type: "string" } }],
  "/api/admin/listings": [...pageParams(), { name: "status", in: "query", schema: { enum: ["published", "closed", "expired"] } }, { name: "companyId", in: "query", schema: id }, { name: "internshipType", in: "query", schema: { type: "string" } }, { name: "workMode", in: "query", schema: { type: "string" } }, { name: "location", in: "query", schema: { type: "string" } }, { name: "search", in: "query", schema: { type: "string" } }],
  "/api/admin/submissions": [...pageParams(), { name: "status", in: "query", schema: { enum: ["pending", "processing", "failed", "reviewed", "approved", "rejected"] } }],
  "/api/admin/applications": [...pageParams(), { name: "status", in: "query", schema: { enum: ["applied", "reviewed", "accepted", "rejected", "withdrawn"] } }, { name: "placed", in: "query", schema: { type: "boolean", enum: [true] }, description: "When true, require status accepted and placement.confirmed true." }, { name: "listingId", in: "query", schema: id }, { name: "companyId", in: "query", schema: id }, { name: "studentId", in: "query", schema: id }, { name: "search", in: "query", schema: { type: "string" } }],
  "/api/admin/audit-logs": [...pageParams(), { name: "action", in: "query", schema: { type: "string" } }, { name: "performedBy", in: "query", schema: id }, { name: "performedById", in: "query", schema: id }, { name: "targetType", in: "query", schema: { enum: ["Application", "User", "Listing", "Company", "Invitation", "Submission"] } }, { name: "targetId", in: "query", schema: id }, { name: "from", in: "query", schema: dateTime }, { name: "to", in: "query", schema: dateTime }],
  "/api/admin/invitations": [...pageParams(), { name: "status", in: "query", schema: { enum: ["pending", "accepted", "expired", "revoked"] } }],
  "/api/logs": [{ name: "page", in: "query", schema: { type: "integer", minimum: 1, default: 1 } }, { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 50 } }],
  "/api/admin/metrics/pipeline": [{ name: "range", in: "query", required: false, description: "Select the Lagos-time window.", schema: { type: "string", enum: ["7d", "30d", "90d"], default: "30d" } }],
  "/api/admin/metrics/overview": [{ name: "range", in: "query", required: false, description: "Select the Lagos-time window.", schema: { type: "string", enum: ["7d", "30d", "90d"], default: "30d" } }],
  "/api/admin/metrics/review-speed": [{ name: "range", in: "query", required: false, description: "Select the Lagos-time window.", schema: { type: "string", enum: ["7d", "30d", "90d"], default: "30d" } }],
  "/api/admin/metrics/top-companies": [{ name: "range", in: "query", required: false, description: "Select the Lagos-time window.", schema: { type: "string", enum: ["7d", "30d", "90d"], default: "30d" } }, { name: "limit", in: "query", required: false, description: "Set the number of companies to return.", schema: { type: "integer", minimum: 1, maximum: 20, default: 5 } }],
  "/api/admin/metrics/expiring-listings": [{ name: "days", in: "query", required: false, description: "Set the Lagos-time expiry window in days.", schema: { type: "integer", minimum: 1, maximum: 30, default: 7 } }],
  "/api/admin/metrics/breakdown": [{ name: "by", in: "query", required: false, description: "Group results by `location`, `category`, or `institution`.", schema: { type: "string", enum: ["location", "category", "institution"], default: "institution" } }, { name: "range", in: "query", required: false, description: "Select the Lagos-time window.", schema: { type: "string", enum: ["7d", "30d", "90d"], default: "30d" } }],
};

const extraParameters: Record<string, OpenApiRecord[]> = {
  "POST /api/submissions": [{ name: "Idempotency-Key", in: "header", required: false, schema: { type: "string" }, description: "Optional idempotency key for retrying URL submissions." }],
};

function openApiPath(path: string) { return path.replace(/:([A-Za-z0-9_]+)/g, "{$1}"); }
function operationId(doc: ApiDoc) { return `${doc.method.toLowerCase()}_${doc.path.replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "")}`; }
function bodyExample(doc: ApiDoc) { if (!doc.body) return undefined; try { return JSON.parse(doc.body) as unknown; } catch { return undefined; } }
function successExample(doc: ApiDoc) { try { return JSON.parse(doc.success) as unknown; } catch { return undefined; } }
function successContent(doc: ApiDoc): OpenApiRecord {
  if (doc.successExamples) return { examples: doc.successExamples };
  const example = successExample(doc);
  return example === undefined ? {} : { example };
}
function securityFor(doc: ApiDoc) {
  const access = doc.access.toLowerCase();
  if (access.includes("public")) return undefined;
  if (access.includes("csrf")) return [{ ...(access.includes("optional refresh cookie") ? {} : { accessToken: [] }), csrfCookie: [], csrfHeader: [] }];
  if (access.includes("refresh cookie")) return [{ refreshToken: [] }];
  return [{ accessToken: [] }];
}
function operationKey(doc: ApiDoc) { return `${doc.method} ${doc.path}`; }
function groupFor(doc: ApiDoc) {
  if (doc.group !== "Admin") return doc.group;
  if (doc.path === "/api/admin/dashboard") return "Admin · Dashboard";
  if (doc.path.startsWith("/api/admin/users") || doc.path.startsWith("/api/admin/students")) return "Admin · Users";
  if (doc.path.startsWith("/api/admin/companies")) return "Admin · Companies";
  if (doc.path.startsWith("/api/admin/listings")) return "Admin · Listings";
  if (doc.path.startsWith("/api/admin/submissions")) return "Admin · Submissions";
  if (doc.path.startsWith("/api/admin/applications")) return "Admin · Applications";
  if (doc.path.startsWith("/api/admin/audit-logs")) return "Admin · Audit Logs";
  return "Admin";
}
function successStatuses(doc: ApiDoc) {
  if (doc.path === "/health" || doc.path === "/ready" || doc.path === "/api/auth/csrf") return ["200"];
  if (doc.path === "/api/submissions" || doc.path === "/api/student/submissions") return ["201", "202"];
  if (["/api/auth/register", "/api/auth/accept-invitation", "/api/applications", "/api/admin/companies", "/api/admin/listings", "/api/admin/invitations"].includes(doc.path)) return ["201"];
  return ["200"];
}
function errorResponse(error: NonNullable<ApiDoc["errors"]>[number]): OpenApiRecord {
  return {
    description: error.description,
    headers: error.headers,
    content: { "application/json": { schema: ref("ErrorResponse"), examples: { [error.code]: { summary: error.code, description: error.description, value: error.example } } } },
  };
}

function operationFor(doc: ApiDoc): OpenApiRecord {
  const key = operationKey(doc);
  const responseSchema = responseSchemas[key] ?? ref("JsonResponse");
  const operation: OpenApiRecord = {
    tags: [groupFor(doc)], summary: doc.summary, operationId: operationId(doc),
    description: [
      `Access: ${doc.access}.`, doc.notes, doc.technical,
    ].filter(Boolean).join("\n\n"),
    responses: Object.fromEntries(successStatuses(doc).map((status) => [status, { description: doc.success, content: { "application/json": { schema: responseSchema, ...successContent(doc) } } }])),
  };
  const access = doc.access.toLowerCase();
  if (access.includes("public") === false) operation.security = securityFor(doc);
  const parameters = [
    ...([...doc.path.matchAll(/:([A-Za-z0-9_]+)/g)].map((match) => ({ name: match[1], in: "path", required: true, schema: id }))),
    ...(queryParameters[doc.path] ?? []), ...(extraParameters[key] ?? []),
  ];
  if (parameters.length > 0) operation.parameters = parameters;
  const requestSchema = requestSchemas[key];
  const exampleBody = bodyExample(doc);
  if (key === "POST /api/student/profile/cv") {
    operation.requestBody = {
      required: true,
      content: {
        "multipart/form-data": {
          schema: {
            type: "object",
            required: ["file"],
            properties: { file: { type: "string", format: "binary" } },
            additionalProperties: false,
          },
        },
      },
    };
  } else if (requestSchema || exampleBody !== undefined) {
    operation.requestBody = { required: true, content: { "application/json": { schema: requestSchema ? ref(requestSchema) : { type: "object" }, ...(exampleBody === undefined ? {} : { example: exampleBody }) } } };
  }
  if (doc.errors) {
    const errorsByStatus = new Map<string, NonNullable<ApiDoc["errors"]>>();
    for (const error of doc.errors) errorsByStatus.set(error.status, [...(errorsByStatus.get(error.status) ?? []), error]);
    for (const [status, errors] of errorsByStatus) {
      const first = errors[0];
      const response = errorResponse(first);
      const content = response.content as OpenApiRecord;
      const jsonContent = content["application/json"] as OpenApiRecord;
      if (errors.length > 1) {
        jsonContent.examples = Object.fromEntries(errors.map((error) => [error.code, { summary: error.code, description: error.description, value: error.example }]));
        response.description = "The request failed authentication or authorization.";
      }
      (operation.responses as OpenApiRecord)[status] = response;
    }
  } else {
    const errors = new Set(["400", "401", "403", "404", "409", "429"]);
    for (const match of doc.failures.matchAll(/\b([45]\d{2})\b/g)) errors.add(match[1]);
    if (doc.path === "/ready") errors.add("503");
    if (doc.path === "/api/submissions") errors.add("503");
    for (const status of errors) (operation.responses as OpenApiRecord)[status] = { description: status === "400" ? doc.failures : "Request failed.", content: { "application/json": { schema: ref("ErrorResponse") } } };
  }
  if (doc.path === "/ready") {
    (operation.responses as OpenApiRecord)["503"] = {
      description: "MongoDB is not ready.",
      content: { "application/json": { schema: ref("ReadyResponse"), example: { status: "not_ready" } } },
    };
  }
  return operation;
}

const paths: Record<string, OpenApiRecord> = {};
for (const doc of apiDocs) {
  if (!methodNames.has(doc.method)) continue;
  const path = openApiPath(doc.path);
  paths[path] ??= {};
  paths[path][doc.method.toLowerCase()] = operationFor(doc);
}

export const openApiDocument = {
  openapi: "3.1.0",
  info: { title: "InternStack API", version: "1.0.0", description: "InternStack backend API reference. Request and response schemas are aligned with the route validators and controllers. Use the dashboard metrics contract for detailed metric semantics and Lagos-time behavior." },
  servers: [{ url: "https://api.internstack.com.ng", description: "Production" }, { url: "http://localhost:4000", description: "Local development" }],
  tags: [...new Set(apiDocs.filter((doc) => methodNames.has(doc.method)).map(groupFor))].map((name) => ({ name })),
  paths,
  components: {
    securitySchemes: {
      accessToken: { type: "apiKey", in: "cookie", name: "access_token", description: "httpOnly access session cookie." },
      refreshToken: { type: "apiKey", in: "cookie", name: "refresh_token", description: "httpOnly refresh session cookie." },
      csrfCookie: { type: "apiKey", in: "cookie", name: "csrf_token", description: "CSRF cookie issued by GET /api/auth/csrf." },
      csrfHeader: { type: "apiKey", in: "header", name: "X-CSRF-Token", description: "Must match the csrf_token cookie for mutations." },
    },
    schemas: {
      ...schemas,
      Pagination: pagination,
      SuccessEnvelope: envelope({}),
    },
  },
  externalDocs: { description: "Detailed dashboard metrics contract", url: "/docs/guides/dashboard-metrics-contract.md" },
  "x-websocket": { path: "/ws", description: "Authenticated submission WebSocket. It is documented in the Submissions section and is not represented as an OpenAPI HTTP path." },
} as const;
