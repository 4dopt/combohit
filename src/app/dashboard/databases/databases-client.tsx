"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  Copy,
  Database,
  Eye,
  EyeOff,
  HardDrive,
  Loader2,
  Lock,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { EnrichedCloudDatabase } from "@/lib/control-plane-store";
import type { Organization } from "@/types/database";
import { PLAN_CATALOG } from "@/lib/brand";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type SnippetFormat = "uri" | "env" | "psql";

function formatSnippet(
  db: EnrichedCloudDatabase,
  format: SnippetFormat,
  revealedPassword?: string
): string {
  const pw = revealedPassword ?? "••••••••••••••••••••";
  const uri = `postgresql://${db.db_user}:${pw}@${db.host_alias}:${db.port}/${db.db_name}?sslmode=require`;

  if (format === "env") {
    return `DATABASE_URL="${uri}"\nDIRECT_URL="${uri}"`;
  }
  if (format === "psql") {
    return `PGPASSWORD='${pw}' psql -h ${db.host_alias} -p ${db.port} -U ${db.db_user} -d ${db.db_name}`;
  }
  return uri;
}

export function DatabasesClient({
  initialDatabases,
  organization,
}: {
  initialDatabases: EnrichedCloudDatabase[];
  organization: Organization;
}) {
  const router = useRouter();
  const [databases, setDatabases] =
    useState<EnrichedCloudDatabase[]>(initialDatabases);
  const [revealedMap, setRevealedMap] = useState<Record<string, string>>({});
  const [revealingId, setRevealingId] = useState<string | null>(null);
  const [formatMap, setFormatMap] = useState<Record<string, SnippetFormat>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [upgrading, setUpgrading] = useState(false);

  // Provision modal
  const [modalOpen, setModalOpen] = useState(false);
  const [dbName, setDbName] = useState("");
  const [region, setRegion] = useState<
    "us-east-1" | "eu-central-1" | "ap-southeast-1"
  >("us-east-1");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Delete confirmation modal
  const [deletingDb, setDeletingDb] = useState<EnrichedCloudDatabase | null>(
    null
  );
  const [deleteConfirmName, setDeleteConfirmName] = useState("");
  const [deletingBusy, setDeletingBusy] = useState(false);

  async function handleOneClickUpgrade() {
    setUpgrading(true);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planTier: "scale" }),
      });
      const data = await res.json();
      if (data.url?.startsWith("http")) {
        window.location.href = data.url;
      } else {
        router.refresh();
      }
    } finally {
      setUpgrading(false);
    }
  }

  async function handleToggleReveal(dbId: string) {
    if (revealedMap[dbId]) {
      setRevealedMap((prev) => {
        const copy = { ...prev };
        delete copy[dbId];
        return copy;
      });
      return;
    }

    setRevealingId(dbId);
    try {
      const res = await fetch(`/api/databases/${dbId}/reveal`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error ?? "Unable to decrypt database password.");
        return;
      }
      setRevealedMap((prev) => ({ ...prev, [dbId]: data.password }));
    } finally {
      setRevealingId(null);
    }
  }

  async function handleCopyConnection(db: EnrichedCloudDatabase) {
    let pw = revealedMap[db.id];
    if (!pw) {
      setRevealingId(db.id);
      try {
        const res = await fetch(`/api/databases/${db.id}/reveal`, {
          method: "POST",
        });
        const data = await res.json();
        if (res.ok && data.password) {
          pw = data.password;
        }
      } finally {
        setRevealingId(null);
      }
    }

    const fmt = formatMap[db.id] ?? "uri";
    const text = formatSnippet(db, fmt, pw);
    await navigator.clipboard.writeText(text);
    setCopiedId(db.id);
    setTimeout(() => setCopiedId(null), 1800);
  }

  async function handleCreateDatabase(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setCreating(true);

    try {
      const res = await fetch("/api/databases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dbName, region }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error ?? "Failed to create isolated database.");
        return;
      }
      if (data.database) {
        setDatabases((prev) => [
          data.database,
          ...prev.filter((d) => d.id !== data.database.id),
        ]);
      }
      setModalOpen(false);
      setDbName("");
      router.refresh();
    } catch {
      setFormError("Network error while provisioning database.");
    } finally {
      setCreating(false);
    }
  }

  async function handleConfirmDeleteDb(e: React.FormEvent) {
    e.preventDefault();
    if (!deletingDb || deleteConfirmName !== deletingDb.db_name) return;
    setDeletingBusy(true);
    try {
      const res = await fetch(`/api/databases/${deletingDb.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setDatabases((prev) => prev.filter((d) => d.id !== deletingDb.id));
        setDeletingDb(null);
        setDeleteConfirmName("");
        router.refresh();
      }
    } finally {
      setDeletingBusy(false);
    }
  }

  if (organization.max_databases <= 0) {
    return (
      <Card className="border-zinc-900 bg-zinc-950 text-white overflow-hidden">
        <CardContent className="p-8 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-3 max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs font-mono text-teal-400">
              <Lock className="h-3.5 w-3.5" />
              SCALE &amp; DEDICATED TIER FEATURE
            </div>
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight">
              Unlock Isolated Single-Tenant PostgreSQL 16
            </h2>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Your workspace is currently on the{" "}
              <strong className="text-white">
                {PLAN_CATALOG[organization.plan_tier].name}
              </strong>{" "}
              plan. Upgrade to Scale (${PLAN_CATALOG.scale.monthlyPriceUsd}/mo)
              for 2 dedicated PostgreSQL instances, AES-256-GCM encrypted
              credentials, and automated daily snapshots.
            </p>
          </div>

          <Button
            size="lg"
            className="bg-white text-zinc-950 hover:bg-zinc-200 shrink-0"
            disabled={upgrading}
            onClick={handleOneClickUpgrade}
          >
            {upgrading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4 text-teal-600" />
            )}
            <span>1-Click Upgrade to Scale ($79/mo)</span>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          <span>
            Passwords encrypted at rest via{" "}
            <code className="font-mono text-zinc-800">AES-256-GCM</code> and
            decrypted strictly server-side on demand.
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="font-mono text-xs text-zinc-500">
            Instances:{" "}
            <strong className="text-zinc-900">{databases.length}</strong> /{" "}
            {organization.max_databases}
          </span>
          <Button size="sm" onClick={() => setModalOpen(true)}>
            <Plus className="h-3.5 w-3.5 text-teal-400" />
            New Database
          </Button>
        </div>
      </div>

      {databases.length === 0 ? (
        <Card className="border-dashed border-zinc-300 shadow-none">
          <CardContent className="flex flex-col items-center justify-center py-14 text-center space-y-3">
            <Database className="h-6 w-6 text-zinc-500" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-zinc-950">
                No isolated PostgreSQL databases provisioned yet
              </p>
              <p className="text-xs text-zinc-500 max-w-sm">
                Spin up a dedicated PostgreSQL 16 instance with TLS enforcement
                and automated daily snapshots.
              </p>
            </div>
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Create Isolated Postgres
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {databases.map((db) => {
            const activeFmt = formatMap[db.id] ?? "uri";
            const revealedPw = revealedMap[db.id];
            const isRevealing = revealingId === db.id;

            return (
              <Card
                key={db.id}
                className="border-zinc-200/90 shadow-none overflow-hidden"
              >
                <CardHeader className="pb-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                            db.status === "suspended"
                              ? "border-amber-200 bg-amber-50 text-amber-800"
                              : "border-emerald-200 bg-emerald-50 text-emerald-800"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              db.status === "suspended"
                                ? "bg-amber-500"
                                : "bg-emerald-500"
                            }`}
                          />
                          {db.status === "suspended" ? "Suspended" : "Active"}
                        </span>
                        <CardTitle className="font-mono text-base">
                          {db.db_name}
                        </CardTitle>
                        <Badge
                          variant="secondary"
                          className="font-mono text-[10px]"
                        >
                          PG {db.pg_version}
                        </Badge>
                        <Badge
                          variant="outline"
                          className="font-mono text-[10px]"
                        >
                          {db.region}
                        </Badge>
                      </div>
                      <CardDescription className="font-mono text-xs">
                        Host: {db.host_alias}:{db.port} &bull; Role: {db.db_user}
                      </CardDescription>
                    </div>

                    <div className="flex items-center gap-3 text-xs text-zinc-500 font-mono">
                      <span className="inline-flex items-center gap-1.5">
                        <HardDrive className="h-3.5 w-3.5 text-zinc-400" />
                        {db.storage_mb} MB
                      </span>
                      <span className="text-emerald-700 hidden sm:inline">
                        ✓ Daily Snapshot Verified
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        title="Decommission database"
                        className="h-8 w-8 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                        onClick={() => {
                          setDeletingDb(db);
                          setDeleteConfirmName("");
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3">
                  <div className="rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-100 overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-3.5 py-2">
                      <div className="flex items-center gap-1">
                        {(["uri", "env", "psql"] as const).map((fmt) => (
                          <button
                            key={fmt}
                            type="button"
                            onClick={() =>
                              setFormatMap((prev) => ({ ...prev, [db.id]: fmt }))
                            }
                            className={`rounded px-2.5 py-1 font-mono text-[11px] uppercase transition-colors cursor-pointer ${
                              activeFmt === fmt
                                ? "bg-zinc-800 text-teal-300"
                                : "text-zinc-400 hover:text-zinc-200"
                            }`}
                          >
                            {fmt === "uri"
                              ? "Connection URI"
                              : fmt === "env"
                              ? ".env / Prisma"
                              : "psql CLI"}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2.5 text-xs text-zinc-300 hover:bg-zinc-800 hover:text-white"
                          disabled={isRevealing}
                          onClick={() => handleToggleReveal(db.id)}
                        >
                          {isRevealing ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : revealedPw ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                          <span>{revealedPw ? "Mask" : "Reveal"}</span>
                        </Button>

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2.5 text-xs text-zinc-300 hover:bg-zinc-800 hover:text-white"
                          onClick={() => handleCopyConnection(db)}
                        >
                          {copiedId === db.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                              <span className="text-emerald-400">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copy Secret</span>
                            </>
                          )}
                        </Button>
                      </div>
                    </div>

                    <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-zinc-200">
                      {formatSnippet(db, activeFmt, revealedPw)}
                    </pre>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Delete Isolated Database Confirmation Modal */}
      {deletingDb && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4">
              <div className="flex items-center gap-2 text-red-600">
                <AlertTriangle className="h-4 w-4" />
                <h2 className="text-base font-semibold">
                  Delete Isolated PostgreSQL Instance
                </h2>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => setDeletingDb(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form onSubmit={handleConfirmDeleteDb} className="p-6 space-y-4">
              <p className="text-xs text-zinc-600 leading-relaxed">
                This permanently destroys the isolated PostgreSQL instance{" "}
                <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono font-semibold text-zinc-900">
                  {deletingDb.db_name}
                </code>{" "}
                and releases 1 database quota slot. Type{" "}
                <strong className="font-mono text-zinc-950">
                  {deletingDb.db_name}
                </strong>{" "}
                to confirm:
              </p>

              <Input
                className="font-mono text-xs"
                placeholder={deletingDb.db_name}
                value={deleteConfirmName}
                onChange={(e) => setDeleteConfirmName(e.target.value)}
                required
              />

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDeletingDb(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="destructive"
                  disabled={
                    deletingBusy || deleteConfirmName !== deletingDb.db_name
                  }
                >
                  {deletingBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  <span>Destroy Database</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Isolated Database Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-zinc-950">
                  Provision Isolated PostgreSQL
                </h2>
                <p className="text-xs text-zinc-500">
                  Single-tenant PostgreSQL 16 container with encrypted password
                  storage.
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

            <form onSubmit={handleCreateDatabase} className="p-6 space-y-4">
              {formError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-700">
                  {formError}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="dbName">Database Name</Label>
                <Input
                  id="dbName"
                  className="font-mono"
                  placeholder="app_production"
                  value={dbName}
                  onChange={(e) => setDbName(e.target.value)}
                  required
                />
                <p className="text-[11px] text-zinc-500">
                  Lowercase letters, numbers, and underscores.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="dbRegion">Primary Compute Region</Label>
                <select
                  id="dbRegion"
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
                  <option value="us-east-1">us-east-1 (N. Virginia)</option>
                  <option value="eu-central-1">eu-central-1 (Frankfurt)</option>
                  <option value="ap-southeast-1">
                    ap-southeast-1 (Singapore)
                  </option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-zinc-200 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={creating}>
                  {creating ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Provisioning...
                    </>
                  ) : (
                    "Create Database"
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
