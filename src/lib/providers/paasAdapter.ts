import "server-only";
import { randomBytes } from "node:crypto";
import { encryptSecret } from "@/lib/security/crypto";
import { BRAND } from "@/lib/brand";

/**
 * Upstream PaaS Adapter (`paas-orchestrator` & `white-label-security-guard`)
 *
 * Strictly enforces:
 * - Dokploy auth via `x-api-key` header ONLY (`/api/...`)
 * - Coolify auth via `Authorization: Bearer <token>` ONLY (`/api/v1/...`)
 * - Zero logging of raw upstream JSON responses
 * - Immediate extraction of safe IDs and AES-256-GCM encryption of DB credentials
 */

type EngineMode = "dokploy" | "coolify";

function getEngineConfig() {
  const mode: EngineMode =
    process.env.PAAS_PROVIDER?.toLowerCase() === "coolify"
      ? "coolify"
      : "dokploy";
  const baseUrl = (
    process.env.PAAS_BASE_URL || "https://paas-internal.yourcloudbrand.com"
  ).replace(/\/+$/, "");
  const apiKey = process.env.PAAS_API_KEY || "";
  const mockUpstream =
    process.env.MOCK_UPSTREAM !== "false" ||
    !apiKey ||
    apiKey === "your-upstream-paas-key";

  return { mode, baseUrl, apiKey, mockUpstream };
}

function buildStrictHeaders(mode: EngineMode, apiKey: string): HeadersInit {
  if (mode === "dokploy") {
    // Rule 2: Exclusively x-api-key for Dokploy (NEVER Authorization: Bearer)
    return {
      "Content-Type": "application/json",
      Accept: "application/json",
      "x-api-key": apiKey,
    };
  }

  // Rule 2: Exclusively Authorization: Bearer for Coolify
  return {
    "Content-Type": "application/json",
    Accept: "application/json",
    Authorization: `Bearer ${apiKey}`,
  };
}

async function callUpstreamPaaS(
  endpointPath: string,
  body: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const { mode, baseUrl, apiKey } = getEngineConfig();
  const headers = buildStrictHeaders(mode, apiKey);

  const response = await fetch(`${baseUrl}${endpointPath}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    cache: "no-store",
  });

  if (!response.ok) {
    // NEVER log or forward raw upstream error text or vendor names
    throw new Error("Cloud compute engine failed to provision workload.");
  }

  const rawJson = (await response.json()) as Record<string, unknown>;
  return rawJson;
}

export interface CreateProjectAndAppInput {
  orgId: string;
  name: string;
  repoUrl: string;
  branch: string;
  domain: string;
  buildCommand?: string;
  envVars?: Record<string, string>;
}

export interface CreateProjectAndAppResult {
  upstreamProjectId: string;
  upstreamAppId: string;
  deployStatus: "building" | "running";
}

export async function createProjectAndApp(
  input: CreateProjectAndAppInput
): Promise<CreateProjectAndAppResult> {
  const { mode, mockUpstream } = getEngineConfig();

  if (mockUpstream) {
    const suffix = randomBytes(4).toString("hex");
    return {
      upstreamProjectId: `prj_${suffix}`,
      upstreamAppId: `app_${randomBytes(5).toString("hex")}`,
      deployStatus: "running",
    };
  }

  if (mode === "dokploy") {
    const projectRes = await callUpstreamPaaS("/api/project.create", {
      name: `org-${input.orgId.slice(0, 8)}-${input.name}`,
    });
    const upstreamProjectId = String(
      projectRes.projectId ?? projectRes.id ?? ""
    );

    const appRes = await callUpstreamPaaS("/api/application.create", {
      projectId: upstreamProjectId,
      name: input.name,
    });
    const upstreamAppId = String(appRes.applicationId ?? appRes.id ?? "");

    await callUpstreamPaaS("/api/application.saveGitProvider", {
      applicationId: upstreamAppId,
      customGitUrl: input.repoUrl,
      customGitBranch: input.branch,
      customGitBuildPath: "/",
    });

    await callUpstreamPaaS("/api/domain.create", {
      applicationId: upstreamAppId,
      host: input.domain,
      https: true,
      certificateType: "letsencrypt",
    });

    await callUpstreamPaaS("/api/application.deploy", {
      applicationId: upstreamAppId,
    });

    return {
      upstreamProjectId,
      upstreamAppId,
      deployStatus: "building",
    };
  }

  // Coolify v1 REST API
  const projectRes = await callUpstreamPaaS("/api/v1/projects", {
    name: `org-${input.orgId.slice(0, 8)}-${input.name}`,
  });
  const upstreamProjectId = String(projectRes.uuid ?? projectRes.id ?? "");

  const appRes = await callUpstreamPaaS("/api/v1/applications/public", {
    project_uuid: upstreamProjectId,
    git_repository: input.repoUrl,
    git_branch: input.branch,
    build_pack: "nixpacks",
    domains: `https://${input.domain}`,
    instant_deploy: true,
  });
  const upstreamAppId = String(appRes.uuid ?? appRes.id ?? "");

  return {
    upstreamProjectId,
    upstreamAppId,
    deployStatus: "building",
  };
}

