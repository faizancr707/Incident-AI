import { Router } from "express";
import { requirePermission } from "../middleware/auth";
import { z } from "zod";
import { route } from "../lib/route";
import { patchRecord,readRecord, saveRecord } from "../db";
export const settingsRoutes = Router();
const settings = z.object({
  workspace: z.string().max(255),
  environment: z.enum([
    "Production",
    "Staging",
    "Development",
    "All Environments",
  ]),
  history: z.string().max(100),
  telemetry: z.string().max(100),
  model: z.enum(["gpt-4o-mini", "gpt-4o"]),
  temperature: z.number().min(0).max(1),
  maxTokens: z.number().int().min(1).max(4096),
  embedding: z.string().max(100),
  autoIndex: z.boolean(),
  critical: z.boolean(),
  approvals: z.boolean(),
  digest: z.boolean(),
});
const defaults = {
  workspace: "",
  environment: "Production",
  history: "90 Days",
  telemetry: "14 Days",
  model: "gpt-4o-mini",
  temperature: 0.2,
  maxTokens: 350,
  embedding: "text-embedding-3-small",
  autoIndex: false,
  critical: false,
  approvals: false,
  digest: false,
};
settingsRoutes.get(
  "/",
  route(async (_req, res) => {
    res.json({ ...defaults, ...(await readRecord("settings", "workspace")) });
  }),
);
settingsRoutes.put(
  "/",
  requirePermission("settings", "update"),
  route(async (req, res) => {
    const data = settings.parse(req.body);
    await saveRecord("settings", "workspace", data);
    res.json(data);
  }),
);
function guideProgress(row:Record<string,unknown> | null) {
  const completed=new Set<string>(Array.isArray(row?.completed)? row.completed : []);
  for(const [key,value] of Object.entries(row || {})){
    if(key.startsWith("lesson:")){const id=key.slice(7);if(value)completed.add(id);else completed.delete(id);}
  }
  return {completed:[...completed]};
}
settingsRoutes.patch("/guide/:lesson",route(async(req,res)=>{
  const lesson=z.string().regex(/^[a-z0-9-]{1,60}$/).parse(req.params.lesson);
  const {done}=z.object({done:z.boolean()}).parse(req.body);
  const id=req.user!.id;
  await saveRecord("guide",id,{completed:[]},true);
  res.json(guideProgress(await patchRecord("guide",id,{["lesson:"+lesson]:done})));
}));
settingsRoutes.get(
  "/guide",
  route(async (req, res) => {
    res.json(guideProgress(await readRecord("guide",req.user!.id)));
  }),
);
settingsRoutes.put(
  "/guide",
  route(async (req, res) => {
    const data = z
      .object({ completed: z.array(z.string().min(1).max(60)).max(100) })
      .parse(req.body);
    await saveRecord("guide", req.user!.id, data);
    res.json(data);
  }),
);
