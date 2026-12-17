// Netlify Scheduled Function: every hour, ask the app to send the end-of-day
// site reports to everyone who picked this hour (Dubai time) in My account.
import { createHash } from "node:crypto";

export default async () => {
  const base = process.env.URL || process.env.NEXT_PUBLIC_SITE_URL;
  const key = createHash("sha256").update(`sitetrack-digest:${process.env.SUPABASE_SECRET_KEY ?? ""}`).digest("hex");
  const res = await fetch(`${base}/api/cron/digest`, { method: "POST", headers: { "x-cron-key": key } });
  console.log("[digest]", res.status, await res.text());
};

export const config = { schedule: "0 * * * *" };
