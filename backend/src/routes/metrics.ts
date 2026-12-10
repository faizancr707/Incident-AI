import { observationRoutes } from "./observability";
import { listIncidents } from "../db/incidents";
import { route } from "../lib/route";
export const metricsRoutes=observationRoutes("metrics");
function meanMinutes(values:number[]) {
  return values.length ? Math.round(values.reduce((a,b)=>a+b,0)/values.length/6000)/10 : null;
}
metricsRoutes.get("/kpi",route(async(_req,res)=>{
  const all=await listIncidents();
  const open=all.filter(i=>i.status!=="resolved");
  const resolved=all.filter(i=>i.resolvedAt);
  const intervals=(end:string,rows:any[])=>rows.filter(i=>i[end]).map(i=>new Date(i[end]).getTime()-new Date(i.startedAt).getTime()).filter(n=>n>=0);
  res.json({kpiMetrics:{activeIncidents:open.length,criticalIncidents:open.filter(i=>i.severity==="critical").length,
    investigationsRunning:all.filter(i=>i.aiInvestigation.active).length,aiAssistedResolutions:resolved.filter(i=>i.aiInvestigation.stage==="completed").length,
    totalIncidents30d:all.filter(i=>Date.parse(i.startedAt)>=Date.now()-30*86400000).length,
    mttd:meanMinutes(intervals("detectedAt",all)),mttr:meanMinutes(intervals("resolvedAt",resolved)),aiAccuracy:null}});
}));
