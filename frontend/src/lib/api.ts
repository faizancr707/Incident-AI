import {
  Incident, LogEntry, MetricSeries, TraceSpan, Deployment,
  AIAgent, EvaluationMetric, KnowledgeEntry,
  ServiceHealth, IncidentReport,
} from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "/api";

/* ── Helpers ──────────────────────────────────────────── */

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

function getAuthHeaders(): HeadersInit {
  if (typeof window === "undefined") return {};
  const token = localStorage.getItem("auth_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function apiFetch<T = any>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeaders(),
      ...options?.headers,
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new ApiError(res.status, body.error || `Request failed: ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export function webhookAddress(provider:string, path?:string) {
  const base=new URL(API_BASE,typeof window!=="undefined"?window.location.origin:"http://localhost");
  return new URL(path || base.pathname.replace(/\/$/,"")+"/webhooks/"+provider,base).href;
}

/* ── Auth ─────────────────────────────────────────────── */

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: "owner" | "admin" | "engineer" | "viewer";
  team?: string;
}

export async function login(email: string, password: string): Promise<{ token: string; user: AuthUser }> {
  return apiFetch<{ token: string; user: AuthUser }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function register(
  name: string,
  email: string,
  password: string,
  team?: string
): Promise<{ token: string; user: AuthUser }> {
  return apiFetch<{ token: string; user: AuthUser }>("/auth/register", {
    method: "POST",
    body: JSON.stringify({ name, email, password, team }),
  });
}

export async function logout(): Promise<void> {
  await apiFetch("/auth/logout", { method: "POST" }).catch(() => {});
  localStorage.removeItem("auth_token");
}

export async function getMe(): Promise<{ user: AuthUser }> {
  return apiFetch<{ user: AuthUser }>("/auth/me");
}

/* ── Incidents ────────────────────────────────────────── */

export async function getIncidents(): Promise<Incident[]> {
  const incidents:Incident[]=[];
  let total=0;
  do {
    const page=await apiFetch<{incidents:Incident[];total:number}>(`/incidents?limit=100&offset=${incidents.length}`);
    incidents.push(...page.incidents);
    total=page.total;
    if(!page.incidents.length) break;
  } while(incidents.length<total);
  return [...new Map(incidents.map(i=>[i.id,i])).values()];
}

export async function getIncident(id: string): Promise<Incident> {
  const data = await apiFetch<{ incident: Incident }>(`/incidents/${id}`);
  return data.incident;
}

export async function startInvestigation(incidentId: string): Promise<unknown> {
  return apiFetch(`/incidents/${incidentId}/investigate`, { method: "POST" });
}

export interface CreateIncidentInput {
  title: string;
  service: string;
  severity?: "critical" | "high" | "medium" | "low";
  environment?: "production" | "staging" | "development";
  impact?: string;
  autoInvestigate?: boolean;
}

export async function createIncident(
  data: CreateIncidentInput
): Promise<{ success: boolean; incident: Incident; message: string }> {
  return apiFetch<{ success: boolean; incident: Incident; message: string }>("/incidents", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updateIncident(
  id: string,
  data: Partial<Incident>
): Promise<{ success: boolean; incident: Incident }> {
  return apiFetch<{ success: boolean; incident: Incident }>(`/incidents/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

/* ── Observability ────────────────────────────────────── */

export async function getLogs(params?: { service?: string; level?: string; search?: string }): Promise<LogEntry[]> {
  const qs = params ? "?" + new URLSearchParams(params as Record<string, string>).toString() : "";
  return (await apiFetch<{logs:LogEntry[]}>(`/logs${qs}`)).logs;
}

export async function getMetrics(): Promise<MetricSeries[]> {
  return (await apiFetch<{metrics:MetricSeries[]}>("/metrics")).metrics;
}

export async function getTraces(): Promise<TraceSpan[]> {
  return (await apiFetch<{traces:TraceSpan[]}>("/traces")).traces;
}

export async function getServices(): Promise<ServiceHealth[]> {
  return apiFetch<ServiceHealth[]>("/health/services");
}

/* ── KPI & Telemetry ─────────────────────────────────── */

export interface KpiMetrics {
  activeIncidents: number;
  criticalIncidents: number;
  mttd: number;
  mttr: number;
  investigationsRunning: number;
  aiAssistedResolutions: number;
  totalIncidents30d: number;
  aiAccuracy: number;
}

export async function getKpiMetrics(): Promise<KpiMetrics> {
  const data = await apiFetch<{ kpiMetrics: KpiMetrics }>("/metrics/kpi");
  return data.kpiMetrics;
}

export async function getServicesHealth(): Promise<ServiceHealth[]> {
  return apiFetch<ServiceHealth[]>("/health/services");
}

/* ── Reports ──────────────────────────────────────────── */

export async function getIncidentReport(incidentId: string): Promise<IncidentReport> {
  const data = await apiFetch<{ report: IncidentReport }>(`/reports/${incidentId}`);
  return data.report;
}

/* ── Investigations ──────────────────────────────────── */

export async function getInvestigation(incidentId: string): Promise<any> {
  const data = await apiFetch<{ investigation: any }>(`/investigations/${incidentId}`);
  return data.investigation;
}

export async function getInvestigationSteps(incidentId: string): Promise<any[]> {
  const data = await apiFetch<{ steps: any[] }>(`/investigations/${incidentId}/steps`);
  return data.steps;
}

export async function getInvestigationEvidence(incidentId: string): Promise<any[]> {
  const data = await apiFetch<{ evidence: any[] }>(`/investigations/${incidentId}/evidence`);
  return data.evidence;
}

export async function getInvestigationRootCause(incidentId: string): Promise<any> {
  const data = await apiFetch<{ rootCause: any }>(`/investigations/${incidentId}/root-cause`);
  return data.rootCause;
}

export async function askInvestigationQuestion(
  incidentId: string,
  question: string
): Promise<{ response: string; timestamp: string; agent: string; source?: string }> {
  return apiFetch<{ response: string; timestamp: string; agent: string; source?: string }>(
    `/investigations/${incidentId}/ask`,
    {
      method: "POST",
      body: JSON.stringify({ question }),
    }
  );
}

export async function startLiveInvestigation(incidentId: string): Promise<any> {
  return apiFetch<{ success: boolean; message: string; state: any }>(
    `/investigations/${incidentId}/run`,
    { method: "POST" }
  );
}

/* ── Intelligence ─────────────────────────────────────── */

export async function getDeployments(): Promise<Deployment[]> {
  return (await apiFetch<{deployments:Deployment[]}>("/deployments")).deployments;
}

export async function getAgents(): Promise<AIAgent[]> {
  return (await apiFetch<{agents:AIAgent[]}>("/agents")).agents;
}

export async function getEvaluations(): Promise<EvaluationMetric[]> {
  return (await apiFetch<{evaluations:EvaluationMetric[]}>("/evaluations")).evaluations;
}

export async function getKnowledgeEntries(): Promise<KnowledgeEntry[]> {
  return (await apiFetch<{knowledge:KnowledgeEntry[]}>("/knowledge")).knowledge;
}

/* ── Workflows & Integrations ────────────────────────── */

export async function getWorkflows(params?: {
  status?: string;
  type?: string;
  provider?: string;
  limit?: number;
  offset?: number;
}) {
  const query = new URLSearchParams();
  if (params?.status) query.set("status", params.status);
  if (params?.type) query.set("type", params.type);
  if (params?.provider) query.set("provider", params.provider);
  if (params?.limit) query.set("limit", params.limit.toString());
  if (params?.offset) query.set("offset", params.offset.toString());
  const qs = query.toString();
  return apiFetch<{ workflows: any[]; total: number }>(`/workflows${qs ? `?${qs}` : ""}`);
}

export async function getWorkflowById(id: string) {
  return apiFetch<{ workflow: any }>(`/workflows/${id}`);
}

export async function getWorkflowStats() {
  return apiFetch<any>("/workflows/stats");
}

export async function approveWorkflow(id: string) {
  return apiFetch<any>(`/workflows/${id}/approve`, { method: "POST" });
}

export async function retryWorkflow(id: string) {
  return apiFetch<any>(`/workflows/${id}/retry`, { method: "POST" });
}

export async function getIntegrations() {
  return apiFetch<{ integrations: any[] }>("/workflows/integrations/list");
}

export async function testIntegration(provider: string) {
  return apiFetch<any>(`/workflows/integrations/${provider}/test`, { method: "POST" });
}

export async function updateIntegration(idOrProvider: string, data: any) {
  return apiFetch<{ success: boolean; message?: string; integration: any }>(
    `/workflows/integrations/${idOrProvider}`,
    {
      method: "PUT",
      body: JSON.stringify(data),
    }
  );
}

/* ── Repository Connection ───────────────────────────── */

export interface ConnectedRepo {
  owner: string;
  repo: string;
  url: string;
  fullName: string;
  private: boolean;
  defaultBranch: string;
  description: string | null;
  language: string | null;
  stars: number;
  connectedAt: string;
  hasToken: boolean;
}

export interface ConnectRepoResponse {
  success: boolean;
  repo: ConnectedRepo;
  githubData: {
    name: string;
    full_name: string;
    private: boolean;
    default_branch: string;
    description: string | null;
    html_url: string;
    language: string | null;
    stargazers_count: number;
  };
}

export async function connectRepository(repoUrl: string, token?: string) {
  return apiFetch<ConnectRepoResponse>(
    "/workflows/integrations/github/connect-repo",
    {
      method: "POST",
      body: JSON.stringify({ repoUrl, token: token || undefined }),
    }
  );
}

export async function getConnectedRepos() {
  return apiFetch<{ repos: ConnectedRepo[] }>(
    "/workflows/integrations/github/repos"
  );
}

export async function disconnectRepository(owner: string, repo: string) {
  return apiFetch<{ success: boolean; message: string }>(
    `/workflows/integrations/github/repos/${owner}/${repo}`,
    { method: "DELETE" }
  );
}
