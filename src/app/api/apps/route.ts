import { NextResponse } from "next/server";
import { z } from "zod";
import { getTenantContext } from "@/lib/tenant";
import { checkPersistentRateLimit } from "@/lib/security/rate-limit";
import { buildGitDeployWebhookUrl } from "@/lib/security/git-webhook";
import { maskWhiteLabelMessage } from "@/lib/security/sanitize";
import {
  appendAuditLog,
  findExistingAppByDomain,
  insertCloudAppRecord,
} from "@/lib/control-plane-store";
import { createProjectAndApp } from "@/lib/providers/paasAdapter";

const createAppSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, "Application name must be at least 2 characters.")
    .max(60),
  gitRepoUrl: z
    .string()
    .trim()
    .url("Enter a valid Git repository URL (https://github.com/org/repo)."),
  gitBranch: z.string().trim().min(1).max(60).default("main"),
  gitDeployToken: z.string().trim().max(256).optional().default(""),
  customDomain: z
    .string()
    .trim()
    .min(4, "Enter a valid domain (e.g. app.yourdomain.com).")
    .max(120)
    .regex(
      /^[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?)+$/,
      "Enter a valid hostname without http:// or trailing slashes."
    ),
  buildCommand: z.string().trim().max(120).optional().default("npm run build"),
  region: z
    .enum(["us-east-1", "eu-central-1", "ap-southeast-1"])
    .optional()
    .default("us-east-1"),
  envVars: z
    .array(
      z.object({
        key: z.string().trim(),
        value: z.string(),
      })
    )
    .optional()
    .default([]),
});

export async function POST(req: Request) {
  const ctx = await getTenantContext();
  if (!ctx.user || !ctx.organization) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = await checkPersistentRateLimit({
    key: `apps:create:${ctx.organization.id}`,
    orgId: ctx.organization.id,
    actions: ["app.provisioned", "app.provision.failed"],
    limit: 10,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Try again in ${rl.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  // paas-orchestrator Rule 3: Server-side subscription & quota enforcement
  if (ctx.organization.subscription_status !== "active") {
    return NextResponse.json(
      {
        error:
          "Your organization subscription is not active. Activate your plan in Billing to deploy applications.",
      },
      { status: 403 }
    );
  }

  if (ctx.usage.appsCount >= ctx.organization.max_apps) {
    return NextResponse.json(
      {
        error: `Application quota reached (${ctx.usage.appsCount}/${ctx.organization.max_apps}). Upgrade your plan tier to deploy additional sites.`,
      },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const parsed = createAppSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid deployment input." },
      { status: 400 }
    );
  }

  const input = parsed.data;

  // paas-orchestrator Rule 1: Idempotent provisioning check
  const existing = await findExistingAppByDomain(
    ctx.organization.id,
    input.customDomain
  );
  if (existing) {
    const {
      upstream_project_id: _p,
      upstream_app_id: _a,
      ...safeExisting
    } = existing;
    void _p;
    void _a;
    return NextResponse.json({
      app: {
        ...safeExisting,
        deploy_webhook_url: buildGitDeployWebhookUrl(
          ctx.organization.id,
          existing.id
        ),
      },
      idempotent: true,
    });
  }

  try {
    const envMap: Record<string, string> = {};
    const envKeys: string[] = [];
    for (const pair of input.envVars) {
      if (pair.key) {
        envMap[pair.key] = pair.value;
        envKeys.push(pair.key);
      }
    }

    const provisioned = await createProjectAndApp({
      orgId: ctx.organization.id,
      name: input.displayName,
      repoUrl: input.gitRepoUrl,
      branch: input.gitBranch,
      domain: input.customDomain,
      buildCommand: input.buildCommand,
      envVars: envMap,
      gitDeployToken: input.gitDeployToken || undefined,
    });

    const created = await insertCloudAppRecord({
      orgId: ctx.organization.id,
      displayName: input.displayName,
      customDomain: input.customDomain,
      gitRepoUrl: input.gitRepoUrl,
      gitBranch: input.gitBranch,
      upstreamProjectId: provisioned.upstreamProjectId,
      upstreamAppId: provisioned.upstreamAppId,
      deployStatus: provisioned.deployStatus,
      buildCommand: input.buildCommand,
      region: input.region,
      envMap,
    });

    await appendAuditLog({
      orgId: ctx.organization.id,
      action: "app.provisioned",
      provider: "paas",
      status: "success",
      metadata: {
        app_name: input.displayName,
        domain: input.customDomain,
        branch: input.gitBranch,
        private_repo_auth: Boolean(input.gitDeployToken),
      },
    });

    return NextResponse.json(
      {
        app: {
          ...created,
          deploy_webhook_url: buildGitDeployWebhookUrl(
            ctx.organization.id,
            created.id
          ),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    await appendAuditLog({
      orgId: ctx.organization.id,
      action: "app.provision.failed",
      provider: "paas",
      status: "error",
      metadata: { domain: input.customDomain },
    });

    return NextResponse.json(
      {
        error: maskWhiteLabelMessage(
          err instanceof Error ? err.message : null,
          "Unable to provision application container."
        ),
      },
      { status: 502 }
    );
  }
}
