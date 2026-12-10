import { Router } from "express";
import { readSavedReport } from "../db/history";
import { findIncident,listIncidents } from "../db/incidents";
import { getInvestigationState } from "../ai/agents";

export const reportRoutes = Router();

// GET /api/reports — List all available incident reports
reportRoutes.get("/", async (req, res) => {
  try {
    const incidents = await listIncidents();
    const reports = incidents.map((inc: any) => ({
      incidentId: inc.id,
      title: inc.title,
      service: inc.service,
      severity: inc.severity,
      status: inc.status,
      startedAt: inc.startedAt,
      resolvedAt: inc.resolvedAt,
    }));
    res.json({ reports });
  } catch (error) {
    res.status(500).json({ error: "Failed to list reports" });
  }
});

// GET /api/reports/:incidentId — Generate/fetch incident postmortem report
reportRoutes.get("/:incidentId", async (req, res) => {
  try {
    const { incidentId } = req.params;

    const incident = await findIncident(incidentId);
    if (!incident) {
      return res.status(404).json({ error: "Incident not found" });
    }

    // Try to get live investigation state first
    const [liveState,saved] = await Promise.all([getInvestigationState(incidentId),readSavedReport(incidentId)]);

    const timeline = [
      { timestamp: incident.startedAt, event: `Incident ${incident.id} detected on ${incident.service}.` },
      ...(liveState?.steps
        ?.filter((s: any) => s.status === "completed")
        ?.map((s: any) => ({
          timestamp: s.completedAt || incident.startedAt,
          event: `${s.agent}: ${s.findings?.join("; ") || "Stage completed"}`,
        })) || []),
      ...(incident.resolvedAt
        ? [{ timestamp: incident.resolvedAt, event: `Incident marked as resolved.` }]
        : []),
    ];

    return res.json({
      report: {
        incidentId: incident.id, status:incident.status, startedAt:incident.startedAt,
        executiveSummary: saved?.executive_summary ?? `Incident ${incident.id} (${incident.title}) affected ${incident.service} in ${incident.environment}. ${incident.impact || "Service degradation reported."}`,
        impact: {
          description: incident.impact || "Service degradation reported.",
          requestsAffected: incident.impactedRequests ?? null,
          usersAffected: null,
          revenueImpact: null,
          ...saved?.impact,
        },
        timeline:saved?.timeline?.length?saved.timeline:timeline,
        rootCause: liveState?.rootCause || null,
        resolution: {
          steps: incident.status === "resolved"
            ? ["Incident marked resolved"]
            : ["Incident mitigation and investigation in progress"],
          resolvedBy: incident.status==="resolved" ? incident.assignee : null,
          resolvedAt: incident.resolvedAt || null,
          ...saved?.resolution,
        },
        prevention: saved?.prevention ?? (liveState?.rootCause?.recommendation ? [liveState.rootCause.recommendation] : []),
        aiInvestigationTrace: liveState?.steps || [],
        confidence: saved?.confidence != null ? Number(saved.confidence) : liveState?.rootCause?.confidence ?? null,
        limitations: saved?.limitations ?? [
          "Report generated from live telemetry and investigation records.",
        ],
        sourceReferences: (saved?.source_references || []).filter((r:{url?:string})=>r && /^https?:\/\//i.test(r.url || "")),
      },
    });
  } catch (error) {
    res.status(500).json({ error: "Failed to generate incident report" });
  }
});
