import { Router } from "express";
import { route } from "../lib/route";
import { z } from "zod";
import {
  insertIncident,
  findIncident,
  listIncidents,
  modifyIncident,
} from "../db/incidents";
import { executeInvestigation } from "../ai/agents";

export const incidentRoutes = Router();
const severity = z.enum(["critical", "high", "medium", "low"]);
const environment = z.enum(["production", "staging", "development"]);
const status = z.enum([
  "detected",
  "investigating",
  "identified",
  "monitoring",
  "resolved",
]);
const filters = z.object({
  severity: severity.optional(),
  environment: environment.optional(),
  status: status.optional(),
  service: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});
incidentRoutes.get(
  "/",
  route(async (req, res) => {
    const { limit, offset, ...criteria } = filters.parse(req.query);
    const rows = (await listIncidents()).filter((row) =>
      Object.entries(criteria).every(([key, value]) => row[key] === value),
    );
    res.json({
      incidents: rows.slice(offset, offset + limit),
      total: rows.length,
      filters: { ...criteria, limit, offset },
    });
  }),
);
incidentRoutes.get(
  "/:id",
  route(async (req, res) => {
    const incident = await findIncident(req.params.id as string);
    if (!incident) return res.status(404).json({ error: "Incident not found" });
    res.json({ incident });
  }),
);
incidentRoutes.post(
  "/",
  route(async (req, res) => {
    const body = z
      .object({
        title: z.string().trim().min(3).max(500),
        service: z.string().trim().min(1).max(255),
        severity: severity.default("high"),
        environment: environment.default("production"),
        impact: z.string().optional(),
        autoInvestigate: z.boolean().default(true),
      })
      .parse(req.body);
    const created = await insertIncident(body);
    if (body.autoInvestigate) await executeInvestigation(created.id);
    res
      .status(201)
      .json({
        success: true,
        incident: await findIncident(created.id),
        message: "Incident created",
      });
  }),
);
incidentRoutes.patch(
  "/:id",
  route(async (req, res) => {
    const changes = z
      .object({
        status: status.optional(),
        severity: severity.optional(),
        assignee: z.string().trim().optional(),
      })
      .strict()
      .parse(req.body);
    const incident = await modifyIncident(req.params.id as string, changes);
    if (!incident) return res.status(404).json({ error: "Incident not found" });
    res.json({ success: true, incident });
  }),
);
incidentRoutes.post(
  "/:id/investigate",
  route(async (req, res) => {
    const id = req.params.id as string;
    if (!(await findIncident(id)))
      return res.status(404).json({ error: "Incident not found" });
    res.json({
      investigationId: `inv-${id}`,
      status: "started",
      state: await executeInvestigation(id),
    });
  }),
);
