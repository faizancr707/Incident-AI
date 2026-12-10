"use client";
import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Network,
  Layers,
  Clock,
  BrainCircuit,
  GitBranch,
} from "lucide-react";
import {
  apiFetch,
  getIncident,
  getInvestigation,
  getServicesHealth,
  startInvestigation,
  updateIncident,
  askInvestigationQuestion,
} from "@/lib/api";
import { RequestState } from "@/components/ui/request-state";
import { TabNavigation } from "@/components/ui/tab-navigation";

const tabs = [
  { id: "overview", label: "Overview", icon: Activity },
  { id: "services", label: "Service Map", icon: Network },
  { id: "graph", label: "Evidence Graph", icon: GitBranch },
  { id: "evidence", label: "Evidence Cards", icon: Layers },
  { id: "timeline", label: "Timeline", icon: Clock },
  { id: "cause", label: "Root Cause Analysis", icon: BrainCircuit },
];
const button =
  "rounded-lg border border-porcelain-300 bg-white px-3 py-2 text-sm font-semibold text-graphite-800 hover:border-graphite-500 disabled:opacity-50";
const panel =
  "workspace-panel min-w-0 rounded-xl border border-porcelain-300 bg-white p-4 sm:p-6 space-y-4";
type Task = { id: string; title: string; assignee: string };
export function InvestigationView({
  id,
  workspace = false,
}: {
  id: string;
  workspace?: boolean;
}) {
  const client = useQueryClient();
  const [tab, setTab] = useState(workspace ? "services" : "overview");
  const [paused, setPaused] = useState(false);
  const [showAgent, setShowAgent] = useState(true);
  const [showSteps, setShowSteps] = useState(true);
  const [filter, setFilter] = useState("");
  const [question, setQuestion] = useState("");
  const [task, setTask] = useState("");
  const [assignee, setAssignee] = useState("");
  const [chat, setChat] = useState<{ q: string; a: string }[]>([]);
  const incident = useQuery({
    queryKey: ["incident", id],
    queryFn: () => getIncident(id),
    refetchInterval: paused ? false : 5000,
  });
  const investigation = useQuery({
    queryKey: ["investigation", id],
    queryFn: () => getInvestigation(id),
    refetchInterval: paused ? false : 3000,
  });
  const services = useQuery({
    queryKey: ["servicesHealth"],
    queryFn: getServicesHealth,
  });
  const tasks = useQuery({
    queryKey: ["tasks", id],
    queryFn: () => apiFetch<Task[]>("/investigations/" + id + "/tasks"),
    enabled: workspace,
  });
  const action = useMutation({
    mutationFn: async (name: "start" | "resolve") => {
      if (name === "start") await startInvestigation(id);
      else await updateIncident(id, { status: "resolved" });
    },
    onSuccess: async () => {
      await Promise.all([
        incident.refetch(),
        investigation.refetch(),
        client.invalidateQueries({ queryKey: ["incidents"] }),
        client.invalidateQueries({ queryKey: ["kpiMetrics"] }),
        client.invalidateQueries({ queryKey: ["report", id] }),
      ]);
    },
  });
  const ask = useMutation({
    mutationFn: (q: string) => askInvestigationQuestion(id, q),
    onSuccess: (data, q) => {
      setChat((prev) => [...prev, { q, a: data.response }]);
      setQuestion("");
    },
  });
  const addTask = useMutation({
    mutationFn: () =>
      apiFetch("/investigations/" + id + "/tasks", {
        method: "POST",
        body: JSON.stringify({ title: task, assignee }),
      }),
    onSuccess: () => {
      setTask("");
      setAssignee("");
      tasks.refetch();
    },
  });
  if (incident.isLoading || investigation.isLoading)
    return <RequestState loading />;
  if (!incident.data || incident.error || investigation.error)
    return (
      <RequestState
        error={incident.error || investigation.error || "Missing incident"}
        retry={() => {
          incident.refetch();
          investigation.refetch();
        }}
      />
    );
  const item = incident.data;
  const state = investigation.data;
  const evidence: any[] = state?.evidence || [];
  const steps: any[] = state?.steps || [];
  const health = (services.data || []).filter(
    (s) => s.environment === item.environment,
  );
  const affected = item.affectedServices?.length
    ? item.affectedServices
    : [item.service];
  const report = "/reports?incident=" + encodeURIComponent(id);
  const timeline = (
    <ol className="space-y-3">
      {steps.map((s) => (
        <li key={s.id} className="border-l-2 border-lime-500 pl-3">
          <strong>{s.id.replaceAll("_", " ")}</strong>
          <span className="ml-2 text-xs text-graphite-500">{s.status}</span>
          <p className="text-sm text-graphite-600">{s.findings?.join(" ")}</p>
          {s.completedAt && (
            <time className="text-xs">
              {new Date(s.completedAt).toLocaleString()}
            </time>
          )}
        </li>
      ))}
    </ol>
  );
  return (
    <div className="investigation-view space-y-5 p-4 sm:p-7 text-graphite-900 max-w-screen-2xl mx-auto">
      <header className="investigation-heading route-heading space-y-3">
        <p className="text-xs font-mono text-graphite-500">
          {id} · {item.environment}
        </p>
        <h1 className="text-2xl font-bold break-words">{item.title}</h1>
        <p className="text-sm">
          {item.service} · {item.severity} severity · {item.status}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            className={button}
            disabled={action.isPending || item.aiInvestigation.active}
            onClick={() => action.mutate("start")}
          >
            Run investigation
          </button>
          {item.status !== "resolved" && (
            <button
              className={button}
              disabled={action.isPending}
              onClick={() => action.mutate("resolve")}
            >
              Resolve incident
            </button>
          )}
          <Link className={button} href={report}>
            Open report / export PDF
          </Link>
          {!workspace && (
            <Link
              className={button}
              href={"/investigations?incident=" + encodeURIComponent(id)}
            >
              Open investigation workspace
            </Link>
          )}
          {workspace && (
            <>
              <button
                className={button}
                aria-pressed={paused}
                onClick={() => setPaused(!paused)}
              >
                {paused ? "Resume" : "Pause"} live updates
              </button>
              <button
                className={button}
                aria-pressed={showSteps}
                onClick={() => setShowSteps(!showSteps)}
              >
                Timeline panel
              </button>
              <button
                className={button}
                aria-pressed={showAgent}
                onClick={() => setShowAgent(!showAgent)}
              >
                Agent panel
              </button>
            </>
          )}
        </div>
        {action.error && <p role="alert">{action.error.message}</p>}
      </header>
      <TabNavigation tabs={tabs} activeTab={tab} onChange={setTab} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
        <section className={panel}>
          <h2 className="text-lg font-bold">
            {tabs.find((t) => t.id === tab)?.label}
          </h2>
          {tab === "overview" && (
            <>
              <p>{item.impact || "No impact description recorded."}</p>
              <dl className="grid gap-4 sm:grid-cols-2">
                {Object.entries({
                  Opened: new Date(item.startedAt).toLocaleString(),
                  "Assigned to": item.assignee || "Unassigned",
                  "Requests affected": item.impactedRequests ?? "Unmeasured",
                  "Investigation stage": item.aiInvestigation.stage,
                }).map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs text-graphite-500">{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
          {tab === "services" &&
            (services.error || services.isLoading ? (
              <RequestState
                loading={services.isLoading}
                error={services.error}
                retry={() => services.refetch()}
              />
            ) : (
              affected.map((name) => {
                const s = health.find((x) => x.name === name);
                return (
                  <details key={name} className="rounded-xl border p-4">
                    <summary className="cursor-pointer font-semibold">
                      {name} · {s?.status || "Health unavailable"}
                    </summary>
                    <p className="mt-2 text-sm">
                      P99 latency{" "}
                      {s?.latencyP99 != null
                        ? s.latencyP99 + " ms"
                        : "unmeasured"}
                      . Dependencies{" "}
                      {s?.dependencies?.join(", ") || "unreported"}.
                    </p>
                  </details>
                );
              })
            ))}
          {tab === "evidence" && (
            <>
              <label className="block text-sm">
                Evidence type{" "}
                <select
                  className={button}
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="">All types</option>
                  {Array.from(new Set(evidence.map((e) => e.type))).map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              {evidence
                .filter((e) => !filter || e.type === filter)
                .map((e) => (
                  <details className="border rounded-lg p-3" key={e.id}>
                    <summary className="cursor-pointer">{e.title}</summary>
                    <p className="my-2 text-sm">{e.description}</p>
                    <small>
                      {e.source} · {new Date(e.timestamp).toLocaleString()}
                    </small>
                    {e.data?.workflowId && (
                      <Link
                        className="block text-sm underline"
                        href={
                          "/workflows/" + encodeURIComponent(e.data.workflowId)
                        }
                      >
                        Open delivery details
                      </Link>
                    )}
                    {e.type === "code_change" &&
                      /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+\/?$/.test(
                        e.data?.url || "",
                      ) && (
                        <a
                          className="block text-sm underline"
                          href={e.data.url.replace(/\/$/, "") + "/files"}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Review changed files on GitHub
                        </a>
                      )}
                    <pre className="mt-2 whitespace-pre-wrap break-all text-xs">
                      {JSON.stringify(e.data, null, 2)}
                    </pre>
                  </details>
                ))}
            </>
          )}
          {tab === "graph" && (
            <ul className="space-y-2">
              {evidence.map((e) => (
                <li
                  className="rounded-lg border-l-4 border-signal-400 bg-signal-50 p-3 text-sm"
                  key={e.id}
                >
                  {e.source} → {e.title} → {id}
                </li>
              ))}
            </ul>
          )}
          {["graph", "evidence"].includes(tab) && !evidence.length && (
            <RequestState empty="Run an investigation to collect evidence for this incident." />
          )}
          {tab === "timeline" &&
            (steps.length ? (
              timeline
            ) : (
              <RequestState empty="Run the investigation to see its stages." />
            ))}
          {tab === "cause" && (
            <>
              <p>
                {state?.rootCause?.summary ||
                  "No root cause analysis recorded."}
              </p>
              <p>{state?.rootCause?.recommendation}</p>
            </>
          )}
        </section>
        <aside className="space-y-5">
          {showSteps && tab !== "timeline" && (
            <section className={panel}>
              <h2 className="font-bold">Investigation timeline</h2>
              {steps.length ? (
                timeline
              ) : (
                <p className="text-sm">Awaiting the first run.</p>
              )}
            </section>
          )}
          {workspace && showAgent && (
            <section className={panel}>
              <h2 className="font-bold">Ask the investigation agent</h2>
              {chat.map((m, i) => (
                <div key={i} className="text-sm">
                  <strong>{m.q}</strong>
                  <p>{m.a}</p>
                </div>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  ask.mutate(question.trim());
                }}
              >
                <label className="text-sm">
                  Follow-up question
                  <input
                    className="w-full border rounded-lg my-2 p-2"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                  />
                </label>
                <button
                  className={button}
                  disabled={ask.isPending || !question.trim()}
                >
                  {ask.isPending ? "Asking…" : "Ask question"}
                </button>
              </form>
              {ask.error && <p role="alert">{ask.error.message}</p>}
            </section>
          )}
        </aside>
      </div>
      {workspace && (
        <section className={panel}>
          <h2 className="font-bold">Remediation tasks</h2>
          {tasks.isLoading || tasks.error ? (
            <RequestState
              loading={tasks.isLoading}
              error={tasks.error}
              retry={() => tasks.refetch()}
            />
          ) : (
            <ul>
              {tasks.data?.length ? (
                tasks.data.map((t) => (
                  <li key={t.id}>
                    {t.title} · {t.assignee || "Unassigned"}
                  </li>
                ))
              ) : (
                <li className="text-sm">No tasks recorded.</li>
              )}
            </ul>
          )}
          <form
            className="flex flex-wrap gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              addTask.mutate();
            }}
          >
            <input
              className={button}
              aria-label="Task title"
              placeholder="Task title"
              required
              value={task}
              onChange={(e) => setTask(e.target.value)}
            />
            <input
              className={button}
              aria-label="Task assignee"
              placeholder="Assignee (optional)"
              value={assignee}
              onChange={(e) => setAssignee(e.target.value)}
            />
            <button
              className={button}
              disabled={!task.trim() || addTask.isPending}
            >
              Create task
            </button>
          </form>
          {addTask.error && <p role="alert">{addTask.error.message}</p>}
        </section>
      )}
    </div>
  );
}
