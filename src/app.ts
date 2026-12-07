import express from "express";
import type { RequestHandler } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import path from "path";
import { config } from "./config";
import { AuthService } from "./services/auth";
import { AuthCodeService } from "./services/authCodes";
import { createEmailService, EmailService } from "./services/email";
import { TokenService } from "./services/tokens";
import { AuthController } from "./controllers/authController";
import { createAuthRouter } from "./routes/authRoutes";
import { errorHandler } from "./middleware/errorHandler";
import { globalLimiter, rateLimit } from "./middleware/auth";
import { AppError } from "./errors";
import { requestLogger } from "./logging/requestLogger";
import { createLogRouter } from "./routes/logRoutes";
import { csrfProtection, issueCsrfToken } from "./middleware/csrf";
import { requestTimeout } from "./middleware/requestTimeout";
import mongoose from "mongoose";
import { createStudentRouter } from "./routes/studentRoutes";
import { createListingRouter } from "./routes/listingRoutes";
import { createApplicationRouter } from "./routes/applicationRoutes";
import { createNotificationRouter } from "./routes/notificationRoutes";
import { createCategoryRouter } from "./routes/categoryRoutes";
import { createAdminRouter } from "./routes/adminRoutes";
import { createInvitationRouter } from "./routes/invitationRoutes";
import { createSubmissionRouter } from "./routes/submissionRoutes";
import { openApiDocument } from "./docs/openapi";
import { scalarCustomCss } from "./docs/scalarTheme";
import { scalarSidebarScript } from "./docs/scalarEnhancements";

let scalarReference: Promise<RequestHandler> | undefined;
const loadScalarReference = () => {
  scalarReference ??= import("@scalar/express-api-reference").then(({ apiReference }) =>
    apiReference({
      content: openApiDocument,
      theme: "default",
      layout: "modern",
      customCss: scalarCustomCss,
      showSidebar: true,
      operationTitleSource: "path",
      hideSearch: false,
      searchHotKey: "k",
      showDeveloperTools: "never",
      expandAllParameters: false,
      defaultOpenAllTags: false,
      hideModels: false,
      hideDownloadButton: false,
      expandAllResponses: false,
      withDefaultFonts: false,
      orderRequiredPropertiesFirst: true,
      hideClientButton: false,
      httpClients: ["node/axios", "js/fetch", "shell/curl"],
      defaultHttpClient: "node/axios",
      customFetch: (input: RequestInfo | URL, init?: RequestInit) =>
        fetch(input, { ...init, credentials: "include" }),
      defaultRequestBodyView: "form",
      showOperationId: false,
      showBadgesInSidebar: false,
      favicon: "/logoo.png",
      pageTitle: "InternStack API Reference",
    }) as RequestHandler,
  );
  return scalarReference;
};
const scalarContentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "font-src 'self' https: data:",
  "form-action 'self'",
  "frame-ancestors 'self'",
  "img-src 'self' https: data:",
  "object-src 'none'",
  "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net",
  "script-src-attr 'none'",
  "style-src 'self' https: 'unsafe-inline'",
  "connect-src 'self' https:",
].join("; ");
export function createApp(emailService: EmailService = createEmailService()) {
  const app = express();
  if (config.NODE_ENV === "production") app.set("trust proxy", 1);
  app.use(helmet());
  app.get("/logoo.png", (_request, response) => {
    response.sendFile(path.join(process.cwd(), "logoo.png"));
  });
  app.use(cors({ origin: config.CLIENT_URLS, credentials: true }));
  app.use(express.json({ limit: "32kb" }));
  app.use(cookieParser());
  app.use(requestTimeout);
  app.get("/api/auth/csrf", issueCsrfToken);
  app.use(csrfProtection);
  app.use(requestLogger);
  app.use(
    rateLimit(
      globalLimiter,
      (request) => `global:${request.ip}`,
      config.GLOBAL_RATE_LIMIT,
      config.GLOBAL_RATE_LIMIT_WINDOW_MS,
    ),
  );
  app.get("/health", (_request, response) => response.json({ status: "ok" }));
  app.get("/openapi.json", (_request, response) => response.json(openApiDocument));
  app.use("/docs/guides", (_request, response, next) => {
    response.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    next();
  }, express.static(path.join(process.cwd(), "docs")));
  app.use("/docs", (request, response, next) => {
    response.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    // Scalar's Express integration emits an inline module that bootstraps the
    // reference and imports its browser bundle from jsDelivr. Keep this
    // relaxed policy scoped to the documentation UI; API routes retain
    // Helmet's stricter default policy.
    response.set("Content-Security-Policy", scalarContentSecurityPolicy);
    const send = response.send.bind(response);
    response.send = ((body: unknown) => {
      if (typeof body === "string") {
        body = body.replace("</body>", `<script>${scalarSidebarScript}</script></body>`);
      }
      return send(body);
    }) as typeof response.send;
    void loadScalarReference().then((handler) => handler(request, response, next)).catch(next);
  });
  app.get("/ready", (_request, response) => {
    const ready = mongoose.connection.readyState === 1;
    response
      .status(ready ? 200 : 503)
      .json({ status: ready ? "ready" : "not_ready" });
  });
  const authService = new AuthService(
    new AuthCodeService(),
    new TokenService(),
    emailService,
  );
  const controller = new AuthController(authService);
  app.use("/api/auth", createAuthRouter(controller, globalLimiter));
  app.use("/api/logs", createLogRouter());
  app.use("/api/student", createStudentRouter());
  app.use("/api/categories", createCategoryRouter());
  app.use("/api/listings", createListingRouter());
  app.use("/api/applications", createApplicationRouter());
  app.use("/api/submissions", createSubmissionRouter());
  app.use("/api/notifications", createNotificationRouter());
  app.use("/api/admin", createAdminRouter());
  app.use("/api/admin/invitations", createInvitationRouter());
  app.use((_request, _response, next) =>
    next(new AppError(404, "Route not found", "NOT_FOUND")),
  );
  app.use(errorHandler);
  return app;
}
