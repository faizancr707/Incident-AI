import Link from "next/link";
import { Activity, ArrowDown, ArrowRight, ArrowUpRight, Boxes, Braces, Check, ChevronDown, CircleDot, Database, Flame, GitBranch, Github, Layers3, Network, Radio, ScanLine, Server, ShieldCheck, Slack, Terminal, Waypoints, Workflow } from "lucide-react";
import { Brand } from "@/components/brand";
import { PublicNav } from "@/components/public-nav";
import { EngineFigure } from "@/components/engine-figure";
import "./landing.css";

const features = [
  { icon: ScanLine, title: "Root cause analysis", text: "Trace a failure back to the code, configuration, or service that triggered it." },
  { icon: Waypoints, title: "Distributed tracing", text: "Follow a request across services and see where it broke down." },
  { icon: Terminal, title: "Log intelligence", text: "Find the log events that explain an incident, with evidence you can inspect." },
  { icon: GitBranch, title: "Deployment correlation", text: "Connect changes in service health to pull requests, commits, and releases." },
  { icon: Database, title: "Incident knowledge", text: "Bring past investigations and runbooks into the next response." },
  { icon: Workflow, title: "Multi-agent orchestration", text: "Coordinate log, trace, database, and code analysts in a single investigation." },
];
const tools = [
  { name: "GitHub", icon: Github }, { name: "OpenTelemetry", icon: Network }, { name: "PostgreSQL", icon: Database }, { name: "Slack", icon: Slack }, { name: "Prometheus", icon: Flame },
  { name: "PagerDuty", icon: Radio }, { name: "Datadog", icon: Activity }, { name: "AWS", icon: Server }, { name: "Redis", icon: Layers3 }, { name: "Grafana", icon: CircleDot },
];
const steps = [
  ["Connect your services", "Bring in telemetry, repository changes, and alerts from your stack."],
  ["Detect a signal", "Start with a production alert or report an incident in your workspace."],
  ["Investigate the evidence", "Specialist agents follow logs, traces, database activity, and code changes."],
  ["Review the resolution", "Inspect the root cause, review remediation steps, and share a postmortem."],
];
const faqs = [
  ["How does Incident AI access our data?", "Connect observability tools and repositories through their APIs and webhooks. Your workspace brings the resulting evidence together for investigation."],
  ["Can it automatically fix issues?", "Investigations produce a root cause and suggested remediation steps for your team to review."],
  ["How can I verify an AI finding?", "Open an investigation to inspect the evidence cards, timeline, and source data behind its conclusion."],
  ["How do I get started?", "Create a workspace, connect a telemetry source, and report your first incident."],
  ["Can I run it on my own infrastructure?", "The application can run with its own frontend, backend, PostgreSQL database, and Redis service."],
];

export default function LandingPage() {
  return <div className="landing">
    <PublicNav/>
    <main id="main-content">
      <section className="hero public-width">
        <div className="hero-copy">
          <div className="eyebrow"><span className="signal-indicator"><i/><i/><i/><i/></span>Production intelligence</div>
          <h1>From signal<br/>to <em>source.</em></h1>
          <p>AI-powered incident investigation for engineering teams. Connect logs, traces, and deployments to uncover what went wrong.</p>
          <div className="hero-actions"><Link className="ui-button blue-button" href="/signup">Start investigating <ArrowRight size={17}/></Link><a className="ui-button light-button" href="#how-it-works"><Workflow size={16}/>Explore workflow</a></div>
        </div>
        <EngineFigure/>
      </section>
      <section className="integration-strip" aria-label="Featured integrations"><div className="public-width strip-inner">
        <a href="#integrations" className="strip-label">Works with<br/>your stack <ArrowDown size={12}/></a>
        {tools.slice(0,5).map(({ name, icon: Icon }) => <span className="stack-brand" key={name}><Icon aria-hidden="true"/>{name}</span>)}
      </div></section>
      <section className="public-section public-width" id="features">
        <div className="section-heading"><div><div className="eyebrow"><Boxes size={14}/>Platform capabilities</div><h2>Inside the platform.</h2></div><p>One workspace for the signals, evidence, and decisions behind every incident.</p></div>
        <div className="capability-grid">{features.map(({ icon: Icon, title, text }) => <article className="capability" key={title}><div className="icon-tile"><Icon size={22}/></div><h3>{title}</h3><p>{text}</p></article>)}</div>
      </section>
      <section className="workflow-section" id="how-it-works"><div className="public-width workflow-inner">
        <div><div className="eyebrow"><GitBranch size={14}/>Investigation workflow</div><h2>Follow an<br/>investigation.</h2><Link href="/signup" className="text-action">Open your workspace <ArrowUpRight size={16}/></Link></div>
        <ol className="workflow-list">{steps.map(([title, text], index) => <li key={title}><span>{String(index+1).padStart(2,"0")}</span><div><h3>{title}</h3><p>{text}</p></div></li>)}</ol>
      </div></section>
      <section className="public-section public-width" id="integrations"><div className="section-heading"><div><div className="eyebrow"><Braces size={14}/>Integrations</div><h2>Connect your stack.</h2></div></div><div className="integration-grid">{tools.map(({name,icon:Icon}) => <div key={name}><Icon size={22}/><span>{name}</span></div>)}</div></section>
      <section id="security" className="security-section public-width"><div className="security-card"><div className="icon-tile"><ShieldCheck/></div><h2>Workspace security.</h2><p>Manage who can investigate incidents, configure integrations, and approve workflow actions.</p><ul>{["Role-based access", "Webhook signature verification", "Human approval checkpoints"].map(item=><li key={item}><Check size={16}/>{item}</li>)}</ul></div>
        <div className="faq"><h2>Common questions</h2>{faqs.map(([q,a]) => <details key={q} name="faq"><summary>{q}<ChevronDown size={16}/></summary><p>{a}</p></details>)}</div>
      </section>
    </main>
    <footer className="public-footer"><div className="public-width"><Brand/><nav aria-label="Footer navigation"><a href="#features">Platform</a><a href="#security">Security</a><Link href="/signin">Sign in <ArrowUpRight size={13}/></Link></nav></div></footer>
  </div>;
}
