import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { addDays, displayName, fmtDate, fmtQty, levelOptions, today, type Role } from "@/lib/constants";
import { BarChart, HBars, LevelHeatmap } from "@/components/charts";
import { PageHeader, Empty } from "@/components/PageHeader";
import { RoleBadge } from "@/components/RoleBadge";

type Line = {
  report_id: string; report_date: string; submitted_by: string; material_id: string;
  material_code: string; material_name: string; category: string; unit: string;
  qty_received: number; qty_consumed: number; qty_required: number; required_by: string | null;
  location: string | null; remarks: string | null;
};

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ site?: string; date?: string }> }) {
  const { supabase, profile } = await requireProfile();
  const t = await getDict();
  const sp = await searchParams;

  const { data: sites } = await supabase.from("sites").select("id, code, name, location").eq("status", "active").order("code");
  if (!sites?.length) {
    return (
      <>
        <PageHeader eyebrow={t.dashboard} title={`Welcome, ${displayName(profile)}`} />
        <Empty>
          {profile.role === "admin" || profile.role === "pm" ? (
            <>No sites yet. <Link className="text-accent underline" href="/sites">Create the first site</Link> to start collecting daily reports.</>
          ) : (
            "You are not assigned to a site yet. Ask your project manager to add you."
          )}
        </Empty>
      </>
    );
  }

  const site = sites.find((s) => s.id === sp.site) ?? sites[0];
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : today();

  const from14 = addDays(date, -13);
  const [{ data: lineData }, { data: dayReports }, { data: members }, { data: recent }, { data: actData }] = await Promise.all([
    supabase.from("report_lines").select("*").eq("site_id", site.id).lte("report_date", date),
    supabase.from("daily_reports").select("id, submitted_by, manpower, status").eq("site_id", site.id).eq("report_date", date),
    supabase.from("site_members").select("profiles!site_members_user_id_fkey(id, full_name, email, role, active)").eq("site_id", site.id),
    supabase.from("daily_reports").select("report_date, manpower").eq("site_id", site.id).gte("report_date", from14).lte("report_date", date),
    supabase.from("activity_lines").select("activity_name, unit, qty, level").eq("site_id", site.id).lte("report_date", date),
  ]);
  const lines = (lineData ?? []) as Line[];

  // ---- Charts data
  const days14 = Array.from({ length: 14 }, (_, i) => addDays(from14, i));
  const short = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const mpByDay = new Map<string, number>();
  (recent ?? []).forEach((r) => mpByDay.set(r.report_date, (mpByDay.get(r.report_date) ?? 0) + (r.manpower ?? 0)));
  const manpowerBars = days14.map((d) => ({ key: d, label: d.slice(8), value: mpByDay.get(d) ?? 0, tip: `${short(d)}: ${mpByDay.get(d) ?? 0} workers` }));

  const consumed14 = new Map<string, { name: string; unit: string; total: number; byDay: Map<string, number> }>();
  lines.filter((l) => l.report_date >= from14 && Number(l.qty_consumed) > 0).forEach((l) => {
    const m = consumed14.get(l.material_id) ?? { name: l.material_name, unit: l.unit, total: 0, byDay: new Map() };
    m.total += Number(l.qty_consumed);
    m.byDay.set(l.report_date, (m.byDay.get(l.report_date) ?? 0) + Number(l.qty_consumed));
    consumed14.set(l.material_id, m);
  });
  const topConsumed = [...consumed14.values()].sort((a, b) => b.total - a.total).slice(0, 4);

  const acts = (actData ?? []) as { activity_name: string; unit: string; qty: number; level: string | null }[];
  const actCols = [...new Map(acts.map((a) => [a.activity_name, { name: a.activity_name, unit: a.unit }])).values()];
  const levelOrder = levelOptions(200);
  const usedLevels = [...new Set(acts.map((a) => a.level ?? "Not set"))].sort((a, b) => {
    const ia = levelOrder.indexOf(a), ib = levelOrder.indexOf(b);
    return (ib < 0 ? -1 : ib) - (ia < 0 ? -1 : ia); // top floor first, like an elevation drawing
  });
  const heat = new Map<string, number>();
  acts.forEach((a) => {
    const k = `${a.level ?? "Not set"}|${a.activity_name}`;
    heat.set(k, (heat.get(k) ?? 0) + Number(a.qty));
  });

  // Aggregate per material: today's movement and cumulative totals to date.
  type Agg = { id: string; code: string; name: string; category: string; unit: string; rec: number; con: number; req: number; totRec: number; totCon: number };
  const agg = new Map<string, Agg>();
  for (const l of lines) {
    const a = agg.get(l.material_id) ?? { id: l.material_id, code: l.material_code, name: l.material_name, category: l.category, unit: l.unit, rec: 0, con: 0, req: 0, totRec: 0, totCon: 0 };
    a.totRec += Number(l.qty_received);
    a.totCon += Number(l.qty_consumed);
    if (l.report_date === date) {
      a.rec += Number(l.qty_received);
      a.con += Number(l.qty_consumed);
      a.req += Number(l.qty_required);
    }
    agg.set(l.material_id, a);
  }
  const rows = [...agg.values()].sort((a, b) => a.category.localeCompare(b.category) || a.code.localeCompare(b.code));
  const todayRows = rows.filter((r) => r.rec || r.con || r.req);
  const lowStock = rows.filter((r) => r.totRec - r.totCon < 0);

  // Open requirements raised in the last 14 days
  const since = new Date(new Date(date).getTime() - 13 * 86400_000).toISOString().slice(0, 10);
  const reqs = lines
    .filter((l) => Number(l.qty_required) > 0 && l.report_date >= since)
    .sort((a, b) => (a.required_by ?? "9999").localeCompare(b.required_by ?? "9999"));

  const team = (members ?? [])
    .map((m) => m.profiles as unknown as { id: string; full_name: string; email: string; role: Role; active: boolean })
    .filter((p) => p && p.active && p.role !== "admin");
  const reported = new Set((dayReports ?? []).map((r) => r.submitted_by));
  const manpower = (dayReports ?? []).reduce((s, r) => s + (r.manpower ?? 0), 0);

  const stat = (label: string, value: string | number, note?: string, tone?: "bronze" | "alert") => (
    <div className="card p-5">
      <div className="eyebrow">{label}</div>
      <div className={`mt-2 text-3xl font-semibold tabular-nums ${tone === "bronze" ? "text-bronze" : tone === "alert" ? "text-alert" : "text-ink"}`}>{value}</div>
      {note && <div className="mt-1 text-xs text-stone-500">{note}</div>}
    </div>
  );

  return (
    <>
      <PageHeader eyebrow={`${t.dashboard} · ${fmtDate(date)}`} title={`${site.code} · ${site.name}`}>
        <form className="flex flex-wrap gap-2">
          <select name="site" defaultValue={site.id} className="input w-auto">
            {sites.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
          </select>
          <input type="date" name="date" defaultValue={date} className="input w-auto" />
          <button className="btn-secondary">Show</button>
        </form>
      </PageHeader>

      <div className="mb-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stat("Reports in", `${reported.size}${team.length ? ` / ${team.length}` : ""}`, team.length ? "of assigned team" : undefined)}
        {stat("Materials moved", todayRows.length, "lines received or consumed")}
        {stat("Requirements", todayRows.filter((r) => r.req > 0).length, "raised today", todayRows.some((r) => r.req > 0) ? "bronze" : undefined)}
        {stat("Manpower", manpower || "–", "total reported")}
      </div>

      <div className="mb-10 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <section className="card p-5">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 className="font-semibold">Manpower · last 14 days</h2>
            <Link href={`/reports/day?site=${site.id}&date=${date}`} className="text-sm text-accent hover:underline">Site report for {short(date)}</Link>
          </div>
          <BarChart data={manpowerBars} unit="workers" highlightLast />
          <p className="mt-2 text-xs text-stone-500">Workers reported per day, all foremen and engineers combined. The selected day is in bronze.</p>
        </section>
        <section className="card p-5">
          <h2 className="mb-4 font-semibold">Open requirements by due date</h2>
          <HBars rows={[
            { label: "Overdue", value: reqs.filter((l) => l.required_by && l.required_by < date).length, tone: "alert" },
            { label: "Due in 7 days", value: reqs.filter((l) => l.required_by && l.required_by >= date && l.required_by <= addDays(date, 7)).length, tone: "bronze" },
            { label: "Later", value: reqs.filter((l) => l.required_by && l.required_by > addDays(date, 7)).length, tone: "accent" },
            { label: "No date set", value: reqs.filter((l) => !l.required_by).length, tone: "muted" },
          ]} />
          <p className="mt-4 text-xs text-stone-500">Material requirements raised in the last 14 days. Details in the table below.</p>
        </section>
      </div>

      {topConsumed.length > 0 && (
        <section className="mb-10">
          <h2 className="mb-3 text-lg font-semibold">Materials consumed per day <span className="text-sm font-normal text-stone-500">· top {topConsumed.length}, last 14 days</span></h2>
          <div className="grid gap-4 md:grid-cols-2">
            {topConsumed.map((m) => (
              <div key={m.name} className="card p-4">
                <div className="mb-2 flex items-baseline justify-between gap-3 text-sm">
                  <span className="font-medium">{m.name}</span>
                  <span className="tabular-nums text-stone-500">{fmtQty(m.total)} {m.unit} total</span>
                </div>
                <BarChart height={120} unit={m.unit} data={days14.map((d) => ({ key: d, label: d.slice(8), value: m.byDay.get(d) ?? 0, tip: `${short(d)}: ${fmtQty(m.byDay.get(d) ?? 0)} ${m.unit}` }))} />
              </div>
            ))}
          </div>
        </section>
      )}

      {actCols.length > 0 && (
        <section className="mb-10">
          <h2 className="mb-1 text-lg font-semibold">Work progress by level</h2>
          <p className="mb-3 text-sm text-stone-500">Total quantity completed on each level up to {fmtDate(date)}. Darker means more of that activity done.</p>
          <div className="card"><LevelHeatmap levels={usedLevels} activities={actCols} cells={heat} /></div>
        </section>
      )}

      <section className="mb-10">
        <div className="mb-3 flex items-end justify-between">
          <h2 className="text-lg font-semibold">Material movement</h2>
          <Link href={`/reports?site=${site.id}&from=${date}&to=${date}`} className="text-sm text-accent hover:underline">See reports for this day</Link>
        </div>
        {!todayRows.length ? (
          <Empty>No materials reported for this day yet.</Empty>
        ) : (
          <div className="card overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Material</th><th>Unit</th>
                  <th className="num">{t.received}</th><th className="num">{t.consumed}</th><th className="num">{t.required}</th>
                  <th className="num">Total consumed</th><th className="num">{t.onSite}</th>
                </tr>
              </thead>
              <tbody>
                {todayRows.map((r) => {
                  const stock = r.totRec - r.totCon;
                  return (
                    <tr key={r.id}>
                      <td><div className="font-medium">{r.name}</div><div className="text-xs text-stone-500">{r.code} · {r.category}</div></td>
                      <td className="text-stone-500">{r.unit}</td>
                      <td className="num">{fmtQty(r.rec)}</td>
                      <td className="num">{fmtQty(r.con)}</td>
                      <td className={`num ${r.req ? "font-semibold text-bronze" : ""}`}>{fmtQty(r.req)}</td>
                      <td className="num text-stone-700">{fmtQty(r.totCon)}</td>
                      <td className={`num font-medium ${stock < 0 ? "text-alert" : ""}`}>{fmtQty(stock)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {lowStock.length > 0 && (
          <p className="mt-3 text-sm text-alert">
            {lowStock.length} material{lowStock.length > 1 ? "s show" : " shows"} more consumed than received. Check that deliveries are being reported.
          </p>
        )}
      </section>

      <div className="grid gap-8 lg:grid-cols-[1.6fr_1fr]">
        <section>
          <h2 className="mb-3 text-lg font-semibold">Open requirements <span className="text-sm font-normal text-stone-500">· last 14 days</span></h2>
          {!reqs.length ? (
            <Empty>No material requirements raised.</Empty>
          ) : (
            <div className="card overflow-x-auto">
              <table className="table">
                <thead><tr><th>Needed by</th><th>Material</th><th className="num">Qty</th><th>Location</th><th>Raised</th></tr></thead>
                <tbody>
                  {reqs.map((l, i) => {
                    const overdue = l.required_by && l.required_by < date;
                    return (
                      <tr key={i}>
                        <td className={`whitespace-nowrap ${overdue ? "font-semibold text-alert" : ""}`}>{l.required_by ? fmtDate(l.required_by) : "Not set"}</td>
                        <td>{l.material_name}<div className="text-xs text-stone-500">{l.material_code}</div></td>
                        <td className="num font-semibold text-bronze">{fmtQty(l.qty_required)} <span className="font-normal text-stone-500">{l.unit}</span></td>
                        <td className="text-stone-700">{l.location ?? "–"}</td>
                        <td className="whitespace-nowrap"><Link className="text-accent hover:underline" href={`/reports/${l.report_id}`}>{fmtDate(l.report_date)}</Link></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-lg font-semibold">Team reports · {fmtDate(date)}</h2>
          <div className="card divide-y divide-sand-200">
            {!team.length && <p className="p-5 text-sm text-stone-500">No team assigned to this site.</p>}
            {team.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{displayName(p)}</div>
                  <RoleBadge role={p.role} />
                </div>
                {reported.has(p.id) ? (
                  <span className="text-sm font-medium text-accent">Submitted</span>
                ) : (
                  <span className="text-sm text-stone-500">Pending</span>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
