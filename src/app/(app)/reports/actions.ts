"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireProfile, isManager } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, esc } from "@/lib/email";
import { fmtDate } from "@/lib/constants";
import { REPORT_SELECT, ROLE_TITLE, shapeReport } from "@/lib/siteday";
import { reportHtml, reportRecipients } from "@/lib/report-email";

export type ReportState = { error?: string };

type ItemInput = {
  material_id: string;
  qty_received: number;
  qty_consumed: number;
  qty_required: number;
  required_by: string | null;
  level: string | null;
  elevation: string | null;
  location: string | null;
  remarks: string | null;
};
type RawCrew = { workers: string; level: string; elevation: string; activities: { activity_id: string; qty: string; level: string; elevation: string; remarks: string }[] };

const clean = (v: unknown, max = 40) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export async function submitReport(_: ReportState, formData: FormData): Promise<ReportState> {
  const { supabase, profile } = await requireProfile();

  const siteId = String(formData.get("site_id") ?? "");
  const reportDate = String(formData.get("report_date") ?? "");
  const manpowerRaw = String(formData.get("manpower") ?? "");
  let items: ItemInput[];
  let crews: { workers: number; level: string | null; elevation: string | null; activities: { activity_id: string; qty: number; level: string | null; elevation: string | null; remarks: string | null }[] }[];
  try {
    items = (JSON.parse(String(formData.get("items") ?? "[]")) as Record<string, string>[])
      .filter((i) => i.material_id)
      .map((i) => ({
        material_id: i.material_id,
        qty_received: Math.max(0, Number(i.qty_received) || 0),
        qty_consumed: Math.max(0, Number(i.qty_consumed) || 0),
        qty_required: Math.max(0, Number(i.qty_required) || 0),
        required_by: DAY.test(i.required_by ?? "") ? i.required_by : null,
        level: clean(i.level),
        elevation: clean(i.elevation),
        location: clean(i.location, 200),
        remarks: clean(i.remarks, 500),
      }))
      .filter((i) => i.qty_received || i.qty_consumed || i.qty_required);
    crews = (JSON.parse(String(formData.get("crews") ?? "[]")) as RawCrew[])
      .map((c) => ({
        workers: Math.min(500, Math.max(0, parseInt(c.workers, 10) || 0)),
        level: clean(c.level),
        elevation: clean(c.elevation),
        activities: (c.activities ?? [])
          .filter((a) => a.activity_id && Number(a.qty) > 0)
          .map((a) => ({
            activity_id: a.activity_id,
            qty: Math.max(0, Number(a.qty) || 0),
            level: clean(a.level) ?? clean(c.level),
            elevation: clean(a.elevation) ?? clean(c.elevation),
            remarks: clean(a.remarks, 500),
          })),
      }))
      .filter((c) => c.workers || c.activities.length);
  } catch {
    return { error: "Could not read the report lines." };
  }
  if (!siteId) return { error: "Choose a site." };
  if (!DAY.test(reportDate)) return { error: "Choose a report date." };
  if (!items.length && !crews.length) return { error: "Add at least one crew with an activity, or a material line with a quantity." };
  if (crews.some((c) => !c.workers)) return { error: "Enter the number of workers for every crew." };

  // One report per person, site and day. Re-submitting replaces it while it is unreviewed.
  const { data: existing } = await supabase
    .from("daily_reports")
    .select("id, status")
    .eq("site_id", siteId)
    .eq("report_date", reportDate)
    .eq("submitted_by", profile.id)
    .maybeSingle();
  if (existing?.status === "reviewed") return { error: "Your report for this day was already reviewed by the PM and is locked." };

  const fields = {
    site_id: siteId,
    report_date: reportDate,
    submitted_by: profile.id,
    manpower: crews.length
      ? crews.reduce((s, c) => s + c.workers, 0)
      : manpowerRaw === "" ? null : Math.max(0, parseInt(manpowerRaw, 10) || 0),
    work_done: String(formData.get("work_done") ?? "").trim() || null,
    notes: String(formData.get("notes") ?? "").trim() || null,
  };

  let reportId = existing?.id as string | undefined;
  if (reportId) {
    const { error } = await supabase.from("daily_reports").update(fields).eq("id", reportId);
    if (error) return { error: error.message };
    await Promise.all([
      supabase.from("daily_report_items").delete().eq("report_id", reportId),
      supabase.from("report_crews").delete().eq("report_id", reportId),
    ]);
  } else {
    const { data, error } = await supabase.from("daily_reports").insert(fields).select("id").single();
    if (error) return { error: error.message.includes("row-level") ? "You are not assigned to this site." : error.message };
    reportId = data.id;
  }

  if (items.length) {
    const { error } = await supabase.from("daily_report_items").insert(items.map((i) => ({ ...i, report_id: reportId })));
    if (error) return { error: error.message };
  }
  if (crews.length) {
    const { data: crewRows, error } = await supabase
      .from("report_crews")
      .insert(crews.map((c, i) => ({ report_id: reportId, position: i + 1, workers: c.workers, level: c.level, elevation: c.elevation })))
      .select("id, position");
    if (error) return { error: error.message };
    const idByPos = new Map((crewRows ?? []).map((r) => [r.position as number, r.id as string]));
    const acts = crews.flatMap((c, i) => c.activities.map((a) => ({ ...a, crew_id: idByPos.get(i + 1)! })));
    if (acts.length) {
      const { error: aErr } = await supabase.from("report_activities").insert(acts);
      if (aErr) return { error: aErr.message };
    }
  }

  await notifyReport(reportId!, !!existing, profile.id);
  revalidatePath("/");
  revalidatePath("/reports");
  redirect(`/reports/${reportId}?submitted=1`);
}

