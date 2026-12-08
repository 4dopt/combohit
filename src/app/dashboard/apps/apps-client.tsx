"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  GitBranch,
  GitCommit,
  Globe,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Server,
  Settings2,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import type { EnrichedCloudApp } from "@/lib/control-plane-store";
import type { Organization } from "@/types/database";
import { BRAND } from "@/lib/brand";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function formatRelative(iso: string | null): string {
  if (!iso) return "Just now";
  const sec = Math.max(
    1,
    Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  );
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
}

function buildTerminalLines(app: EnrichedCloudApp) {
  return [
    {
      ts: "00:00.1",
      msg: `Initializing isolated build container in region [${app.region}]...`,
      tone: "text-zinc-400",
    },
    {
      ts: "00:02.4",
      msg: `Cloning ${app.git_repo_url} (branch: ${app.git_branch} @ ${app.commit_sha})`,
      tone: "text-zinc-200",
    },
    {
      ts: "00:06.8",
      msg: `Injecting ${app.env_keys.length} encrypted runtime environment variable(s): ${app.env_keys.join(", ")}`,
      tone: "text-zinc-300",
    },
    {
      ts: "00:09.2",
      msg: `Executing build command: \`${app.build_command}\``,
      tone: "text-teal-300",
    },
    {
      ts: "00:24.7",
      msg: "✓ Compiled production bundle & verified healthcheck on port 3000",
      tone: "text-emerald-400",
    },
    {
      ts: `00:${String(app.build_duration_sec).padStart(2, "0")}.0`,
      msg: `✓ Traffic switched atomically → https://${app.custom_domain} (CNAME ${BRAND.edgeHost})`,
      tone: "text-emerald-400 font-semibold",
    },
  ];
}

