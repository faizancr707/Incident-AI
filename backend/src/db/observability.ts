import { pool, listRecords } from "./index";

const queries: Record<string, string> = {
  deployments: `SELECT d.id,d.version,d.commit_hash AS "commitHash",d.author,d.message,s.name AS service,
    d.environment,d.status,d.deployed_at AS timestamp,d.files_changed AS "filesChanged",d.error_rate_before::float AS "errorRateBefore",
    d.error_rate_after::float AS "errorRateAfter",ARRAY(SELECT name FROM services WHERE id=ANY(d.services_affected)) AS "servicesAffected"
    FROM deployments d LEFT JOIN services s ON s.id=d.service_id ORDER BY d.deployed_at DESC`,
  agents: `SELECT id,agent_name AS name,status,task AS "currentTask",tools_used AS tools,started_at AS "lastExecution" FROM agent_executions ORDER BY started_at DESC`,
  knowledge: `SELECT id,title,type,summary,tags,created_at AS "createdAt",related_incidents AS "relatedIncidents" FROM knowledge_entries ORDER BY created_at DESC`,
  evaluations: `SELECT id,metric_name AS name,metric_value::float AS value,category,evaluated_at AS timestamp FROM evaluations ORDER BY evaluated_at DESC`,
};
export async function observations(kind: string) {
  if (pool && queries[kind]) return (await pool.query(queries[kind])).rows;
  return listRecords(kind);
}
