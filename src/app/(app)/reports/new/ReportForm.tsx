"use client";

import { useActionState, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { submitReport, type ReportState } from "../actions";

type Material = { id: string; code: string; name: string; category: string; unit: string };
type Activity = { id: string; name: string; unit: string };

export type MaterialLine = {
  material_id: string;
  qty_received: string;
  qty_consumed: string;
  qty_required: string;
  required_by: string;
  level: string;
  elevation: string;
  location: string;
  remarks: string;
};
export type ActivityLine = { activity_id: string; qty: string; level: string; elevation: string; remarks: string };
export type CrewInput = { workers: string; level: string; elevation: string; activities: ActivityLine[] };

type Keyed<T> = T & { key: number };
type CrewState = Keyed<Omit<CrewInput, "activities"> & { activities: Keyed<ActivityLine>[] }>;

let seq = 1000;
const nk = () => ++seq;
const blankLine = (): Keyed<MaterialLine> => ({
  key: nk(), material_id: "", qty_received: "", qty_consumed: "", qty_required: "", required_by: "", level: "", elevation: "", location: "", remarks: "",
});
const blankActivity = (): Keyed<ActivityLine> => ({ key: nk(), activity_id: "", qty: "", level: "", elevation: "", remarks: "" });
const blankCrew = (): CrewState => ({ key: nk(), workers: "", level: "", elevation: "", activities: [blankActivity()] });

export function ReportForm(props: {
  sites: { id: string; code: string; name: string }[];
  materials: Material[];
  activities: Activity[];
  levels: string[];
  elevations: string[];
  siteId: string;
  date: string;
  initial?: { manpower: number | null; work_done: string | null; notes: string | null; lines: MaterialLine[]; crews: CrewInput[] };
  locked?: boolean;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState<ReportState, FormData>(submitReport, {});
  const [crews, setCrews] = useState<CrewState[]>(() =>
    props.initial?.crews.length
      ? props.initial.crews.map((c) => ({ ...c, key: nk(), activities: c.activities.map((a) => ({ ...a, key: nk() })) }))
      : props.initial
        ? []
        : [blankCrew()],
  );
  const [lines, setLines] = useState<Keyed<MaterialLine>[]>(() =>
    props.initial?.lines.length ? props.initial.lines.map((l) => ({ ...l, key: nk() })) : props.initial ? [] : [blankLine()],
  );

  const byCategory = useMemo(() => {
    const map = new Map<string, Material[]>();
    props.materials.forEach((m) => map.set(m.category, [...(map.get(m.category) ?? []), m]));
    return [...map.entries()];
  }, [props.materials]);
  const unitOf = (id: string) => props.materials.find((m) => m.id === id)?.unit ?? "";
  const actUnit = (id: string) => props.activities.find((a) => a.id === id)?.unit ?? "";

  const totalWorkers = crews.reduce((s, c) => s + (parseInt(c.workers, 10) || 0), 0);

  const updLine = (key: number, patch: Partial<MaterialLine>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const updCrew = (key: number, patch: Partial<CrewState>) => setCrews((cs) => cs.map((c) => (c.key === key ? { ...c, ...patch } : c)));
  const updAct = (crew: number, key: number, patch: Partial<ActivityLine>) =>
    setCrews((cs) => cs.map((c) => (c.key === crew ? { ...c, activities: c.activities.map((a) => (a.key === key ? { ...a, ...patch } : a)) } : c)));

  // Changing site or date reloads the page so an existing report for that day is loaded for editing.
  const reload = (siteId: string, date: string) => router.push(`/reports/new?site=${siteId}&date=${date}`);

  const placeSelects = (level: string, elevation: string, onChange: (p: { level?: string; elevation?: string }) => void, inherit?: string) => (
    <>
      <select className="input" value={level} onChange={(e) => onChange({ level: e.target.value })} aria-label="Level">
        <option value="">{inherit ?? "Level"}</option>
        {props.levels.map((l) => <option key={l}>{l}</option>)}
      </select>
      <select className="input" value={elevation} onChange={(e) => onChange({ elevation: e.target.value })} aria-label="Elevation">
        <option value="">{inherit ?? "Elevation"}</option>
        {props.elevations.map((l) => <option key={l}>{l}</option>)}
      </select>
    </>
  );

  return (
    <form action={action} className="space-y-10">
      <input type="hidden" name="items" value={JSON.stringify(lines)} />
      <input type="hidden" name="crews" value={JSON.stringify(crews)} />

      <section className="card grid gap-5 p-6 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="site_id">Site</label>
          <select className="input" id="site_id" name="site_id" defaultValue={props.siteId} required onChange={(e) => reload(e.target.value, props.date)}>
            <option value="" disabled>Choose a site</option>
            {props.sites.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="report_date">Date</label>
          <input className="input" id="report_date" name="report_date" type="date" defaultValue={props.date} required onChange={(e) => e.target.value && reload(props.siteId, e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="manpower">Total manpower</label>
          {crews.length ? (
            <div className="input bg-sand-50 tabular-nums" id="manpower" aria-live="polite">{totalWorkers} worker{totalWorkers === 1 ? "" : "s"}</div>
          ) : (
            <input className="input" id="manpower" name="manpower" type="number" min={0} inputMode="numeric" defaultValue={props.initial?.manpower ?? ""} placeholder="e.g. 12" />
          )}
        </div>
      </section>

      {props.locked && (
        <p className="rounded bg-bronze-50 px-4 py-3 text-sm text-bronze">This report was reviewed by the PM and can no longer be changed.</p>
      )}

      {/* ---------------- Crews and work done ---------------- */}
      <section>
        <div className="mb-3">
          <h2 className="text-lg font-semibold">Crews and work done</h2>
          <p className="text-sm text-stone-500">One block per crew: how many workers, where they worked and what they completed today.</p>
        </div>
        <div className="space-y-4">
          {crews.map((c, ci) => (
            <div key={c.key} className="card p-4">
              <div className="mb-3 flex flex-wrap items-end gap-3">
                <div className="me-2 self-center text-sm font-semibold text-accent">Crew {ci + 1}</div>
                <div className="w-28">
                  <label className="label">Workers</label>
                  <input className="input text-end tabular-nums" type="number" min={0} max={500} inputMode="numeric" value={c.workers} onChange={(e) => updCrew(c.key, { workers: e.target.value })} placeholder="4" />
                </div>
                <div className="grid min-w-56 flex-1 grid-cols-2 gap-3">
                  <div className="col-span-2 -mb-1.5"><span className="label">Where (level, elevation)</span></div>
                  {placeSelects(c.level, c.elevation, (p) => updCrew(c.key, p))}
                </div>
                <button type="button" className="btn-secondary px-3" onClick={() => setCrews((cs) => cs.filter((x) => x.key !== c.key))}>Remove crew</button>
              </div>

              <div className="space-y-2 border-t border-sand-200 pt-3">
                {c.activities.map((a) => (
                  <div key={a.key} className="grid gap-2 md:grid-cols-[minmax(0,2fr)_minmax(0,0.9fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,1.4fr)_auto]">
                    <select className="input" value={a.activity_id} onChange={(e) => updAct(c.key, a.key, { activity_id: e.target.value })} aria-label="Activity">
                      <option value="">Select activity</option>
                      {props.activities.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.unit})</option>)}
                    </select>
                    <div className="relative">
                      <input className="input pe-16 text-end tabular-nums" type="number" min={0} step="any" inputMode="decimal" value={a.qty} onChange={(e) => updAct(c.key, a.key, { qty: e.target.value })} placeholder="0" aria-label="Quantity" />
                      <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-xs text-stone-500">{actUnit(a.activity_id)}</span>
                    </div>
                    {placeSelects(a.level, a.elevation, (p) => updAct(c.key, a.key, p), "Same")}
                    <input className="input" value={a.remarks} onChange={(e) => updAct(c.key, a.key, { remarks: e.target.value })} placeholder="Remarks" aria-label="Remarks" />
                    <button type="button" className="px-2 text-sm text-stone-500 hover:text-alert" onClick={() => updCrew(c.key, { activities: c.activities.filter((x) => x.key !== a.key) })} aria-label="Remove activity">✕</button>
                  </div>
                ))}
                <button type="button" className="text-sm font-medium text-accent hover:underline" onClick={() => updCrew(c.key, { activities: [...c.activities, blankActivity()] })}>+ Add activity</button>
                <p className="text-xs text-stone-500">Level and elevation set to “Same” use the crew’s location. Change them when the crew worked in more than one place.</p>
              </div>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => setCrews((cs) => [...cs, blankCrew()])} className="btn-secondary mt-3">Add crew</button>
      </section>

      {/* ---------------- Materials ---------------- */}
      <section>
        <div className="mb-3">
          <h2 className="text-lg font-semibold">Materials</h2>
          <p className="text-sm text-stone-500">What arrived, what was used today, and what the site still needs.</p>
        </div>

        <div className="space-y-3">
          {lines.map((l, idx) => (
            <div key={l.key} className="card p-4">
              <div className="grid gap-3 md:grid-cols-[minmax(0,2.2fr)_repeat(3,minmax(0,1fr))_auto]">
                <div>
                  <label className="label">Material {idx + 1}</label>
                  <select className="input" value={l.material_id} onChange={(e) => updLine(l.key, { material_id: e.target.value })}>
                    <option value="">Select material</option>
                    {byCategory.map(([cat, ms]) => (
                      <optgroup key={cat} label={cat}>
                        {ms.map((m) => <option key={m.id} value={m.id}>{m.code} · {m.name}</option>)}
                      </optgroup>
                    ))}
                  </select>
                </div>
                {(["qty_received", "qty_consumed", "qty_required"] as const).map((f) => (
                  <div key={f}>
                    <label className="label">
                      {f === "qty_received" ? "Received" : f === "qty_consumed" ? "Consumed" : "Required"}
                      {l.material_id && <span className="ms-1 normal-case tracking-normal">({unitOf(l.material_id)})</span>}
                    </label>
                    <input className="input text-end tabular-nums" type="number" min={0} step="any" inputMode="decimal" value={l[f]} onChange={(e) => updLine(l.key, { [f]: e.target.value })} placeholder="0" />
                  </div>
                ))}
                <div className="flex items-end">
                  <button type="button" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} className="btn-secondary w-full px-3 md:w-auto" aria-label="Remove line">Remove</button>
                </div>
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)_minmax(0,0.7fr)_minmax(0,1.8fr)]">
                <div>
                  <label className="label">Needed by</label>
                  <input className="input" type="date" min={props.date} value={l.required_by} onChange={(e) => updLine(l.key, { required_by: e.target.value })} />
                </div>
                <div>
                  <label className="label">Level</label>
                  <select className="input" value={l.level} onChange={(e) => updLine(l.key, { level: e.target.value })}>
                    <option value="">–</option>
                    {props.levels.map((x) => <option key={x}>{x}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Elevation</label>
                  <select className="input" value={l.elevation} onChange={(e) => updLine(l.key, { elevation: e.target.value })}>
                    <option value="">–</option>
                    {props.elevations.map((x) => <option key={x}>{x}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Remarks</label>
                  <input className="input" value={l.remarks} onChange={(e) => updLine(l.key, { remarks: e.target.value })} placeholder={l.location || "Damaged units, shortages, delivery note no."} />
                </div>
              </div>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => setLines((ls) => [...ls, blankLine()])} className="btn-secondary mt-3">Add material line</button>
      </section>

      <section className="card grid gap-5 p-6 md:grid-cols-2">
        <div>
          <label className="label" htmlFor="work_done">Other work done</label>
          <textarea className="input min-h-28" id="work_done" name="work_done" defaultValue={props.initial?.work_done ?? ""} placeholder="Anything not covered by the crew activities above." />
        </div>
        <div>
          <label className="label" htmlFor="notes">Issues and notes for the PM</label>
          <textarea className="input min-h-28" id="notes" name="notes" defaultValue={props.initial?.notes ?? ""} placeholder="Crane unavailable after 2 pm. Glass delivery delayed to Thursday." />
        </div>
      </section>

      {state.error && <p className="rounded bg-alert-50 px-4 py-3 text-sm text-alert">{state.error}</p>}

      <div className="flex flex-wrap items-center gap-4">
        <button className="btn-primary px-6" disabled={pending || props.locked}>{pending ? "Submitting…" : props.initial ? "Update report" : "Submit report"}</button>
        <span className="text-sm text-stone-500">Your managers are emailed according to their notification settings.</span>
      </div>
    </form>
  );
}
