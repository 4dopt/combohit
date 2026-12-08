import { redirect } from "next/navigation";
import { PaperBoatIcon } from "@/components/icons/paper-boat-icon";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { BRAND } from "@/lib/brand";
import { OnboardingForm } from "./onboarding-form";

export default async function OnboardingPage() {
  const { isConfigured } = getSupabaseConfig();
  let defaultName = "";

  if (isConfigured) {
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

    if (typeof user.user_metadata?.pending_org_name === "string") {
      defaultName = user.user_metadata.pending_org_name;
    }
  }

  return (
    <div className="min-h-screen bg-zinc-50/70 flex flex-col">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-6">
          <div className="flex items-center gap-2.5 text-sm font-semibold tracking-tight">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-zinc-950 text-teal-400">
              <PaperBoatIcon className="h-4 w-4" />
            </span>
            <span>{BRAND.name}</span>
          </div>
          <span className="text-xs text-zinc-500">Step 1 of 2 &bull; Tenant Setup</span>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          <OnboardingForm defaultName={defaultName} />
        </div>
      </main>
    </div>
  );
}
