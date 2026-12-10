import "dotenv/config";
import { settingsRoutes } from "./routes/settings";
import { waitForRedis } from "./workflows/redis";
import { startWorker } from "./workflows/queue";
import { executeWorkflow } from "./workflows/engine";
import { WorkflowEvent } from "./workflows/types";
import { initializeDatabase } from "./db";
import { ZodError } from "zod";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import morgan from "morgan";
import { setupTelemetry } from "./telemetry/setup";
import { logger } from "./lib/logger";
import { authMiddleware, requireAuth } from "./middleware/auth";
import { authRoutes } from "./routes/auth";
import { incidentRoutes } from "./routes/incidents";
import { investigationRoutes } from "./routes/investigations";
import { agentRoutes } from "./routes/agents";
import { metricsRoutes } from "./routes/metrics";
import { logRoutes } from "./routes/logs";
import { traceRoutes } from "./routes/traces";
import { deploymentRoutes } from "./routes/deployments";
import { knowledgeRoutes } from "./routes/knowledge";
import { evaluationRoutes } from "./routes/evaluations";
import { healthRoutes } from "./routes/health";
import { webhookRoutes } from "./routes/webhooks";
import { workflowRoutes, integrationRoutes } from "./routes/workflows";
import { reportRoutes } from "./routes/reports";

// Initialize OpenTelemetry before anything else
setupTelemetry();

const app = express();
const PORT = Number(process.env.PORT || process.env.BACKEND_PORT || 3001);

/* ── CORS Configuration ─────────────────────────────────── */
const rawOrigins = process.env.FRONTEND_URL || "http://localhost:3000,http://localhost:3002";
const allowedOrigins = rawOrigins.split(",").map((o) => o.trim());

/* ── Middleware ─────────────────────────────────────────── */
app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(null, false);
      }
    },
    credentials: true,
  })
);
app.use(compression());
app.use(express.json({ limit: "10mb", verify(req, _res, bytes) { if(req.url?.startsWith("/api/webhooks/")) (req as any).rawBody=bytes; } }));
app.use(morgan("combined", { stream: { write: (msg) => logger.info(msg.trim()) } }));
app.use(authMiddleware); // Extract user from token on every request

/* ── Routes ────────────────────────────────────────────── */
app.use("/api/auth", authRoutes);           // Public: login/logout/me
app.use("/api/health", healthRoutes);       // Public: health check
app.use("/api/webhooks", webhookRoutes);
app.use("/api", requireAuth);
app.use("/api/settings", settingsRoutes);
app.use("/api/workflows", workflowRoutes);
app.use("/api/integrations", integrationRoutes);
app.use("/api/incidents", incidentRoutes);
app.use("/api/investigations", investigationRoutes);
app.use("/api/agents", agentRoutes);
app.use("/api/metrics", metricsRoutes);
app.use("/api/logs", logRoutes);
app.use("/api/traces", traceRoutes);
app.use("/api/deployments", deploymentRoutes);
app.use("/api/knowledge", knowledgeRoutes);
app.use("/api/evaluations", evaluationRoutes);
app.use("/api/reports", reportRoutes);

/* ── Error Handler ─────────────────────────────────────── */
app.use((err: Error, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if(err instanceof ZodError) { res.status(400).json({error:err.issues.map(i=>i.message).join(", ")}); return; }
  logger.error("Unhandled error", { error: err.message, stack: err.stack, path: req.path });
  res.status(500).json({ error: "Internal server error", requestId: req.headers["x-request-id"] });
});

/* ── Start ─────────────────────────────────────────────── */
Promise.all([initializeDatabase(),waitForRedis()]).then(() => {
  startWorker(async job => {await executeWorkflow(job.data as WorkflowEvent);});
  return app.listen(PORT, () => logger.info(`API listening on port ${PORT}`));
}).catch(error => {
  logger.error("Database initialization failed", {error:error.message}); process.exit(1);
});

export default app;
