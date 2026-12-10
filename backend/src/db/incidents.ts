import { randomUUID } from "node:crypto";
import {
  listRecords,
  readRecord,
  saveRecord,
  patchRecord,
  pool,
} from "./index";

const select = `SELECT i.incident_id AS id, i.title, i.severity, i.status, i.environment,
  s.name AS service, i.started_at AS "startedAt", i.detected_at AS "detectedAt", i.resolved_at AS "resolvedAt",
  i.impact, i.impacted_requests AS "impactedRequests", COALESCE(i.metadata->>'assignee',u.name) AS assignee,
  i.deployment_version AS "deploymentVersion", i.tags, COALESCE(i.metadata->'aiInvestigation',
    (SELECT jsonb_build_object('active',v.status='running','stage',COALESCE(v.current_step,v.status),'progress',v.progress,'confidence',v.confidence)
     FROM investigations v WHERE v.incident_id=i.id ORDER BY v.started_at DESC LIMIT 1)) AS "aiInvestigation",
  ARRAY(SELECT name FROM services WHERE id=ANY(i.affected_services)) AS "affectedServices"
  FROM incidents i LEFT JOIN services s ON s.id=i.service_id LEFT JOIN users u ON u.id=i.assignee_id`;

function present(row: any) {
  if (!row) return null;
  return {
    ...row,
    service: row.service || "Unspecified",
    tags: row.tags || [],
    affectedServices: row.affectedServices?.length
      ? row.affectedServices
      : [row.service].filter(Boolean),
    duration: Math.max(
      0,
      Math.floor(
        ((row.resolvedAt ? Date.parse(row.resolvedAt) : Date.now()) -
          new Date(row.startedAt).getTime()) /
          60000,
      ),
    ),
    aiInvestigation: row.aiInvestigation || {
      active: false,
      stage: "idle",
      progress: 0,
    },
  };
}
export async function listIncidents() {
  const rows = pool
    ? (await pool.query(select + " ORDER BY i.started_at DESC")).rows
    : await listRecords("incidents");
  return rows
    .map(present)
    .sort(
      (a, b) =>
        new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime(),
    );
}
export async function findIncident(id: string) {
  return present(
    pool
      ? (await pool.query(select + " WHERE i.incident_id=$1", [id])).rows[0]
      : await readRecord("incidents", id),
  );
}
export async function insertIncident(input: {
  title: string;
  service: string;
  environment: string;
  severity: string;
  impact?: string;
}) {
  const id = "INC-" + randomUUID().slice(0, 13).toUpperCase();
  const now = new Date().toISOString();
  if (!pool) {
    await saveRecord(
      "incidents",
      id,
      {
        id,
        title: input.title,
        service: input.service,
        severity: input.severity,
        environment: input.environment,
        impact: input.impact || "",
        status: "detected",
        startedAt: now,
        detectedAt: now,
        impactedRequests: null,
        assignee: null,
      },
      true,
    );
  } else {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
        input.service,
      ]);
      let service = (
        await client.query(
          "SELECT id FROM services WHERE name=$1 AND workspace_id IS NULL LIMIT 1",
          [input.service],
        )
      ).rows[0];
      if (!service)
        service = (
          await client.query(
            "INSERT INTO services (name) VALUES ($1) RETURNING id",
            [input.service],
          )
        ).rows[0];
      await client.query(
        `INSERT INTO incidents (incident_id,title,service_id,environment,severity,impact,impacted_requests)
        VALUES ($1,$2,$3,$4,$5,$6,NULL)`,
        [
          id,
          input.title,
          service.id,
          input.environment,
          input.severity,
          input.impact || "",
        ],
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  return findIncident(id);
}
export async function modifyIncident(
  id: string,
  changes: {
    status?: string;
    severity?: string;
    assignee?: string;
    aiInvestigation?: object;
  },
) {
  if (!pool) {
    const previous = await findIncident(id);
    if (!previous) return null;
    const resolved = changes.status
      ? {
          resolvedAt:
            changes.status === "resolved"
              ? previous.resolvedAt || new Date().toISOString()
              : null,
        }
      : {};
    return present(
      await patchRecord("incidents", id, { ...changes, ...resolved }),
    );
  }
  const { status, severity, ...metadata } = changes;
  await pool.query(
    `UPDATE incidents SET status=COALESCE($2,status), severity=COALESCE($3,severity),
    resolved_at=CASE WHEN $2='resolved' THEN COALESCE(resolved_at,NOW()) WHEN $2 IS NOT NULL THEN NULL ELSE resolved_at END,
    metadata=COALESCE(metadata,'{}') || $4::jsonb, updated_at=NOW() WHERE incident_id=$1`,
    [id, status, severity, JSON.stringify(metadata)],
  );
  return findIncident(id);
}
