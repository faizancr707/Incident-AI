import { listRecords, patchRecord, readRecord, saveRecord } from "../db";
import type {
  WorkflowExecution,
  WorkflowStats,
  IntegrationConfig,
} from "./types";

const events = {
  github: [
    "push",
    "pull_request",
    "pull_request_review",
    "check_suite",
    "check_run",
    "deployment",
    "deployment_status",
  ],
  gitlab: ["push", "merge_request", "pipeline", "deployment", "tag_push"],
  vercel: ["deployment", "deployment_status", "deployment_ready"],
};
const catalog: IntegrationConfig[] = Object.entries(events).map(
  ([provider, events]) => ({
    id: "integration-" + provider,
    provider: provider as IntegrationConfig["provider"],
    name:
      provider === "github"
        ? "GitHub"
        : provider === "gitlab"
          ? "GitLab"
          : "Vercel",
    enabled: false,
    webhookUrl: "/api/webhooks/" + provider,
    events,
    status: "inactive",
    metadata: {},
  }),
);
class WorkflowStore {
  async create(execution: WorkflowExecution) {
    await saveRecord("workflows", execution.id, execution, true);
    return execution;
  }
  get(id: string) {
    return readRecord<WorkflowExecution>("workflows", id);
  }
  async getAll() {
    return (await listRecords<WorkflowExecution>("workflows")).sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }
  update(id: string, changes: Partial<WorkflowExecution>) {
    return patchRecord("workflows", id, { ...changes, updatedAt: new Date() });
  }
  async getStats(): Promise<WorkflowStats> {
    const rows = await this.getAll();
    const stats: WorkflowStats = {
      total: rows.length,
      running: 0,
      completed: 0,
      failed: 0,
      waitingApproval: 0,
      avgDuration: 0,
      byType: {
        ci_cd_pipeline: 0,
        code_review: 0,
        failure_analysis: 0,
        deploy_monitor: 0,
      },
      byProvider: {},
      recentExecutions: rows.slice(0, 10),
    };
    const durations: number[] = [];
    for (const row of rows) {
      stats.byType[row.workflowType]++;
      const provider = row.triggerEvent.provider;
      stats.byProvider[provider] = (stats.byProvider[provider] || 0) + 1;
      if (row.status === "waiting_approval") stats.waitingApproval++;
      if (
        row.status === "completed" ||
        row.status === "failed" ||
        row.status === "running"
      )
        stats[row.status]++;
      if (row.status === "completed" && row.completedAt)
        durations.push(
          new Date(row.completedAt).getTime() -
            new Date(row.createdAt).getTime(),
        );
    }
    if (durations.length)
      stats.avgDuration = Math.round(
        durations.reduce((a, b) => a + b, 0) / durations.length,
      );
    return stats;
  }
  async getIntegrations() {
    const all = new Map(catalog.map((item) => [item.id, item]));
    for (const item of await listRecords<IntegrationConfig>("integrations"))
      all.set(item.id, item);
    return [...all.values()];
  }
  async getIntegration(provider: string) {
    const id = "integration-" + provider.replace(/^integration-/, "");
    return (
      (await readRecord<IntegrationConfig>("integrations", id)) ||
      catalog.find((item) => item.id === id)
    );
  }
  async recordDelivery(provider:string) {
    const config=await this.getIntegration(provider);
    if (!config) return;
    await saveRecord("integrations",config.id,config,true);
    await patchRecord("integrations",config.id,{lastEventAt:new Date(),enabled:true,status:"active"});
  }
  async updateIntegration(key: string, changes: Record<string, any>) {
    const provider = key.replace(/^integration-/, "");
    const existing = await this.getIntegration(provider);
    const id = "integration-" + provider;
    const enabled =
      changes.enabled ??
      (changes.status
        ? ["active", "connected"].includes(changes.status)
        : (existing?.enabled ?? false));
    const item = {
      ...existing,
      id,
      provider,
      name: changes.name || existing?.name || provider,
      enabled,
      status: enabled ? "active" : "inactive",
      webhookSecret:
        changes.webhookSecret ?? changes.secret ?? existing?.webhookSecret,
      webhookUrl: changes.webhookUrl ?? existing?.webhookUrl ?? "",
      events: changes.events ?? existing?.events ?? [],
      lastEventAt: changes.lastEventAt ?? existing?.lastEventAt,
      metadata: {
        ...existing?.metadata,
        ...changes.config,
        ...changes.metadata,
        ...(changes.enabled!==undefined || changes.status!==undefined ? {acceptDeliveries:enabled}:{}),
      },
    } as IntegrationConfig;
    await saveRecord("integrations", id, item);
    return item;
  }
}
export const workflowStore = new WorkflowStore();
