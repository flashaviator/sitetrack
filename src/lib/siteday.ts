import type { SupabaseClient } from "@supabase/supabase-js";
import { displayName, placeLabel, type Role } from "@/lib/constants";

export type DayActivity = { name: string; unit: string; qty: number; level: string | null; elevation: string | null; remarks: string | null };
export type DayCrew = { position: number; workers: number; level: string | null; elevation: string | null; activities: DayActivity[] };
export type DayMaterial = {
  code: string; name: string; category: string; unit: string;
  received: number; consumed: number; required: number;
  required_by: string | null; level: string | null; elevation: string | null; location: string | null; remarks: string | null;
};
export type DayReport = {
  id: string;
  author: string;
  role: Role;
  status: "submitted" | "reviewed";
  created_at: string;
  manpower: number;
  crews: DayCrew[];
  materials: DayMaterial[];
  work_done: string | null;
  notes: string | null;
};
export type SiteDay = {
  site: { id: string; code: string; name: string; location: string | null };
  date: string;
  reports: DayReport[];
  totalManpower: number;
  activityTotals: { name: string; unit: string; qty: number }[];
  materialTotals: { code: string; name: string; unit: string; received: number; consumed: number; required: number }[];
};

const ROLE_ORDER: Record<Role, number> = { pm: 0, site_engineer: 1, foreman: 2, admin: 3 };

type RawReport = {
  id: string; status: "submitted" | "reviewed"; created_at: string; manpower: number | null; work_done: string | null; notes: string | null;
  author: { full_name: string; email: string; role: Role } | null;
  report_crews: {
    position: number; workers: number; level: string | null; elevation: string | null;
    report_activities: { qty: number; level: string | null; elevation: string | null; remarks: string | null; activities: { name: string; unit: string; sort: number } | null }[];
  }[];
  daily_report_items: {
    qty_received: number; qty_consumed: number; qty_required: number; required_by: string | null;
    level: string | null; elevation: string | null; location: string | null; remarks: string | null;
    materials: { code: string; name: string; category: string; unit: string } | null;
  }[];
};

export const REPORT_SELECT = `id, status, created_at, manpower, work_done, notes,
  author:profiles!daily_reports_submitted_by_fkey(full_name, email, role),
  report_crews(position, workers, level, elevation, report_activities(qty, level, elevation, remarks, activities(name, unit, sort))),
  daily_report_items(qty_received, qty_consumed, qty_required, required_by, level, elevation, location, remarks, materials(code, name, category, unit))`;

export function shapeReport(r: RawReport): DayReport {
  const crews = [...(r.report_crews ?? [])]
    .sort((a, b) => a.position - b.position)
    .map((c) => ({
      position: c.position,
      workers: c.workers,
      level: c.level,
      elevation: c.elevation,
      activities: (c.report_activities ?? []).map((a) => ({
        name: a.activities?.name ?? "Activity",
        unit: a.activities?.unit ?? "",
        qty: Number(a.qty),
        level: a.level ?? c.level,
        elevation: a.elevation ?? c.elevation,
        remarks: a.remarks,
      })),
    }));
  const crewWorkers = crews.reduce((s, c) => s + c.workers, 0);
  return {
    id: r.id,
    author: displayName(r.author),
    role: r.author?.role ?? "foreman",
    status: r.status,
    created_at: r.created_at,
    manpower: crews.length ? crewWorkers : r.manpower ?? 0,
    crews,
    materials: (r.daily_report_items ?? []).map((i) => ({
      code: i.materials?.code ?? "",
      name: i.materials?.name ?? "Material",
      category: i.materials?.category ?? "",
      unit: i.materials?.unit ?? "",
      received: Number(i.qty_received),
      consumed: Number(i.qty_consumed),
      required: Number(i.qty_required),
      required_by: i.required_by,
      level: i.level,
      elevation: i.elevation,
      location: i.location,
      remarks: i.remarks,
    })),
    work_done: r.work_done,
    notes: r.notes,
  };
}