export async function triggerDeploy(upstreamAppId: string): Promise<void> {
  const { mode, mockUpstream } = getEngineConfig();
  if (mockUpstream) {
    return;
  }

  if (mode === "dokploy") {
    await callUpstreamPaaS("/api/application.deploy", {
      applicationId: upstreamAppId,
    });
  } else {
    await callUpstreamPaaS("/api/v1/deploy", {
      uuid: upstreamAppId,
      force: false,
    });
  }
}

export interface CreateIsolatedPostgresResult {
  upstreamDbId: string;
  hostAlias: string;
  port: number;
  dbUser: string;
  encryptedPassword: string;
}

export async function createIsolatedPostgres(input: {
  orgId: string;
  dbName: string;
  region?: string;
}): Promise<CreateIsolatedPostgresResult> {
  const { mode, mockUpstream } = getEngineConfig();
  const regionCode = input.region || "us-east-1";
  const safeSlug = input.dbName
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .slice(0, 24);
  const generatedUser = `pg_${safeSlug}_${randomBytes(2).toString("hex")}`;
  const generatedPassword = randomBytes(20).toString("base64url");

  if (mockUpstream) {
    return {
      upstreamDbId: `db_${randomBytes(5).toString("hex")}`,
      hostAlias: `db-${regionCode}.${BRAND.domain}`,
      port: 5432,
      dbUser: generatedUser,
      encryptedPassword: encryptSecret(generatedPassword),
    };
  }

  if (mode === "dokploy") {
    const dbRes = await callUpstreamPaaS("/api/postgres.create", {
      name: `${input.orgId.slice(0, 8)}-${safeSlug}`,
      databaseName: safeSlug,
      databaseUser: generatedUser,
      databasePassword: generatedPassword,
    });
    // Extract ONLY ID and encrypt password immediately; discard raw upstream object
    const upstreamDbId = String(dbRes.postgresId ?? dbRes.id ?? "");
    const returnedPassword =
      typeof dbRes.databasePassword === "string"
        ? dbRes.databasePassword
        : generatedPassword;

    return {
      upstreamDbId,
      hostAlias: `db-${regionCode}.${BRAND.domain}`,
      port: 5432,
      dbUser: generatedUser,
      encryptedPassword: encryptSecret(returnedPassword),
    };
  }

  const dbRes = await callUpstreamPaaS("/api/v1/databases/postgresql", {
    name: `${input.orgId.slice(0, 8)}-${safeSlug}`,
    postgres_db: safeSlug,
    postgres_user: generatedUser,
    postgres_password: generatedPassword,
    instant_deploy: true,
  });
  const upstreamDbId = String(dbRes.uuid ?? dbRes.id ?? "");

  return {
    upstreamDbId,
    hostAlias: `db-${regionCode}.${BRAND.domain}`,
    port: 5432,
    dbUser: generatedUser,
    encryptedPassword: encryptSecret(generatedPassword),
  };
}

