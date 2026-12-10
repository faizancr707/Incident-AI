import { StateGraph, Annotation, START, END } from "@langchain/langgraph";
import { randomUUID } from "node:crypto";
import { workflowStore } from "./store";
import type {
  WorkflowEvent,
  WorkflowType,
  WorkflowExecution,
  WorkflowNode,
  WorkflowCheckpoint,
} from "./types";

export function determineWorkflowType(event: WorkflowEvent): WorkflowType {
  if (
    event.pullRequest ||
    ["pull_request", "pull_request_review", "merge_request"].includes(
      event.eventType,
    )
  )
    return "code_review";
  if (event.eventType.startsWith("deployment")) return "deploy_monitor";
  if (
    ["failed", "failure", "timed_out", "error"].includes(
      event.pipeline?.status || event.action,
    )
  )
    return "failure_analysis";
  return "ci_cd_pipeline";
}
const annotation = Annotation.Root({
  event: Annotation<WorkflowEvent>(),
  nodes: Annotation<WorkflowNode[]>({
    reducer: (a, b) => a.concat(b),
    default: () => [],
  }),
});
type Output = Record<string, unknown>;
function stage(
  id: string,
  name: string,
  extract: (event: WorkflowEvent) => Output | undefined,
) {
  return {
    id,
    run: ({ event }: typeof annotation.State) => {
      const startedAt = new Date();
      const data = extract(event);
      const completedAt = new Date();
      const node: WorkflowNode = {
        id,
        name,
        status: data ? "completed" : "skipped",
        output: data || {
          reason: "The provider did not supply this information.",
        },
        startedAt,
        completedAt,
        duration: completedAt.getTime() - startedAt.getTime(),
      };
      return { nodes: [node] };
    },
  };
}
function stages(type: WorkflowType) {
  const receive = stage("receive_event", "Receive event", (e) => ({
    provider: e.provider,
    event: e.eventType,
    repository: e.repository.fullName,
    action: e.action,
  }));
  const checks = stage("run_tests", "Provider checks", (e) => e.pipeline);
  const changes = stage("analyze_changes", "Change details", (e) => {
    const pr = e.payload.pull_request as Record<string, unknown> | undefined;
    if (e.pullRequest)
      return {
        ...e.pullRequest,
        filesChanged: pr?.changed_files,
        additions: pr?.additions,
        deletions: pr?.deletions,
      };
    if (e.commitSha) return { commit: e.commitSha, ref: e.ref };
  });
  const plans = {
    ci_cd_pipeline: [
      changes,
      checks,
      stage(
        "security_scan",
        "Security results",
        (e) => e.payload.security_report as Output | undefined,
      ),
    ],
    code_review: [
      changes,
      stage(
        "review_code",
        "Provider review",
        (e) => e.payload.review as Output | undefined,
      ),
    ],
    failure_analysis: [
      checks,
      stage("analyze_failure", "Failure details", (e) => ({
        status: e.pipeline?.status || e.action,
        detailsUrl: e.pipeline?.url,
      })),
    ],
    deploy_monitor: [
      stage("monitor_deploy", "Deployment details", (e) => e.deployment),
      stage(
        "health_check",
        "Reported deployment state",
        (e) =>
          e.deployment && {
            state: e.deployment.status,
            environment: e.deployment.environment,
          },
      ),
    ],
  };
  return [
    receive,
    ...plans[type],
    stage("generate_report", "Summarize delivery", (e) => ({
      eventId: e.id,
      receivedAt: e.receivedAt,
    })),
  ];
}
export async function executeWorkflow(
  event: WorkflowEvent,
  retryCount = 0,
): Promise<WorkflowExecution> {
  const workflowType = determineWorkflowType(event);
  const execution: WorkflowExecution = {
    id: randomUUID(),
    workflowType,
    status: "running",
    triggerEvent: event,
    currentNode: "receive_event",
    nodes: [],
    checkpoints: [],
    retryCount,
    maxRetries: 5,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  await workflowStore.create(execution);
  try {
    const plan = stages(workflowType);
    const graph = new StateGraph(annotation);
    // Node keys are selected from the workflow plan at runtime.
    let builder: any = graph;
    let previous: string = START;
    for (const step of plan) {
      builder = builder.addNode(step.id, step.run).addEdge(previous, step.id);
      previous = step.id;
    }
    const stream = await builder
      .addEdge(previous, END)
      .compile()
      .stream({ event, nodes: [] }, { streamMode: "updates" });
    const nodes: WorkflowNode[] = [];
    const checkpoints: WorkflowCheckpoint[] = [];
    for await (const update of stream) {
      const [id, delta] = Object.entries(update)[0] as [
        string,
        { nodes: WorkflowNode[] },
      ];
      nodes.push(...delta.nodes);
      checkpoints.push({
        id: randomUUID(),
        nodeId: id,
        state: { nodes: delta.nodes },
        timestamp: new Date(),
      });
      await workflowStore.update(execution.id, {
        nodes,
        checkpoints,
        currentNode: id,
      });
    }
    const gate =
      workflowType === "failure_analysis" ||
      ["failed", "failure", "error", "canceled"].includes(
        (event.deployment?.status || "").toLowerCase(),
      );
    if (gate)
      nodes.push({
        id: "approval_gate",
        name: "Human approval",
        status: "pending",
      });
    const summary = `${event.provider} reported ${event.eventType} for ${event.repository.fullName || "an unspecified repository"}.`;
    return await workflowStore.update(execution.id, {
      nodes,
      currentNode: gate ? "approval_gate" : "completed",
      status: gate ? "waiting_approval" : "completed",
      completedAt: gate ? undefined : new Date(),
      result: {
        summary,
        details: { eventId: event.id },
        recommendations: gate
          ? ["Review the provider failure before approving this execution."]
          : [],
        artifacts: [
          { type: "report", title: "Delivery summary", content: summary },
        ],
      },
    });
  } catch (error) {
    await workflowStore.update(execution.id, {
      status: "failed",
      completedAt: new Date(),
      error: error instanceof Error ? error.message : "Workflow failed",
    });
    throw error;
  }
}
