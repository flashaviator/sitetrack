import type { Role } from "@/lib/constants";

const LABEL: Record<Role, string> = { admin: "Admin", pm: "PM", site_engineer: "Site engineer", foreman: "Foreman" };
const STYLE: Record<Role, string> = {
  admin: "bg-ink text-sand-100",
  pm: "bg-accent text-on-accent",
  site_engineer: "bg-accent-50 text-accent",
  foreman: "bg-sand-200 text-stone-700",
};

export function RoleBadge({ role }: { role: Role }) {
  return <span className={`badge ${STYLE[role]}`}>{LABEL[role]}</span>;
}

export function StatusBadge({ status }: { status: "submitted" | "reviewed" }) {
  return status === "reviewed" ? (
    <span className="badge bg-accent-50 text-accent">Reviewed</span>
  ) : (
    <span className="badge bg-bronze-50 text-bronze">Awaiting review</span>
  );
}
