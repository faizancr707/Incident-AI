"use client";

import { WorkspaceDialog } from "@/components/ui/workspace-dialog";
import React, { useState, useEffect } from "react";
import { apiFetch, webhookAddress, type AuthUser } from "@/lib/api";
import { PreferenceFields,type Preferences } from "@/components/settings/preference-fields";
import { RequestState } from "@/components/ui/request-state";
import Link from "next/link";
import {
  Settings,
  Bell,
  Shield,
  Cpu,
  Users,
  Database,
  Github,
  Webhook,
  Plus,
  Save,
  Activity,
  Check,
  X,
  Copy,
  ExternalLink,
  RefreshCw,
  Key,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  Trash2,
  Radio,
  Sliders,
  Send,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";
import { getIntegrations, updateIntegration, testIntegration } from "@/lib/api";

interface IntegrationItem {
  id: string;
  name: string;
  status: "connected" | "disconnected";
  iconName: "github" | "slack" | "pagerduty" | "datadog" | "cloudwatch" | "postgres" | "gitlab" | "sentry" | "webhook";
  description: string;
  category: "vcs" | "alerting" | "monitoring" | "database";
  config: {
    webhookUrl?: string;
    apiKey?: string;
    secret?: string;
    channel?: string;
    region?: string;
    routingKey?: string;
    endpoint?: string;
    events?: string[];
    [key: string]: any;
  };
}

const DEFAULT_INTEGRATIONS: IntegrationItem[] = [
  {
    id: "github",
    name: "GitHub",
    status: "disconnected",
    iconName: "github",
    description: "Sync repositories, pull requests, commits, and dispatch LangGraph CI/CD workflows.",
    category: "vcs",
    config: {},
  },
  {
    id: "slack",
    name: "Slack",
    status: "disconnected",
    iconName: "slack",
    description: "Send automated incident alerts, escalation threads, and postmortem summaries.",
    category: "alerting",
    config: {},
  },
  {
    id: "pagerduty",
    name: "PagerDuty",
    status: "disconnected",
    iconName: "pagerduty",
    description: "Trigger, acknowledge, and resolve on-call incident alerts via Events API v2.",
    category: "alerting",
    config: {},
  },
  {
    id: "datadog",
    name: "Datadog",
    status: "disconnected",
    iconName: "datadog",
    description: "Ingest APM traces, error rate metrics, and distributed spans for automated analysis.",
    category: "monitoring",
    config: {},
  },
  {
    id: "cloudwatch",
    name: "AWS CloudWatch",
    status: "disconnected",
    iconName: "cloudwatch",
    description: "Query container logs, ECS task telemetry, and Lambda execution metrics.",
    category: "monitoring",
    config: {},
  },
  {
    id: "postgres",
    name: "PostgreSQL",
    status: "disconnected",
    iconName: "postgres",
    description: "Primary relational database telemetry, slow query logs, and transaction insights.",
    category: "database",
    config: {},
  },
];

const AVAILABLE_CATALOG: Omit<IntegrationItem, "status">[] = [
  {id:"vercel",name:"Vercel",iconName:"webhook",description:"Receive deployment events.",category:"vcs",config:{}},
  {
    id: "gitlab",
    name: "GitLab",
    iconName: "gitlab",
    description: "Ingest GitLab merge requests, commit pushes, and CI/CD pipeline triggers.",
    category: "vcs",
    config: {},
  },
  {
    id: "sentry",
    name: "Sentry",
    iconName: "sentry",
    description: "Capture uncaught application exceptions and correlate them with deployment releases.",
    category: "monitoring",
    config: {},
  },
];

export default function SettingsPage() {
  const [prefs,setPrefs]=useState<Preferences|null>(null);
  const [members,setMembers]=useState<AuthUser[]>([]);
  const [loadError,setLoadError]=useState<Error|null>(null);
  const [refresh,setRefresh]=useState(0);
  const [saving,setSaving]=useState(false);
  const [activeTab, setActiveTab] = useState("Integrations");
  const [integrations, setIntegrations] = useState<IntegrationItem[]>(DEFAULT_INTEGRATIONS);
  const [configuringItem, setConfiguringItem] = useState<IntegrationItem | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [isSavingIntegration, setIsSavingIntegration] = useState(false);
  const [testSuccess, setTestSuccess] = useState<string | null>(null);
  const [revealedSecrets, setRevealedSecrets] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Form states for active configuration modal
  const [editConfig, setEditConfig] = useState<Record<string, any>>({});
  const [editStatus, setEditStatus] = useState<"connected" | "disconnected">("connected");

  const [notification, setNotification] = useState<{ title: string; description?: string; variant: "success" | "error" | "info" } | null>(null);

  const { toast } = useToast();

  const notify = (title: string, description?: string, variant: "success" | "error" | "info" = "success") => {
    setNotification({ title, description, variant });
    setTimeout(() => setNotification(null), 4000);
    if (toast) {
      toast({ title, description, variant });
    }
  };

  // Fetch persisted integrations on mount from backend
  useEffect(() => {
    let isMounted = true;
    Promise.all([getIntegrations(),apiFetch<Preferences>("/settings"),apiFetch<{users:AuthUser[]}>("/auth/users")])
      .then(([res,settings,team]) => {
        if (!isMounted || !res?.integrations) return;
        setPrefs(settings);setMembers(team.users);setLoadError(null);
        setIntegrations(() =>
          [...DEFAULT_INTEGRATIONS,...AVAILABLE_CATALOG.filter(item=>res.integrations.some(i=>i.provider===item.id)).map(item=>({...item,status:"disconnected" as const}))].map((item) => {
            const found = res.integrations.find(
              (i: any) => i.provider === item.id || i.id === item.id || i.id === `integration-${item.id}`
            );
            if (!found) return item;
            return {
              ...item,
              status: found.status === "active" ? "connected" : "disconnected",
              config: {
                ...item.config,
                webhookUrl: found.webhookUrl || item.config.webhookUrl,
                secret: found.webhookSecret || item.config.secret,
                events: found.events || item.config.events,
                ...(found.metadata || {}),
              },
            };
          })
        );
      })
      .catch((err) => {
        if(isMounted) setLoadError(err);
      });
    return () => {
      isMounted = false;
    };
  }, [refresh]);

  const tabs = [
    { id: "General", icon: <Settings className="w-4 h-4" /> },
    { id: "Integrations", icon: <Webhook className="w-4 h-4" /> },
    { id: "Notifications", icon: <Bell className="w-4 h-4" /> },
    { id: "AI Configuration", icon: <Cpu className="w-4 h-4" /> },
    { id: "Team", icon: <Users className="w-4 h-4" /> },
  ];

  const handleOpenConfigure = (item: IntegrationItem) => {
    setConfiguringItem(item);
    setEditConfig({ ...item.config });
    setEditStatus(item.status);
    setTestSuccess(null);
    setIsTesting(false);
  };

  const handleCloseConfigure = () => {
    setConfiguringItem(null);
    setTestSuccess(null);
    setIsTesting(false);
  };

  const handleSaveIntegration = async () => {
    if (!configuringItem) return;
    setIsSavingIntegration(true);
    try {
      const payload = {
        name: configuringItem.name,
        status: editStatus,
        enabled: editStatus === "connected",
        webhookUrl: editConfig.webhookUrl,
        secret: editConfig.secret,
        webhookSecret: editConfig.secret,
        repositoryScope: editConfig.repositoryScope,
        events: editConfig.events,
        config: editConfig,
        metadata: {
          ...editConfig,
          channel: editConfig.channel,
          severityThreshold: editConfig.severityThreshold,
          routingKey: editConfig.routingKey,
          escalationPolicy: editConfig.escalationPolicy,
          apiKey: editConfig.apiKey,
          site: editConfig.site,
          region: editConfig.region,
          host: editConfig.host,
        },
      };

      const res = await updateIntegration(configuringItem.id, payload);

      setIntegrations((prev) =>
        prev.map((int) =>
          int.id === configuringItem.id
            ? {
                ...int,
                status: editStatus,
                config: {
                  ...editConfig,
                  ...(res?.integration?.metadata || {}),
                  webhookUrl: res?.integration?.webhookUrl || editConfig.webhookUrl,
                  secret: res?.integration?.webhookSecret || editConfig.secret,
                },
              }
            : int
        )
      );

      notify(
        `${configuringItem.name} Configured`,
        `Configuration for ${configuringItem.name} successfully saved to backend database.`
      );
      handleCloseConfigure();
    } catch (err: any) {
      console.error("Failed to save integration configuration:", err);
      notify(
        `Failed to save ${configuringItem.name}`,
        err.message || "An error occurred while saving integration configuration",
        "error"
      );
    } finally {
      setIsSavingIntegration(false);
    }
  };

  const handleTestConnection = async () => {
    if (!configuringItem) return;
    setIsTesting(true);
    setTestSuccess(null);
    try {
      const result=await testIntegration(configuringItem.id);
      setTestSuccess(result.message);notify("Configuration check",result.message);
    } catch (err: any) {
      console.error("Failed to test integration:", err);
      notify("Connection Test Failed", err.message || "Failed to reach endpoint", "error");
    } finally {
      setIsTesting(false);
    }
  };

  const handleCopy = async (text: string, keyName: string) => {
    try{await navigator.clipboard.writeText(text);}catch{notify("Clipboard unavailable",undefined,"error");return;}
    setCopiedKey(keyName);
    setTimeout(() => setCopiedKey(null), 2000);
    notify("Copied to clipboard");
  };

  const handleToggleSecret = (keyName: string) => {
    setRevealedSecrets((prev) => ({ ...prev, [keyName]: !prev[keyName] }));
  };

  const handleAddIntegration = (catalogItem: Omit<IntegrationItem, "status">) => {
    const existing = integrations.find((i) => i.id === catalogItem.id);
    if (existing) {
      setIsAddModalOpen(false);
      handleOpenConfigure(existing);
      return;
    }
    const newItem: IntegrationItem = {
      ...catalogItem,
      status: "disconnected",
    };
    setIntegrations((prev) => [...prev, newItem]);
    setIsAddModalOpen(false);
    notify("Integration Added", `${newItem.name} has been added to your integrations.`);
    handleOpenConfigure(newItem);
  };

  const handleSaveAllSettings = async () => {
    if(!prefs) return;
    setSaving(true);
    try {await apiFetch("/settings",{method:"PUT",body:JSON.stringify(prefs)});notify("Settings saved");}
    catch(err){notify("Could not save settings",err instanceof Error?err.message:undefined,"error");}
    finally{setSaving(false);}
  };

  const renderIcon = (iconName: string) => {
    switch (iconName) {
      case "github":
        return <Github className="w-5 h-5 text-graphite-900" />;
      case "slack":
        return <HashIcon className="w-5 h-5 text-[#E01E5A]" />;
      case "pagerduty":
        return <Shield className="w-5 h-5 text-[#06AC38]" />;
      case "datadog":
        return <Activity className="w-5 h-5 text-[#632CA6]" />;
      case "cloudwatch":
        return <CloudIcon className="w-5 h-5 text-[#FF9900]" />;
      case "postgres":
        return <Database className="w-5 h-5 text-[#336791]" />;
      case "gitlab":
        return <GitlabIcon className="w-5 h-5 text-[#FC6D26]" />;
      case "sentry":
        return <AlertCircle className="w-5 h-5 text-[#362D59]" />;
      default:
        return <Webhook className="w-5 h-5 text-signal-700" />;
    }
  };

  if(loadError || !prefs) return <RequestState loading={!loadError} error={loadError} retry={()=>setRefresh(r=>r+1)}/>;
  return (
    <div className="settings-view route-page flex flex-col text-graphite-900">
      {/* Top Header */}
      <div className="route-heading flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-graphite-950">Settings</h1>
          <p className="text-xs text-graphite-400 mt-0.5">
            Configure system integrations, telemetry sources, alerts, and AI agents.
          </p>
        </div>
        <button
          disabled={saving} onClick={handleSaveAllSettings}
          className="flex items-center gap-2 bg-signal-600 hover:bg-signal-700 text-white px-4 py-2 rounded-md text-sm font-semibold transition-colors shadow-sm cursor-pointer"
        >
          <Save className="w-4 h-4" />
          Save Changes
        </button>
      </div>

      {notification && (
        <div className="bg-emerald-500/10 border-b border-emerald-500/20 px-6 py-2.5 flex items-center justify-between text-xs text-emerald-700 animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span className="font-semibold">{notification.title}</span>
            {notification.description && <span className="text-emerald-700/80">— {notification.description}</span>}
          </div>
          <button aria-label="Dismiss notification" onClick={() => setNotification(null)} className="text-emerald-700 hover:text-signal-700">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="settings-layout">
        {/* Sidebar Tabs */}
        <div className="settings-tabs">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              aria-pressed={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors text-left cursor-pointer",
                activeTab === tab.id
                  ? "bg-signal-50 text-graphite-950 shadow-sm border border-porcelain-300/50"
                  : "text-graphite-400 hover:bg-porcelain-100 hover:text-graphite-700"
              )}
            >
              {tab.icon}
              {tab.id}
            </button>
          ))}
        </div>

        {/* Content Area */}
        <div className="settings-content">
          <div className="max-w-3xl">
            {/* ─── Integrations Tab ─── */}
            {activeTab === "Integrations" && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                <div className="flex justify-between items-end border-b border-porcelain-300 pb-3">
                  <div>
                    <h2 className="text-lg font-semibold text-graphite-950">Connected Integrations</h2>
                    <p className="text-xs text-graphite-400 mt-0.5">
                      Manage webhooks, event listeners, and external monitoring credentials.
                    </p>
                  </div>
                  <button
                    onClick={() => setIsAddModalOpen(true)}
                    className="text-sm text-signal-700 hover:text-signal-800 flex items-center gap-1.5 font-medium transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4" /> Add Integration
                  </button>
                </div>

                <div className="grid gap-3.5">
                  {integrations.map((int) => (
                    <div
                      key={int.id}
                      className="flex items-center justify-between p-4 bg-porcelain-100/60 hover:bg-porcelain-100 border border-porcelain-300 hover:border-porcelain-300 rounded-lg transition"
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-lg bg-white flex items-center justify-center border border-porcelain-300/80 shrink-0">
                          {renderIcon(int.iconName)}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-semibold text-graphite-900 text-sm">{int.name}</h3>
                            {int.id === "github" && (
                              <span className="text-[10px] bg-purple-500/20 text-purple-800 border border-purple-500/30 px-1.5 py-0.2 rounded font-mono">
                                LangGraph Linked
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-graphite-400 capitalize flex items-center gap-1.5 mt-0.5">
                            <span
                              className={cn(
                                "w-2 h-2 rounded-full",
                                int.status === "connected" ? "bg-signal-600" : "bg-porcelain-400"
                              )}
                            />
                            {int.status}
                          </p>
                        </div>
                      </div>

                      <button
                        onClick={() => handleOpenConfigure(int)}
                        className="px-3.5 py-1.5 text-xs font-semibold text-graphite-900 hover:text-signal-700 bg-white hover:bg-signal-50 border border-porcelain-300 rounded-md transition-colors shadow-sm cursor-pointer"
                      >
                        Configure
                      </button>
                    </div>
                  ))}
                </div>

                {/* Webhook Engine Banner */}
                <div className="p-4 rounded-xl border border-porcelain-300 bg-white/60 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-signal-600/10 rounded-lg text-signal-700">
                      <Zap className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-graphite-900">
                        Advanced Webhook & Signature Management
                      </h4>
                      <p className="text-xs text-graphite-400">
                        View raw delivery payloads, HMAC keys, and LangGraph workflow dispatchers.
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/integrations"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-signal-700 hover:text-signal-800 bg-porcelain-100 border border-porcelain-300 rounded-lg transition"
                  >
                    Open Engine
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            )}

            {/* ─── General Tab ─── */}
            {["General","Notifications","AI Configuration"].includes(activeTab) && <PreferenceFields tab={activeTab} value={prefs} set={setPrefs}/>}
            {activeTab === "Team" && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                <div className="flex justify-between items-center border-b border-porcelain-300 pb-3">
                  <div>
                    <h2 className="text-lg font-semibold text-graphite-950">Team Members & Access Control</h2>
                    <p className="text-xs text-graphite-400">Role-based access control (RBAC) across incidents and workflows.</p>
                  </div>
                  <button
                    onClick={()=>navigator.clipboard.writeText(new URL("/signup",location.origin).href).then(()=>notify("Sign-up link copied")).catch(()=>notify("Unable to copy link",undefined,"error"))}
                    className="text-xs font-semibold px-3 py-1.5 bg-signal-600 hover:bg-signal-700 text-white rounded-md transition cursor-pointer"
                  >
                    Copy sign-up link
                  </button>
                </div>

                <div className="space-y-3">
                  {members.map((member) => (
                    <div
                      key={member.email}
                      className="p-3.5 bg-porcelain-100/50 border border-porcelain-300 rounded-lg flex items-center justify-between"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-graphite-900">{member.name}</span>
                          <span
                            className={cn(
                              "text-[10px] font-mono px-2 py-0.5 rounded uppercase font-bold",
                              member.role === "owner" && "bg-signal-600/20 text-signal-700 border border-signal-500/30",
                              member.role === "engineer" && "bg-blue-500/20 text-blue-700 border border-blue-500/30",
                              member.role === "viewer" && "bg-signal-50 text-graphite-400"
                            )}
                          >
                            {member.role}
                          </span>
                        </div>
                        <p className="text-xs text-graphite-400">{member.email} • {member.team}</p>
                      </div>
                      <span className="text-xs text-graphite-500 font-mono">Active</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ─── Configure Integration Modal ─── */}
      {configuringItem && (
        <WorkspaceDialog title={"Configure " + configuringItem.name} onClose={handleCloseConfigure}>
          <div className="bg-white border border-porcelain-300 rounded-xl max-w-xl w-full p-6 shadow-2xl relative animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex items-start justify-between pb-4 border-b border-porcelain-300">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-porcelain-100 flex items-center justify-center border border-porcelain-300 shrink-0">
                  {renderIcon(configuringItem.iconName)}
                </div>
                <div>
                  <h3 className="text-base font-bold text-graphite-950">
                    Configure {configuringItem.name}
                  </h3>
                  <p className="text-xs text-graphite-400">{configuringItem.description}</p>
                </div>
              </div>
              <button
                aria-label="Close configuration" onClick={handleCloseConfigure}
                className="p-1 rounded-md text-graphite-400 hover:text-signal-700 hover:bg-signal-50 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="py-5 space-y-4 text-xs">
              {/* Status Toggle */}
              <div className="flex items-center justify-between p-3 bg-porcelain-100 border border-porcelain-300 rounded-lg">
                <div>
                  <span className="font-semibold text-graphite-900 block">Integration Status</span>
                  <span className="text-graphite-400 text-[11px]">
                    Enable or pause event syncing and notifications for this provider
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setEditStatus(editStatus === "connected" ? "disconnected" : "connected")}
                    className={cn(
                      "px-3 py-1 rounded text-xs font-semibold transition cursor-pointer",
                      editStatus === "connected"
                        ? "bg-signal-600/20 text-signal-700 border border-signal-500/40"
                        : "bg-signal-50 text-graphite-400 border border-porcelain-300"
                    )}
                  >
                    {editStatus === "connected" ? "Connected" : "Disconnected"}
                  </button>
                </div>
              </div>

              {/* Dynamic Fields by Provider */}
              {["github","gitlab","vercel"].includes(configuringItem.id) && (
                <>
                  <div>
                    <label htmlFor="webhook-payload-url-target" className="font-semibold text-graphite-600 block mb-1">
                      Webhook Payload URL (Target)
                    </label>
                    <div className="flex items-center gap-2">
                      <input id="webhook-payload-url-target"
                        type="text"
                        readOnly
                        value={webhookAddress(configuringItem.id,editConfig.webhookUrl)}
                        className="w-full bg-porcelain-100 border border-porcelain-300 rounded-md px-3 py-2 text-graphite-700 font-mono text-[11px]"
                      />
                      <button
                        onClick={() => handleCopy(webhookAddress(configuringItem.id,editConfig.webhookUrl), "gh_url")}
                        className="p-2 bg-porcelain-100 border border-porcelain-300 hover:bg-signal-50 rounded-md text-graphite-600 transition cursor-pointer"
                        title="Copy Webhook URL"
                      >
                        {copiedKey === "gh_url" ? <Check className="w-4 h-4 text-signal-700" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="webhook-signing-secret" className="font-semibold text-graphite-600 block mb-1">
                      Webhook signing secret
                    </label>
                    <div className="flex items-center gap-2">
                      <input id="webhook-signing-secret"
                        type={revealedSecrets["gh_sec"] ? "text" : "password"}
                        value={editConfig.secret || ""}
                        onChange={(e) => setEditConfig({ ...editConfig, secret: e.target.value })}
                        className="w-full bg-porcelain-100 border border-porcelain-300 rounded-md px-3 py-2 text-graphite-900 font-mono text-[11px] focus:outline-none focus:border-signal-500"
                      />
                      <button
                        aria-label={revealedSecrets["gh_sec"] ? "Hide signing secret" : "Show signing secret"}
                        onClick={() => handleToggleSecret("gh_sec")}
                        className="p-2 bg-porcelain-100 border border-porcelain-300 hover:bg-signal-50 rounded-md text-graphite-600 transition cursor-pointer"
                      >
                        {revealedSecrets["gh_sec"] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="target-repositories" className="font-semibold text-graphite-600 block mb-1">
                      Target Repositories
                    </label>
                    <input id="target-repositories"
                      type="text"
                      value={editConfig.repositoryScope || ""}
                      onChange={(e) => setEditConfig({ ...editConfig, repositoryScope: e.target.value })}
                      placeholder="e.g. acme/api-gateway, acme/web-app"
                      className="w-full bg-porcelain-100 border border-porcelain-300 rounded-md px-3 py-2 text-graphite-900 text-xs focus:outline-none focus:border-signal-500"
                    />
                  </div>
                </>
              )}

              {configuringItem.id === "slack" && (
                <>
                  <div>
                    <label htmlFor="incoming-webhook-url" className="font-semibold text-graphite-600 block mb-1">Incoming Webhook URL</label>
                    <input id="incoming-webhook-url"
                      type="text"
                      value={editConfig.webhookUrl || ""}
                      onChange={(e) => setEditConfig({ ...editConfig, webhookUrl: e.target.value })}
                      className="w-full bg-porcelain-100 border border-porcelain-300 rounded-md px-3 py-2 text-graphite-900 font-mono text-[11px] focus:outline-none focus:border-signal-500"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="notification-channel" className="font-semibold text-graphite-600 block mb-1">Notification Channel</label>
                      <input id="notification-channel"
                        type="text"
                        value={editConfig.channel || ""}
                        onChange={(e) => setEditConfig({ ...editConfig, channel: e.target.value })}
                        className="w-full bg-porcelain-100 border border-porcelain-300 rounded-md px-3 py-2 text-graphite-900 text-xs focus:outline-none focus:border-signal-500"
                      />
                    </div>
                    <div>
                      <label htmlFor="severity-trigger" className="font-semibold text-graphite-600 block mb-1">Severity Trigger</label>
                      <select id="severity-trigger"
                        value={editConfig.severityThreshold || "P1 & P2 Only"}
                        onChange={(e) => setEditConfig({ ...editConfig, severityThreshold: e.target.value })}
                        className="w-full bg-porcelain-100 border border-porcelain-300 rounded-md px-3 py-2 text-graphite-900 text-xs focus:outline-none focus:border-signal-500"
                      >
                        <option>P1 Only (Critical)</option>
                        <option>P1 & P2 Only</option>
                        <option>All Incidents (P1 - P4)</option>
                      </select>
                    </div>
                  </div>
                </>
              )}

              {configuringItem.id === "pagerduty" && (
                <>
                  <div>
                    <label htmlFor="events-api-v2-routing-key" className="font-semibold text-graphite-600 block mb-1">
                      Events API v2 Routing Key
                    </label>
                    <input id="events-api-v2-routing-key"
                      type="text"
                      value={editConfig.routingKey || ""}
                      onChange={(e) => setEditConfig({ ...editConfig, routingKey: e.target.value })}
                      className="w-full bg-porcelain-100 border border-porcelain-300 rounded-md px-3 py-2 text-graphite-900 font-mono text-[11px] focus:outline-none focus:border-signal-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="escalation-policy" className="font-semibold text-graphite-600 block mb-1">Escalation Policy</label>
                    <input id="escalation-policy"
                      type="text"
                      value={editConfig.escalationPolicy || ""}
                      onChange={(e) => setEditConfig({ ...editConfig, escalationPolicy: e.target.value })}
                      className="w-full bg-porcelain-100 border border-porcelain-300 rounded-md px-3 py-2 text-graphite-900 text-xs focus:outline-none focus:border-signal-500"
                    />
                  </div>
                </>
              )}

              {configuringItem.id === "datadog" && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="datadog-api-key" className="font-semibold text-graphite-600 block mb-1">Datadog API Key</label>
                      <input id="datadog-api-key"
                        type="password"
                        value={editConfig.apiKey || ""}
                        onChange={(e) => setEditConfig({ ...editConfig, apiKey: e.target.value })}
                        className="w-full bg-porcelain-100 border border-porcelain-300 rounded-md px-3 py-2 text-graphite-900 font-mono text-[11px] focus:outline-none focus:border-signal-500"
                      />
                    </div>
                    <div>
                      <label htmlFor="datadog-site" className="font-semibold text-graphite-600 block mb-1">Datadog Site</label>
                      <select id="datadog-site"
                        value={editConfig.site || "datadoghq.com"}
                        onChange={(e) => setEditConfig({ ...editConfig, site: e.target.value })}
                        className="w-full bg-porcelain-100 border border-porcelain-300 rounded-md px-3 py-2 text-graphite-900 text-xs focus:outline-none focus:border-signal-500"
                      >
                        <option>datadoghq.com (US1)</option>
                        <option>us3.datadoghq.com (US3)</option>
                        <option>datadoghq.eu (EU)</option>
                      </select>
                    </div>
                  </div>
                </>
              )}

              {configuringItem.id === "cloudwatch" && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="aws-region" className="font-semibold text-graphite-600 block mb-1">AWS Region</label>
                      <input id="aws-region"
                        type="text"
                        value={editConfig.region || "us-east-1"}
                        onChange={(e) => setEditConfig({ ...editConfig, region: e.target.value })}
                        className="w-full bg-porcelain-100 border border-porcelain-300 rounded-md px-3 py-2 text-graphite-900 text-xs focus:outline-none focus:border-signal-500"
                      />
                    </div>
                    <div>
                      <label htmlFor="log-group-name" className="font-semibold text-graphite-600 block mb-1">Log Group Name</label>
                      <input id="log-group-name"
                        type="text"
                        value={editConfig.logGroupName || ""}
                        onChange={(e) => setEditConfig({ ...editConfig, logGroupName: e.target.value })}
                        className="w-full bg-porcelain-100 border border-porcelain-300 rounded-md px-3 py-2 text-graphite-900 text-xs focus:outline-none focus:border-signal-500"
                      />
                    </div>
                  </div>
                </>
              )}

              {configuringItem.id === "postgres" && (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="col-span-2">
                      <label htmlFor="host" className="font-semibold text-graphite-600 block mb-1">Host</label>
                      <input id="host"
                        type="text"
                        value={editConfig.host || ""}
                        onChange={(e) => setEditConfig({ ...editConfig, host: e.target.value })}
                        className="w-full bg-porcelain-100 border border-porcelain-300 rounded-md px-3 py-2 text-graphite-900 text-xs focus:outline-none focus:border-signal-500"
                      />
                    </div>
                    <div>
                      <label htmlFor="port" className="font-semibold text-graphite-600 block mb-1">Port</label>
                      <input id="port"
                        type="number"
                        value={editConfig.port || 5432}
                        onChange={(e) => setEditConfig({ ...editConfig, port: Number(e.target.value) })}
                        className="w-full bg-porcelain-100 border border-porcelain-300 rounded-md px-3 py-2 text-graphite-900 text-xs focus:outline-none focus:border-signal-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="database-name" className="font-semibold text-graphite-600 block mb-1">Database Name</label>
                    <input id="database-name"
                      type="text"
                      value={editConfig.database || ""}
                      onChange={(e) => setEditConfig({ ...editConfig, database: e.target.value })}
                      className="w-full bg-porcelain-100 border border-porcelain-300 rounded-md px-3 py-2 text-graphite-900 text-xs focus:outline-none focus:border-signal-500"
                    />
                  </div>
                </>
              )}

              {/* Live Test Feedback */}
              {testSuccess && (
                <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
                  <span>{testSuccess}</span>
                </div>
              )}
            </div>

            {/* Modal Actions */}
            <div className="pt-4 border-t border-porcelain-300 flex items-center justify-between">
              <button
                onClick={handleTestConnection}
                disabled={isTesting}
                className="px-3 py-1.5 rounded-md bg-porcelain-100 hover:bg-signal-50 text-graphite-700 border border-porcelain-300 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              >
                {isTesting ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-signal-700" />
                ) : (
                  <Send className="w-3.5 h-3.5 text-signal-700" />
                )}
                {isTesting ? "Testing Connection..." : "Test Connection"}
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleCloseConfigure}
                  className="px-3 py-1.5 rounded-md text-xs font-semibold text-graphite-400 hover:text-graphite-900 hover:bg-signal-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveIntegration}
                  disabled={isSavingIntegration}
                  className="px-4 py-1.5 rounded-md text-xs font-semibold bg-signal-600 hover:bg-signal-700 text-white transition cursor-pointer shadow-sm flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isSavingIntegration && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  {isSavingIntegration ? "Saving..." : "Save Configuration"}
                </button>
              </div>
            </div>
          </div>
        </WorkspaceDialog>
      )}

      {/* ─── Add Integration Modal ─── */}
      {isAddModalOpen && (
        <WorkspaceDialog title="Add integration" onClose={() => setIsAddModalOpen(false)}>
          <div className="bg-white border border-porcelain-300 rounded-xl max-w-lg w-full p-6 shadow-2xl relative animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-4 border-b border-porcelain-300">
              <div>
                <h3 className="text-base font-bold text-graphite-950">Add Integration</h3>
                <p className="text-xs text-graphite-400">Choose a service or provider to connect</p>
              </div>
              <button
                aria-label="Close integration picker" onClick={() => setIsAddModalOpen(false)}
                className="p-1 rounded-md text-graphite-400 hover:text-signal-700 hover:bg-signal-50 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-4 grid gap-3 max-h-96 overflow-y-auto">
              {AVAILABLE_CATALOG.map((item) => (
                <div
                  key={item.id}
                  onClick={() => handleAddIntegration(item)}
                  className="p-3.5 bg-porcelain-100/60 hover:bg-porcelain-100 border border-porcelain-300 hover:border-signal-500/50 rounded-lg flex items-center justify-between cursor-pointer transition group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-white flex items-center justify-center border border-porcelain-300">
                      {renderIcon(item.iconName)}
                    </div>
                    <div>
                      <h4 className="text-xs font-semibold text-graphite-900 group-hover:text-signal-700 transition">
                        {item.name}
                      </h4>
                      <p className="text-[11px] text-graphite-400">{item.description}</p>
                    </div>
                  </div>
                  <Plus className="w-4 h-4 text-graphite-400 group-hover:text-signal-700" />
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-porcelain-300 flex justify-end">
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="px-3 py-1.5 text-xs text-graphite-400 hover:text-signal-700"
              >
                Close
              </button>
            </div>
          </div>
        </WorkspaceDialog>
      )}
    </div>
  );
}

// Icon stubs
function HashIcon(props: any) {
  return (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="4" x2="20" y1="9" y2="9" />
      <line x1="4" x2="20" y1="15" y2="15" />
      <line x1="10" x2="8" y1="3" y2="21" />
      <line x1="16" x2="14" y1="3" y2="21" />
    </svg>
  );
}

function CloudIcon(props: any) {
  return (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.5 19c9-2.5 4.5-13-2-9.5-2-4-9-4-11 0-7.5-3.5-11 7-2 9.5" />
    </svg>
  );
}

function GitlabIcon(props: any) {
  return (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
      <path d="m23.6 9.57-1.31-4.04a.89.89 0 0 0-1.7 0L19.28 9.57H4.72L3.41 5.53a.89.89 0 0 0-1.7 0L.4 9.57a1.8 1.8 0 0 0 .65 2.01L12 20.3l10.95-8.72a1.8 1.8 0 0 0 .65-2.01Z" />
    </svg>
  );
}
