import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { verifyGitWebhookToken } from "@/lib/security/git-webhook";
import { maskWhiteLabelMessage } from "@/lib/security/sanitize";
import {
  appendAuditLog,
  getAppWithOrgForWebhook,
  markAppRedeployed,
} from "@/lib/control-plane-store";
import { triggerDeploy } from "@/lib/providers/paasAdapter";

/**
 * Git-Push Auto-Deploy Webhook (`POST /api/webhooks/git/[id]?token=<hmac>`)
 * Accepts GitHub / GitLab `push` webhook payloads, validates timing-safe HMAC token,
 * checks target branch and active organization subscription, and triggers an automated build.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const url = new URL(req.url);
  const providedToken =
    url.searchParams.get("token") ?? req.headers.get("x-shipbase-token");

  const rl = checkRateLimit(`git:webhook:${id}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Webhook rate limit exceeded. Retry in ${rl.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  const lookup = await getAppWithOrgForWebhook(id);
  if (!lookup) {
    return NextResponse.json(
      { error: "Deployment target not found." },
      { status: 404 }
    );
  }

  const { app, subscriptionStatus } = lookup;
  if (!verifyGitWebhookToken(app.org_id, app.id, providedToken)) {
    return NextResponse.json(
      { error: "Invalid deploy webhook token." },
      { status: 401 }
    );
  }

  // Handle GitHub webhook ping test gracefully
  const githubEvent = req.headers.get("x-github-event");
  if (githubEvent === "ping") {
    return NextResponse.json({
      ok: true,
      ping: "pong",
      targetBranch: app.git_branch,
    });
  }

  // Optional branch filter from GitHub/GitLab push event payload (`ref: "refs/heads/main"`)
  const payload = (await req.json().catch(() => ({}))) as {
    ref?: string;
    after?: string;
  };
  if (typeof payload.ref === "string" && payload.ref.startsWith("refs/heads/")) {
    const pushedBranch = payload.ref.slice("refs/heads/".length);
    if (pushedBranch !== app.git_branch) {
      return NextResponse.json({
        ok: true,
        skipped: true,
        reason: `Push to '${pushedBranch}' ignored (configured branch is '${app.git_branch}').`,
      });
    }
  }

  if (subscriptionStatus !== "active") {
    return NextResponse.json(
      { error: "Organization subscription is not active." },
      { status: 403 }
    );
  }

  try {
    await triggerDeploy(app.upstream_app_id);
    await markAppRedeployed(app.org_id, app.id);

    await appendAuditLog({
      orgId: app.org_id,
      action: "app.git_webhook.deployed",
      provider: "paas",
      status: "success",
      metadata: {
        app_name: app.display_name,
        domain: app.custom_domain,
        branch: app.git_branch,
        commit_ref:
          typeof payload.after === "string" ? payload.after.slice(0, 7) : null,
      },
    });

    return NextResponse.json({
      ok: true,
      triggered: true,
      branch: app.git_branch,
      deployedAt: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: maskWhiteLabelMessage(
          err instanceof Error ? err.message : null,
          "Unable to trigger automated Git build."
        ),
      },
      { status: 502 }
    );
  }
}