/** Every report for one site and day, merged into one view (works with a user client or the admin client). */
export async function loadSiteDay(supabase: SupabaseClient, siteId: string, date: string): Promise<SiteDay | null> {
  const days = await loadSiteDays(supabase, siteId, date, date, true);
  return days?.[0] ?? null;
}

/** One SiteDay per date that has reports, oldest first. With keepEmpty, a single-day range always returns that day. */
export async function loadSiteDays(supabase: SupabaseClient, siteId: string, from: string, to: string, keepEmpty = false): Promise<SiteDay[] | null> {
  const { data: site } = await supabase.from("sites").select("id, code, name, location").eq("id", siteId).maybeSingle();
  if (!site) return null;
  const { data } = await supabase
    .from("daily_reports")
    .select(`report_date, ${REPORT_SELECT}`)
    .eq("site_id", siteId)
    .gte("report_date", from)
    .lte("report_date", to)
    .order("report_date")
    .order("created_at");
  const byDate = new Map<string, RawReport[]>();
  for (const r of (data ?? []) as unknown as (RawReport & { report_date: string })[]) {
    byDate.set(r.report_date, [...(byDate.get(r.report_date) ?? []), r]);
  }
  if (keepEmpty && from === to && !byDate.size) byDate.set(from, []);
  return [...byDate.entries()].map(([date, raws]) => buildDay(site, date, raws));
}

function buildDay(site: SiteDay["site"], date: string, raws: RawReport[]): SiteDay {
  const reports = raws
    .map(shapeReport)
    .sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.author.localeCompare(b.author));

  const acts = new Map<string, { name: string; unit: string; qty: number }>();
  const mats = new Map<string, SiteDay["materialTotals"][number]>();
  for (const r of reports) {
    for (const c of r.crews) for (const a of c.activities) {
      const k = `${a.name}|${a.unit}`;
      const v = acts.get(k) ?? { name: a.name, unit: a.unit, qty: 0 };
      v.qty += a.qty;
      acts.set(k, v);
    }
    for (const m of r.materials) {
      const v = mats.get(m.code) ?? { code: m.code, name: m.name, unit: m.unit, received: 0, consumed: 0, required: 0 };
      v.received += m.received;
      v.consumed += m.consumed;
      v.required += m.required;
      mats.set(m.code, v);
    }
  }
  return {
    site,
    date,
    reports,
    totalManpower: reports.reduce((s, r) => s + r.manpower, 0),
    activityTotals: [...acts.values()],
    materialTotals: [...mats.values()].sort((a, b) => a.code.localeCompare(b.code)),
  };
}

/** One crew as the site writes it: "4 Workers – L05, E3". Location is left off when activities are in different places. */
export function crewHeading(c: DayCrew) {
  const places = new Set(c.activities.map((a) => placeLabel(a.level, a.elevation)));
  const shared = places.size <= 1 ? [...places][0] || placeLabel(c.level, c.elevation) : "";
  return { title: `${c.workers} Worker${c.workers === 1 ? "" : "s"}${shared ? ` – ${shared}` : ""}`, perActivityPlace: !shared && places.size > 1 };
}

/** "L02, E3 – Silicone Application – 16 Meters" or "Adaptor – 6 Meters". */
export function activityLine(a: DayActivity, withPlace: boolean) {
  const qty = Number.isInteger(a.qty) ? String(a.qty) : a.qty.toFixed(2);
  const place = withPlace ? placeLabel(a.level, a.elevation) : "";
  return [place, a.name, `${qty} ${a.unit}`].filter(Boolean).join(" – ") + (a.remarks ? ` (${a.remarks})` : "");
}

export const ROLE_TITLE: Record<Role, string> = { admin: "Admin", pm: "Project manager", site_engineer: "Site engineer", foreman: "Foreman" };
