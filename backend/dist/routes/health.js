"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.healthRoutes = void 0;
const express_1 = require("express");
const db_1 = require("../db");
const observability_1 = require("./observability");
exports.healthRoutes = (0, express_1.Router)();
exports.healthRoutes.get("/", async (_req, res) => {
    try {
        await (0, db_1.readRecord)("health", "probe");
        res.json({ status: "ok", database: db_1.pool ? "postgresql" : "sqlite", uptime: process.uptime(), timestamp: new Date().toISOString() });
    }
    catch {
        res.status(503).json({ status: "unavailable", database: "disconnected" });
    }
});
exports.healthRoutes.use("/services", (0, observability_1.observationRoutes)("serviceHealth"));
//# sourceMappingURL=health.js.map