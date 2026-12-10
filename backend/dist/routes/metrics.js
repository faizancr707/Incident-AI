"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.metricsRoutes = void 0;
const observability_1 = require("./observability");
const incidents_1 = require("../db/incidents");
const route_1 = require("../lib/route");
exports.metricsRoutes = (0, observability_1.observationRoutes)("metrics");
function meanMinutes(values) {
    return values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length / 6000) / 10 : null;
}
exports.metricsRoutes.get("/kpi", (0, route_1.route)(async (_req, res) => {
    const all = await (0, incidents_1.listIncidents)();
    const open = all.filter(i => i.status !== "resolved");
    const resolved = all.filter(i => i.resolvedAt);
    const intervals = (end, rows) => rows.filter(i => i[end]).map(i => new Date(i[end]).getTime() - new Date(i.startedAt).getTime()).filter(n => n >= 0);
    res.json({ kpiMetrics: { activeIncidents: open.length, criticalIncidents: open.filter(i => i.severity === "critical").length,
            investigationsRunning: all.filter(i => i.aiInvestigation.active).length, aiAssistedResolutions: resolved.filter(i => i.aiInvestigation.stage === "completed").length,
            totalIncidents30d: all.filter(i => Date.parse(i.startedAt) >= Date.now() - 30 * 86400000).length,
            mttd: meanMinutes(intervals("detectedAt", all)), mttr: meanMinutes(intervals("resolvedAt", resolved)), aiAccuracy: null } });
}));
//# sourceMappingURL=metrics.js.map