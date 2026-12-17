export type Role = "admin" | "pm" | "site_engineer" | "foreman";

export const ROLES: Role[] = ["admin", "pm", "site_engineer", "foreman"];

export const MATERIAL_CATEGORIES = [
  "Aluminium profiles",
  "Glass",
  "Cladding panels",
  "Brackets & anchors",
  "Fixings",
  "Gaskets",
  "Sealants",
  "Insulation",
  "Hardware",
  "Consumables",
];

export const UNITS = ["m", "m²", "kg", "pcs", "set", "pair", "box", "tube", "roll", "L"];

export type Profile = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: Role;
  active: boolean;
  email_notifications: boolean;
  locale: "en" | "ar";
  report_email?: "instant" | "digest" | "off";
  digest_hour?: number;
};

export const TZ = "Asia/Dubai";

export function displayName(p: Pick<Profile, "full_name" | "email"> | null | undefined) {
  if (!p) return "Unknown";
  return p.full_name?.trim() || p.email;
}

export function today() {
  // Gulf Standard Time (UTC+4): "today" for site staff.
  return new Date(Date.now() + 4 * 3600_000).toISOString().slice(0, 10);
}

export function fmtQty(n: number | string | null | undefined) {
  const v = Number(n ?? 0);
  return v.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

/** A calendar date (YYYY-MM-DD) or a timestamp, shown as the day in Dubai. */
export function fmtDate(d: string) {
  const isDay = d.length === 10;
  return new Date(d + (isDay ? "T00:00:00Z" : "")).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: isDay ? "UTC" : TZ,
  });
}

/** A timestamp shown in Dubai time, e.g. "17 Dec 2026, 19:05". */
export function fmtDateTime(ts: string | Date) {
  return new Date(ts).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: TZ });
}

export function fmtTime(ts: string | Date) {
  return new Date(ts).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
}

/** Current hour (0-23) in Dubai. */
export function dubaiHour() {
  return new Date(Date.now() + 4 * 3600_000).getUTCHours();
}

/** YYYY-MM-DD shifted by n days. */
export function addDays(d: string, n: number) {
  return new Date(new Date(d + "T00:00:00Z").getTime() + n * 86400_000).toISOString().slice(0, 10);
}

export function hourLabel(h: number) {
  const ampm = h < 12 ? "AM" : "PM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:00 ${ampm}`;
}

/** Level dropdown: B1, GF, L01…Lnn, RF. */
export function levelOptions(count = 30) {
  const n = Math.max(1, Math.min(200, count));
  return ["B1", "GF", ...Array.from({ length: n }, (_, i) => `L${String(i + 1).padStart(2, "0")}`), "RF"];
}

/** Elevation dropdown: E1…En. */
export function elevationOptions(count = 4) {
  const n = Math.max(1, Math.min(26, count));
  return Array.from({ length: n }, (_, i) => `E${i + 1}`);
}

/** "L05, E3" from optional parts. */
export function placeLabel(level?: string | null, elevation?: string | null) {
  return [level, elevation].filter(Boolean).join(", ");
}
