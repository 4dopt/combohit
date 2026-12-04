export function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

  const isConfigured =
    Boolean(url) &&
    Boolean(anonKey) &&
    !url.includes("your-project-ref.supabase.co") &&
    !anonKey.includes("your-supabase-anon-key");

  return {
    url: isConfigured ? url : "https://placeholder.supabase.co",
    anonKey: isConfigured ? anonKey : "placeholder-anon-key",
    isConfigured,
  };
}
