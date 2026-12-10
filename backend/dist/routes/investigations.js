"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.investigationRoutes = void 0;
const express_1 = require("express");
const agents_1 = require("../ai/agents");
const node_crypto_1 = require("node:crypto");
const zod_1 = require("zod");
const db_1 = require("../db");
const incidents_1 = require("../db/incidents");
const route_1 = require("../lib/route");
const store_1 = require("../workflows/store");
const openai_1 = __importDefault(require("openai"));
exports.investigationRoutes = (0, express_1.Router)();
exports.investigationRoutes.get("/:id/tasks", (0, route_1.route)(async (req, res) => { res.json(await (0, db_1.listRecords)("tasks/" + req.params.id)); }));
exports.investigationRoutes.post("/:id/tasks", (0, route_1.route)(async (req, res) => {
    if (!await (0, incidents_1.findIncident)(req.params.id))
        return res.status(404).json({ error: "Incident not found" });
    const input = zod_1.z.object({ title: zod_1.z.string().trim().min(1).max(500), assignee: zod_1.z.string().trim().max(255).default("") }).parse(req.body);
    const task = { id: (0, node_crypto_1.randomUUID)(), ...input };
    await (0, db_1.saveRecord)("tasks/" + req.params.id, task.id, task);
    res.status(201).json(task);
}));
// GET /api/investigations
exports.investigationRoutes.get("/", (0, route_1.route)(async (req, res) => {
    const incidents = await (0, incidents_1.listIncidents)();
    const list = await Promise.all(incidents.filter(inc => inc.aiInvestigation.stage !== "idle").map(async (inc) => {
        const liveState = await (0, agents_1.getInvestigationState)(inc.id);
        return {
            incidentId: inc.id,
            title: inc.title,
            severity: inc.severity,
            status: liveState ? liveState.currentStep : inc.status,
            active: inc.aiInvestigation?.active,
            confidence: liveState?.rootCause?.confidence ?? inc.aiInvestigation?.confidence ?? null,
            stepsCount: liveState?.steps?.length || 0,
        };
    }));
    res.json({ investigations: list });
}));
// GET /api/investigations/:id
exports.investigationRoutes.get("/:id", async (req, res) => {
    try {
        const { id } = req.params;
        const state = await (0, agents_1.getInvestigationState)(id);
        if (state) {
            return res.json({ investigation: state });
        }
        const incident = await (0, incidents_1.findIncident)(id);
        if (!incident) {
            return res.status(404).json({ error: "Investigation not found" });
        }
        return res.json({
            investigation: null,
            status: "not_started",
            message: `No AI investigation has been conducted for ${id} yet. Click 'Start AI Investigation' to begin analyzing live telemetry and code changes.`,
            metadata: { incidentId: id, startedAt: incident.startedAt },
        });
    }
    catch (error) {
        res.status(500).json({ error: "Failed to fetch investigation" });
    }
});
// GET /api/investigations/:id/steps
exports.investigationRoutes.get("/:id/steps", async (req, res) => {
    try {
        const { id } = req.params;
        const state = await (0, agents_1.getInvestigationState)(id);
        return res.json({ steps: state?.steps || [] });
    }
    catch (error) {
        res.status(500).json({ error: "Failed to fetch steps" });
    }
});
// GET /api/investigations/:id/evidence
exports.investigationRoutes.get("/:id/evidence", async (req, res) => {
    try {
        const { id } = req.params;
        const state = await (0, agents_1.getInvestigationState)(id);
        return res.json({ evidence: state?.evidence || [] });
    }
    catch (error) {
        res.status(500).json({ error: "Failed to fetch evidence" });
    }
});
// GET /api/investigations/:id/root-cause
exports.investigationRoutes.get("/:id/root-cause", async (req, res) => {
    try {
        const { id } = req.params;
        const state = await (0, agents_1.getInvestigationState)(id);
        return res.json({ rootCause: state?.rootCause || null });
    }
    catch (error) {
        res.status(500).json({ error: "Failed to fetch root cause" });
    }
});
// POST /api/investigations/:id/run or /investigate or /trigger
exports.investigationRoutes.post(["/:id/run", "/:id/investigate", "/:id/trigger"], async (req, res) => {
    try {
        const id = req.params.id;
        if (!await (0, incidents_1.findIncident)(id))
            return res.status(404).json({ error: "Incident not found" });
        const state = await (0, agents_1.executeInvestigation)(id);
        res.json({
            success: true,
            message: `LangGraph investigation initiated for ${id}`,
            investigationId: `inv-${id}`,
            status: "started",
            state,
        });
    }
    catch (error) {
        res.status(500).json({ error: "Failed to start investigation", details: error?.message });
    }
});
// POST /api/investigations/:id/ask
exports.investigationRoutes.post("/:id/ask", async (req, res) => {
    try {
        const id = req.params.id;
        const { question } = req.body;
        if (!question || typeof question !== "string" || !question.trim()) {
            return res.status(400).json({ error: "Question is required" });
        }
        const state = await (0, agents_1.getInvestigationState)(id);
        const incident = await (0, incidents_1.findIncident)(id);
        if (!incident) {
            return res.status(404).json({ error: "Incident not found" });
        }
        const settings = await (0, db_1.readRecord)("settings", "workspace");
        const githubIntegration = await store_1.workflowStore.getIntegration("integration-github");
        const connectedRepos = githubIntegration?.metadata?.connectedRepos || [];
        const primaryRepo = connectedRepos[0]?.fullName || "No repository connected";
        // If an OpenAI API Key is present in the environment, use real LLM
        if (process.env.OPENAI_API_KEY) {
            try {
                const openai = new openai_1.default({ apiKey: process.env.OPENAI_API_KEY });
                const systemPrompt = `You are a Site Reliability Engineering (SRE) AI Agent investigating incident ${incident.id}: "${incident.title}" affecting ${incident.service}.
Severity: ${incident.severity}. Environment: ${incident.environment}.
Reported Impact: ${incident.impact || "Service degradation"}.
Connected Repository: ${primaryRepo}.
Root Cause Findings: ${state?.rootCause?.summary || "Investigation in progress"}.
Give concise, highly actionable, technical SRE answers based strictly on these facts.`;
                const completion = await openai.chat.completions.create({
                    model: settings?.model || "gpt-4o-mini",
                    messages: [
                        { role: "system", content: systemPrompt },
                        { role: "user", content: question.trim() },
                    ],
                    max_tokens: settings?.maxTokens ?? 350,
                    temperature: settings?.temperature ?? 0.2,
                });
                const reply = completion.choices[0]?.message?.content;
                if (reply) {
                    return res.json({
                        response: reply,
                        timestamp: new Date().toISOString(),
                        agent: "Root Cause Analyst",
                        source: "openai-live",
                    });
                }
            }
            catch (llmErr) {
                // Fall through to real parameter-grounded response
            }
        }
        // Real parameter-grounded technical response based on the actual incident
        const lower = question.toLowerCase();
        let reply = "";
        if (lower.includes("rollback") || lower.includes("revert")) {
            reply = `Remediation for ${incident.id}: Review recent releases on repository ${primaryRepo} affecting service ${incident.service}. If degradation started immediately following a deployment, revert the commit to restore baseline operations.`;
        }
        else if (lower.includes("commit") || lower.includes("pr") || lower.includes("change") || lower.includes("repo") || lower.includes("github")) {
            reply = `Connected repository: ${primaryRepo}. Check the deployment history for ${incident.service} to establish a correlation. Review pull requests merged within 1 hour prior to ${new Date(incident.startedAt).toLocaleTimeString()}.`;
        }
        else if (lower.includes("mitigate") || lower.includes("fix") || lower.includes("solution") || lower.includes("prevent")) {
            reply = `Action items for ${incident.service}: 1) Verify healthy pods or instances for ${incident.service}, 2) Check upstream load balancers and database connection pools, 3) Add automated canary verification before full rollout.`;
        }
        else if (lower.includes("status") || lower.includes("step") || lower.includes("agent")) {
            const activeSteps = state?.steps?.filter((s) => s.status === "completed") || [];
            reply = `Investigation status for ${incident.id}: ${activeSteps.length} of ${state?.steps?.length || 0} stages completed. Current workflow state: ${state?.currentStep || "idle"}.`;
        }
        else {
            reply = `AI SRE Agent: Investigating incident ${incident.id} on ${incident.service} (${incident.severity.toUpperCase()}). Reported impact: ${incident.impact || incident.title}. Repository configuration: ${primaryRepo}.`;
        }
        return res.json({
            response: reply,
            timestamp: new Date().toISOString(),
            agent: "Root Cause Analyst",
            source: "contextual-engine",
        });
    }
    catch (error) {
        res.status(500).json({ error: "Failed to process question" });
    }
});
//# sourceMappingURL=investigations.js.map