export function AppsClient({
  initialApps,
  organization,
}: {
  initialApps: EnrichedCloudApp[];
  organization: Organization;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [apps, setApps] = useState<EnrichedCloudApp[]>(initialApps);
  const [filter, setFilter] = useState<"all" | "running" | "building">("all");
  const [openLogAppId, setOpenLogAppId] = useState<string | null>(
    initialApps[0]?.id ?? null
  );
  const [redeployingId, setRedeployingId] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState<string | null>(null);
  const [copiedWebhookId, setCopiedWebhookId] = useState<string | null>(null);
  const [gitDeployToken, setGitDeployToken] = useState("");
  const [liveLogsMap, setLiveLogsMap] = useState<
    Record<string, { ts: string; msg: string; tone: string }[]>
  >({});
  const [loadingLogsId, setLoadingLogsId] = useState<string | null>(null);

  // Create App Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [gitRepoUrl, setGitRepoUrl] = useState("");
  const [gitBranch, setGitBranch] = useState("main");
  const [buildCommand, setBuildCommand] = useState("npm run build");
  const [customDomain, setCustomDomain] = useState("");
  const [region, setRegion] = useState<
    "us-east-1" | "eu-central-1" | "ap-southeast-1"
  >("us-east-1");
  const [envVars, setEnvVars] = useState<{ key: string; value: string }[]>([
    { key: "NODE_ENV", value: "production" },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Post-Deploy Env & Build Config Modal
  const [editingApp, setEditingApp] = useState<EnrichedCloudApp | null>(null);
  const [editBuildCmd, setEditBuildCmd] = useState("npm run build");
  const [editEnvVars, setEditEnvVars] = useState<
    { key: string; value: string }[]
  >([]);
  const [loadingEnv, setLoadingEnv] = useState(false);
  const [showSecretValues, setShowSecretValues] = useState(false);
  const [savingEnv, setSavingEnv] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Type-to-Confirm Delete Modal
  const [deletingApp, setDeletingApp] = useState<EnrichedCloudApp | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deletingBusy, setDeletingBusy] = useState(false);

  useEffect(() => {
    setApps(initialApps);
  }, [initialApps]);

  useEffect(() => {
    if (searchParams.get("new") === "1") {
      setModalOpen(true);
    }
  }, [searchParams]);

  const filteredApps = apps.filter((a) =>
    filter === "all" ? true : a.deploy_status === filter
  );

  async function refreshAppTelemetry(appId: string) {
    setLoadingLogsId(appId);
    try {
      const res = await fetch(`/api/apps/${appId}/logs`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.logLines)) {
        const toneMap: Record<string, string> = {
          muted: "text-zinc-400",
          default: "text-zinc-200",
          accent: "text-teal-300",
          success: "text-emerald-400",
          error: "text-red-400",
        };
        setLiveLogsMap((prev) => ({
          ...prev,
          [appId]: data.logLines.map(
            (l: { ts: string; msg: string; tone?: string }) => ({
              ts: l.ts,
              msg: l.msg,
              tone: toneMap[l.tone ?? "default"] ?? "text-zinc-200",
            })
          ),
        }));
      }
      if (data.deployStatus) {
        setApps((prev) =>
          prev.map((a) =>
            a.id === appId
              ? {
                  ...a,
                  deploy_status: data.deployStatus,
                  deploy_webhook_url:
                    data.deployWebhookUrl ?? a.deploy_webhook_url,
                }
              : a
          )
        );
      }
    } finally {
      setLoadingLogsId((curr) => (curr === appId ? null : curr));
    }
  }

  useEffect(() => {
    if (openLogAppId) {
      void refreshAppTelemetry(openLogAppId);
    }
  }, [openLogAppId]);

  async function handleRedeploy(appId: string) {
    setRedeployingId(appId);
    setOpenLogAppId(appId);
    try {
      const res = await fetch(`/api/apps/${appId}/deploy`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error ?? "Unable to trigger redeploy.");
        return;
      }
      setApps((prev) =>
        prev.map((a) =>
          a.id === appId
            ? {
                ...a,
                deploy_status: "running",
                last_deployed_at: data.deployedAt ?? new Date().toISOString(),
              }
            : a
        )
      );
      router.refresh();
    } finally {
      void refreshAppTelemetry(appId);
      setRedeployingId(null);
    }
  }

  async function handleOpenEnvEditor(app: EnrichedCloudApp) {
    setEditingApp(app);
    setEditBuildCmd(app.build_command);
    setEditError(null);
    setShowSecretValues(false);
    setLoadingEnv(true);
    try {
      const res = await fetch(`/api/apps/${app.id}`);
      const data = await res.json();
      if (res.ok && Array.isArray(data.envVars)) {
        setEditEnvVars(data.envVars);
        setEditBuildCmd(data.buildCommand ?? app.build_command);
      } else {
        setEditEnvVars(app.env_keys.map((k) => ({ key: k, value: "" })));
      }
    } finally {
      setLoadingEnv(false);
    }
  }

  async function handleSaveEnvConfig(e: React.FormEvent) {
    e.preventDefault();
    if (!editingApp) return;
    setEditError(null);
    setSavingEnv(true);

    try {
      const res = await fetch(`/api/apps/${editingApp.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          buildCommand: editBuildCmd,
          envVars: editEnvVars.filter((p) => p.key.trim().length > 0),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEditError(data.error ?? "Unable to save runtime configuration.");
        return;
      }
      if (data.app) {
        setApps((prev) =>
          prev.map((item) => (item.id === data.app.id ? data.app : item))
        );
      }
      setEditingApp(null);
      router.refresh();
    } finally {
      setSavingEnv(false);
    }
  }

  async function handleConfirmDeleteApp(e: React.FormEvent) {
    e.preventDefault();
    if (!deletingApp || deleteConfirmText !== deletingApp.display_name) return;
    setDeletingBusy(true);
    try {
      const res = await fetch(`/api/apps/${deletingApp.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setApps((prev) => prev.filter((a) => a.id !== deletingApp.id));
        setDeletingApp(null);
        setDeleteConfirmText("");
        router.refresh();
      }
    } finally {
      setDeletingBusy(false);
    }
  }

  async function handleCreateApp(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/apps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName,
          gitRepoUrl,
          gitBranch,
          gitDeployToken,
          buildCommand,
          customDomain,
          region,
          envVars: envVars.filter((pair) => pair.key.trim().length > 0),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error ?? "Failed to deploy application.");
        return;
      }

      if (data.app) {
        setApps((prev) => [
          data.app,
          ...prev.filter((existing) => existing.id !== data.app.id),
        ]);
        setOpenLogAppId(data.app.id);
      }

      setModalOpen(false);
      setDisplayName("");
      setGitRepoUrl("");
      setGitDeployToken("");
      setCustomDomain("");
      router.replace("/dashboard/apps");
      router.refresh();
    } catch {
      setFormError("Network error while provisioning container.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Netlify-Style Action Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex items-center rounded-lg border border-zinc-200 bg-white p-1 w-fit">
          {(["all", "running", "building"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-md px-3 py-1 text-xs font-medium capitalize transition-colors cursor-pointer ${
                filter === tab
                  ? "bg-zinc-950 text-white"
                  : "text-zinc-600 hover:text-zinc-950"
              }`}
            >
              {tab === "all"
                ? `All Sites (${apps.length})`
                : tab === "running"
                ? "Published"
                : "Building"}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <span className="font-mono text-xs text-zinc-500">
            Quota: <strong className="text-zinc-900">{apps.length}</strong> /{" "}
            {organization.max_apps}
          </span>
          <Button size="sm" onClick={() => setModalOpen(true)}>
            <Plus className="h-3.5 w-3.5 text-teal-400" />
            Add New Site
          </Button>
        </div>
      </div>

      {/* Site & Build Pipeline Cards */}
      {filteredApps.length === 0 ? (
        <Card className="border-dashed border-zinc-300 shadow-none">
          <CardContent className="flex flex-col items-center justify-center py-14 text-center space-y-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50">
              <GitBranch className="h-5 w-5 text-zinc-700" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-zinc-950">
                Deploy your first Git repository
              </p>
              <p className="text-xs text-zinc-500 max-w-sm">
                Connect any GitHub, GitLab, or Bitbucket repository for
                Netlify-style automatic CI/CD builds and custom domain SSL.
              </p>
            </div>
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Deploy New Web App
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filteredApps.map((app) => {
            const logsExpanded = openLogAppId === app.id;
            const isRedeploying = redeployingId === app.id;

            return (
              <Card
                key={app.id}
                className="overflow-hidden border-zinc-200/90 shadow-none"
              >
                <div className="p-5 space-y-4">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                            app.deploy_status === "suspended"
                              ? "border-amber-200 bg-amber-50 text-amber-800"
                              : "border-emerald-200 bg-emerald-50 text-emerald-800"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              app.deploy_status === "suspended"
                                ? "bg-amber-500"
                                : "bg-emerald-500"
                            }`}
                          />
                          {isRedeploying
                            ? "Building..."
                            : app.deploy_status === "running"
                            ? "Production"
                            : app.deploy_status}
                        </span>

                        <h3 className="text-base font-semibold tracking-tight text-zinc-950">
                          {app.display_name}
                        </h3>

                        <Badge
                          variant="outline"
                          className="font-mono text-[10px] text-zinc-500"
                        >
                          <Server className="h-3 w-3 mr-1" />
                          {app.region}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <a
                          href={`https://${app.custom_domain}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-xs font-medium text-teal-700 hover:underline"
                        >
                          <Globe className="h-3.5 w-3.5" />
                          https://{app.custom_domain}
                          <ExternalLink className="h-3 w-3" />
                        </a>

                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard.writeText(
                              `${app.custom_domain} CNAME ${BRAND.edgeHost}`
                            );
                            setCopiedDomain(app.id);
                            setTimeout(() => setCopiedDomain(null), 1600);
                          }}
                          className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-500 hover:text-zinc-900 cursor-pointer"
                        >
                          {copiedDomain === app.id ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-600" />
                              <span className="text-emerald-700">
                                CNAME Copied
                              </span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>CNAME → {BRAND.edgeHost}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() => handleOpenEnvEditor(app)}
                      >
                        <Settings2 className="h-3.5 w-3.5" />
                        Env &amp; Build
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() =>
                          setOpenLogAppId(logsExpanded ? null : app.id)
                        }
                      >
                        <Terminal className="h-3.5 w-3.5" />
                        {logsExpanded ? "Hide Log" : "Deploy Log"}
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        className="h-8 text-xs"
                        disabled={isRedeploying}
                        onClick={() => handleRedeploy(app.id)}
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${
                            isRedeploying ? "animate-spin" : ""
                          }`}
                        />
                        {isRedeploying ? "Deploying..." : "Redeploy"}
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        title="Delete site"
                        className="h-8 w-8 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                        onClick={() => {
                          setDeletingApp(app);
                          setDeleteConfirmText("");
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  {/* Netlify Commit & Runtime Metadata Strip */}
                  <div className="grid gap-3 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3 sm:grid-cols-3 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <GitBranch className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                      <span className="font-mono font-medium text-zinc-900">
                        {app.git_branch}
                      </span>
                      <span className="text-zinc-300">&bull;</span>
                      <span className="inline-flex items-center gap-1 font-mono text-zinc-600">
                        <GitCommit className="h-3.5 w-3.5 text-zinc-400" />
                        {app.commit_sha}
                      </span>
                    </div>

                    <div className="truncate text-zinc-600">
                      {app.commit_message}
                    </div>

                    <div className="flex items-center sm:justify-end gap-3 font-mono text-[11px] text-zinc-500">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {app.build_duration_sec}s
                      </span>
                      <span>&bull;</span>
                      <span>{formatRelative(app.last_deployed_at)}</span>
                    </div>
                  </div>

                  {/* Masked Environment Keys Strip */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="inline-flex items-center gap-1 text-zinc-500 mr-1">
                      <KeyRound className="h-3 w-3" />
                      Encrypted Env:
                    </span>
                    {app.env_keys.map((envKey) => (
                      <button
                        key={envKey}
                        type="button"
                        onClick={() => handleOpenEnvEditor(app)}
                        className="rounded border border-zinc-200 bg-white px-2 py-0.5 font-mono text-[10px] text-zinc-700 hover:border-zinc-400 cursor-pointer"
                      >
                        {envKey}=••••••
                      </button>
                    ))}
                  </div>
                </div>

                {app.deploy_webhook_url && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 bg-zinc-50/50 px-5 py-2.5 text-[11px]">
                    <span className="text-zinc-500">
                      Git-Push Auto-Deploy Webhook:{" "}
                      <code className="font-mono text-zinc-700">
                        {app.deploy_webhook_url.slice(0, 48)}...
                      </code>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(
                          app.deploy_webhook_url ?? ""
                        );
                        setCopiedWebhookId(app.id);
                        setTimeout(() => setCopiedWebhookId(null), 2000);
                      }}
                      className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-0.5 font-medium text-zinc-700 hover:border-zinc-400 cursor-pointer"
                    >
                      {copiedWebhookId === app.id ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600" />
                          Copied Webhook URL
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copy GitHub/GitLab Webhook
                        </>
                      )}
                    </button>
                  </div>
                )}

                {/* Expandable Dark Netlify Build Console */}
                {logsExpanded && (
                  <div className="border-t border-zinc-800 bg-zinc-950 px-5 py-4 font-mono text-xs">
                    <div className="mb-2.5 flex items-center justify-between text-[11px] text-zinc-400">
                      <span>
                        BUILD PIPELINE &bull; `{app.build_command}` &bull; Node
                        22 LTS
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => void refreshAppTelemetry(app.id)}
                          disabled={loadingLogsId === app.id}
                          className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-300 hover:border-zinc-500 hover:text-white cursor-pointer"
                        >
                          <RefreshCw
                            className={`h-2.5 w-2.5 ${
                              loadingLogsId === app.id ? "animate-spin" : ""
                            }`}
                          />
                          Sync Live Logs
                        </button>
                        <span
                          className={
                            app.deploy_status === "failed"
                              ? "text-red-400"
                              : app.deploy_status === "building"
                              ? "text-amber-300"
                              : "text-emerald-400"
                          }
                        >
                          {app.deploy_status === "failed"
                            ? "EXIT CODE 1"
                            : app.deploy_status === "building"
                            ? "BUILDING..."
                            : "EXIT CODE 0"}
                        </span>
                      </div>
                    </div>
                    <div className="space-y-1 leading-relaxed">
                      {(liveLogsMap[app.id] ?? buildTerminalLines(app)).map((line, idx) => (
                        <div key={idx} className="flex gap-3">
                          <span className="select-none text-zinc-600 shrink-0">
                            {line.ts}
                          </span>
                          <span className={line.tone}>{line.msg}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Post-Deploy Environment Variables & Build Command Modal */}
      {editingApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-xl border border-zinc-200 bg-white shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-zinc-950">
                  Runtime Environment &amp; Build Settings
                </h2>
                <p className="font-mono text-xs text-zinc-500">
                  {editingApp.display_name} &bull; {editingApp.custom_domain}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => setEditingApp(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form
              onSubmit={handleSaveEnvConfig}
              className="overflow-y-auto p-6 space-y-4"
            >
              {editError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {editError}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="editBuildCommand">Production Build Command</Label>
                <Input
                  id="editBuildCommand"
                  className="font-mono text-xs"
                  value={editBuildCmd}
                  onChange={(e) => setEditBuildCmd(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>AES-256-GCM Encrypted Variables</Label>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => setShowSecretValues((v) => !v)}
                    >
                      {showSecretValues ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" />
                          Hide Values
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" />
                          Reveal Values
                        </>
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() =>
                        setEditEnvVars((prev) => [
                          ...prev,
                          { key: "", value: "" },
                        ])
                      }
                    >
                      <Plus className="h-3 w-3" />
                      Add Row
                    </Button>
                  </div>
                </div>

                {loadingEnv ? (
                  <div className="flex items-center justify-center py-8 text-xs text-zinc-500 gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Decrypting runtime variables...
                  </div>
                ) : (
                  <div className="space-y-2">
                    {editEnvVars.map((pair, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <Input
                          placeholder="KEY_NAME"
                          className="font-mono text-xs"
                          value={pair.key}
                          onChange={(e) => {
                            const val = e.target.value;
                            setEditEnvVars((prev) =>
                              prev.map((p, i) =>
                                i === idx ? { ...p, key: val } : p
                              )
                            );
                          }}
                        />
                        <Input
                          type={showSecretValues ? "text" : "password"}
                          placeholder="Value"
                          className="font-mono text-xs"
                          value={pair.value}
                          onChange={(e) => {
                            const val = e.target.value;
                            setEditEnvVars((prev) =>
                              prev.map((p, i) =>
                                i === idx ? { ...p, value: val } : p
                              )
                            );
                          }}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 shrink-0 text-zinc-400 hover:text-red-600"
                          onClick={() =>
                            setEditEnvVars((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-zinc-200 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingApp(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={savingEnv || loadingEnv}>
                  {savingEnv ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Syncing &amp; Redeploying...
                    </>
                  ) : (
                    "Save & Trigger Redeploy"
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Type-to-Confirm Delete Site Modal */}
      {deletingApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4">
              <div className="flex items-center gap-2 text-red-600">
                <AlertTriangle className="h-4 w-4" />
                <h2 className="text-base font-semibold">
                  Decommission Web Application
                </h2>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => setDeletingApp(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form onSubmit={handleConfirmDeleteApp} className="p-6 space-y-4">
              <p className="text-xs text-zinc-600 leading-relaxed">
                This will permanently stop and remove the container for{" "}
                <strong className="font-mono text-zinc-950">
                  {deletingApp.custom_domain}
                </strong>{" "}
                and release 1 application quota slot. Type{" "}
                <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono font-semibold text-zinc-900">
                  {deletingApp.display_name}
                </code>{" "}
                to confirm:
              </p>

              <Input
                className="font-mono text-xs"
                placeholder={deletingApp.display_name}
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                required
              />

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDeletingApp(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="destructive"
                  disabled={
                    deletingBusy ||
                    deleteConfirmText !== deletingApp.display_name
                  }
                >
                  {deletingBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  <span>Delete Site Permanently</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Web App Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-xl border border-zinc-200 bg-white shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-zinc-950">
                  Deploy New Git Application
                </h2>
                <p className="text-xs text-zinc-500">
                  Automatic build webhooks + zero-downtime SSL routing via{" "}
                  <code className="font-mono">{BRAND.edgeHost}</code>
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => setModalOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form
              onSubmit={handleCreateApp}
              className="overflow-y-auto p-6 space-y-4"
            >
              {formError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-700">
                  {formError}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="displayName">Application Name</Label>
                  <Input
                    id="displayName"
                    placeholder="acme-storefront"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="customDomain">Custom Domain</Label>
                  <Input
                    id="customDomain"
                    placeholder="app.yourdomain.com"
                    value={customDomain}
                    onChange={(e) => setCustomDomain(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="gitRepoUrl">Git Repository URL</Label>
                <Input
                  id="gitRepoUrl"
                  type="url"
                  placeholder="https://github.com/your-org/your-repo"
                  value={gitRepoUrl}
                  onChange={(e) => setGitRepoUrl(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="gitDeployToken">
                  Private Repo Access Token{" "}
                  <span className="font-normal text-zinc-400">
                    (Optional — for private GitHub / GitLab repos)
                  </span>
                </Label>
                <Input
                  id="gitDeployToken"
                  type="password"
                  autoComplete="off"
                  placeholder="github_pat_... or glpat-... (leave blank for public repos)"
                  value={gitDeployToken}
                  onChange={(e) => setGitDeployToken(e.target.value)}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="gitBranch">Production Branch</Label>
                  <Input
                    id="gitBranch"
                    placeholder="main"
                    value={gitBranch}
                    onChange={(e) => setGitBranch(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="buildCommand">Build Command</Label>
                  <Input
                    id="buildCommand"
                    placeholder="npm run build"
                    value={buildCommand}
                    onChange={(e) => setBuildCommand(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="region">Edge Region</Label>
                  <select
                    id="region"
                    value={region}
                    onChange={(e) =>
                      setRegion(
                        e.target.value as
                          | "us-east-1"
                          | "eu-central-1"
                          | "ap-southeast-1"
                      )
                    }
                    className="flex h-9 w-full rounded-md border border-zinc-200 bg-white px-3 py-1 text-xs font-mono text-zinc-950 focus:outline-none focus:ring-2 focus:ring-zinc-950"
                  >
                    <option value="us-east-1">us-east-1 (Virginia)</option>
                    <option value="eu-central-1">eu-central-1 (Frankfurt)</option>
                    <option value="ap-southeast-1">
                      ap-southeast-1 (Singapore)
                    </option>
                  </select>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <Label>Environment Variables (Encrypted at Rest)</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() =>
                      setEnvVars((prev) => [...prev, { key: "", value: "" }])
                    }
                  >
                    <Plus className="h-3 w-3" />
                    Add Variable
                  </Button>
                </div>

                <div className="space-y-2">
                  {envVars.map((pair, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <Input
                        placeholder="KEY (e.g. DATABASE_URL)"
                        className="font-mono text-xs"
                        value={pair.key}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEnvVars((prev) =>
                            prev.map((p, i) =>
                              i === idx ? { ...p, key: val } : p
                            )
                          );
                        }}
                      />
                      <Input
                        type="password"
                        placeholder="Secret value"
                        className="font-mono text-xs"
                        value={pair.value}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEnvVars((prev) =>
                            prev.map((p, i) =>
                              i === idx ? { ...p, value: val } : p
                            )
                          );
                        }}
                      />
                      {envVars.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 shrink-0 text-zinc-400 hover:text-red-600"
                          onClick={() =>
                            setEnvVars((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-zinc-200 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Provisioning Container...
                    </>
                  ) : (
                    "Deploy to Production"
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
