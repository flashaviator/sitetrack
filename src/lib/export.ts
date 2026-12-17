import "server-only";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import ExcelJS from "exceljs";
import { fmtDateTime, placeLabel } from "@/lib/constants";
import { activityLine, crewHeading, ROLE_TITLE, type SiteDay } from "@/lib/siteday";

const GREEN: [number, number, number] = [18, 60, 58];
const BRONZE: [number, number, number] = [154, 107, 58];
const STONE: [number, number, number] = [122, 110, 90];
const INK: [number, number, number] = [29, 27, 23];

/** 2026-12-07 -> 07-12-2026, the way the site writes it. */
export const dmy = (d: string) => d.split("-").reverse().join("-");
const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

// ---------------------------------------------------------------- PDF

/** One or more site days as a PDF, one day per page group, in the site's own report format. */
export function siteDaysPdf(days: SiteDay[]): ArrayBuffer {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 16;
  let y = M;

  const ensure = (h: number) => {
    if (y + h > H - 16) {
      doc.addPage();
      y = M;
    }
  };
  const text = (s: string, x: number, size: number, opts: { bold?: boolean; color?: [number, number, number]; gap?: number } = {}) => {
    doc.setFont("helvetica", opts.bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(...(opts.color ?? INK));
    const lines = doc.splitTextToSize(s, W - x - M) as string[];
    const lh = size * 0.42;
    ensure(lines.length * lh + 1);
    doc.text(lines, x, y + lh * 0.8);
    y += lines.length * lh + (opts.gap ?? 1.5);
  };

  days.forEach((day, di) => {
    if (di > 0) {
      doc.addPage();
      y = M;
    }
    // Header band
    doc.setFillColor(...GREEN);
    doc.rect(0, 0, W, 4, "F");
    y = M;
    text("DAILY WORK REPORT", M, 16, { bold: true, color: GREEN, gap: 2 });
    text(`${day.site.code} · ${day.site.name}${day.site.location ? ` · ${day.site.location}` : ""}`, M, 10.5, { color: STONE, gap: 4 });
    text(`Date: ${dmy(day.date)}`, M, 11, { bold: true, gap: 5 });

    if (!day.reports.length) text("No reports were submitted for this day.", M, 10.5, { color: STONE });

    for (const r of day.reports) {
      ensure(14);
      text(`${ROLE_TITLE[r.role]}: ${r.author}`, M, 12, { bold: true, gap: 2.5 });
      r.crews.forEach((c, i) => {
        const h = crewHeading(c);
        text(`${i + 1}.  ${h.title}`, M + 3, 10.5, { bold: true, gap: 1.2 });
        c.activities.forEach((a) => text(`–  ${activityLine(a, h.perActivityPlace)}`, M + 10, 10, { gap: 1 }));
        y += 2;
      });
      if (!r.crews.length && r.manpower) text(`Manpower: ${r.manpower}`, M + 3, 10, { gap: 2 });
      if (r.work_done) text(`Work done: ${r.work_done}`, M + 3, 9.5, { color: STONE, gap: 1 });
      if (r.notes) text(`Notes: ${r.notes}`, M + 3, 9.5, { color: BRONZE, gap: 1 });
      y += 3;
    }

    ensure(10);
    doc.setDrawColor(...GREEN);
    doc.setLineWidth(0.5);
    doc.line(M, y, W - M, y);
    y += 2;
    text(`Total Manpower: ${day.totalManpower} Workers`, M, 12, { bold: true, color: GREEN, gap: 5 });

    const table = (title: string, head: string[], body: (string | number)[][], numericFrom: number) => {
      if (!body.length) return;
      ensure(18);
      text(title, M, 11, { bold: true, gap: 1.5 });
      autoTable(doc, {
        startY: y,
        head: [head],
        body,
        margin: { left: M, right: M },
        styles: { font: "helvetica", fontSize: 9, cellPadding: 1.8, textColor: INK, lineColor: [227, 221, 208], lineWidth: 0.1 },
        headStyles: { fillColor: [244, 241, 234], textColor: STONE, fontStyle: "bold" },
        columnStyles: Object.fromEntries(head.map((_, i) => [i, { halign: i >= numericFrom ? "right" : "left" }])),
        theme: "grid",
      });
      y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
    };

    table("Work done today (all crews)", ["Activity", "Unit", "Quantity"], day.activityTotals.map((a) => [a.name, a.unit, num(a.qty)]), 2);
    table(
      "Materials",
      ["Code", "Material", "Unit", "Received", "Consumed", "Required"],
      day.materialTotals.map((m) => [m.code, m.name, m.unit, num(m.received), num(m.consumed), num(m.required)]),
      3,
    );
    const reqs = day.reports.flatMap((r) =>
      r.materials.filter((m) => m.required > 0).map((m) => [m.name, `${num(m.required)} ${m.unit}`, m.required_by ? dmy(m.required_by) : "Not set", placeLabel(m.level, m.elevation) || m.location || "", r.author]),
    );
    table("Material requirements", ["Material", "Qty", "Needed by", "Location", "Raised by"], reqs, 99);
  });

  // Footer on every page
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...STONE);
    doc.text(`SiteTrack · generated ${fmtDateTime(new Date())} (Dubai)`, M, H - 8);
    doc.text(`${p} / ${pages}`, W - M, H - 8, { align: "right" });
  }
  return doc.output("arraybuffer");
}

