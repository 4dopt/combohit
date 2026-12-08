/**
 * Netlify Daily Scheduled Function (03:00 UTC)
 * Invokes `/api/cron/enforce-grace-period` with the server-side `CRON_SECRET`
 * to non-destructively pause overdue `past_due` workloads after the 7-day grace window.
 */
export default async function enforceGracePeriodCron() {
  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.URL ||
    "https://shipbase.me"
  ).replace(/\/+$/, "");

  const cronSecret = process.env.CRON_SECRET || "";
  const headers = cronSecret
    ? { Authorization: `Bearer ${cronSecret}` }
    : {};

  await fetch(`${baseUrl}/api/cron/enforce-grace-period`, {
    method: "POST",
    headers,
  });
}

export const config = {
  schedule: "0 3 * * *",
};
