export interface Lesson {
  id: string;
  group: string;
  title: string;
  summary: string;
  href: string;
  action: string;
  steps: string[];
  screenshot: string;
  caption: string;
}
export const lessons: Lesson[] = [
  {
    id: "account",
    group: "Getting started",
    title: "Create your account",
    summary: "Set up your sign-in and find your way around the workspace.",
    href: "/signup",
    action: "Open sign-up",
    screenshot: "signup",
    caption: "The sign-up form asks for your name, email address and password.",
    steps: [
      "Open Sign up. Enter your name, an email address and a password of at least six characters. Submit the form to enter the dashboard.",
      "Use the sidebar to visit each area. On a phone, use the menu button at the top left. User Guide brings you back here.",
      "Use Sign out beside your name when you finish on a shared device. Choose Sign in to return. Your completed lessons follow your account.",
    ],
  },
  {
    id: "dashboard",
    group: "Getting started",
    title: "Read the dashboard",
    summary:
      "Find open incidents, recent investigations and service measurements.",
    href: "/dashboard",
    action: "Open dashboard",
    screenshot: "dashboard",
    caption:
      "Incident Overview groups incident counts, response times and service health.",
    steps: [
      "Read Active Incidents and Critical Incidents to see how many records still need attention. Critical is a severity level.",
      "MTTD is the mean time between start and detection. MTTR is the mean time between start and resolution. A dash means there are no eligible measurements.",
      "Select an incident title to inspect it. Use View all to see the full list, including resolved incidents.",
    ],
  },
  {
    id: "incidents",
    group: "Incident response",
    title: "Report and find an incident",
    summary:
      "Record a symptom, identify the affected service and triage the queue.",
    href: "/incidents",
    action: "Open incidents",
    screenshot: "incidents",
    caption:
      "Report Incident opens the form above the searchable incident queue.",
    steps: [
      "Choose Report Incident. Enter a descriptive title and the affected service name. Use the same service name as your telemetry.",
      "Select severity and environment. In the impact field, describe what people observed. Submit the form once. The new record starts an investigation.",
      "Use the tabs, severity selector and search field to narrow the list. Search by incident ID, title, service or assignee. Refresh to retrieve new records.",
      "Select the incident ID. Overview shows the recorded impact, start time, assignment and measured request count when available.",
    ],
  },
  {
    id: "investigate",
    group: "Incident response",
    title: "Investigate the evidence",
    summary: "Follow an investigation from the reported alert to its findings.",
    href: "/investigations",
    action: "Open investigations",
    screenshot: "investigation",
    caption:
      "The workspace keeps evidence, the stage timeline and follow-up questions beside the selected incident.",
    steps: [
      "Pick an incident in the workspace selector. Run investigation collects another snapshot of the evidence. Pause live updates to hold the display while reading.",
      "Open Service Map and expand a service for its health and dependencies. Evidence Graph shows how each source relates to the incident.",
      "Open Evidence Cards, choose an evidence type, and expand a card to inspect its source, timestamp and recorded fields. A matching pull request links to its changed files on GitHub for review.",
      "Open Timeline for each stage and its findings. Check Root Cause Analysis for the summary and next checks. An alert alone cannot confirm a cause.",
      "Open the agent panel, type a follow-up question and choose Ask question. With no model connection, the reply uses the stored incident context.",
    ],
  },
  {
    id: "remediate",
    group: "Incident response",
    title: "Track work and resolve",
    summary: "Assign follow-up work and record the end of an incident.",
    href: "/investigations",
    action: "Open investigation workspace",
    screenshot: "investigation",
    caption:
      "Resolve incident updates the record. Open report takes you to its postmortem.",
    steps: [
      "Select the incident and scroll to Remediation tasks. Enter one actionable task and an optional assignee, then select Create task. The task appears under this incident.",
      "Check the timeline and service measurements. Once your team confirms recovery, select Resolve incident.",
      "Return to Incidents and choose Resolved to find the record. Open report / export PDF takes you to its report.",
    ],
  },
  {
    id: "services",
    group: "Telemetry & automation",
    title: "Inspect service health",
    summary:
      "Read dependency maps, latency, error rate and traffic by environment.",
    href: "/services",
    action: "Open services",
    screenshot: "services",
    caption:
      "Service Topology and Health & Telemetry show the selected environment's reported snapshots.",
    steps: [
      "Select Production, Staging, Development or All Environments to match the environment you are investigating.",
      "Open Service Topology. Each card shows a service and its reported dependencies. Select Health & Telemetry to see P99 latency, error percentage, requests per second and uptime.",
      "P99 is the latency at or below which 99 percent of observations fall. A dash indicates an unreported measurement. Check the service and environment if the view is empty.",
    ],
  },
  {
    id: "telemetry",
    group: "Telemetry & automation",
    title: "Supply telemetry through the API",
    summary:
      "Connect a data producer and inspect the read-only intelligence feeds.",
    href: "/services",
    action: "Review incoming services",
    screenshot: "services",
    caption: "Submitted service health snapshots appear in the Services view.",
    steps: [
      "Sign in through POST /api/auth/login. Use the returned token in the Authorization header as Bearer followed by a space and the token. Keep it in your data producer's secret configuration.",
      "Send a JSON snapshot to POST /api/health/services with name, environment and status (healthy, degraded or down). Include numeric latencyP99, errorRate, requestRate, uptime and a dependencies list when measured.",
      "Send logs to POST /api/logs with service, environment, timestamp, level and message. Use an ISO timestamp and uppercase log level. Send spans to POST /api/traces with service, environment, timestamp, traceId, operation, status and duration in milliseconds.",
      "Send series to POST /api/metrics with service, environment, name, unit and data, an array of timestamp and numeric value pairs. Use the corresponding GET paths to read records.",
      "Read recorded deployments, agent executions, runbooks and evaluations with GET /api/deployments, /api/agents, /api/knowledge and /api/evaluations. These feeds depend on records in their backing store.",
    ],
  },
  {
    id: "webhooks",
    group: "Telemetry & automation",
    title: "Connect a webhook",
    summary: "Receive signed GitHub, GitLab and Vercel deliveries.",
    href: "/integrations",
    action: "Open integrations",
    screenshot: "integrations",
    caption:
      "The Webhook Integrations tab lists the receiver address and supported events for each provider.",
    steps: [
      "As a workspace administrator, in Settings → Integrations, configure your provider and save its signing secret. Alternatively an operator can set the provider secret in the API environment.",
      "Open Integrations and copy the provider's webhook URL. In the provider's project settings, create a webhook using the reachable HTTPS address and the same secret.",
      "Choose a supported event such as a push, merge request or deployment. Use the configuration check to inspect the receiver setup.",
      "Open Security & HMAC Verification for the signing and delivery rules. Send a delivery from the provider. Open Workflows and look for its repository and event. Only a real delivery verifies the connection end to end.",
    ],
  },
  {
    id: "repos",
    group: "Telemetry & automation",
    title: "Connect a GitHub repository",
    summary:
      "Verify a repository and manage the list available to investigators.",
    href: "/integrations",
    action: "Open repository connections",
    screenshot: "repos",
    caption:
      "Repository Connections verifies the URL with GitHub before adding the repository.",
    steps: [
      "In Integrations, open Connected Repositories. Paste the full HTTPS URL of the repository.",
      "For a private repository, enter a token with access to its metadata. Choose Connect Repository and wait for GitHub verification.",
      "Check the returned repository name, visibility and default branch. Use Disconnect to remove the connection from this workspace.",
    ],
  },
  {
    id: "workflows",
    group: "Telemetry & automation",
    title: "Follow a workflow execution",
    summary: "Inspect CI/CD, review, failure analysis and deployment events.",
    href: "/workflows",
    action: "Open workflows",
    screenshot: "workflows",
    caption:
      "The execution list provides type tabs, a status filter and repository or commit search.",
    steps: [
      "Open Workflows after a webhook delivery. Select CI/CD Pipelines, AI Code Reviews, Failure Analysis or Deploy Monitors to narrow the list.",
      "Search by repository, branch, commit or execution ID and choose a status. Use Refresh after sending a delivery.",
      "Open a run and expand a node to inspect its recorded output and checkpoints. A skipped node means the delivery lacked the corresponding information.",
      "If a run awaits approval, an administrator must review its provider output before choosing Approve. A failed execution offers Retry, which starts another execution with the same event.",
    ],
  },
  {
    id: "reports",
    group: "Workspace",
    title: "Export and share a postmortem",
    summary:
      "Read the incident timeline, save a PDF or share an authenticated link.",
    href: "/reports",
    action: "Open reports",
    screenshot: "reports",
    caption:
      "The report header provides export and share actions for the selected incident.",
    steps: [
      "Choose an incident in Reports. Review the executive summary, observed impact, contributing factors, timeline and resolution.",
      "Choose Export PDF. In your browser's print dialog select Save as PDF and save the document.",
      "Choose Share Report to copy the link to this incident. The recipient needs access to the workspace.",
    ],
  },
  {
    id: "settings",
    group: "Workspace",
    title: "Manage workspace settings",
    summary: "Save preferences, configure providers and find team members.",
    href: "/settings",
    action: "Open settings",
    screenshot: "settings",
    caption:
      "Settings groups workspace, integration, notification, model and team controls.",
    steps: [
      "Sign in as a workspace administrator. Open General to edit the workspace name, default environment and retention preferences. Choose Save Changes after editing.",
      "In AI Configuration select the OpenAI model, temperature and response length used for follow-up answers. Save your changes. Embedding and indexing fields record workspace preferences.",
      "Notifications stores your team's alerting preferences. Delivery and retention policies need corresponding infrastructure.",
      "In Integrations select Configure or Add Integration, enter the provider-specific details and save the configuration. For webhook checks, save the secret first.",
      "Open Team to see registered members. Copy the sign-up link and share it with the teammate you want to invite.",
    ],
  },
];
export const help = [
  {
    type: "FAQ",
    q: "Where is my tutorial progress saved?",
    a: "Mark a lesson complete at the bottom of the article. Your signed-in account stores the checklist in the application's database. Select Completed again to undo it.",
  },
  {
    type: "FAQ",
    q: "Can I revisit a specific tutorial?",
    a: "Choose a lesson in the contents. Its address includes the lesson ID. Bookmark that link or send it to a teammate.",
  },
  {
    type: "FAQ",
    q: "Why is a confidence or impact value missing?",
    a: "The report shows measurements and findings that were recorded. An unmeasured value means the source supplied no figure. A measured zero is displayed as zero.",
  },
  {
    type: "Troubleshooting",
    q: "My services or evidence list is empty",
    a: "Check the environment and exact service name. Submit a health snapshot, logs or spans using the telemetry API. Run the investigation again after new evidence arrives.",
  },
  {
    type: "Troubleshooting",
    q: "A webhook delivery does not appear",
    a: "Check the provider's delivery history, the receiver URL and signing secret. For GitLab check the secret token. Resend a new delivery and refresh Workflows. A repeated delivery ID is processed once.",
  },
  {
    type: "Troubleshooting",
    q: "I cannot connect a private repository",
    a: "Use the full GitHub repository URL. Confirm the token can read that repository's metadata. If GitHub reports a rate limit, wait until its reset time and retry.",
  },
  {
    type: "Troubleshooting",
    q: "A page shows a connection error",
    a: "Retry the request. If your session has expired, sign in again. For persistent errors, ask the operator to check the API health endpoint, database connectivity and configured frontend origin.",
  },
  {
    type: "Troubleshooting",
    q: "I cannot see the sidebar on my phone",
    a: "Open the menu at the top left. Select a destination to close the drawer. Swipe a tab strip horizontally to reach additional tabs.",
  },
];
