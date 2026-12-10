# Workflow engine

Signed provider deliveries enter through `POST /api/webhooks/github`, `/gitlab` and `/vercel`. GitHub uses HMAC-SHA256, GitLab uses a shared token and Vercel uses HMAC-SHA1. Verification uses the request body bytes received by Express. Provider delivery IDs are recorded in the configured database for duplicate detection.

The queue passes accepted events to a LangGraph worker. The worker records the normalized event, node outputs, checkpoints, timestamps and execution status. It reads results supplied by the provider. When a payload omits a test report or security result, that stage is skipped.

| Delivery | Workflow | Recorded information |
| --- | --- | --- |
| Push, tag or CI check | CI/CD pipeline | Commit, branch, supplied check results and security report |
| Pull request, review or merge request | Code review | Change details and provider review fields |
| Failed pipeline or check | Failure analysis | Provider failure state and available details URL |
| Deployment | Deployment monitor | Deployment ID, environment and reported state |

A failure-analysis run or failed deployment waits for a human approval. Approval records the signed-in administrator. Retry uses the original event and increments the retry count. A workflow review never deploys code or performs a rollback.

## API

- `GET /api/workflows` lists runs with status, type, provider, limit and offset filters.
- `GET /api/workflows/stats` summarizes recorded runs and durations.
- `GET /api/workflows/:id` returns the run and its checkpoints.
- `POST /api/workflows/:id/approve` approves a held run.
- `POST /api/workflows/:id/retry` retries a failed execution within its retry limit.
- `GET /api/workflows/integrations/list` returns provider configuration for the current session.
- `POST /api/workflows/integrations/:provider/test` checks local receiver configuration and reports the most recent accepted delivery. Send a delivery from the provider to test end-to-end connectivity.
- `POST /api/workflows/integrations/github/connect-repo` verifies repository metadata with GitHub. The optional access token is used for the verification request.
