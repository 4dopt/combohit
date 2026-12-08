import { NextResponse } from "next/server";
import { getTenantContext } from "@/lib/tenant";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { buildGitDeployWebhookUrl } from "@/lib/security/git-webhook";
import {
  getOrgAppRowById,
  syncAppDeploymentStatus,
} from "@/lib/control-plane-store";
import { fetchAppDeploymentTelemetry } from "@/lib/providers/paasAdapter";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const ctx = await getTenantContext();

  if (!ctx.user || !ctx.organization) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(`apps:logs:${ctx.organization.id}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Retry in ${rl.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  const appRow = await getOrgAppRowById(ctx.organization.id, id);
  if (!appRow) {
    return NextResponse.json(
      { error: "Application not found." },
      { status: 404 }
    );
  }

  const extra = appRow as typeof appRow & {
    build_command?: string;
    region?: string;
    env_keys?: string[];
    commit_sha?: string;
    build_duration_sec?: number;
  };

  const telemetry = await fetchAppDeploymentTelemetry({
    upstreamAppId: appRow.upstream_app_id,
    repoUrl: appRow.git_repo_url,
    branch: appRow.git_branch,
    domain: appRow.custom_domain,
    buildCommand: extra.build_command ?? "npm run build",
    region: extra.region ?? "us-east-1",
    envKeys: Array.isArray(extra.env_keys) ? extra.env_keys : ["NODE_ENV"],
    currentStatus: appRow.deploy_status,
    commitSha: extra.commit_sha ?? appRow.id.replace(/-/g, "").slice(0, 7),
    buildDurationSec: extra.build_duration_sec ?? 27,
  });

  if (telemetry.deployStatus !== appRow.deploy_status) {
    await syncAppDeploymentStatus(
      ctx.organization.id,
      appRow.id,
      telemetry.deployStatus
    );
  }

  return NextResponse.json({
    appId: appRow.id,
    deployStatus: telemetry.deployStatus,
    checkedAt: new Date().toISOString(),
    logLines: telemetry.logLines,
    deployWebhookUrl: buildGitDeployWebhookUrl(ctx.organization.id, appRow.id),
  });
}
