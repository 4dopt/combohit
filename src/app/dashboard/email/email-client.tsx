"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Globe,
  KeyRound,
  Loader2,
  Mail,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import type { EnrichedCloudMailbox } from "@/lib/control-plane-store";
import type { Organization } from "@/types/database";
import { BRAND } from "@/lib/brand";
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
import { Progress } from "@/components/ui/progress";

interface DnsCheckRow {
  type: "A" | "CNAME" | "MX" | "TXT";
  host: string;
  value: string;
  priority?: number;
  ttl: number;
  purpose: string;
  status: "verified" | "propagating" | "pending";
  detectedSummary: string;
}

function generateStrongPassword(): string {
  const chars =
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*";
  const randomValues = new Uint32Array(18);
  crypto.getRandomValues(randomValues);
  return Array.from(randomValues, (v) => chars[v % chars.length]).join("");
}

export function EmailClient({
  initialMailboxes,
  defaultDomain,
  initialDnsRecords,
  organization,
}: {
  initialMailboxes: EnrichedCloudMailbox[];
  defaultDomain: string;
  initialDnsRecords: DnsCheckRow[];
  organization: Organization;
}) {
  const router = useRouter();
  const [mailboxes, setMailboxes] =
    useState<EnrichedCloudMailbox[]>(initialMailboxes);

  const [domainInput, setDomainInput] = useState(defaultDomain);
  const [dnsRows, setDnsRows] = useState<DnsCheckRow[]>(initialDnsRecords);
  const [checkingDns, setCheckingDns] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [copiedRowIdx, setCopiedRowIdx] = useState<number | null>(null);

  // Create Mailbox Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [localPart, setLocalPart] = useState("");
  const [mailboxDomain, setMailboxDomain] = useState(defaultDomain);
  const [password, setPassword] = useState(() => generateStrongPassword());
  const [quotaMb, setQuotaMb] = useState(2048);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Reset Password Modal
  const [resetTargetEmail, setResetTargetEmail] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [resetting, setResetting] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);

  // Mailbox Lifecycle (Suspend / Delete)
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingMb, setDeletingMb] = useState<EnrichedCloudMailbox | null>(
    null
  );
  const [deletingBusy, setDeletingBusy] = useState(false);

  async function handleCheckDns(e?: React.FormEvent) {
    e?.preventDefault();
    if (!domainInput.trim()) return;
    setCheckingDns(true);
    try {
      const res = await fetch("/api/email/dns-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain: domainInput.trim() }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.records)) {
        setDnsRows(data.records);
        setLastCheckedAt(data.checkedAt);
        setMailboxDomain(data.domain);
      }
    } finally {
      setCheckingDns(false);
    }
  }

  async function handleCreateMailbox(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const res = await fetch("/api/email/mailboxes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          localPart,
          domain: mailboxDomain,
          password,
          quotaMb,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCreateError(data.error ?? "Unable to create mailbox.");
        return;
      }
      if (data.mailbox) {
        setMailboxes((prev) => [data.mailbox, ...prev]);
      }
      setCreateOpen(false);
      setLocalPart("");
      setPassword(generateStrongPassword());
      router.refresh();
    } finally {
      setCreating(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTargetEmail) return;
    setResetting(true);
    setResetSuccess(false);
    try {
      const res = await fetch("/api/email/mailboxes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          emailAddress: resetTargetEmail,
          newPassword,
        }),
      });
      if (res.ok) {
        setResetSuccess(true);
        setTimeout(() => {
          setResetTargetEmail(null);
          setResetSuccess(false);
        }, 1200);
      }
    } finally {
      setResetting(false);
    }
  }

  async function handleToggleMailboxStatus(mb: EnrichedCloudMailbox) {
    const nextStatus = mb.status === "active" ? "suspended" : "active";
    setTogglingId(mb.id);
    try {
      const res = await fetch(`/api/email/mailboxes/${mb.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (res.ok && data.mailbox) {
        setMailboxes((prev) =>
          prev.map((item) => (item.id === mb.id ? data.mailbox : item))
        );
        router.refresh();
      }
    } finally {
      setTogglingId(null);
    }
  }

  async function handleConfirmDeleteMailbox() {
    if (!deletingMb) return;
    setDeletingBusy(true);
    try {
      const res = await fetch(`/api/email/mailboxes/${deletingMb.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setMailboxes((prev) => prev.filter((m) => m.id !== deletingMb.id));
        setDeletingMb(null);
        router.refresh();
      }
    } finally {
      setDeletingBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Resend-Style Domain Authentication & Live DNS Verifier */}
      <Card className="border-zinc-200/90 shadow-none">
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-sky-600" />
                <CardTitle className="text-base">
                  Domain DNS Records &amp; Live Propagation Check
                </CardTitle>
              </div>
              <CardDescription className="text-xs mt-1">
                Configure these white-label records at your registrar, then run
                a live DNS lookup to verify MX, SPF, DKIM, and DMARC status.
              </CardDescription>
            </div>

            <form
              onSubmit={handleCheckDns}
              className="flex items-center gap-2 shrink-0"
            >
              <Input
                value={domainInput}
                onChange={(e) => setDomainInput(e.target.value)}
                placeholder="yourdomain.com"
                className="h-8 w-48 font-mono text-xs"
              />
              <Button
                type="submit"
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                disabled={checkingDns}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${checkingDns ? "animate-spin" : ""}`}
                />
                <span>{checkingDns ? "Resolving..." : "Verify DNS"}</span>
              </Button>
            </form>
          </div>
        </CardHeader>

        <CardContent className="space-y-2.5">
          <div className="overflow-x-auto rounded-lg border border-zinc-200">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 bg-zinc-50/80 text-zinc-500">
                <tr>
                  <th className="px-3.5 py-2.5 font-medium">Purpose</th>
                  <th className="px-3.5 py-2.5 font-medium">Type</th>
                  <th className="px-3.5 py-2.5 font-medium">Name</th>
                  <th className="px-3.5 py-2.5 font-medium">Content / Target</th>
                  <th className="px-3.5 py-2.5 font-medium">Status</th>
                  <th className="px-3.5 py-2.5 text-right font-medium">Copy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200/80 bg-white">
                {dnsRows.map((rec, idx) => (
                  <tr
                    key={`${rec.purpose}-${idx}`}
                    className="hover:bg-zinc-50/60"
                  >
                    <td className="px-3.5 py-2.5 font-medium text-zinc-800 whitespace-nowrap">
                      {rec.purpose}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-zinc-900">
                        {rec.type}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-[11px] text-zinc-700 whitespace-nowrap">
                      {rec.host}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-[11px] text-zinc-700 max-w-[290px] truncate">
                      {rec.priority ? `${rec.priority} ` : ""}
                      {rec.value}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      {rec.status === "verified" ? (
                        <Badge variant="success" className="text-[10px]">
                          ● Verified
                        </Badge>
                      ) : rec.status === "propagating" ? (
                        <Badge variant="warning" className="text-[10px]">
                          ◐ Propagating
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-[10px]">
                          ○ Pending DNS
                        </Badge>
                      )}
                    </td>
                    <td className="px-3.5 py-2 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={async () => {
                          await navigator.clipboard.writeText(rec.value);
                          setCopiedRowIdx(idx);
                          setTimeout(() => setCopiedRowIdx(null), 1600);
                        }}
                      >
                        {copiedRowIdx === idx ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {lastCheckedAt && (
            <p className="text-[11px] font-mono text-zinc-500">
              Live resolver check completed against public authoritative DNS at{" "}
              {new Date(lastCheckedAt).toLocaleTimeString()}.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Mailboxes Section */}
      <Card className="border-zinc-200/90 shadow-none">
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Mail className="h-4 w-4 text-zinc-700" />
                Active Domain Mailboxes ({mailboxes.length} /{" "}
                {organization.max_mailboxes})
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                IMAP / SMTP / Webmail endpoints:{" "}
                <code className="font-mono text-zinc-800">{BRAND.mailHost}</code>
              </CardDescription>
            </div>

            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" className="h-8 text-xs" asChild>
                <a href={BRAND.webmailUrl} target="_blank" rel="noreferrer">
                  <span>Open Webmail</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </Button>
              <Button
                size="sm"
                className="h-8 text-xs"
                onClick={() => setCreateOpen(true)}
              >
                <Plus className="h-3.5 w-3.5 text-teal-400" />
                Create Mailbox
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {mailboxes.length === 0 ? (
            <div className="rounded-lg border border-dashed border-zinc-200 py-10 text-center space-y-2">
              <p className="text-sm font-medium text-zinc-900">
                No mailboxes created yet
              </p>
              <p className="text-xs text-zinc-500">
                Create your first @yourdomain.com business inbox in seconds.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-zinc-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 bg-zinc-50/80 text-zinc-500">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Mailbox Address</th>
                    <th className="px-4 py-2.5 font-medium">Storage Quota</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 text-right font-medium">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/80 bg-white">
                  {mailboxes.map((mb) => {
                    const pct = Math.min(
                      100,
                      Math.round((mb.used_mb / mb.quota_mb) * 100)
                    );
                    const isBusy = togglingId === mb.id;
                    return (
                      <tr key={mb.id} className="hover:bg-zinc-50/60">
                        <td className="px-4 py-3 font-mono font-medium text-zinc-950">
                          {mb.email_address}
                        </td>
                        <td className="px-4 py-3 w-60">
                          <div className="space-y-1">
                            <div className="flex justify-between font-mono text-[11px] text-zinc-500">
                              <span>{mb.used_mb} MB used</span>
                              <span>{(mb.quota_mb / 1024).toFixed(0)} GB</span>
                            </div>
                            <Progress value={pct} className="h-1.5" />
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {mb.status === "active" ? (
                            <Badge variant="success" className="text-[10px]">
                              ● Active
                            </Badge>
                          ) : (
                            <Badge variant="warning" className="text-[10px]">
                              ⏸ Suspended
                            </Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 px-2.5 text-xs"
                              onClick={() => {
                                setResetTargetEmail(mb.email_address);
                                setNewPassword(generateStrongPassword());
                              }}
                            >
                              <KeyRound className="h-3 w-3" />
                              Password
                            </Button>

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 px-2.5 text-xs"
                              disabled={isBusy}
                              onClick={() => handleToggleMailboxStatus(mb)}
                            >
                              {isBusy ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : mb.status === "active" ? (
                                <>
                                  <PauseCircle className="h-3 w-3 text-amber-600" />
                                  Suspend
                                </>
                              ) : (
                                <>
                                  <PlayCircle className="h-3 w-3 text-emerald-600" />
                                  Resume
                                </>
                              )}
                            </Button>

                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              title="Delete mailbox"
                              className="h-7 w-7 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                              onClick={() => setDeletingMb(mb)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Delete Mailbox Confirmation Modal */}
      {deletingMb && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4">
              <div className="flex items-center gap-2 text-red-600">
                <AlertTriangle className="h-4 w-4" />
                <h2 className="text-base font-semibold">Delete Mailbox</h2>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => setDeletingMb(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs text-zinc-600 leading-relaxed">
                Permanently remove{" "}
                <strong className="font-mono text-zinc-950">
                  {deletingMb.email_address}
                </strong>{" "}
                and release 1 mailbox seat? If you only want to pause access
                temporarily, use <strong>Suspend</strong> instead.
              </p>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDeletingMb(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={deletingBusy}
                  onClick={handleConfirmDeleteMailbox}
                >
                  {deletingBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  <span>Delete Mailbox</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Mailbox Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-zinc-950">
                  Create Domain Mailbox
                </h2>
                <p className="text-xs text-zinc-500">
                  Instant IMAP/SMTP &amp; Webmail provisioning.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => setCreateOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form onSubmit={handleCreateMailbox} className="p-6 space-y-4">
              {createError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-700">
                  {createError}
                </div>
              )}

              <div className="space-y-1.5">
                <Label>Email Address</Label>
                <div className="flex items-center gap-1.5">
                  <Input
                    placeholder="founder"
                    className="font-mono text-xs"
                    value={localPart}
                    onChange={(e) => setLocalPart(e.target.value)}
                    required
                  />
                  <span className="font-mono text-sm text-zinc-400">@</span>
                  <Input
                    placeholder="yourdomain.com"
                    className="font-mono text-xs"
                    value={mailboxDomain}
                    onChange={(e) => setMailboxDomain(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="mbPassword">Initial Password</Label>
                  <button
                    type="button"
                    onClick={() => setPassword(generateStrongPassword())}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-700 hover:text-zinc-950 cursor-pointer"
                  >
                    <Wand2 className="h-3 w-3" />
                    Generate Strong
                  </button>
                </div>
                <Input
                  id="mbPassword"
                  type="text"
                  className="font-mono text-xs"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={10}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="quotaSelect">Mailbox Storage Allocation</Label>
                <select
                  id="quotaSelect"
                  value={quotaMb}
                  onChange={(e) => setQuotaMb(Number(e.target.value))}
                  className="flex h-9 w-full rounded-md border border-zinc-200 bg-white px-3 py-1 text-xs font-mono text-zinc-950"
                >
                  <option value={2048}>2 GB (Standard)</option>
                  <option value={5120}>5 GB (Executive)</option>
                  <option value={10240}>10 GB (Archive)</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-zinc-200 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCreateOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={creating}>
                  {creating ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    "Create Mailbox"
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Password Reset Modal */}
      {resetTargetEmail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-zinc-950">
                  Reset Mailbox Password
                </h2>
                <p className="font-mono text-xs text-zinc-500">
                  {resetTargetEmail}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => setResetTargetEmail(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form onSubmit={handleResetPassword} className="p-6 space-y-4">
              {resetSuccess && (
                <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                  ✓ Mailbox password updated cleanly.
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="newMbPass">New Password</Label>
                  <button
                    type="button"
                    onClick={() => setNewPassword(generateStrongPassword())}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-700 hover:text-zinc-950 cursor-pointer"
                  >
                    <Wand2 className="h-3 w-3" />
                    Regenerate
                  </button>
                </div>
                <Input
                  id="newMbPass"
                  type="text"
                  className="font-mono text-xs"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  minLength={10}
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-zinc-200 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setResetTargetEmail(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={resetting}>
                  {resetting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    "Update Password"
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
