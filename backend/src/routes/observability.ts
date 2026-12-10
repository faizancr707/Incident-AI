import { randomUUID } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { observations } from "../db/observability";
import { saveRecord } from "../db";
import { requirePermission } from "../middleware/auth";
import { route } from "../lib/route";

const text = z.string().trim().min(1);
const environment = z
  .enum(["production", "staging", "development"])
  .default("production");
const schemas = {
  logs: z.object({
    service: text,
    environment,
    level: z.enum(["ERROR", "WARN", "INFO", "DEBUG", "TRACE"]),
    message: text,
    timestamp: z.string().datetime({ offset: true }),
    traceId: z.string().optional(),
  }),
  traces: z.object({
    service: text,
    environment,
    traceId: text,
    operation: text,
    status: z.enum(["ok", "error", "timeout"]),
    duration: z.number().nonnegative(),
    timestamp: z.string().datetime({ offset: true }),
    startTime: z.number().optional(),
    parentId: z.string().optional(),
  }),
  metrics: z.object({
    service: text,
    environment,
    name: text,
    unit: text,
    data: z
      .array(
        z.object({
          timestamp: z.string().datetime({ offset: true }),
          value: z.number(),
        }),
      )
      .min(1),
  }),
  serviceHealth: z.object({
    name: text,
    environment,
    status: z.enum(["healthy", "degraded", "down"]),
    latencyP99: z.number().nonnegative().optional(),
    errorRate: z.number().min(0).max(100).optional(),
    uptime: z.number().min(0).max(100).optional(),
    requestRate: z.number().nonnegative().optional(),
    dependencies: z.array(text).default([]),
  }),
};
export function observationRoutes(kind: string) {
  const router = Router();
  router.get(
    "/",
    route(async (req, res) => {
      const rows = (await observations(kind)).filter(
        (row) =>
          (!req.query.service || row.service === req.query.service) &&
          (!req.query.level || row.level === req.query.level) &&
          (!req.query.search ||
            String(row.message)
              .toLowerCase()
              .includes(String(req.query.search).toLowerCase())),
      );
      res.json(kind === "serviceHealth" ? rows : { [kind]: rows });
    }),
  );
  const schema = schemas[kind as keyof typeof schemas];
  if (schema)
    router.post(
      "/",
      requirePermission("incidents", "create"),
      route(async (req, res) => {
        const data = schema.parse(req.body);
        const id =
          "name" in data && kind === "serviceHealth"
            ? JSON.stringify([data.environment, data.name])
            : randomUUID();
        await saveRecord(kind, id, {
          ...data,
          id,
          ...("data" in data
            ? { current: data.data[data.data.length - 1].value }
            : {}),
        });
        res.status(201).json({ id });
      }),
    );
  if (kind === "agents")
    router.get(
      "/:id",
      route(async (req, res) => {
        const agent = (await observations(kind)).find(
          (a) => a.id === req.params.id,
        );
        if (!agent) return res.status(404).json({ error: "Agent not found" });
        res.json({ agent });
      }),
    );
  return router;
}
