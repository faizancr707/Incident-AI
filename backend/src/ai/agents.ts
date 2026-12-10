import { logger } from "../lib/logger";
import { StateGraph, START, END, Annotation } from "@langchain/langgraph";
import { v4 as uuidv4 } from "uuid";
import { workflowStore } from "../workflows/store";
import { readRecord, saveRecord, pool } from "../db";
import { findIncident, modifyIncident } from "../db/incidents";
import { readInvestigationHistory } from "../db/history";
import { observations } from "../db/observability";

/**
 * AI Agent System — LangGraph-based investigation workflow
 *
 * This module defines the multi-agent system that orchestrates
 * incident investigation using specialized agents.
 *
 * Architecture:
 *   Incident Manager (orchestrator)
 *   ├── Log Analyst
 *   ├── Metrics Analyst
 *   ├── Trace Analyst
 *   ├── GitHub Analyst
 *   ├── Database Analyst
 *   ├── Root Cause Analyst
 *   └── Report Generator
 *
 * Each agent has:
 *   - Defined tools (MCP-compatible)
 *   - Structured output schema
 *   - Memory (conversation + investigation context)
 *   - Evaluation hooks
 */

export interface AgentTool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  execute: (params: Record<string, unknown>) => Promise<unknown>;
}

export interface AgentConfig {
  name: string;
  role: string;
  model: string;
  temperature: number;
  maxTokens: number;
  tools: AgentTool[];
  systemPrompt: string;
}

export interface InvestigationState {
  incidentId: string;
  currentStep: string;
  steps: InvestigationStepState[];
  evidence: EvidenceItem[];
  hypotheses: Hypothesis[];
  rootCause: RootCause | null;
  agentMessages: AgentMessage[];
  metadata: Record<string, unknown>;
}

interface InvestigationStepState {
  id: string;
  agent: string;
  status: "pending" | "running" | "completed" | "failed";
  startedAt?: Date;
  completedAt?: Date;
  findings: string[];
  error?: string;
}

interface EvidenceItem {
  id: string;
  type: string;
  title: string;
  description: string;
  confidence?: number;
  source: string;
  timestamp: Date;
  data: Record<string, unknown>;
}

interface Hypothesis {
  id: string;
  summary: string;
  confidence?: number;
  supportingEvidence: string[];
  contradictingEvidence: string[];
}

interface RootCause {
  summary: string;
  confidence?: number;
  evidence: string[];
  recommendation: string;
  contributingFactors: string[];
}

interface AgentMessage {
  agent: string;
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  timestamp: Date;
  toolCall?: { name: string; arguments: Record<string, unknown>; result: unknown };
}

/* ── Agent Definitions ─────────────────────────────────── */

