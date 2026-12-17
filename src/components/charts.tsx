import { fmtQty } from "@/lib/constants";

/** Bar with rounded top corners, anchored to the baseline. */
function barPath(x: number, y: number, w: number, h: number, r = 3) {
  if (h <= 0) return "";
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

export type Bar = { key: string; label: string; value: number; tip: string };

/**
 * Single-series vertical bar chart (one colour, no legend). Every bar has a hover tooltip,
 * and the axis shows the scale; values are in the tooltip and the table view.
 */
export function BarChart({ data, height = 160, unit, highlightLast = false }: { data: Bar[]; height?: number; unit?: string; highlightLast?: boolean }) {
  const W = 560;
  const padL = 34, padB = 22, padT = 8;
  const H = height;
  const plotW = W - padL - 4;
  const plotH = H - padB - padT;
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const step = plotW / Math.max(1, data.length);
  const bw = Math.max(4, Math.min(28, step - 4));
  const every = data.length > 10 ? 2 : 1;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart w-full" role="img" aria-label={`Bar chart${unit ? ` in ${unit}` : ""}`}>
      {[0, 0.5, 1].map((f) => {
        const y = padT + plotH * (1 - f);
        return (
          <g key={f}>
            <line x1={padL} x2={W - 4} y1={y} y2={y} className={f === 0 ? "chart-axis" : "chart-grid"} />
            <text x={padL - 6} y={y + 3.5} textAnchor="end" className="chart-label">{fmtQty(max * f)}</text>
          </g>
        );
      })}
      {data.map((d, i) => {
        const h = (d.value / max) * plotH;
        const x = padL + step * i + (step - bw) / 2;
        const last = highlightLast && i === data.length - 1;
        return (
          <g key={d.key} className="chart-bar">
            <title>{d.tip}</title>
            <rect x={padL + step * i} y={padT} width={step} height={plotH} fill="transparent" />
            <path d={barPath(x, padT + plotH - h, bw, h)} className={last ? "fill-bronze" : "fill-accent"} />
            {i % every === (data.length - 1) % every && (
              <text x={x + bw / 2} y={H - 6} textAnchor="middle" className="chart-label">{d.label}</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** Horizontal bars with the label and value as text beside each bar. */
export function HBars({ rows }: { rows: { label: string; value: number; tone: "alert" | "bronze" | "accent" | "muted" }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const tone = { alert: "bg-alert", bronze: "bg-bronze", accent: "bg-accent", muted: "bg-stone-500" };
  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[8.5rem_1fr_2.5rem] items-center gap-3 text-sm" title={`${r.label}: ${r.value}`}>
          <span className="text-stone-700">{r.label}</span>
          <span className="h-2.5 rounded-full bg-sand-200">
            <span className={`block h-full rounded-full ${tone[r.tone]}`} style={{ width: `${(r.value / max) * 100}%`, minWidth: r.value ? 6 : 0 }} />
          </span>
          <span className="text-end font-semibold tabular-nums">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

/** Levels × activities, shaded by quantity within each activity column (one hue, light to dark). */
export function LevelHeatmap({ levels, activities, cells }: { levels: string[]; activities: { name: string; unit: string }[]; cells: Map<string, number> }) {
  const colMax = new Map(activities.map((a) => [a.name, Math.max(0, ...levels.map((l) => cells.get(`${l}|${a.name}`) ?? 0))]));
  return (
    <div className="overflow-x-auto">
      <table className="table">
        <thead>
          <tr>
            <th>Level</th>
            {activities.map((a) => (
              <th key={a.name} className="num">{a.name}<div className="font-normal normal-case tracking-normal">{a.unit}</div></th>
            ))}
          </tr>
        </thead>
        <tbody>
          {levels.map((l) => (
            <tr key={l}>
              <td className="font-medium">{l}</td>
              {activities.map((a) => {
                const v = cells.get(`${l}|${a.name}`) ?? 0;
                const m = colMax.get(a.name) || 1;
                const f = v / m;
                return (
                  <td key={a.name} className="num p-1" title={`${l} · ${a.name}: ${fmtQty(v)} ${a.unit}`}>
                    <span
                      className={`block rounded px-2 py-1.5 ${f > 0.55 ? "text-on-accent" : ""}`}
                      style={{ background: v ? `color-mix(in oklab, var(--color-accent) ${Math.round(12 + f * 78)}%, transparent)` : undefined }}
                    >
                      {v ? fmtQty(v) : <span className="text-stone-500">·</span>}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
