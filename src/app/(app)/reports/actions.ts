"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireProfile, isManager } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, table, esc } from "@/lib/email";
import { displayName, fmtDate, fmtQty } from "@/lib/constants";

export type ReportState = { error?: string };

type ItemInput = {
  material_id: string;
  qty_received: number;
  qty_consumed: number;
  qty_required: number;
  required_by: string | null;
  location: string | null;
  remarks: string | null;
};

export async function submitReport(_: ReportState, formData: FormData): Promise<ReportState> {
  const { supabase, profile } = await requireProfile();

  const siteId = String(formData.get("site_id") ?? "");
  const reportDate = String(formData.get("report_date") ?? "");
  const manpowerRaw = String(formData.get("manpower") ?? "");
  let items: ItemInput[];
  try {
    items = (JSON.parse(String(formData.get("items") ?? "[]")) as ItemInput[])
      .filter((i) => i.material_id)
      .map((i) => ({
        material_id: i.material_id,
        qty_received: Math.max(0, Number(i.qty_received) || 0),
        qty_consumed: Math.max(0, Number(i.qty_consumed) || 0),
        qty_required: Math.max(0, Number(i.qty_required) || 0),
        required_by: i.required_by || null,
        location: i.location?.trim() || null,
        remarks: i.remarks?.trim() || null,
      }))
      .filter((i) => i.qty_received || i.qty_consumed || i.qty_required);
  } catch {
    return { error: "Could not read the material lines." };
  }
  if (!siteId) return { error: "Choose a site." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(reportDate)) return { error: "Choose a report date." };
  if (!items.length) return { error: "Add at least one material line with a quantity." };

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
    manpower: manpowerRaw === "" ? null : Math.max(0, parseInt(manpowerRaw, 10) || 0),
    work_done: String(formData.get("work_done") ?? "").trim() || null,
    notes: String(formData.get("notes") ?? "").trim() || null,
  };

  let reportId = existing?.id as string | undefined;
  if (reportId) {
    const { error } = await supabase.from("daily_reports").update(fields).eq("id", reportId);
    if (error) return { error: error.message };
    await supabase.from("daily_report_items").delete().eq("report_id", reportId);
  } else {
    const { data, error } = await supabase.from("daily_reports").insert(fields).select("id").single();
    if (error) return { error: error.message.includes("row-level") ? "You are not assigned to this site." : error.message };
    reportId = data.id;
  }

  const { error: itemsError } = await supabase.from("daily_report_items").insert(items.map((i) => ({ ...i, report_id: reportId })));
  if (itemsError) return { error: itemsError.message };

  await notifyReport(reportId!, !!existing, profile);
  revalidatePath("/");
  revalidatePath("/reports");
  redirect(`/reports/${reportId}?submitted=1`);
}

/** Email the project managers on the site (and all PMs if none are assigned). */
async function notifyReport(reportId: string, updated: boolean, author: { id: string; full_name: string; email: string; role: string }) {
  try {
    const admin = createAdminClient();
    const { data: report } = await admin.from("daily_reports").select("id, site_id, report_date, manpower, work_done, notes, sites(name, code)").eq("id", reportId).single();
    if (!report) return;
    const site = report.sites as unknown as { name: string; code: string };
    const { data: lines } = await admin.from("report_lines").select("*").eq("report_id", reportId).order("material_code");

    const { data: members } = await admin.from("site_members").select("profiles(id, email, role, active, email_notifications)").eq("site_id", report.site_id);
    type P = { id: string; email: string; role: string; active: boolean; email_notifications: boolean };
    let pms = (members ?? []).map((m) => m.profiles as unknown as P).filter((p) => p && p.role === "pm");
    if (!pms.length) {
      const { data } = await admin.from("profiles").select("id, email, role, active, email_notifications").eq("role", "pm");
      pms = (data ?? []) as P[];
    }
    const to = pms.filter((p) => p.active && p.email_notifications && p.id !== author.id).map((p) => p.email);
    if (!to.length) return;

    const rows = (lines ?? []).map((l) => [`${l.material_name} (${l.unit})`, fmtQty(l.qty_received), fmtQty(l.qty_consumed), fmtQty(l.qty_required)]);
    const needs = (lines ?? []).filter((l) => Number(l.qty_required) > 0);
    const body = `
      <p style="margin:0 0 4px;font-size:14px"><strong>${esc(site.code)} · ${esc(site.name)}</strong></p>
      <p style="margin:0 0 16px;font-size:14px;color:#4a4336">${fmtDate(report.report_date)} · submitted by ${esc(displayName(author))} (${esc(author.role.replace("_", " "))})${report.manpower != null ? ` · manpower ${report.manpower}` : ""}</p>
      ${needs.length ? `<p style="margin:0 0 8px;padding:10px 12px;background:#f5ece1;border-radius:4px;font-size:14px;color:#6b4a26"><strong>${needs.length} material requirement${needs.length > 1 ? "s" : ""}</strong> raised in this report.</p>` : ""}
      ${table(["Material", "Received", "Consumed", "Required"], rows)}
      ${report.work_done ? `<p style="margin:16px 0 0;font-size:14px"><strong>Work done:</strong> ${esc(report.work_done)}</p>` : ""}
      ${report.notes ? `<p style="margin:8px 0 0;font-size:14px"><strong>Notes:</strong> ${esc(report.notes)}</p>` : ""}`;

    await sendEmail(
      to,
      `${updated ? "Updated" : "New"} daily report · ${site.code} · ${fmtDate(report.report_date)}${needs.length ? ` · ${needs.length} required` : ""}`,
      `${updated ? "Updated" : "New"} daily material report`,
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
