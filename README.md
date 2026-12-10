# AI Production Incident Investigator

Incident AI records incidents, collects service evidence, monitors webhook deliveries and generates postmortems. The signed-in **User Guide** at **/guide** includes searchable tutorials, screenshots, FAQs and an account-specific checklist.

## Run locally

Use Node.js 22.13 or newer and install dependencies with `npm ci` in both `backend` and `frontend`. Run `npm run dev` in each directory. Open [the local application](http://localhost:3000), create an account and select **User Guide** in the sidebar.

The API reads environment variables from its process and from `backend/.env` when started in that directory. The frontend reads `frontend/.env.local`. The repository-root `.env` supplies Docker Compose variables. Keep credentials out of source control.

| Setting | Effect |
| --- | --- |
| `DATABASE_URL` | Enables PostgreSQL. Initialize an empty database with `backend/src/db/schema.sql` first. The API creates its auxiliary record table at startup. Database connection failures are surfaced to the operator. |
| `SQLITE_PATH` | With `DATABASE_URL` unset, selects the standalone SQLite file. Defaults to `incident.sqlite` in the API working directory. Both modes persist data across restarts. |
| `BACKEND_PORT`, `FRONTEND_URL` | Set the API listener and the allowed browser origins. The default API port is 3001. |
| `BACKEND_URL`, `NEXT_PUBLIC_API_URL` | Set the Next.js proxy destination and optional browser API base. The browser defaults to the same-origin `/api` path. |
| `REDIS_URL` | Enables BullMQ when Redis is available at startup. Standalone development uses an in-process worker. |
| `OPENAI_API_KEY` | Enables model-backed follow-up answers. Without a key, the agent answers from recorded incident context. |
| `GITHUB_WEBHOOK_SECRET`, `GITLAB_WEBHOOK_SECRET`, `VERCEL_WEBHOOK_SECRET` | Configure inbound verification. Production rejects deliveries until the provider has a signing secret. |

For PostgreSQL and Redis through Docker, configure the root `.env` from `.env.example` and run `docker compose up -d`. Fresh Compose database volumes apply the schema automatically. Existing installations should retain their data. Run the schema only on an empty database. pgvector is optional for the core incident workflows.

New accounts have the engineer role. A server operator can grant administrator access to a registered account from the backend directory with `npm run grant-admin -- <email>`. Sign in again after a role change. Administrators can save shared settings, configure signing secrets and approve held workflows.

## Architecture and data flow

| Layer | Responsibility |
| --- | --- |
| Next.js App Router | Public authentication, protected workspace, incident lists and detail views, investigations, services, workflows, integrations, reports, settings and the guide. |
| Express API | Validates input, checks sessions and returns actual records. Unknown measurements remain unmeasured. |
| Storage | Relational PostgreSQL incidents, services and historical investigation/report tables. Auxiliary application records store graph state, service observations, sessions, settings, tasks, provider configuration and guide progress. SQLite supports standalone operation. |
| Investigation graph | Selects logs and spans for the affected service and environment, checks matching deployments and code changes, then records the findings and timeline. |
| Webhook worker | Normalizes deliveries from GitHub, GitLab and Vercel, records checkpoints, and holds failure reviews for an administrator. |
| Reporting | Builds reports from the incident, recorded stages and saved report data. The browser prints to PDF and shares an authenticated link. |

Send service snapshots to `POST /api/health/services`, logs to `POST /api/logs`, spans to `POST /api/traces`, and series to `POST /api/metrics` with a signed-in engineer's bearer token. The guide's telemetry tutorial describes each payload. Provider configuration for outbound notifications, retention and indexing records preferences. Applying those policies requires corresponding infrastructure.

## Verification

Run `npm test` in `backend` for the build and isolated API lifecycle regression tests. They create a temporary SQLite database. To exercise PostgreSQL, set `TEST_DATABASE_URL` to a **dedicated test database** initialized with the project schema. The PostgreSQL tests create test accounts, incidents, observations, configuration and deliveries in that database.

Run `npm run build` in `frontend` for production compilation and type checks. The guide's screenshots in `frontend/public/guide` show an isolated tutorial workspace. Its records are never loaded as application data.
