import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { esc, table } from "@/lib/email";
import { fmtQty, placeLabel } from "@/lib/constants";
import { activityLine, crewHeading, ROLE_TITLE, type DayReport, type SiteDay } from "@/lib/siteday";

/** One person's report in the site's own format: crews, activities, then materials. */
export function reportHtml(r: DayReport, opts: { heading?: boolean } = {}) {
  const crews = r.crews
    .map((c, i) => {
      const h = crewHeading(c);
      const acts = c.activities.map((a) => `<li style="margin:2px 0">${esc(activityLine(a, h.perActivityPlace))}</li>`).join("");
      return `<p style="margin:10px 0 2px;font-size:14px"><strong>${i + 1}. ${esc(h.title)}</strong></p><ul style="margin:0;padding-inline-start:22px;font-size:14px">${acts}</ul>`;
    })
    .join("");
  const mats = r.materials.length
    ? table(
        ["Material", "Received", "Consumed", "Required"],
        r.materials.map((m) => [`${m.name} (${m.unit})${placeLabel(m.level, m.elevation) ? ` · ${placeLabel(m.level, m.elevation)}` : ""}`, fmtQty(m.received), fmtQty(m.consumed), fmtQty(m.required)]),
      )
    : "";
  return `
    ${opts.heading ? `<p style="margin:20px 0 0;font-size:15px;color:#123c3a"><strong>${esc(ROLE_TITLE[r.role])}: ${esc(r.author)}</strong></p>` : ""}
    ${crews}
    ${!r.crews.length && r.manpower ? `<p style="margin:8px 0;font-size:14px">Manpower: ${r.manpower}</p>` : ""}
    ${mats}
    ${r.work_done ? `<p style="margin:10px 0 0;font-size:14px"><strong>Other work:</strong> ${esc(r.work_done)}</p>` : ""}
    ${r.notes ? `<p style="margin:6px 0 0;font-size:14px;color:#6b4a26"><strong>Notes:</strong> ${esc(r.notes)}</p>` : ""}`;
}

/** The combined site report for a day: every foreman, then total manpower and materials. */
export function siteDayHtml(day: SiteDay) {
  const reqs = day.reports.reduce((n, r) => n + r.materials.filter((m) => m.required > 0).length, 0);
  return `
    <p style="margin:0 0 4px;font-size:14px"><strong>${esc(day.site.code)} · ${esc(day.site.name)}</strong></p>
    ${day.reports.length ? day.reports.map((r) => reportHtml(r, { heading: true })).join("") : `<p style="font-size:14px;color:#7a6e5a">No reports were submitted today.</p>`}
    <p style="margin:20px 0 0;padding-top:10px;border-top:2px solid #123c3a;font-size:15px"><strong>Total Manpower: ${day.totalManpower} Workers</strong></p>
    ${reqs ? `<p style="margin:10px 0 0;padding:10px 12px;background:#f5ece1;border-radius:4px;font-size:14px;color:#6b4a26"><strong>${reqs} material requirement${reqs > 1 ? "s" : ""}</strong> raised today.</p>` : ""}
    ${day.materialTotals.length ? table(["Material (site total)", "Received", "Consumed", "Required"], day.materialTotals.map((m) => [`${m.name} (${m.unit})`, fmtQty(m.received), fmtQty(m.consumed), fmtQty(m.required)])) : ""}`;
}

type P = { id: string; email: string; role: string; active: boolean; email_notifications: boolean; report_email: string; digest_hour: number };
const PCOLS = "id, email, role, active, email_notifications, report_email, digest_hour";

/**
 * Who hears about reports on a site: its project managers and site engineers, plus whoever the
 * authors report to. When a site has no PM, every PM does. The author is never emailed their own report.
 */
export async function reportRecipients(admin: SupabaseClient, siteId: string, authorIds: string[], exclude?: string): Promise<P[]> {
  const { data: members } = await admin.from("site_members").select(`user_id, reports_to, profiles!site_members_user_id_fkey(${PCOLS})`).eq("site_id", siteId);
  const rows = (members ?? []) as unknown as { user_id: string; reports_to: string | null; profiles: P | null }[];
  const people = new Map<string, P>();
  rows.forEach((m) => m.profiles && ["pm", "site_engineer"].includes(m.profiles.role) && people.set(m.profiles.id, m.profiles));
  if (![...people.values()].some((p) => p.role === "pm")) {
    const { data } = await admin.from("profiles").select(PCOLS).eq("role", "pm");
    ((data ?? []) as P[]).forEach((p) => people.set(p.id, p));
  }
  const bosses = [...new Set(rows.filter((m) => authorIds.includes(m.user_id) && m.reports_to).map((m) => m.reports_to!))].filter((id) => !people.has(id));
  if (bosses.length) {
    const { data } = await admin.from("profiles").select(PCOLS).in("id", bosses);
    ((data ?? []) as P[]).forEach((p) => people.set(p.id, p));
  }
  return [...people.values()].filter((p) => p.active && p.id !== exclude);
}
