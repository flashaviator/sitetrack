import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { addDays, fmtDate, fmtQty, placeLabel, today } from "@/lib/constants";
import { loadSiteDay, ROLE_TITLE } from "@/lib/siteday";
import { PageHeader, Empty } from "@/components/PageHeader";
import { StatusBadge } from "@/components/RoleBadge";
import { CrewList } from "@/components/CrewList";

export default async function SiteDayPage({ searchParams }: { searchParams: Promise<{ site?: string; date?: string }> }) {
  const { supabase } = await requireProfile();
  const sp = await searchParams;
  const { data: sites } = await supabase.from("sites").select("id, code, name").order("code");
  if (!sites?.length) return <Empty>No sites yet.</Empty>;

  const siteId = sites.find((s) => s.id === sp.site)?.id ?? sites[0].id;
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : today();
  const day = await loadSiteDay(supabase, siteId, date);
  if (!day) return <Empty>Site not found.</Empty>;
  const q = (d: string) => `/reports/day?site=${siteId}&date=${d}`;
  const exp = (f: string) => `/api/export?site=${siteId}&from=${date}&to=${date}&format=${f}`;

  return (
    <>
      <PageHeader eyebrow={`${day.site.code} · ${day.site.name}`} title={`Daily work report · ${fmtDate(date)}`}>
        {!!day.reports.length && (
          <>
            <a href={exp("pdf")} className="btn-secondary">Download PDF</a>
            <a href={exp("xlsx")} className="btn-secondary">Download Excel</a>
          </>
        )}
      </PageHeader>

      <form className="mb-8 flex flex-wrap items-center gap-2">
        <select name="site" defaultValue={siteId} className="input w-auto">
          {sites.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
        </select>
        <input type="date" name="date" defaultValue={date} className="input w-auto" />
        <button className="btn-secondary">Show</button>
        <span className="ms-auto flex gap-4 text-sm">
          <Link className="text-accent hover:underline" href={q(addDays(date, -1))}>← Previous day</Link>
          <Link className="text-accent hover:underline" href={q(addDays(date, 1))}>Next day →</Link>
        </span>
      </form>

      {!day.reports.length ? (
        <Empty>No reports for this site on {fmtDate(date)}.</Empty>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr]">
          <div className="space-y-4">
            {day.reports.map((r) => (
              <section key={r.id} className="card p-6">
                <header className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-sand-200 pb-3">
                  <h2 className="text-lg font-semibold">
                    <span className="font-normal text-stone-500">{ROLE_TITLE[r.role]}:</span> {r.author}
                  </h2>
                  <div className="flex items-center gap-3 text-sm">
                    <span className="tabular-nums text-stone-700">{r.manpower} workers</span>
                    <StatusBadge status={r.status} />
                    <Link href={`/reports/${r.id}`} className="text-accent hover:underline">Open</Link>
                  </div>
                </header>
                {r.crews.length ? <CrewList crews={r.crews} /> : <p className="text-sm text-stone-500">No crews entered.</p>}
                {!!r.materials.length && (
                  <div className="mt-4 border-t border-sand-200 pt-3">
                    <div className="eyebrow mb-2">Materials</div>
                    <ul className="space-y-1 text-sm">
                      {r.materials.map((m, i) => (
                        <li key={i} className="flex flex-wrap gap-x-3">
                          <span className="font-medium">{m.name}</span>
                          {m.received > 0 && <span>received {fmtQty(m.received)} {m.unit}</span>}
                          {m.consumed > 0 && <span>used {fmtQty(m.consumed)} {m.unit}</span>}
                          {m.required > 0 && <span className="font-semibold text-bronze">needs {fmtQty(m.required)} {m.unit}{m.required_by ? ` by ${fmtDate(m.required_by)}` : ""}</span>}
                          {placeLabel(m.level, m.elevation) && <span className="text-stone-500">{placeLabel(m.level, m.elevation)}</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {(r.work_done || r.notes) && (
                  <div className="mt-4 space-y-1 border-t border-sand-200 pt-3 text-sm">
                    {r.work_done && <p><span className="text-stone-500">Other work:</span> {r.work_done}</p>}
                    {r.notes && <p className="text-bronze"><span className="font-semibold">Notes:</span> {r.notes}</p>}
                  </div>
                )}
              </section>
            ))}
          </div>

          <aside className="space-y-6">
            <div className="card border-accent p-6">
              <div className="eyebrow">Total manpower</div>
              <div className="mt-2 text-4xl font-semibold tabular-nums text-accent">{day.totalManpower}</div>
              <div className="mt-1 text-sm text-stone-500">workers across {day.reports.reduce((s, r) => s + r.crews.length, 0)} crews and {day.reports.length} report{day.reports.length > 1 ? "s" : ""}</div>
            </div>
            {!!day.activityTotals.length && (
              <div className="card overflow-x-auto">
                <table className="table">
                  <thead><tr><th>Work done today</th><th className="num">Qty</th></tr></thead>
                  <tbody>
                    {day.activityTotals.map((a) => (
                      <tr key={a.name + a.unit}><td>{a.name}</td><td className="num whitespace-nowrap">{fmtQty(a.qty)} <span className="text-stone-500">{a.unit}</span></td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {!!day.materialTotals.length && (
              <div className="card overflow-x-auto">
                <table className="table">
                  <thead><tr><th>Material</th><th className="num">Rec.</th><th className="num">Used</th><th className="num">Req.</th></tr></thead>
                  <tbody>
                    {day.materialTotals.map((m) => (
                      <tr key={m.code}>
                        <td>{m.name}<div className="text-xs text-stone-500">{m.unit}</div></td>
                        <td className="num">{fmtQty(m.received)}</td>
                        <td className="num">{fmtQty(m.consumed)}</td>
                        <td className={`num ${m.required ? "font-semibold text-bronze" : ""}`}>{fmtQty(m.required)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
