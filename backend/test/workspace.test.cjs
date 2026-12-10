const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID, createHmac } = require("node:crypto");
const { spawn, execFileSync } = require("node:child_process");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const net = require("node:net");
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function freePort() {
  const server = net.createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return port;
}
test("workspace API lifecycle", async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), "incident-api-test-"));
  const port = await freePort();
  const child = spawn(process.execPath, ["--require",path.join(__dirname,"github-fixture.cjs"),"dist/index.js"], {
    cwd: path.join(__dirname, ".."),
    windowsHide: true,
    stdio: "ignore",
    env: {
      ...process.env,
      PORT: String(port),
      NODE_ENV: "test",
      DOTENV_CONFIG_PATH: path.join(dir, "empty.env"),
      DATABASE_URL: process.env.TEST_DATABASE_URL || "",
      SQLITE_PATH: path.join(dir, "test.sqlite"),
      REDIS_URL: "",
      OPENAI_API_KEY: "",
      GITHUB_WEBHOOK_SECRET: "",
      GITLAB_WEBHOOK_SECRET: "",
      VERCEL_WEBHOOK_SECRET: "",
      OTEL_EXPORTER_PROMETHEUS_PORT: String(await freePort()),
    },
  });
  t.after(async () => {
    if (child.exitCode === null) {
      const stopped = new Promise((resolve) => child.once("exit", resolve));
      child.kill();
      await stopped;
    }
    rmSync(dir, { recursive: true, force: true });
  });
  const base = "http://127.0.0.1:" + port + "/api";
  for (let i = 0; i < 100; i++) {
    if (
      await fetch(base + "/health")
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await wait(150);
  }
  let token;
  async function request(
    url,
    method = "GET",
    body,
    status = 200,
    headers = {},
  ) {
    const response = await fetch(base + url, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json();
    assert.equal(
      response.status,
      status,
      method + " " + url + " " + JSON.stringify(data.error),
    );
    return data;
  }
  const email = randomUUID() + "@example.invalid",
    password = randomUUID();
  await request("/incidents", "GET", undefined, 401);
  token = (
    await request(
      "/auth/register",
      "POST",
      { email, name: "Workspace operator", password },
      201,
    )
  ).token;
  await request(
    "/auth/register",
    "POST",
    { email, name: "Duplicate", password },
    400,
  );
  await request("/auth/login", "POST", { email, password: "incorrect" }, 401);
  await request("/settings", "PUT", {}, 403);
  execFileSync(process.execPath, ["dist/db/grant-admin.js", email], {
    cwd: path.join(__dirname, ".."),
    stdio: "pipe",
    env: {
      ...process.env,
      DOTENV_CONFIG_PATH: path.join(dir, "empty.env"),
      DATABASE_URL: process.env.TEST_DATABASE_URL || "",
      SQLITE_PATH: path.join(dir, "test.sqlite"),
    },
  });
  token = (await request("/auth/login", "POST", { email, password })).token;
  assert.equal((await request("/auth/me")).user.email, email);
  assert.ok(
    (await request("/auth/users")).users.some((u) => u.email === email),
  );
  const settings = await request("/settings");
  await request("/settings", "PUT", {
    ...settings,
    workspace: "Incident response",
  });
  await request("/settings/guide", "PUT", { completed: ["account"] });
  assert.deepEqual((await request("/settings/guide")).completed, ["account"]);
  const service = "service-" + randomUUID().slice(0, 6),
    now = new Date().toISOString();
  await request(
    "/health/services",
    "POST",
    { name: service, status: "healthy", latencyP99: 17 },
    201,
  );
  await request(
    "/metrics",
    "POST",
    {
      name: "latency",
      service,
      unit: "ms",
      data: [{ timestamp: now, value: 17 }],
    },
    201,
  );
  await request(
    "/logs",
    "POST",
    { service, message: "Request timed out", level: "ERROR", timestamp: now },
    201,
  );
  await request(
    "/traces",
    "POST",
    {
      service,
      operation: "read",
      traceId: "span-group",
      status: "timeout",
      duration: 17,
      timestamp: now,
    },
    201,
  );
  for (const kind of [
    "logs",
    "metrics",
    "traces",
    "deployments",
    "agents",
    "knowledge",
    "evaluations",
  ])
    assert.ok(Array.isArray((await request("/" + kind))[kind]));
  assert.equal(
    (await request("/logs?service=" + service + "&level=ERROR")).logs.length,
    1,
  );
  assert.ok(
    (await request("/health/services")).some((s) => s.name === service),
  );
  await request("/incidents", "POST", { title: "x" }, 400);
  const { incident } = await request(
    "/incidents",
    "POST",
    { title: "Request timeouts", service, autoInvestigate: false },
    201,
  );
  const id = incident.id;
  assert.equal((await request("/incidents/" + id)).incident.id, id);
  assert.equal((await request("/incidents?service=" + service)).total, 1);
  await request("/incidents/" + id, "PATCH", { status: "invalid" }, 400);
  assert.equal((await request("/investigations/" + id)).investigation, null);
  await request("/incidents/" + id + "/investigate", "POST");
  let state;
  for (let i = 0; i < 60; i++) {
    state = (await request("/investigations/" + id)).investigation;
    if (state?.currentStep === "completed") break;
    await wait(100);
  }
  assert.equal(state?.currentStep, "completed");
  assert.ok(
    (await request("/investigations/" + id + "/evidence")).evidence.some(
      (e) => e.type === "log",
    ),
  );
  assert.equal(
    (await request("/investigations/" + id + "/steps")).steps.length,
    8,
  );
  assert.ok(
    (
      await request("/investigations/" + id + "/ask", "POST", {
        question: "Status?",
      })
    ).response,
  );
  await request(
    "/investigations/" + id + "/tasks",
    "POST",
    { title: "Review timeout budget" },
    201,
  );
  assert.equal(
    (await request("/investigations/" + id + "/tasks"))[0].title,
    "Review timeout budget",
  );
  await request("/incidents/" + id, "PATCH", {
    status: "resolved",
    assignee: "Operator",
  });
  const report = (await request("/reports/" + id)).report;
  assert.equal(report.status, "resolved");
  assert.equal(report.impact.usersAffected, null);
  assert.equal(report.confidence, null);
  assert.ok((await request("/metrics/kpi")).kpiMetrics.mttr >= 0);
  const secret = randomUUID();
  await request("/workflows/integrations/github", "PUT", { secret });
  const configuration = await request(
    "/workflows/integrations/github/test",
    "POST",
  );
  assert.ok(configuration.success);
  const delivery = randomUUID();
  const payload = {
    action: "completed",
    repository: { name: service, full_name: "test/" + service },
    check_run: { id: 1, status: "completed", conclusion: "failure" },
  };
  const headers = {
    "x-github-event": "check_run",
    "x-github-delivery": delivery,
    "x-hub-signature-256":
      "sha256=" +
      createHmac("sha256", secret)
        .update(JSON.stringify(payload))
        .digest("hex"),
  };
  await request("/webhooks/github", "POST", payload, 200, headers);
  assert.equal(
    (await request("/webhooks/github", "POST", payload, 200, headers))
      .duplicate,
    true,
  );
  let run;
  for (let i = 0; i < 60; i++) {
    run = (await request("/workflows?type=failure_analysis")).workflows.find(
      (w) => w.triggerEvent.id === delivery,
    );
    if (run?.status === "waiting_approval") break;
    await wait(100);
  }
  assert.equal(run?.status, "waiting_approval");
  assert.ok(run.checkpoints.length);
  assert.equal(
    (await request("/workflows/" + run.id + "/approve", "POST")).workflow
      .status,
    "completed",
  );
  assert.ok((await request("/workflows/stats")).completed);
  await request(
    "/workflows/integrations/github/connect-repo",
    "POST",
    { repoUrl: "unrecognized" },
    400,
  );
  const repoUrl="https://github.com/guide-test/checkout";
  const connection=await request("/workflows/integrations/github/connect-repo","POST",{repoUrl,token:"test-only"});
  assert.equal(connection.repo.defaultBranch,"trunk");
  const repos=await request("/workflows/integrations/github/repos");
  assert.ok(repos.repos.some(r=>r.url===repoUrl));
  assert.ok(!JSON.stringify(repos).includes("test-only"));
  await request("/workflows/integrations/github/repos/guide-test/checkout","DELETE");
  assert.ok(!(await request("/workflows/integrations/github/repos")).repos.some(r=>r.url===repoUrl));
  await Promise.all(["reports","workflows"].map(lesson=>request("/settings/guide/"+lesson,"PATCH",{done:true})));
  const checklist=await request("/settings/guide");
  assert.ok(checklist.completed.includes("reports") && checklist.completed.includes("workflows"));
  const deliveries=[
    ["gitlab","merge_request",{object_kind:"merge_request",project:{name:service},object_attributes:{id:2,iid:2,title:"Refresh checkout",state:"opened"}},"code_review"],
    ["vercel","deployment.failed",{id:randomUUID(),type:"deployment.failed",payload:{deployment:{id:randomUUID(),name:service,target:"production"}}},"deploy_monitor"],
    ["github","push",{repository:{name:service,full_name:"test/"+service},after:randomUUID()},"ci_cd_pipeline"]
  ];
  for (const [provider,kind,body,type] of deliveries) {
    const headers=provider==="gitlab"?{"x-gitlab-event":kind,"x-gitlab-event-uuid":randomUUID()}:provider==="github"?{"x-github-event":kind,"x-github-delivery":randomUUID(),"x-hub-signature-256":"sha256="+createHmac("sha256",secret).update(JSON.stringify(body)).digest("hex")}:{};
    const delivery=await request("/webhooks/"+provider,"POST",body,200,headers);
    let record;
    for(let i=0;i<60;i++){record=(await request("/workflows?type="+type)).workflows.find(w=>w.triggerEvent.id===delivery.eventId);if(record && record.status!=="running")break;await wait(100);}
    assert.equal(record.workflowType,type);assert.ok(record.result.summary);
    assert.equal(record.status,provider==="vercel"?"waiting_approval":"completed");
  }
  await request("/workflows/"+run.id+"/retry","POST",undefined,400);
  if(process.env.TEST_DATABASE_URL){
    const {Pool}=require("pg");const verification=new Pool({connectionString:process.env.TEST_DATABASE_URL});
    try{
      const historical=(await request("/incidents","POST",{title:"Historical measurements",service,autoInvestigate:false},201)).incident;
      const investigation=await verification.query("INSERT INTO investigations (incident_id,status,current_step,progress) SELECT id,'completed','completed',100 FROM incidents WHERE incident_id=$1 RETURNING id",[historical.id]);
      await verification.query("INSERT INTO root_cause_analyses (investigation_id,summary,confidence) VALUES ($1,$2,72)",[investigation.rows[0].id,"Recorded upstream failure"]);
      await verification.query("INSERT INTO incident_reports (incident_id,executive_summary,confidence) SELECT id,$2,72 FROM incidents WHERE incident_id=$1",[historical.id,"Approved investigation summary"]);
      assert.equal((await request("/investigations/"+historical.id+"/root-cause")).rootCause.summary,"Recorded upstream failure");
      assert.equal((await request("/reports/"+historical.id)).report.executiveSummary,"Approved investigation summary");
    }finally{await verification.end();}
  }
  const failed={...run,id:randomUUID(),status:"failed",retryCount:1};
  if(process.env.TEST_DATABASE_URL) {
    const db=new (require("pg").Pool)({connectionString:process.env.TEST_DATABASE_URL});
    try{await db.query("INSERT INTO app_records VALUES ('workflows',$1,$2)",[failed.id,JSON.stringify(failed)]);}finally{await db.end();}
  } else {
    const db=new (require("node:sqlite").DatabaseSync)(path.join(dir,"test.sqlite"));
    try{db.prepare("INSERT INTO app_records VALUES ('workflows',?,?)").run(failed.id,JSON.stringify(failed));}finally{db.close();}
  }
  const retry=await request("/workflows/"+failed.id+"/retry","POST");
  assert.equal(retry.workflow.retryCount,2);assert.notEqual(retry.workflow.id,failed.id);
  await request("/workflows/"+failed.id+"/retry","POST",undefined,400);
  await request("/auth/logout", "POST");
  await request("/auth/me", "GET", undefined, 401);
});