// ---------------------------------------------------------------- Excel

export async function siteDaysXlsx(days: SiteDay[]): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "SiteTrack";
  wb.created = new Date();

  const sheet = (name: string, cols: { header: string; key: string; width: number; num?: boolean }[]) => {
    const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
    ws.columns = cols.map((c) => ({ header: c.header, key: c.key, width: c.width, style: c.num ? { numFmt: "#,##0.##" } : {} }));
    const head = ws.getRow(1);
    head.font = { bold: true, color: { argb: "FFFFFFFF" } };
    head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF123C3A" } };
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
    return ws;
  };

  const summary = sheet("Daily summary", [
    { header: "Date", key: "date", width: 12 },
    { header: "Site", key: "site", width: 28 },
    { header: "Reports", key: "reports", width: 10, num: true },
    { header: "Crews", key: "crews", width: 10, num: true },
    { header: "Total manpower", key: "manpower", width: 16, num: true },
  ]);
  const work = sheet("Work activities", [
    { header: "Date", key: "date", width: 12 },
    { header: "Site", key: "site", width: 12 },
    { header: "Submitted by", key: "by", width: 20 },
    { header: "Role", key: "role", width: 16 },
    { header: "Crew", key: "crew", width: 7, num: true },
    { header: "Workers", key: "workers", width: 9, num: true },
    { header: "Level", key: "level", width: 8 },
    { header: "Elevation", key: "elevation", width: 10 },
    { header: "Activity", key: "activity", width: 30 },
    { header: "Quantity", key: "qty", width: 10, num: true },
    { header: "Unit", key: "unit", width: 9 },
    { header: "Remarks", key: "remarks", width: 30 },
  ]);
  const mats = sheet("Materials", [
    { header: "Date", key: "date", width: 12 },
    { header: "Site", key: "site", width: 12 },
    { header: "Submitted by", key: "by", width: 20 },
    { header: "Code", key: "code", width: 14 },
    { header: "Material", key: "name", width: 34 },
    { header: "Unit", key: "unit", width: 7 },
    { header: "Received", key: "received", width: 10, num: true },
    { header: "Consumed", key: "consumed", width: 10, num: true },
    { header: "Required", key: "required", width: 10, num: true },
    { header: "Needed by", key: "required_by", width: 12 },
    { header: "Level", key: "level", width: 8 },
    { header: "Elevation", key: "elevation", width: 10 },
    { header: "Remarks", key: "remarks", width: 30 },
  ]);

  for (const d of days) {
    const date = dmy(d.date);
    summary.addRow({ date, site: `${d.site.code} · ${d.site.name}`, reports: d.reports.length, crews: d.reports.reduce((s, r) => s + r.crews.length, 0), manpower: d.totalManpower });
    for (const r of d.reports) {
      r.crews.forEach((c, i) => {
        if (!c.activities.length) work.addRow({ date, site: d.site.code, by: r.author, role: ROLE_TITLE[r.role], crew: i + 1, workers: c.workers, level: c.level, elevation: c.elevation });
        c.activities.forEach((a, j) =>
          work.addRow({
            date, site: d.site.code, by: r.author, role: ROLE_TITLE[r.role], crew: i + 1,
            workers: j === 0 ? c.workers : null, level: a.level, elevation: a.elevation,
            activity: a.name, qty: a.qty, unit: a.unit, remarks: a.remarks,
          }),
        );
      });
      for (const m of r.materials) {
        mats.addRow({
          date, site: d.site.code, by: r.author, code: m.code, name: m.name, unit: m.unit,
          received: m.received, consumed: m.consumed, required: m.required,
          required_by: m.required_by ? dmy(m.required_by) : null, level: m.level, elevation: m.elevation,
          remarks: [m.location, m.remarks].filter(Boolean).join(" · ") || null,
        });
      }
    }
  }
  const total = summary.addRow({ date: "Total", manpower: days.reduce((s, d) => s + d.totalManpower, 0) });
  total.font = { bold: true };

  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}
