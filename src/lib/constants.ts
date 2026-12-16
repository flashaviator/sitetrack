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
};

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

export function fmtDate(d: string) {
  return new Date(d + (d.length === 10 ? "T00:00:00" : "")).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}
