import { Router } from "express";
import { pool, readRecord } from "../db";
import { observationRoutes } from "./observability";
export const healthRoutes=Router();
healthRoutes.get("/",async(_req,res)=>{
  try {
    await readRecord("health","probe");
    res.json({status:"ok",database:pool?"postgresql":"sqlite",uptime:process.uptime(),timestamp:new Date().toISOString()});
  } catch { res.status(503).json({status:"unavailable",database:"disconnected"}); }
});
healthRoutes.use("/services",observationRoutes("serviceHealth"));
