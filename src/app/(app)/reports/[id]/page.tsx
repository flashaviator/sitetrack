import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProfile, isManager } from "@/lib/auth";
import { displayName, fmtDate, fmtQty, type Role } from "@/lib/constants";
import { PageHeader } from "@/components/PageHeader";
import { RoleBadge, StatusBadge } from "@/components/RoleBadge";
import { reviewReport, deleteReport } from "../actions";

export default async function ReportPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ submitted?: string }> }) {
  const { id } = await params;
  const { submitted } = await searchParams;
  const { supabase, profile } = await requireProfile();

  const { data: r } = await supabase
    .from("daily_reports")
    .select("*, sites(id, code, name), author:profiles!daily_reports_submitted_by_fkey(id, full_name, email, role), reviewer:profiles!daily_reports_reviewed_by_fkey(full_name, email)")
    .eq("id", id)
    .maybeSingle();
  if (!r) notFound();
  const { data: lines } = await supabase.from("report_lines").select("*").eq("report_id", id).order("category").order("material_code");

  const site = r.sites as { id: string; code: string; name: string };
  const author = r.author as { id: string; full_name: string; email: string; role: Role };
  const reviewer = r.reviewer as { full_name: string; email: string } | null;
  const mine = author.id === profile.id;

  return (
    <>
      {submitted && <p className="mb-6 rounded bg-accent-50 px-4 py-3 text-sm text-accent">Report saved. The project manager has been notified.</p>}
      <PageHeader eyebrow={`${site.code} · ${site.name}`} title={`Daily report · ${fmtDate(r.report_date)}`}>
        <StatusBadge status={r.status} />
        {mine && r.status === "submitted" && (
          <Link href={`/reports/new?site=${site.id}&date=${r.report_date}`} className="btn-secondary">Edit</Link>
        )}
        {isManager(profile.role) && (
          <form action={reviewReport}>
            <input type="hidden" name="id" value={r.id} />
            <input type="hidden" name="status" value={r.status === "reviewed" ? "submitted" : "reviewed"} />
            <button className={r.status === "reviewed" ? "btn-secondary" : "btn-primary"}>{r.status === "reviewed" ? "Reopen" : "Mark reviewed"}</button>
          </form>
        )}
      </PageHeader>

      <dl className="mb-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <div><dt className="eyebrow mb-1">Submitted by</dt><dd className="flex items-center gap-2">{displayName(author)} <RoleBadge role={author.role} /></dd></div>
        <div><dt className="eyebrow mb-1">Manpower</dt><dd>{r.manpower ?? "Not given"}</dd></div>
        <div><dt className="eyebrow mb-1">Submitted</dt><dd>{new Date(r.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</dd></div>
        <div><dt className="eyebrow mb-1">Reviewed by</dt><dd>{reviewer ? displayName(reviewer) : "Not yet"}</dd></div>
      </dl>

      <div className="card mb-8 overflow-x-auto">
        <table className="table">
          <thead>
            <tr><th>Material</th><th>Category</th><th className="num">Received</th><th className="num">Consumed</th><th className="num">Required</th><th>Needed by</th><th>Location / remarks</th></tr>
          </thead>
          <tbody>
            {(lines ?? []).map((l) => (
              <tr key={l.id}>
                <td><div className="font-medium">{l.material_name}</div><div className="text-xs text-stone-500">{l.material_code} · {l.unit}</div></td>
                <td className="text-stone-500">{l.category}</td>
                <td className="num">{fmtQty(l.qty_received)}</td>
                <td className="num">{fmtQty(l.qty_consumed)}</td>
                <td className={`num ${Number(l.qty_required) > 0 ? "font-semibold text-bronze" : ""}`}>{fmtQty(l.qty_required)}</td>
                <td className="whitespace-nowrap">{l.required_by ? fmtDate(l.required_by) : "–"}</td>
                <td className="text-stone-700">{[l.location, l.remarks].filter(Boolean).join(" · ") || "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="card p-6"><h2 className="eyebrow mb-3">Work done</h2><p className="whitespace-pre-wrap text-sm">{r.work_done || "Nothing entered."}</p></section>
        <section className="card p-6"><h2 className="eyebrow mb-3">Issues and notes</h2><p className="whitespace-pre-wrap text-sm">{r.notes || "Nothing entered."}</p></section>
      </div>

      {(profile.role === "admin" || (mine && r.status === "submitted")) && (
        <form action={deleteReport} className="mt-10 border-t border-sand-300 pt-6">
          <input type="hidden" name="id" value={r.id} />
          <button className="btn-danger">Delete report</button>
        </form>
      )}
    </>
  );
}