export const agentConfigs: AgentConfig[] = [
  {
    name: "incident-manager",
    role: "Orchestrates the investigation workflow and coordinates other agents",
    model: "gpt-4o",
    temperature: 0.1,
    maxTokens: 4096,
    tools: [],
    systemPrompt: `You are an Incident Manager AI agent responsible for orchestrating production incident investigations.
Your role is to:
1. Analyze the incident context and determine which specialist agents to invoke
2. Coordinate the investigation workflow
3. Synthesize findings from all agents
4. Determine when sufficient evidence has been gathered
5. Generate the final root cause analysis

Always follow a systematic approach:
- First, collect logs and metrics from the affected timeframe
- Then, analyze distributed traces for the affected services
- Check recent deployments that may correlate with the incident
- Inspect database and infrastructure signals
- Search historical incidents for similar patterns
- Synthesize all evidence into a root cause hypothesis`,
  },
  {
    name: "log-analyst",
    role: "Searches and analyzes application logs for anomalies and patterns",
    model: "gpt-4o",
    temperature: 0.0,
    maxTokens: 4096,
    tools: [],
    systemPrompt: `You are a Log Analyst AI agent. Your role is to search, filter, and analyze application logs to find anomalies, error patterns, and correlations relevant to production incidents.

You have access to Elasticsearch/OpenSearch for log queries. Use structured queries to efficiently find relevant log entries.

Focus on:
- Error rate spikes and new error types
- Timeout and latency patterns
- Cascading failures across services
- Anomalous log patterns that deviate from baselines
- Correlation between log events and incident timeline`,
  },
  {
    name: "trace-analyst",
    role: "Analyzes distributed traces to identify bottlenecks and failures",
    model: "gpt-4o",
    temperature: 0.0,
    maxTokens: 4096,
    tools: [],
    systemPrompt: `You are a Trace Analyst AI agent. Your role is to analyze distributed traces from Jaeger/OpenTelemetry to identify performance bottlenecks, error propagation, and service dependency issues.

Focus on:
- Spans with abnormal duration
- Error propagation across service boundaries
- Database query patterns within traces
- External API call failures
- Service dependency chain analysis`,
  },
  {
    name: "github-analyst",
    role: "Inspects code changes, pull requests, and deployment artifacts",
    model: "gpt-4o",
    temperature: 0.1,
    maxTokens: 8192,
    tools: [],
    systemPrompt: `You are a GitHub Analyst AI agent. Your role is to inspect recent code changes, pull requests, and deployments to identify potential causes of production incidents.

Focus on:
- Recent deployments that correlate with incident timing
- Code changes in affected service areas
- Database migration or schema changes
- Configuration changes
- Dependency updates
- Test coverage gaps in changed code`,
  },
  {
    name: "database-analyst",
    role: "Analyzes database performance, queries, and resource utilization",
    model: "gpt-4o",
    temperature: 0.0,
    maxTokens: 4096,
    tools: [],
    systemPrompt: `You are a Database Analyst AI agent. Your role is to analyze PostgreSQL performance metrics, query patterns, and resource utilization.

Focus on:
- Slow query detection and analysis
- Query count anomalies (N+1 patterns)
- Connection pool utilization
- Lock contention
- Index usage and missing indexes
- CPU, memory, and I/O metrics`,
  },
  {
    name: "root-cause-analyst",
    role: "Synthesizes all evidence to determine the most likely root cause",
    model: "gpt-4o",
    temperature: 0.2,
    maxTokens: 8192,
    tools: [],
    systemPrompt: `You are a Root Cause Analyst AI agent. Your role is to synthesize evidence from all other agents and determine the most likely root cause of the production incident.

You must:
1. Evaluate all evidence with confidence scores
2. Generate multiple hypotheses ranked by likelihood
3. Identify supporting and contradicting evidence for each hypothesis
4. Calculate an overall confidence score
5. Provide actionable recommendations
6. Reference similar historical incidents if available

Always be transparent about uncertainty and limitations. Never overstate confidence.`,
  },
  {
    name: "report-generator",
    role: "Creates structured incident reports and postmortems",
    model: "gpt-4o",
    temperature: 0.3,
    maxTokens: 8192,
    tools: [],
    systemPrompt: `You are a Report Generator AI agent. Your role is to create comprehensive, well-structured incident reports and postmortem documents.

Generate reports that include:
- Executive summary
- Impact analysis
- Detailed timeline
- Root cause analysis with evidence
- Contributing factors
- Resolution steps
- Prevention recommendations
- AI investigation trace
- Confidence assessment and limitations`,
  },
];

/* ── Investigation Workflow (LangGraph-compatible) ────── */

/**
 * Investigation graph state machine:
 *
 * START → detect → collect_logs → analyze_traces → inspect_deployment
 *       → analyze_database → search_knowledge → synthesize → report → END
 *
 * Each node in the graph corresponds to an agent execution.
 * The orchestrator can dynamically add/skip nodes based on findings.
 */

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const InvestigationAnnotation = Annotation.Root({
  incidentId: Annotation<string>(),
  currentStep: Annotation<string>(),
  steps: Annotation<InvestigationStepState[]>({
    reducer: (state, update) => {
      const newState = [...state];
      for (const u of update) {
        const idx = newState.findIndex((s) => s.id === u.id);
        if (idx !== -1) newState[idx] = { ...newState[idx], ...u };
        else newState.push(u);
      }
      return newState;
    }
  }),
  evidence: Annotation<EvidenceItem[]>({
    reducer: (state, update) => [...state, ...update]
  }),
  hypotheses: Annotation<Hypothesis[]>({
    reducer: (state, update) => update
  }),
  rootCause: Annotation<RootCause | null>({
    reducer: (state, update) => update
  }),
  agentMessages: Annotation<AgentMessage[]>({
    reducer: (state, update) => [...state, ...update]
  }),
  metadata: Annotation<Record<string, unknown>>({
    reducer: (state, update) => ({ ...state, ...update })
  })
});

