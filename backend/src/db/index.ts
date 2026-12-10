import { Pool } from "pg";
import type { DatabaseSync } from "node:sqlite";

export const pool = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      connectionTimeoutMillis: 5000,
    })
  : null;

const recordsDDL = `CREATE TABLE IF NOT EXISTS app_records (
  collection TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL,
  PRIMARY KEY (collection, id)
)`;
let local: DatabaseSync;
export async function initializeDatabase() {
  if (pool) {
    await pool.query(recordsDDL);
  } else {
    const { DatabaseSync } = await import("node:sqlite");
    local = new DatabaseSync(process.env.SQLITE_PATH || "incident.sqlite");
    local.exec(recordsDDL);
  }
}

// PostgreSQL and standalone mode share the same wire records. Updates to different
// fields merge inside the database, so concurrent writes do not replace each other.
export async function listRecords<T = any>(collection: string): Promise<T[]> {
  const rows = pool
    ? (
        await pool.query(
          "SELECT data FROM app_records WHERE collection=$1 ORDER BY id",
          [collection],
        )
      ).rows
    : local
        .prepare("SELECT data FROM app_records WHERE collection=? ORDER BY id")
        .all(collection);
  return rows.map((r) => JSON.parse(String(r.data)));
}
export async function readRecord<T = any>(
  collection: string,
  id: string,
): Promise<T | null> {
  const row = pool
    ? (
        await pool.query(
          "SELECT data FROM app_records WHERE collection=$1 AND id=$2",
          [collection, id],
        )
      ).rows[0]
    : local
        .prepare("SELECT data FROM app_records WHERE collection=? AND id=?")
        .get(collection, id);
  return row ? JSON.parse(String(row.data)) : null;
}
export async function saveRecord(
  collection: string,
  id: string,
  value: unknown,
  insertOnly = false,
) {
  const args = [collection, id, JSON.stringify(value)];
  const conflict = insertOnly
    ? "DO NOTHING"
    : "DO UPDATE SET data=excluded.data";
  if (pool) {
    const result = await pool.query(
      `INSERT INTO app_records VALUES ($1,$2,$3) ON CONFLICT(collection,id) ${conflict}`,
      args,
    );
    return result.rowCount === 1;
  }
  return (
    local
      .prepare(
        `INSERT INTO app_records VALUES (?,?,?) ON CONFLICT(collection,id) ${conflict}`,
      )
      .run(...args).changes === 1
  );
}
export async function patchRecord(
  collection: string,
  id: string,
  changes: object,
  expectedStatus?: string,
) {
  if (pool) {
    const r = await pool.query(
      "UPDATE app_records SET data=(data::jsonb || $3::jsonb)::text WHERE collection=$1 AND id=$2 AND ($4::text IS NULL OR data::jsonb->>'status'=$4) RETURNING data",
      [collection, id, JSON.stringify(changes),expectedStatus],
    );
    return r.rows[0] ? JSON.parse(r.rows[0].data) : null;
  }
  const row = local
    .prepare("SELECT data FROM app_records WHERE collection=? AND id=?")
    .get(collection, id);
  if (!row) return null;
  const previous=JSON.parse(String(row.data));
  if(expectedStatus && previous.status!==expectedStatus) return null;
  const value = { ...previous, ...changes };
  local
     .prepare("UPDATE app_records SET data=? WHERE collection=? AND id=?")
    .run(JSON.stringify(value), collection, id);
  return value;
}
export async function deleteRecord(collection: string, id: string) {
  if (pool)
    await pool.query("DELETE FROM app_records WHERE collection=$1 AND id=$2", [
      collection,
      id,
    ]);
  else
    local
      .prepare("DELETE FROM app_records WHERE collection=? AND id=?")
      .run(collection, id);
}
