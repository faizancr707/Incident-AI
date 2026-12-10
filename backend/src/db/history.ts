import { pool } from "./index";

// Older workspaces can contain relational investigation records created before
// the graph started storing its complete state between stages.
export async function readInvestigationHistory(incidentId: string) {
  if (!pool) return null;
  const { rows } = await pool.query(
    `SELECT v.* FROM investigations v JOIN incidents i ON i.id=v.incident_id
     WHERE i.incident_id=$1 ORDER BY v.started_at DESC LIMIT 1`,
    [incidentId],
  );
  const run = rows[0];
  if (!run) return null;
  const [steps, evidence, causes] = await Promise.all([
    pool.query(
      `SELECT step_name AS id,agent_name AS agent,status,description,findings,
      started_at AS "startedAt",completed_at AS "completedAt" FROM investigation_steps
      WHERE investigation_id=$1 ORDER BY step_order`,
      [run.id],
    ),
    pool.query(
      `SELECT id,type,title,description,source,timestamp,data,confidence::float FROM evidence
      WHERE investigation_id=$1 ORDER BY timestamp`,
      [run.id],
    ),
    pool.query(
      `SELECT summary,confidence::float,recommendation,contributing_factors AS "contributingFactors"
      FROM root_cause_analyses WHERE investigation_id=$1 ORDER BY created_at DESC LIMIT 1`,
      [run.id],
    ),
  ]);
  return {
    incidentId,
    currentStep: run.current_step || run.status,
    steps: steps.rows,
    evidence: evidence.rows,
    hypotheses: [],
    agentMessages: [],
    metadata: { ...run.metadata, startedAt: run.started_at },
    rootCause:
      causes.rows[0] ||
      (run.root_cause
        ? {
            summary: run.root_cause,
            confidence: run.confidence,
            contributingFactors: [],
          }
        : null),
  };
}

export async function readSavedReport(id: string) {
  if (!pool) return null;
  const result = await pool.query(
    `SELECT r.* FROM incident_reports r JOIN incidents i ON i.id=r.incident_id
    WHERE i.incident_id=$1 ORDER BY generated_at DESC LIMIT 1`,
    [id],
  );
  return result.rows[0] || null;
}