export async function suspendOrgResources(
  upstreamAppIds: string[],
  upstreamDbIds: string[]
): Promise<void> {
  const { mode, mockUpstream } = getEngineConfig();
  if (mockUpstream) return;

  for (const appId of upstreamAppIds) {
    if (mode === "dokploy") {
      await callUpstreamPaaS("/api/application.stop", { applicationId: appId });
    } else {
      await callUpstreamPaaS(`/api/v1/applications/${appId}/stop`, {});
    }
  }

  for (const dbId of upstreamDbIds) {
    if (mode === "dokploy") {
      await callUpstreamPaaS("/api/postgres.stop", { postgresId: dbId });
    } else {
      await callUpstreamPaaS(`/api/v1/databases/${dbId}/stop`, {});
    }
  }
}

export async function resumeOrgResources(
  upstreamAppIds: string[],
  upstreamDbIds: string[]
): Promise<void> {
  const { mode, mockUpstream } = getEngineConfig();
  if (mockUpstream) return;

  for (const appId of upstreamAppIds) {
    if (mode === "dokploy") {
      await callUpstreamPaaS("/api/application.start", {
        applicationId: appId,
      });
    } else {
      await callUpstreamPaaS(`/api/v1/applications/${appId}/start`, {});
    }
  }

  for (const dbId of upstreamDbIds) {
    if (mode === "dokploy") {
      await callUpstreamPaaS("/api/postgres.start", { postgresId: dbId });
    } else {
      await callUpstreamPaaS(`/api/v1/databases/${dbId}/start`, {});
    }
  }
}

export async function updateAppEnvironment(input: {
  upstreamAppId: string;
  envVars: Record<string, string>;
  buildCommand?: string;
}): Promise<void> {
  const { mode, baseUrl, apiKey, mockUpstream } = getEngineConfig();
  if (mockUpstream) return;

  const serializedEnv = Object.entries(input.envVars)
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");

  if (mode === "dokploy") {
    await callUpstreamPaaS("/api/application.saveEnvironment", {
      applicationId: input.upstreamAppId,
      env: serializedEnv,
    });
    await callUpstreamPaaS("/api/application.deploy", {
      applicationId: input.upstreamAppId,
    });
    return;
  }

  const headers = buildStrictHeaders(mode, apiKey);
  const res = await fetch(
    `${baseUrl}/api/v1/applications/${input.upstreamAppId}/envs/bulk`,
    {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        data: Object.entries(input.envVars).map(([key, value]) => ({
          key,
          value,
          is_preview: false,
        })),
      }),
      cache: "no-store",
    }
  );
  if (!res.ok) {
    throw new Error("Unable to synchronize runtime environment variables.");
  }
  await triggerDeploy(input.upstreamAppId);
}

export async function deleteUpstreamApp(upstreamAppId: string): Promise<void> {
  const { mode, baseUrl, apiKey, mockUpstream } = getEngineConfig();
  if (mockUpstream) return;

  if (mode === "dokploy") {
    await callUpstreamPaaS("/api/application.delete", {
      applicationId: upstreamAppId,
    });
    return;
  }

  const res = await fetch(`${baseUrl}/api/v1/applications/${upstreamAppId}`, {
    method: "DELETE",
    headers: buildStrictHeaders(mode, apiKey),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error("Unable to decommission application container.");
  }
}

export async function deleteUpstreamPostgres(
  upstreamDbId: string
): Promise<void> {
  const { mode, baseUrl, apiKey, mockUpstream } = getEngineConfig();
  if (mockUpstream) return;

  if (mode === "dokploy") {
    await callUpstreamPaaS("/api/postgres.remove", {
      postgresId: upstreamDbId,
    });
    return;
  }

  const res = await fetch(`${baseUrl}/api/v1/databases/${upstreamDbId}`, {
    method: "DELETE",
    headers: buildStrictHeaders(mode, apiKey),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error("Unable to decommission isolated database container.");
  }
}
