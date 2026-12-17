import Link from "next/link";
import { requireProfile, isManager } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { addDays, displayName, fmtDate, placeLabel, today, type Role } from "@/lib/constants";
import { PageHeader, Empty } from "@/components/PageHeader";
import { RoleBadge } from "@/components/RoleBadge";
import { setReportsTo } from "./actions";

type Person = { id: string; full_name: string; email: string; role: Role; active: boolean };
type Member = Person & { reports_to: string | null };
type Crew = { position: number; workers: number; level: string | null; elevation: string | null };

const RANK: Record<Role, number> = { pm: 0, site_engineer: 1, foreman: 2, admin: 3 };

export default async function OrganizationPage({ searchParams }: { searchParams: Promise<{ site?: string }> }) {
  const { supabase, profile } = await requireProfile();
  const t = await getDict();
  const sp = await searchParams;
  const canEdit = isManager(profile.role);

  const { data: sites } = await supabase.from("sites").select("id, code, name").eq("status", "active").order("code");
  if (!sites?.length) {
    return (
      <>
        <PageHeader eyebrow={t.organization} title="Site organization" />
        <Empty>No active sites yet.</Empty>
      </>
    );
  }
  const site = sites.find((s) => s.id === sp.site) ?? sites[0];

  const since = addDays(today(), -6);
  const [{ data: rows }, { data: reports }] = await Promise.all([
    supabase.from("site_members").select("reports_to, profiles!site_members_user_id_fkey(id, full_name, email, role, active)").eq("site_id", site.id),
    supabase
      .from("daily_reports")
      .select("submitted_by, report_date, report_crews(position, workers, level, elevation)")
      .eq("site_id", site.id)
      .gte("report_date", since)
      .order("report_date", { ascending: false }),
  ]);

  const members: Member[] = (rows ?? [])
    .map((r) => ({ ...(r.profiles as unknown as Person), reports_to: r.reports_to as string | null }))
    .filter((m) => m.id && m.active)
    .sort((a, b) => RANK[a.role] - RANK[b.role] || displayName(a).localeCompare(displayName(b)));
  const ids = new Set(members.map((m) => m.id));

  // Each person's crews from their latest report in the last 7 days
  const crews = new Map<string, { date: string; crews: Crew[] }>();
  for (const r of reports ?? []) {
    if (!crews.has(r.submitted_by) && r.report_crews?.length) {
      crews.set(r.submitted_by, { date: r.report_date, crews: [...(r.report_crews as Crew[])].sort((a, b) => a.position - b.position) });
    }
  }

  const children = (id: string | null) => members.filter((m) => (id ? m.reports_to === id : !m.reports_to || !ids.has(m.reports_to)));
  const unplaced = members.filter((m) => !m.reports_to && m.role !== "pm").length;
  const manpower = [...crews.values()].reduce((s, c) => s + c.crews.reduce((x, k) => x + k.workers, 0), 0);

  const Node = ({ m }: { m: Member }) => {
    const kids = children(m.id);
    const own = crews.get(m.id);
    return (
      <li className="org-node">
        <div className="card inline-flex min-w-60 max-w-full flex-col gap-1 px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <span className="truncate font-medium">{displayName(m)}</span>
            <RoleBadge role={m.role} />
          </div>
          {own && <div className="text-xs text-stone-500">Crews from the report of {fmtDate(own.date)}</div>}
          {canEdit && (
            <form action={setReportsTo} className="flex items-center gap-2 text-xs text-stone-500">
              <input type="hidden" name="site_id" value={site.id} />
              <input type="hidden" name="user_id" value={m.id} />
              <label htmlFor={`rt-${m.id}`}>Reports to</label>
              <select id={`rt-${m.id}`} name="reports_to" defaultValue={m.reports_to ?? ""} className="input w-auto max-w-40 py-1 text-xs">
                <option value="">Nobody (top)</option>
                {members.filter((o) => o.id !== m.id).map((o) => <option key={o.id} value={o.id}>{displayName(o)}</option>)}
              </select>
              <button className="font-semibold text-accent hover:underline">Save</button>
            </form>
          )}
        </div>
        {(kids.length > 0 || !!own) && (
          <ul className="org-children">
            {kids.map((k) => <Node key={k.id} m={k} />)}
            {own?.crews.map((c) => (
              <li key={`crew-${c.position}`} className="org-node">
                <div className="inline-flex items-center gap-2 rounded border border-dashed border-sand-300 bg-sand-50 px-3 py-1.5 text-sm">
                  <span className="font-medium">Crew {c.position}</span>
                  <span className="tabular-nums text-stone-700">{c.workers} worker{c.workers === 1 ? "" : "s"}</span>
                  {placeLabel(c.level, c.elevation) && <span className="text-stone-500">{placeLabel(c.level, c.elevation)}</span>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </li>
    );
  };

  return (
    <>
      <PageHeader eyebrow={t.organization} title={`${site.code} · ${site.name}`}>
        <form className="flex gap-2">
          <select name="site" defaultValue={site.id} className="input w-auto">
            {sites.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
          </select>
          <button className="btn-secondary">Show</button>
        </form>
      </PageHeader>

      <div className="mb-6 flex flex-wrap gap-x-8 gap-y-2 text-sm text-stone-700">
        <span><strong className="tabular-nums">{members.length}</strong> people on site</span>
        <span><strong className="tabular-nums">{crews.size}</strong> reporting crews</span>
        <span><strong className="tabular-nums">{manpower}</strong> workers in their latest crews</span>
      </div>

      {canEdit && unplaced > 0 && (
        <p className="mb-6 rounded bg-bronze-50 px-4 py-3 text-sm text-bronze">
          {unplaced} {unplaced === 1 ? "person has" : "people have"} no manager set. Use “Reports to” on each card to build the tree: project manager, then site engineers, then foremen.
        </p>
      )}

      {!members.length ? (
        <Empty>
          Nobody is assigned to this site yet.{canEdit && <> Add the team on the <Link className="text-accent underline" href={`/sites/${site.id}`}>site page</Link>.</>}
        </Empty>
      ) : (
        <div className="overflow-x-auto pb-4">
          <ul className="org-tree">
            {children(null).map((m) => <Node key={m.id} m={m} />)}
          </ul>
        </div>
      )}
    </>
  );
}
