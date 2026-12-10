"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.pool = void 0;
exports.initializeDatabase = initializeDatabase;
exports.listRecords = listRecords;
exports.readRecord = readRecord;
exports.saveRecord = saveRecord;
exports.patchRecord = patchRecord;
exports.deleteRecord = deleteRecord;
const pg_1 = require("pg");
exports.pool = process.env.DATABASE_URL
    ? new pg_1.Pool({
        connectionString: process.env.DATABASE_URL,
        connectionTimeoutMillis: 5000,
    })
    : null;
const recordsDDL = `CREATE TABLE IF NOT EXISTS app_records (
  collection TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL,
  PRIMARY KEY (collection, id)
)`;
let local;
async function initializeDatabase() {
    if (exports.pool) {
        await exports.pool.query(recordsDDL);
    }
    else {
        const { DatabaseSync } = await Promise.resolve().then(() => __importStar(require("node:sqlite")));
        local = new DatabaseSync(process.env.SQLITE_PATH || "incident.sqlite");
        local.exec(recordsDDL);
    }
}
// PostgreSQL and standalone mode share the same wire records. Updates to different
// fields merge inside the database, so concurrent writes do not replace each other.
async function listRecords(collection) {
    const rows = exports.pool
        ? (await exports.pool.query("SELECT data FROM app_records WHERE collection=$1 ORDER BY id", [collection])).rows
        : local
            .prepare("SELECT data FROM app_records WHERE collection=? ORDER BY id")
            .all(collection);
    return rows.map((r) => JSON.parse(String(r.data)));
}
async function readRecord(collection, id) {
    const row = exports.pool
        ? (await exports.pool.query("SELECT data FROM app_records WHERE collection=$1 AND id=$2", [collection, id])).rows[0]
        : local
            .prepare("SELECT data FROM app_records WHERE collection=? AND id=?")
            .get(collection, id);
    return row ? JSON.parse(String(row.data)) : null;
}
async function saveRecord(collection, id, value, insertOnly = false) {
    const args = [collection, id, JSON.stringify(value)];
    const conflict = insertOnly
        ? "DO NOTHING"
        : "DO UPDATE SET data=excluded.data";
    if (exports.pool) {
        const result = await exports.pool.query(`INSERT INTO app_records VALUES ($1,$2,$3) ON CONFLICT(collection,id) ${conflict}`, args);
        return result.rowCount === 1;
    }
    return (local
        .prepare(`INSERT INTO app_records VALUES (?,?,?) ON CONFLICT(collection,id) ${conflict}`)
        .run(...args).changes === 1);
}
async function patchRecord(collection, id, changes, expectedStatus) {
    if (exports.pool) {
        const r = await exports.pool.query("UPDATE app_records SET data=(data::jsonb || $3::jsonb)::text WHERE collection=$1 AND id=$2 AND ($4::text IS NULL OR data::jsonb->>'status'=$4) RETURNING data", [collection, id, JSON.stringify(changes), expectedStatus]);
        return r.rows[0] ? JSON.parse(r.rows[0].data) : null;
    }
    const row = local
        .prepare("SELECT data FROM app_records WHERE collection=? AND id=?")
        .get(collection, id);
    if (!row)
        return null;
    const previous = JSON.parse(String(row.data));
    if (expectedStatus && previous.status !== expectedStatus)
        return null;
    const value = { ...previous, ...changes };
    local
        .prepare("UPDATE app_records SET data=? WHERE collection=? AND id=?")
        .run(JSON.stringify(value), collection, id);
    return value;
}
async function deleteRecord(collection, id) {
    if (exports.pool)
        await exports.pool.query("DELETE FROM app_records WHERE collection=$1 AND id=$2", [
            collection,
            id,
        ]);
    else
        local
            .prepare("DELETE FROM app_records WHERE collection=? AND id=?")
            .run(collection, id);
}
//# sourceMappingURL=index.js.map