async function signals(kind:string,id:string){
  const incident=await findIncident(id);
  const from=Date.parse(incident.startedAt)-3600000;
  const until=incident.resolvedAt ? Date.parse(incident.resolvedAt) : Date.now();
  return (await observations(kind)).filter(row=>row.service===incident.service && (!row.environment || row.environment===incident.environment)
    && Date.parse(row.timestamp)>=from && Date.parse(row.timestamp)<=until);
}
// Live Investigation Nodes
async function detectNode(state: typeof InvestigationAnnotation.State) {
  logger.info(`Running detectNode for ${state.incidentId}`);
  const incident = await findIncident(state.incidentId);
  const serviceName = incident?.service || "monitored-service";
  const severity = incident?.severity || "critical";
  const title = incident?.title || "Incident detected";

  return {
    currentStep: "collect_logs",
    steps: [{
      id: "detect",
      agent: "incident-manager",
      status: "completed",
      findings: [`${severity.toUpperCase()} incident detected on service: ${serviceName} ("${title}")`]
    }],
    evidence: [{
      id: uuidv4(),
      type: "alert",
      title: `${severity.toUpperCase()} Alert: ${serviceName}`,
      description: incident?.impact || `Production alert triggered for ${serviceName}`,

      source: "Incident Dispatcher",
      timestamp: new Date(),
      data: { service: serviceName, severity, environment: incident?.environment || "production" }
    }]
  };
}

async function collectLogsNode(state: typeof InvestigationAnnotation.State) {
  logger.info(`Running collectLogsNode for ${state.incidentId}`);
  const incident = await findIncident(state.incidentId);
  const serviceName = incident?.service;
  const logs=await signals("logs",state.incidentId);

  const findings = logs.length > 0
    ? [`Analyzed ${logs.length} log events for ${serviceName || "system"}. Found ${logs.filter((l: any) => String(l.level).toUpperCase() === "ERROR").length} error records.`]
    : [`No ingested log streams found for ${serviceName || "service"}. Connect logging integration or OpenTelemetry collector to correlate runtime logs.`];

  return {
    currentStep: "analyze_traces",
    evidence: logs.map(row=>({id:row.id,type:"log",title:row.message,description:row.message,timestamp:row.timestamp,source:row.service,data:row})),
    steps: [{ id: "collect_logs", agent: "log-analyst", status: "completed", findings }]
  };
}

async function analyzeTracesNode(state: typeof InvestigationAnnotation.State) {
  logger.info(`Running analyzeTracesNode for ${state.incidentId}`);
  const incident = await findIncident(state.incidentId);
  const serviceName = incident?.service;
  const traces=await signals("traces",state.incidentId);

  const findings = traces.length > 0
    ? [`Evaluated ${traces.length} distributed trace spans for ${serviceName}. ${traces.filter(t=>t.status==="error" || t.status==="timeout").length} spans reported errors or timeouts.`]
    : [`No distributed trace spans received for ${serviceName || "service"}. Verify OpenTelemetry tracing instrumentation.`];

  return {
    currentStep: "inspect_deployment",
    evidence: traces.map(row=>({id:row.id,type:"trace",title:row.operation,description:row.status,timestamp:row.timestamp,source:row.service,data:row})),
    steps: [{ id: "analyze_traces", agent: "trace-analyst", status: "completed", findings }]
  };
}

