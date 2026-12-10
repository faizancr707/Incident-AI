// Regenerate only the thin adapters shared by the observability endpoints.
// Incidents, health, metrics and investigations have dedicated handlers.
const fs = require("node:fs");
const path = require("node:path");
const adapters = {
  agents: "agentRoutes", deployments: "deploymentRoutes", evaluations: "evaluationRoutes",
  knowledge: "knowledgeRoutes", logs: "logRoutes", traces: "traceRoutes",
};
for (const [collection, name] of Object.entries(adapters)) {
  const source = `import { observationRoutes } from "./observability";\nexport const ${name} = observationRoutes("${collection}");\n`;
  fs.writeFileSync(path.join(__dirname, "src", "routes", collection + ".ts"), source);
}