/** Instant emails to everyone on the site who chose "each report" (the others get the evening digest). */
async function notifyReport(reportId: string, updated: boolean, authorId: string) {
  try {
    const admin = createAdminClient();
    const { data: raw } = await admin.from("daily_reports").select(`site_id, report_date, sites(name, code), ${REPORT_SELECT}`).eq("id", reportId).single();
    if (!raw) return;
    const site = raw.sites as unknown as { name: string; code: string };
    const report = shapeReport(raw as never);
    const to = (await reportRecipients(admin, raw.site_id, [authorId], authorId)).filter((p) => p.report_email === "instant").map((p) => p.email);
    if (!to.length) return;

    const needs = report.materials.filter((m) => m.required > 0).length;
    const body = `
      <p style="margin:0 0 4px;font-size:14px"><strong>${esc(site.code)} · ${esc(site.name)}</strong></p>
      <p style="margin:0 0 8px;font-size:14px;color:#4a4336">${fmtDate(raw.report_date)} · ${esc(ROLE_TITLE[report.role])}: ${esc(report.author)} · manpower ${report.manpower}</p>
      ${needs ? `<p style="margin:0 0 8px;padding:10px 12px;background:#f5ece1;border-radius:4px;font-size:14px;color:#6b4a26"><strong>${needs} material requirement${needs > 1 ? "s" : ""}</strong> raised in this report.</p>` : ""}
      ${reportHtml(report)}`;

    await sendEmail(
      to,
      `${updated ? "Updated" : "New"} daily report · ${site.code} · ${report.author} · ${fmtDate(raw.report_date)}${needs ? ` · ${needs} required` : ""}`,
      `${updated ? "Updated" : "New"} daily work report`,
      body,
      { label: "Open report", path: `/reports/${reportId}` },
    );
  } catch (e) {
    console.error("[email] report notification failed", e);
  }
}

export async function reviewReport(formData: FormData) {
  const { supabase, profile } = await requireProfile();
  if (!isManager(profile.role)) return;
  const id = String(formData.get("id"));
  const status = formData.get("status") === "submitted" ? "submitted" : "reviewed";
  await supabase
    .from("daily_reports")
    .update(status === "reviewed" ? { status, reviewed_by: profile.id, reviewed_at: new Date().toISOString() } : { status, reviewed_by: null, reviewed_at: null })
    .eq("id", id);
  revalidatePath(`/reports/${id}`);
  revalidatePath("/reports");
}

export async function deleteReport(formData: FormData) {
  const { supabase } = await requireProfile();
  const id = String(formData.get("id"));
  await supabase.from("daily_reports").delete().eq("id", id);
  revalidatePath("/reports");
  redirect("/reports");
}