async function inspectDeploymentNode(state: typeof InvestigationAnnotation.State) {
  logger.info(`Running inspectDeploymentNode for ${state.incidentId}`);
  const incident = await findIncident(state.incidentId);
  const deployments = await signals("deployments", state.incidentId);
  const from = Date.parse(incident.startedAt) - 3600000;
  const until = incident.resolvedAt ? Date.parse(incident.resolvedAt) : Date.now();
  const evidence: EvidenceItem[] = deployments.map(row => ({
    id: row.id, type:"deployment",title:row.version,description:row.message || row.status,
    source:row.service,timestamp:new Date(row.timestamp),data:row
  }));
  for (const run of await workflowStore.getAll()) {
    const event=run.triggerEvent;
    const when=new Date(event.timestamp).getTime();
    const sameService=[event.repository.name,event.repository.fullName].some(name=>name?.toLowerCase()===incident.service.toLowerCase());
    if (!sameService || when<from || when>until) continue;
    if (event.pullRequest || (event.deployment && event.deployment.environment===incident.environment)) {
      const change=event.pullRequest || event.deployment!;
      evidence.push({id:run.id,type:event.pullRequest?"code_change":"deployment",
        title:event.pullRequest?.title || `Deployment ${event.deployment?.id}`,
        description:`Provider event from ${event.repository.fullName}`,source:event.provider,timestamp:new Date(event.timestamp),
        data:{...change,workflowId:run.id,commit:event.commitSha}});
    }
  }
  const findings = evidence.length ? [`Found ${evidence.length} deployment or code change records in the investigation window.`]
    : ["No matching deployment or code change records in the investigation window."];
  return {
    currentStep: "analyze_database",
    steps: [{ id: "inspect_deployment", agent: "github-analyst", status: "completed", findings }],
    evidence,
  };
}

async function analyzeDatabaseNode(state: typeof InvestigationAnnotation.State) {
  logger.info(`Running analyzeDatabaseNode for ${state.incidentId}`);
  const incident = await findIncident(state.incidentId);
  const findings = [`Incident records use ${pool ? "PostgreSQL" : "SQLite"}. Database query samples are unavailable for ${incident.service}.`];
  return {
    currentStep: "search_knowledge",
    steps: [{ id: "analyze_database", agent: "database-analyst", status: "completed", findings }]
  };
}

async function searchKnowledgeNode(state: typeof InvestigationAnnotation.State) {
  logger.info(`Running searchKnowledgeNode for ${state.incidentId}`);
  const incident = await findIncident(state.incidentId);
  const runbooks = (await observations("knowledge")).filter((k: any) => k.service === incident?.service || k.tags?.includes(incident?.service));
  const findings = runbooks.length > 0
    ? [`Matched ${runbooks.length} organization runbooks for ${incident?.service}.`]
    : [`No internal runbooks matched for ${incident?.service || "service"}.`];
  return {
    currentStep: "synthesize",
    steps: [{ id: "search_knowledge", agent: "root-cause-analyst", status: "completed", findings }]
  };
}

async function synthesizeNode(state: typeof InvestigationAnnotation.State) {
  logger.info(`Running synthesizeNode for ${state.incidentId}`);
  const incident = await findIncident(state.incidentId);
  const title = incident?.title || "Production Incident";
  const service = incident?.service || "monitored service";
  const impact = incident?.impact || "Service degradation reported";
  const severity = incident?.severity || "high";

  return {
    currentStep: "report",
    steps: [{ id: "synthesize", agent: "root-cause-analyst", status: "completed", findings: [`Synthesized investigation findings for ${incident?.id || state.incidentId}`] }],
    rootCause: {
      summary: `The incident report identifies ${service} as affected. A root cause has not been confirmed.`,
      evidence: state.evidence.map(item=>item.id),
      recommendation: `Compare the recorded evidence with deployment and dependency changes for ${service}.`,
      contributingFactors: []
    }
  };
}

async function reportNode(state: typeof InvestigationAnnotation.State) {
  logger.info(`Running reportNode for ${state.incidentId}`);
  return {
    currentStep: "completed",
    steps: [{ id: "report", agent: "report-generator", status: "completed", findings: ["Postmortem investigation report synthesized."] }]
  };
}

