"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.agentConfigs = void 0;
exports.createInvestigationWorkflow = createInvestigationWorkflow;
exports.getInvestigationState = getInvestigationState;
exports.executeInvestigation = executeInvestigation;
exports.streamInvestigation = streamInvestigation;
const logger_1 = require("../lib/logger");
const langgraph_1 = require("@langchain/langgraph");
const uuid_1 = require("uuid");
const store_1 = require("../workflows/store");
const db_1 = require("../db");
const incidents_1 = require("../db/incidents");
const history_1 = require("../db/history");
const observability_1 = require("../db/observability");
/* ── Agent Definitions ─────────────────────────────────── */
exports.agentConfigs = [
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
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const InvestigationAnnotation = langgraph_1.Annotation.Root({
    incidentId: (0, langgraph_1.Annotation)(),
    currentStep: (0, langgraph_1.Annotation)(),
    steps: (0, langgraph_1.Annotation)({
        reducer: (state, update) => {
            const newState = [...state];
            for (const u of update) {
                const idx = newState.findIndex((s) => s.id === u.id);
                if (idx !== -1)
                    newState[idx] = { ...newState[idx], ...u };
                else
                    newState.push(u);
            }
            return newState;
        }
    }),
    evidence: (0, langgraph_1.Annotation)({
        reducer: (state, update) => [...state, ...update]
    }),
    hypotheses: (0, langgraph_1.Annotation)({
        reducer: (state, update) => update
    }),
    rootCause: (0, langgraph_1.Annotation)({
        reducer: (state, update) => update
    }),
    agentMessages: (0, langgraph_1.Annotation)({
        reducer: (state, update) => [...state, ...update]
    }),
    metadata: (0, langgraph_1.Annotation)({
        reducer: (state, update) => ({ ...state, ...update })
    })
});
async function signals(kind, id) {
    const incident = await (0, incidents_1.findIncident)(id);
    const from = Date.parse(incident.startedAt) - 3600000;
    const until = incident.resolvedAt ? Date.parse(incident.resolvedAt) : Date.now();
    return (await (0, observability_1.observations)(kind)).filter(row => row.service === incident.service && (!row.environment || row.environment === incident.environment)
        && Date.parse(row.timestamp) >= from && Date.parse(row.timestamp) <= until);
}
// Live Investigation Nodes
async function detectNode(state) {
    logger_1.logger.info(`Running detectNode for ${state.incidentId}`);
    const incident = await (0, incidents_1.findIncident)(state.incidentId);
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
                id: (0, uuid_1.v4)(),
                type: "alert",
                title: `${severity.toUpperCase()} Alert: ${serviceName}`,
                description: incident?.impact || `Production alert triggered for ${serviceName}`,
                source: "Incident Dispatcher",
                timestamp: new Date(),
                data: { service: serviceName, severity, environment: incident?.environment || "production" }
            }]
    };
}
async function collectLogsNode(state) {
    logger_1.logger.info(`Running collectLogsNode for ${state.incidentId}`);
    const incident = await (0, incidents_1.findIncident)(state.incidentId);
    const serviceName = incident?.service;
    const logs = await signals("logs", state.incidentId);
    const findings = logs.length > 0
        ? [`Analyzed ${logs.length} log events for ${serviceName || "system"}. Found ${logs.filter((l) => String(l.level).toUpperCase() === "ERROR").length} error records.`]
        : [`No ingested log streams found for ${serviceName || "service"}. Connect logging integration or OpenTelemetry collector to correlate runtime logs.`];
    return {
        currentStep: "analyze_traces",
        evidence: logs.map(row => ({ id: row.id, type: "log", title: row.message, description: row.message, timestamp: row.timestamp, source: row.service, data: row })),
        steps: [{ id: "collect_logs", agent: "log-analyst", status: "completed", findings }]
    };
}
async function analyzeTracesNode(state) {
    logger_1.logger.info(`Running analyzeTracesNode for ${state.incidentId}`);
    const incident = await (0, incidents_1.findIncident)(state.incidentId);
    const serviceName = incident?.service;
    const traces = await signals("traces", state.incidentId);
    const findings = traces.length > 0
        ? [`Evaluated ${traces.length} distributed trace spans for ${serviceName}. ${traces.filter(t => t.status === "error" || t.status === "timeout").length} spans reported errors or timeouts.`]
        : [`No distributed trace spans received for ${serviceName || "service"}. Verify OpenTelemetry tracing instrumentation.`];
    return {
        currentStep: "inspect_deployment",
        evidence: traces.map(row => ({ id: row.id, type: "trace", title: row.operation, description: row.status, timestamp: row.timestamp, source: row.service, data: row })),
        steps: [{ id: "analyze_traces", agent: "trace-analyst", status: "completed", findings }]
    };
}
async function inspectDeploymentNode(state) {
    logger_1.logger.info(`Running inspectDeploymentNode for ${state.incidentId}`);
    const incident = await (0, incidents_1.findIncident)(state.incidentId);
    const deployments = await signals("deployments", state.incidentId);
    const from = Date.parse(incident.startedAt) - 3600000;
    const until = incident.resolvedAt ? Date.parse(incident.resolvedAt) : Date.now();
    const evidence = deployments.map(row => ({
        id: row.id, type: "deployment", title: row.version, description: row.message || row.status,
        source: row.service, timestamp: new Date(row.timestamp), data: row
    }));
    for (const run of await store_1.workflowStore.getAll()) {
        const event = run.triggerEvent;
        const when = new Date(event.timestamp).getTime();
        const sameService = [event.repository.name, event.repository.fullName].some(name => name?.toLowerCase() === incident.service.toLowerCase());
        if (!sameService || when < from || when > until)
            continue;
        if (event.pullRequest || (event.deployment && event.deployment.environment === incident.environment)) {
            const change = event.pullRequest || event.deployment;
            evidence.push({ id: run.id, type: event.pullRequest ? "code_change" : "deployment",
                title: event.pullRequest?.title || `Deployment ${event.deployment?.id}`,
                description: `Provider event from ${event.repository.fullName}`, source: event.provider, timestamp: new Date(event.timestamp),
                data: { ...change, workflowId: run.id, commit: event.commitSha } });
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
async function analyzeDatabaseNode(state) {
    logger_1.logger.info(`Running analyzeDatabaseNode for ${state.incidentId}`);
    const incident = await (0, incidents_1.findIncident)(state.incidentId);
    const findings = [`Incident records use ${db_1.pool ? "PostgreSQL" : "SQLite"}. Database query samples are unavailable for ${incident.service}.`];
    return {
        currentStep: "search_knowledge",
        steps: [{ id: "analyze_database", agent: "database-analyst", status: "completed", findings }]
    };
}
async function searchKnowledgeNode(state) {
    logger_1.logger.info(`Running searchKnowledgeNode for ${state.incidentId}`);
    const incident = await (0, incidents_1.findIncident)(state.incidentId);
    const runbooks = (await (0, observability_1.observations)("knowledge")).filter((k) => k.service === incident?.service || k.tags?.includes(incident?.service));
    const findings = runbooks.length > 0
        ? [`Matched ${runbooks.length} organization runbooks for ${incident?.service}.`]
        : [`No internal runbooks matched for ${incident?.service || "service"}.`];
    return {
        currentStep: "synthesize",
        steps: [{ id: "search_knowledge", agent: "root-cause-analyst", status: "completed", findings }]
    };
}
async function synthesizeNode(state) {
    logger_1.logger.info(`Running synthesizeNode for ${state.incidentId}`);
    const incident = await (0, incidents_1.findIncident)(state.incidentId);
    const title = incident?.title || "Production Incident";
    const service = incident?.service || "monitored service";
    const impact = incident?.impact || "Service degradation reported";
    const severity = incident?.severity || "high";
    return {
        currentStep: "report",
        steps: [{ id: "synthesize", agent: "root-cause-analyst", status: "completed", findings: [`Synthesized investigation findings for ${incident?.id || state.incidentId}`] }],
        rootCause: {
            summary: `The incident report identifies ${service} as affected. A root cause has not been confirmed.`,
            evidence: state.evidence.map(item => item.id),
            recommendation: `Compare the recorded evidence with deployment and dependency changes for ${service}.`,
            contributingFactors: []
        }
    };
}
async function reportNode(state) {
    logger_1.logger.info(`Running reportNode for ${state.incidentId}`);
    return {
        currentStep: "completed",
        steps: [{ id: "report", agent: "report-generator", status: "completed", findings: ["Postmortem investigation report synthesized."] }]
    };
}
function createInvestigationWorkflow() {
    const workflow = new langgraph_1.StateGraph(InvestigationAnnotation)
        .addNode("detect", detectNode)
        .addNode("collect_logs", collectLogsNode)
        .addNode("analyze_traces", analyzeTracesNode)
        .addNode("inspect_deployment", inspectDeploymentNode)
        .addNode("analyze_database", analyzeDatabaseNode)
        .addNode("search_knowledge", searchKnowledgeNode)
        .addNode("synthesize", synthesizeNode)
        .addNode("report", reportNode)
        .addEdge(langgraph_1.START, "detect")
        .addEdge("detect", "collect_logs")
        .addEdge("collect_logs", "analyze_traces")
        .addEdge("analyze_traces", "inspect_deployment")
        .addEdge("inspect_deployment", "analyze_database")
        .addEdge("analyze_database", "search_knowledge")
        .addEdge("search_knowledge", "synthesize")
        .addEdge("synthesize", "report")
        .addEdge("report", langgraph_1.END);
    return workflow.compile();
}
const running = new Set();
async function getInvestigationState(incidentId) {
    return await (0, db_1.readRecord)("investigations", incidentId) || await (0, history_1.readInvestigationHistory)(incidentId);
}
async function executeInvestigation(incidentId) {
    if (running.has(incidentId))
        return getInvestigationState(incidentId);
    running.add(incidentId);
    const workflow = createInvestigationWorkflow();
    const initialState = {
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
        await (0, db_1.saveRecord)("investigations", incidentId, initialState);
        const incident = await (0, incidents_1.findIncident)(incidentId);
        await (0, incidents_1.modifyIncident)(incidentId, { ...(incident.status === "detected" ? { status: "investigating" } : {}), aiInvestigation: { stage: "detect", progress: 0, active: true } });
    }
    catch (error) {
        running.delete(incidentId);
        throw error;
    }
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
                            if (idx !== -1)
                                mergedSteps[idx] = { ...mergedSteps[idx], ...u };
                            else
                                mergedSteps.push(u);
                        }
                    }
                    await (0, db_1.saveRecord)("investigations", incidentId, {
                        ...currentState,
                        ...update,
                        steps: mergedSteps,
                        evidence: currentState.evidence.concat(update.evidence || []),
                        agentMessages: currentState.agentMessages.concat(update.agentMessages || [])
                    });
                    await (0, incidents_1.modifyIncident)(incidentId, { aiInvestigation: { active: update.currentStep !== "completed", stage: update.currentStep, progress: Math.round(100 * mergedSteps.filter(s => s.status === "completed").length / mergedSteps.length) } });
                }
            }
        }
        catch (error) {
            logger_1.logger.error(`Error executing investigation ${incidentId}`, { error });
            await (0, incidents_1.modifyIncident)(incidentId, { aiInvestigation: { active: false, stage: "failed", progress: 0 } });
        }
        finally {
            running.delete(incidentId);
        }
    })();
    return initialState;
}
function streamInvestigation(incidentId) {
    return getInvestigationState(incidentId);
}
logger_1.logger.info("AI Agent system initialized", {
    agentCount: exports.agentConfigs.length,
    agents: exports.agentConfigs.map((a) => a.name),
});
//# sourceMappingURL=agents.js.map