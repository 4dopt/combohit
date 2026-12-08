"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import {
  clearSandboxSession,
  getSandboxSession,
  setSandboxSession,
} from "@/lib/local-sandbox";
import { maskWhiteLabelMessage } from "@/lib/security/sanitize";
import { recordProvisioningLog } from "@/lib/audit";
import { BRAND } from "@/lib/brand";

export interface AuthFormState {
  error?: string;
  success?: string;
}

const credentialsSchema = z.object({
  email: z.string().trim().email("Enter a valid work email address."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters long.")
    .max(128, "Password is too long."),
});

const emailOnlySchema = z.object({
  email: z.string().trim().email("Enter a valid work email address."),
});

const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "New password must be at least 8 characters long.")
      .max(128, "Password is too long."),
    confirmPassword: z.string(),
  })
  .refine((val) => val.password === val.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

const signupSchema = credentialsSchema.extend({
  orgName: z
    .string()
    .trim()
    .min(2, "Organization name must be at least 2 characters.")
    .max(80, "Organization name must be under 80 characters.")
    .optional()
    .or(z.literal("")),
});

const onboardingSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Organization name must be at least 2 characters.")
    .max(80, "Organization name must be under 80 characters."),
});

export async function loginAction(
  _prevState: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const parsed = credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid credentials." };
  }

  const { isConfigured } = getSupabaseConfig();
  if (!isConfigured) {
    const existing = await getSandboxSession();
    await setSandboxSession({
      userId: existing?.userId ?? randomUUID(),
      email: parsed.data.email,
      org: existing?.org ?? null,
    });
    revalidatePath("/", "layout");
    redirect(existing?.org ? "/dashboard" : "/onboarding");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    return {
      error: maskWhiteLabelMessage(
        error?.message,
        "Invalid email or password."
      ),
    };
  }

  const { data: org } = await supabase
    .from("organizations")
    .select("id")
    .eq("owner_id", data.user.id)
    .limit(1)
    .maybeSingle();

  revalidatePath("/", "layout");
  redirect(org ? "/dashboard" : "/onboarding");
}

export async function signupAction(
  _prevState: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const parsed = signupSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    orgName: formData.get("orgName") ?? "",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid signup data." };
  }

  const { isConfigured } = getSupabaseConfig();
  if (!isConfigured) {
    const userId = randomUUID();
    const org = parsed.data.orgName
      ? {
          id: randomUUID(),
          name: parsed.data.orgName,
          plan_tier: "launch" as const,
          subscription_status: "incomplete" as const,
          max_apps: 1,
          max_databases: 0,
          max_mailboxes: 5,
          created_at: new Date().toISOString(),
        }
      : null;

    await setSandboxSession({
      userId,
      email: parsed.data.email,
      org,
    });

    revalidatePath("/", "layout");
    redirect(org ? "/dashboard" : "/onboarding");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${BRAND.appUrl}/auth/callback`,
      data: {
        pending_org_name: parsed.data.orgName || null,
      },
    },
  });

  if (error) {
    return {
      error: maskWhiteLabelMessage(
        error.message,
        "Unable to create account right now."
      ),
    };
  }

  if (data.session && data.user) {
    if (parsed.data.orgName) {
      const { data: createdOrg } = await supabase
        .from("organizations")
        .insert({
          owner_id: data.user.id,
          name: parsed.data.orgName,
        })
        .select("id")
        .maybeSingle();

      if (createdOrg?.id) {
        await recordProvisioningLog({
          orgId: createdOrg.id,
          action: "organization.created",
          provider: "auth",
          status: "success",
          metadata: { org_name: parsed.data.orgName },
        });
        revalidatePath("/", "layout");
        redirect("/dashboard");
      }
    }

    revalidatePath("/", "layout");
    redirect("/onboarding");
  }

  return {
    success:
      "Check your inbox for a verification link to activate your workspace.",
  };
}

export async function forgotPasswordAction(
  _prevState: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const parsed = emailOnlySchema.safeParse({
    email: formData.get("email"),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Enter a valid work email.",
    };
  }

  const { isConfigured } = getSupabaseConfig();
  if (!isConfigured) {
    return {
      success:
        "Sandbox mode active: no email server required — open /reset-password directly to set a new password.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(
    parsed.data.email,
    {
      redirectTo: `${BRAND.appUrl}/auth/callback?next=/reset-password`,
    }
  );

  if (error) {
    return {
      error: maskWhiteLabelMessage(
        error.message,
        "Unable to send password recovery email right now."
      ),
    };
  }

  return {
    success:
      "If an account exists for that email address, a password recovery link has been sent.",
  };
}

export async function resetPasswordAction(
  _prevState: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const parsed = resetPasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Enter a valid new password.",
    };
  }

  const { isConfigured } = getSupabaseConfig();
  if (!isConfigured) {
    revalidatePath("/", "layout");
    redirect("/login?reset=1");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      error:
        "Your password recovery link has expired or is invalid. Request a new link.",
    };
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    return {
      error: maskWhiteLabelMessage(
        error.message,
        "Unable to update password right now."
      ),
    };
  }

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function createOrganizationAction(
  _prevState: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const parsed = onboardingSchema.safeParse({
    name: formData.get("name"),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Enter a valid workspace name.",
    };
  }

  const { isConfigured } = getSupabaseConfig();
  if (!isConfigured) {
    const existing = await getSandboxSession();
    await setSandboxSession({
      userId: existing?.userId ?? randomUUID(),
      email: existing?.email ?? "founder@acmestudio.com",
      org: {
        id: randomUUID(),
        name: parsed.data.name,
        plan_tier: "launch",
        subscription_status: "incomplete",
        max_apps: 1,
        max_databases: 0,
        max_mailboxes: 5,
        created_at: new Date().toISOString(),
      },
    });
    revalidatePath("/", "layout");
    redirect("/dashboard");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: existingOrg } = await supabase
    .from("organizations")
    .select("id")
    .eq("owner_id", user.id)
    .limit(1)
    .maybeSingle();

  if (existingOrg?.id) {
    redirect("/dashboard");
  }

  const { data: newOrg, error } = await supabase
    .from("organizations")
    .insert({
      owner_id: user.id,
      name: parsed.data.name,
    })
    .select("id")
    .single();

  if (error || !newOrg) {
    return {
      error: maskWhiteLabelMessage(
        error?.message,
        "Unable to initialize organization workspace."
      ),
    };
  }

  await recordProvisioningLog({
    orgId: newOrg.id,
    action: "organization.created",
    provider: "auth",
    status: "success",
    metadata: { org_name: parsed.data.name },
  });

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function logoutAction() {
  const { isConfigured } = getSupabaseConfig();
  if (isConfigured) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } else {
    await clearSandboxSession();
  }
  revalidatePath("/", "layout");
  redirect("/login");
}