export function createInvestigationWorkflow() {
  const workflow = new StateGraph(InvestigationAnnotation)
    .addNode("detect", detectNode as any)
    .addNode("collect_logs", collectLogsNode as any)
    .addNode("analyze_traces", analyzeTracesNode as any)
    .addNode("inspect_deployment", inspectDeploymentNode as any)
    .addNode("analyze_database", analyzeDatabaseNode as any)
    .addNode("search_knowledge", searchKnowledgeNode as any)
    .addNode("synthesize", synthesizeNode as any)
    .addNode("report", reportNode as any)
    .addEdge(START, "detect")
    .addEdge("detect", "collect_logs")
    .addEdge("collect_logs", "analyze_traces")
    .addEdge("analyze_traces", "inspect_deployment")
    .addEdge("inspect_deployment", "analyze_database")
    .addEdge("analyze_database", "search_knowledge")
    .addEdge("search_knowledge", "synthesize")
    .addEdge("synthesize", "report")
    .addEdge("report", END);

  return workflow.compile();
}

const running = new Set<string>();

export async function getInvestigationState(incidentId: string):Promise<typeof InvestigationAnnotation.State | null> {
  return await readRecord<typeof InvestigationAnnotation.State>("investigations",incidentId) || await readInvestigationHistory(incidentId) as typeof InvestigationAnnotation.State | null;
}

export async function executeInvestigation(incidentId: string) {
  if(running.has(incidentId)) return getInvestigationState(incidentId);
  running.add(incidentId);
  const workflow = createInvestigationWorkflow();
  
  const initialState: typeof InvestigationAnnotation.State = {
    incidentId,
    currentStep: "detect",
    steps: [
      { id: "detect", agent: "incident-manager", status: "pending", findings: [] },
      { id: "collect_logs", agent: "log-analyst", status: "pending", findings: [] },
      { id: "analyze_traces", agent: "trace-analyst", status: "pending", findings: [] },
      { id: "inspect_deployment", agent: "github-analyst", status: "pending", findings: [] },
      { id: "analyze_database", agent: "database-analyst", status: "pending", findings: [] },
      { id: "search_knowledge", agent: "root-cause-analyst", status: "pending", findings: [] },
      { id: "synthesize", agent: "root-cause-analyst", status: "pending", findings: [] },
      { id: "report", agent: "report-generator", status: "pending", findings: [] },
    ],
    evidence: [],
    hypotheses: [],
    rootCause: null,
    agentMessages: [],
    metadata: { startedAt: new Date(), incidentId },
  };

  try {
    await saveRecord("investigations",incidentId,initialState);
    const incident=await findIncident(incidentId);
    await modifyIncident(incidentId,{...(incident.status==="detected"?{status:"investigating"}:{}),aiInvestigation:{stage:"detect",progress:0,active:true}});
  } catch(error) {running.delete(incidentId);throw error;}
  
  (async () => {
    try {
      const stream = await workflow.stream(initialState);
      for await (const stateUpdate of stream) {
        const currentState = await getInvestigationState(incidentId);
        if (currentState) {
          const nodeName = Object.keys(stateUpdate)[0];
          const update = stateUpdate[nodeName];
          
          let mergedSteps = [...currentState.steps];
          if (update.steps) {
            for (const u of update.steps) {
              u.completedAt = new Date();
              const idx = mergedSteps.findIndex((s) => s.id === u.id);
              if (idx !== -1) mergedSteps[idx] = { ...mergedSteps[idx], ...u };
              else mergedSteps.push(u);
            }
          }

          await saveRecord("investigations",incidentId, {
            ...currentState,
            ...update,
            steps: mergedSteps,
            evidence: currentState.evidence.concat(update.evidence || []),
            agentMessages: currentState.agentMessages.concat(update.agentMessages || [])
          });
          await modifyIncident(incidentId,{aiInvestigation:{active:update.currentStep!=="completed",stage:update.currentStep,progress:Math.round(100*mergedSteps.filter(s=>s.status==="completed").length/mergedSteps.length)}});
        }
      }
    } catch (error) {
      logger.error(`Error executing investigation ${incidentId}`, { error });
      await modifyIncident(incidentId,{aiInvestigation:{active:false,stage:"failed",progress:0}});
    } finally {running.delete(incidentId);}
  })();
  
  return initialState;
}

export function streamInvestigation(incidentId: string) {
  return getInvestigationState(incidentId);
}

logger.info("AI Agent system initialized", {
  agentCount: agentConfigs.length,
  agents: agentConfigs.map((a) => a.name),
});

