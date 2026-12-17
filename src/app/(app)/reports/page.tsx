import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { addDays, displayName, fmtDate, today, type Role } from "@/lib/constants";
import { PageHeader, Empty } from "@/components/PageHeader";
import { RoleBadge, StatusBadge } from "@/components/RoleBadge";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ site?: string; from?: string; to?: string; export?: string }> }) {
  const { supabase } = await requireProfile();
  const sp = await searchParams;

  const { data: sites } = await supabase.from("sites").select("id, code, name").order("code");
  let q = supabase
    .from("daily_reports")
    .select("id, site_id, report_date, status, manpower, sites(code, name), profiles!daily_reports_submitted_by_fkey(full_name, email, role), daily_report_items(qty_required)")
    .order("report_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(200);
  if (sp.site) q = q.eq("site_id", sp.site);
  if (sp.from) q = q.gte("report_date", sp.from);
  if (sp.to) q = q.lte("report_date", sp.to);
  const { data: reports } = await q;

  return (
    <>
      <PageHeader eyebrow="History" title="Reports">
        <Link href="/reports/day" className="btn-secondary">Site report by day</Link>
        <Link href="/reports/new" className="btn-primary">New daily report</Link>
      </PageHeader>

      <form className="mb-6 grid gap-3 sm:grid-cols-[2fr_1fr_1fr_auto]">
        <select name="site" defaultValue={sp.site ?? ""} className="input">
          <option value="">All sites</option>
          {(sites ?? []).map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
        </select>
        <input type="date" name="from" defaultValue={sp.from} className="input" aria-label="From" />
        <input type="date" name="to" defaultValue={sp.to} className="input" aria-label="To" />
        <button className="btn-secondary">Filter</button>
      </form>

      <details className="card mb-6 p-4" open={!!sp.export}>
        <summary className="cursor-pointer text-sm font-semibold text-accent">Export to PDF or Excel</summary>
        <form action="/api/export" className="mt-4 grid gap-3 sm:grid-cols-[2fr_1fr_1fr_auto_auto] sm:items-end">
          <div>
            <label className="label">Site</label>
            <select name="site" defaultValue={sp.site ?? sites?.[0]?.id} className="input" required>
              {(sites ?? []).map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
            </select>
          </div>
          <div><label className="label">From</label><input type="date" name="from" defaultValue={sp.from ?? addDays(today(), -6)} className="input" required /></div>
          <div><label className="label">To</label><input type="date" name="to" defaultValue={sp.to ?? today()} className="input" required /></div>
          <button name="format" value="pdf" className="btn-secondary">PDF</button>
          <button name="format" value="xlsx" className="btn-secondary">Excel</button>
        </form>
        <p className="mt-3 text-xs text-stone-500">PDF: one page per day in the daily work report format. Excel: daily summary, work activities and materials sheets. Up to 3 months at a time.</p>
      </details>

      {!reports?.length ? (
        <Empty>No reports match these filters.</Empty>
      ) : (
        <div className="card overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th><th>Site</th><th>Submitted by</th><th className="num">Material lines</th><th className="num">Requirements</th><th className="num">Manpower</th><th>Status</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((r) => {
                const site = r.sites as unknown as { code: string; name: string };
                const by = r.profiles as unknown as { full_name: string; email: string; role: Role };
                const reqs = r.daily_report_items.filter((i) => Number(i.qty_required) > 0).length;
                return (
                  <tr key={r.id} className="hover:bg-sand-50">
                    <td className="whitespace-nowrap"><Link href={`/reports/${r.id}`} className="font-medium text-accent hover:underline">{fmtDate(r.report_date)}</Link></td>
                    <td><Link href={`/reports/day?site=${r.site_id}&date=${r.report_date}`} className="hover:underline" title="Site report for this day">{site.code}</Link> <span className="text-stone-500">· {site.name}</span></td>
                    <td><span className="me-2">{displayName(by)}</span><RoleBadge role={by.role} /></td>
                    <td className="num">{r.daily_report_items.length}</td>
                    <td className="num">{reqs ? <span className="font-semibold text-bronze">{reqs}</span> : "–"}</td>
                    <td className="num">{r.manpower ?? "–"}</td>
                    <td><StatusBadge status={r.status} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
