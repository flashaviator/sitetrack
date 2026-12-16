"use client";

import { useActionState, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { submitReport, type ReportState } from "../actions";

type Material = { id: string; code: string; name: string; category: string; unit: string };
type Line = {
  key: number;
  material_id: string;
  qty_received: string;
  qty_consumed: string;
  qty_required: string;
  required_by: string;
  location: string;
  remarks: string;
};

const blank = (key: number): Line => ({
  key, material_id: "", qty_received: "", qty_consumed: "", qty_required: "", required_by: "", location: "", remarks: "",
});

export function ReportForm(props: {
  sites: { id: string; code: string; name: string }[];
  materials: Material[];
  siteId: string;
  date: string;
  initial?: { manpower: number | null; work_done: string | null; notes: string | null; lines: Omit<Line, "key">[] };
  locked?: boolean;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState<ReportState, FormData>(submitReport, {});
  const [lines, setLines] = useState<Line[]>(() =>
    props.initial?.lines.length ? props.initial.lines.map((l, i) => ({ ...l, key: i })) : [blank(0), blank(1), blank(2)],
  );
  const [nextKey, setNextKey] = useState(100);

  const byCategory = useMemo(() => {
    const map = new Map<string, Material[]>();
    props.materials.forEach((m) => map.set(m.category, [...(map.get(m.category) ?? []), m]));
    return [...map.entries()];
  }, [props.materials]);
  const unitOf = (id: string) => props.materials.find((m) => m.id === id)?.unit ?? "";

  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const add = () => {
    setLines((ls) => [...ls, blank(nextKey)]);
    setNextKey((k) => k + 1);
  };
  const remove = (key: number) => setLines((ls) => (ls.length > 1 ? ls.filter((l) => l.key !== key) : ls));

  // Changing site or date reloads the page so an existing report for that day is loaded for editing.
  const reload = (siteId: string, date: string) => router.push(`/reports/new?site=${siteId}&date=${date}`);

  return (
    <form action={action} className="space-y-8">
      <input type="hidden" name="items" value={JSON.stringify(lines)} />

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
          <label className="label" htmlFor="manpower">Manpower on site</label>
          <input className="input" id="manpower" name="manpower" type="number" min={0} inputMode="numeric" defaultValue={props.initial?.manpower ?? ""} placeholder="e.g. 24" />
        </div>
      </section>

      {props.locked && (
        <p className="rounded bg-bronze-50 px-4 py-3 text-sm text-bronze">This report was reviewed by the PM and can no longer be changed.</p>
      )}

      <section>
        <div className="mb-3 flex items-end justify-between">
          <div>
            <h2 className="text-lg font-semibold">Materials</h2>
            <p className="text-sm text-stone-500">Enter what arrived, what was installed or used today, and what the site still needs.</p>
          </div>
        </div>

        <div className="space-y-3">
          {lines.map((l, idx) => (
            <div key={l.key} className="card p-4">
              <div className="grid gap-3 md:grid-cols-[minmax(0,2.2fr)_repeat(3,minmax(0,1fr))_auto]">
                <div>
                  <label className="label">Material {idx + 1}</label>
                  <select className="input" value={l.material_id} onChange={(e) => update(l.key, { material_id: e.target.value })}>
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
                    <input className="input text-end tabular-nums" type="number" min={0} step="any" inputMode="decimal" value={l[f]} onChange={(e) => update(l.key, { [f]: e.target.value })} placeholder="0" />
                  </div>
                ))}
                <div className="flex items-end">
                  <button type="button" onClick={() => remove(l.key)} className="btn-secondary w-full px-3 md:w-auto" aria-label="Remove line">Remove</button>
                </div>
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1.4fr)]">
                <div>
                  <label className="label">Needed by</label>
                  <input className="input" type="date" value={l.required_by} onChange={(e) => update(l.key, { required_by: e.target.value })} disabled={!Number(l.qty_required)} />
                </div>
                <div>
                  <label className="label">Location</label>
                  <input className="input" value={l.location} onChange={(e) => update(l.key, { location: e.target.value })} placeholder="Block A · Level 4 · East elevation" />
                </div>
                <div>
                  <label className="label">Remarks</label>
                  <input className="input" value={l.remarks} onChange={(e) => update(l.key, { remarks: e.target.value })} placeholder="Damaged units, shortages, delivery note no." />
                </div>
              </div>
            </div>
          ))}
        </div>
        <button type="button" onClick={add} className="btn-secondary mt-3">Add material line</button>
      </section>

      <section className="card grid gap-5 p-6 md:grid-cols-2">
        <div>
          <label className="label" htmlFor="work_done">Work done today</label>
          <textarea className="input min-h-28" id="work_done" name="work_done" defaultValue={props.initial?.work_done ?? ""} placeholder="Installed 14 DGUs on Level 6 north, anchor brackets fixed on Level 7." />
        </div>
        <div>
          <label className="label" htmlFor="notes">Issues and notes for the PM</label>
          <textarea className="input min-h-28" id="notes" name="notes" defaultValue={props.initial?.notes ?? ""} placeholder="Crane unavailable after 2 pm. Glass delivery delayed to Thursday." />
        </div>
      </section>

      {state.error && <p className="rounded bg-alert-50 px-4 py-3 text-sm text-alert">{state.error}</p>}

      <div className="flex items-center gap-4">
        <button className="btn-primary px-6" disabled={pending || props.locked}>{pending ? "Submitting…" : props.initial ? "Update report" : "Submit report"}</button>
        <span className="text-sm text-stone-500">The project manager is emailed when you submit.</span>
      </div>
    </form>
  );
}
