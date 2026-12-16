import { requireProfile, isManager } from "@/lib/auth";
import { today } from "@/lib/constants";
import { PageHeader, Empty } from "@/components/PageHeader";
import { ReportForm } from "./ReportForm";

export default async function NewReportPage({ searchParams }: { searchParams: Promise<{ site?: string; date?: string }> }) {
  const { supabase, profile } = await requireProfile();
  const sp = await searchParams;

  // Admins and PMs can report for any site; others only for sites they are assigned to.
  let sitesQuery = supabase.from("sites").select("id, code, name").eq("status", "active").order("code");
  if (!isManager(profile.role)) {
    const { data: mine } = await supabase.from("site_members").select("site_id").eq("user_id", profile.id);
    sitesQuery = sitesQuery.in("id", (mine ?? []).map((m) => m.site_id));
  }
  const [{ data: sites }, { data: materials }] = await Promise.all([
    sitesQuery,
    supabase.from("materials").select("id, code, name, category, unit").eq("active", true).order("category").order("code"),
  ]);

  if (!sites?.length) {
    return (
      <>
        <PageHeader eyebrow="Daily report" title="Submit today's materials" />
        <Empty>You are not assigned to any active site yet. Ask your project manager to add you to a site.</Empty>
      </>
    );
  }

  const siteId = sites.some((s) => s.id === sp.site) ? sp.site! : sites[0].id;
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : today();

  const { data: existing } = await supabase
    .from("daily_reports")
    .select("id, status, manpower, work_done, notes, daily_report_items(material_id, qty_received, qty_consumed, qty_required, required_by, location, remarks)")
    .eq("site_id", siteId)
    .eq("report_date", date)
    .eq("submitted_by", profile.id)
    .maybeSingle();

  const s = (v: unknown) => (v == null || Number(v) === 0 ? "" : String(v));
  const initial = existing
    ? {
        manpower: existing.manpower,
        work_done: existing.work_done,
        notes: existing.notes,
        lines: existing.daily_report_items.map((i) => ({
          material_id: i.material_id,
          qty_received: s(i.qty_received),
          qty_consumed: s(i.qty_consumed),
          qty_required: s(i.qty_required),
          required_by: i.required_by ?? "",
          location: i.location ?? "",
          remarks: i.remarks ?? "",
        })),
      }
    : undefined;

  return (
    <>
      <PageHeader eyebrow="Daily report" title={existing ? "Edit your report" : "Submit today's materials"} />
      <ReportForm
        key={`${siteId}-${date}`}
        sites={sites}
        materials={materials ?? []}
        siteId={siteId}
        date={date}
        initial={initial}
        locked={existing?.status === "reviewed"}
      />
    </>
  );
}
