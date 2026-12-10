"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.incidentRoutes = void 0;
const express_1 = require("express");
const route_1 = require("../lib/route");
const zod_1 = require("zod");
const incidents_1 = require("../db/incidents");
const agents_1 = require("../ai/agents");
exports.incidentRoutes = (0, express_1.Router)();
const severity = zod_1.z.enum(["critical", "high", "medium", "low"]);
const environment = zod_1.z.enum(["production", "staging", "development"]);
const status = zod_1.z.enum([
    "detected",
    "investigating",
    "identified",
    "monitoring",
    "resolved",
]);
const filters = zod_1.z.object({
    severity: severity.optional(),
    environment: environment.optional(),
    status: status.optional(),
    service: zod_1.z.string().optional(),
    limit: zod_1.z.coerce.number().int().min(1).max(100).default(50),
    offset: zod_1.z.coerce.number().int().min(0).default(0),
});
exports.incidentRoutes.get("/", (0, route_1.route)(async (req, res) => {
    const { limit, offset, ...criteria } = filters.parse(req.query);
    const rows = (await (0, incidents_1.listIncidents)()).filter((row) => Object.entries(criteria).every(([key, value]) => row[key] === value));
    res.json({
        incidents: rows.slice(offset, offset + limit),
        total: rows.length,
        filters: { ...criteria, limit, offset },
    });
}));
exports.incidentRoutes.get("/:id", (0, route_1.route)(async (req, res) => {
    const incident = await (0, incidents_1.findIncident)(req.params.id);
    if (!incident)
        return res.status(404).json({ error: "Incident not found" });
    res.json({ incident });
}));
exports.incidentRoutes.post("/", (0, route_1.route)(async (req, res) => {
    const body = zod_1.z
        .object({
        title: zod_1.z.string().trim().min(3).max(500),
        service: zod_1.z.string().trim().min(1).max(255),
        severity: severity.default("high"),
        environment: environment.default("production"),
        impact: zod_1.z.string().optional(),
        autoInvestigate: zod_1.z.boolean().default(true),
    })
        .parse(req.body);
    const created = await (0, incidents_1.insertIncident)(body);
    if (body.autoInvestigate)
        await (0, agents_1.executeInvestigation)(created.id);
    res
        .status(201)
        .json({
        success: true,
        incident: await (0, incidents_1.findIncident)(created.id),
        message: "Incident created",
    });
}));
exports.incidentRoutes.patch("/:id", (0, route_1.route)(async (req, res) => {
    const changes = zod_1.z
        .object({
        status: status.optional(),
        severity: severity.optional(),
        assignee: zod_1.z.string().trim().optional(),
    })
        .strict()
        .parse(req.body);
    const incident = await (0, incidents_1.modifyIncident)(req.params.id, changes);
    if (!incident)
        return res.status(404).json({ error: "Incident not found" });
    res.json({ success: true, incident });
}));
exports.incidentRoutes.post("/:id/investigate", (0, route_1.route)(async (req, res) => {
    const id = req.params.id;
    if (!(await (0, incidents_1.findIncident)(id)))
        return res.status(404).json({ error: "Incident not found" });
    res.json({
        investigationId: `inv-${id}`,
        status: "started",
        state: await (0, agents_1.executeInvestigation)(id),
    });
}));
//# sourceMappingURL=incidents.js.map