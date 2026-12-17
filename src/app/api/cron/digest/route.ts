import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { cronKey } from "@/lib/cron";
import { dubaiHour, fmtDate, hourLabel, today } from "@/lib/constants";
import { loadSiteDay, type SiteDay } from "@/lib/siteday";
import { reportRecipients, siteDayHtml } from "@/lib/report-email";
import { siteDaysPdf } from "@/lib/export";
import { sendEmail } from "@/lib/email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Sends the end-of-day combined site report to everyone who chose the digest for this hour (Dubai time).
 * Called every hour by netlify/functions/digest.mts.
 */
export async function POST(req: NextRequest) {
  const given = Buffer.from(req.headers.get("x-cron-key") ?? "");
  const want = Buffer.from(cronKey());
  if (!process.env.SUPABASE_SECRET_KEY || given.length !== want.length || !timingSafeEqual(given, want)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const admin = createAdminClient();
  const date = today();
  const hour = dubaiHour();

  const { data: subscribers } = await admin.from("profiles").select("id, email").eq("active", true).eq("report_email", "digest").eq("digest_hour", hour);
  if (!subscribers?.length) return NextResponse.json({ hour, sent: 0 });
  const { data: done } = await admin.from("digest_log").select("user_id").eq("digest_date", date).in("user_id", subscribers.map((s) => s.id));
  const doneIds = new Set((done ?? []).map((d) => d.user_id));
  const pending = subscribers.filter((s) => !doneIds.has(s.id));
  if (!pending.length) return NextResponse.json({ hour, sent: 0 });

  // Sites with reports today, and who should receive each
  const { data: reports } = await admin.from("daily_reports").select("site_id, submitted_by").eq("report_date", date);
  const authorsBySite = new Map<string, string[]>();
  (reports ?? []).forEach((r) => authorsBySite.set(r.site_id, [...(authorsBySite.get(r.site_id) ?? []), r.submitted_by]));

  const daysByUser = new Map<string, SiteDay[]>();
  for (const [siteId, authors] of authorsBySite) {
    const recipients = await reportRecipients(admin, siteId, authors);
    const wanted = recipients.filter((p) => pending.some((s) => s.id === p.id));
    if (!wanted.length) continue;
    const day = await loadSiteDay(admin, siteId, date);
    if (!day) continue;
    wanted.forEach((p) => daysByUser.set(p.id, [...(daysByUser.get(p.id) ?? []), day]));
  }

  let sent = 0;
  for (const user of pending) {
    const days = daysByUser.get(user.id);
    if (!days?.length) continue;
    const pdf = Buffer.from(siteDaysPdf(days));
    const codes = days.map((d) => d.site.code).join(", ");
    const manpower = days.reduce((s, d) => s + d.totalManpower, 0);
    try {
      await sendEmail(
        [user.email],
        `Daily site report · ${codes} · ${fmtDate(date)} · ${manpower} workers`,
        `Daily work report · ${fmtDate(date)}`,
        days.map(siteDayHtml).join(`<hr style="border:0;border-top:1px solid #e3ddd0;margin:24px 0">`) +
          `<p style="margin:20px 0 0;font-size:12px;color:#7a6e5a">Reports submitted by ${hourLabel(hour)} Dubai time. The PDF is attached.</p>`,
        { label: "Open site report", path: `/reports/day?site=${days[0].site.id}&date=${date}` },
        [{ filename: `SiteTrack-${date}.pdf`, content: pdf, contentType: "application/pdf" }],
      );
      await admin.from("digest_log").insert({ user_id: user.id, digest_date: date });
      sent++;
    } catch (e) {
      console.error("[digest] failed for", user.id, e);
    }
  }
  return NextResponse.json({ hour, sent });
}
