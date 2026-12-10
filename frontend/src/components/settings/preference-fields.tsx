import type { Dispatch, SetStateAction } from "react";
export interface Preferences {
  workspace: string;
  environment: string;
  history: string;
  telemetry: string;
  model: string;
  temperature: number;
  maxTokens: number;
  embedding: string;
  autoIndex: boolean;
  critical: boolean;
  approvals: boolean;
  digest: boolean;
}
export function PreferenceFields({
  tab,
  value,
  set,
}: {
  tab: string;
  value: Preferences;
  set: Dispatch<SetStateAction<Preferences | null>>;
}) {
  const update = (key: keyof Preferences, next: string | number | boolean) =>
    set((prev) => prev && { ...prev, [key]: next });
  const input =
    "block mt-2 w-full rounded-lg border border-porcelain-300 bg-porcelain-100 p-2.5 text-graphite-900";
  function options(key: keyof Preferences, label: string, choices: string[]) {
    return (
      <label className="block">
        {label}
        <select
          className={input}
          value={String(value[key])}
          onChange={(e) => update(key, e.target.value)}
        >
          {choices.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
    );
  }
  function toggle(key: keyof Preferences, label: string) {
    return (
      <label className="flex items-center justify-between rounded-lg border border-porcelain-300 p-3">
        {label}
        <input
          type="checkbox"
          checked={!!value[key]}
          onChange={(e) => update(key, e.target.checked)}
        />
      </label>
    );
  }
  return (
    <section className="space-y-5 text-sm text-graphite-700">
      <h2 className="text-lg font-semibold">{tab}</h2>
      {tab === "General" && (
        <>
          <label className="block">
            Workspace name
            <input
              className={input}
              value={value.workspace}
              onChange={(e) => update("workspace", e.target.value)}
            />
          </label>
          {options("environment", "Default environment", [
            "Production",
            "Staging",
            "Development",
            "All Environments",
          ])}
          {options("history", "Incident retention preference", [
            "90 Days",
            "6 Months",
            "1 Year",
            "Forever",
          ])}
          {options("telemetry", "Telemetry retention preference", [
            "14 Days",
            "30 Days",
            "60 Days",
          ])}
        </>
      )}
      {tab === "AI Configuration" && (
        <>
          {options("model", "Follow-up question model", [
            "gpt-4o-mini",
            "gpt-4o",
          ])}
          <label className="block">
            Temperature · {value.temperature}
            <input
              className={input}
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={value.temperature}
              onChange={(e) => update("temperature", Number(e.target.value))}
            />
          </label>
          <label className="block">
            Maximum response tokens
            <input
              type="number"
              min="1"
              max="4096"
              className={input}
              value={value.maxTokens}
              onChange={(e) => update("maxTokens", Number(e.target.value))}
            />
          </label>
          {options("embedding", "Embedding preference", [
            "text-embedding-3-small",
            "text-embedding-3-large",
          ])}
          {toggle("autoIndex", "Request postmortem indexing")}
        </>
      )}
      {tab === "Notifications" && (
        <>
          <p>
            Save your team's delivery preferences for connected notification
            services.
          </p>
          {toggle("critical", "Critical outage alerts")}
          {toggle("approvals", "Human approval notifications")}
          {toggle("digest", "Daily investigation digest")}
        </>
      )}
    </section>
  );
}
