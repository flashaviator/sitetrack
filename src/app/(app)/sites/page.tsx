import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { PageHeader, Empty } from "@/components/PageHeader";
import { createSite } from "./actions";

const STATUS: Record<string, string> = { active: "Active", on_hold: "On hold", closed: "Closed" };

export default async function SitesPage() {
  const { supabase } = await requireProfile(["admin", "pm"]);
  const { data: sites } = await supabase.from("sites").select("*, site_members(count)").order("status").order("code");

  return (
    <>
      <PageHeader eyebrow="Projects" title="Sites" />
      <form action={createSite} className="card mb-8 grid gap-3 p-5 md:grid-cols-[0.8fr_1.6fr_1.2fr_1.2fr_auto] md:items-end">
        <div><label className="label">Code</label><input name="code" className="input" placeholder="DXB-014" required /></div>
        <div><label className="label">Project name</label><input name="name" className="input" placeholder="Marina Residences Tower B" required /></div>
        <div><label className="label">Location</label><input name="location" className="input" placeholder="Dubai Marina" /></div>
        <div><label className="label">Client / main contractor</label><input name="client" className="input" /></div>
        <button className="btn-primary">Create site</button>
      </form>

      {!sites?.length ? (
        <Empty>No sites yet.</Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {sites.map((s) => (
            <Link key={s.id} href={`/sites/${s.id}`} className="card block p-5 transition-colors hover:border-accent">
              <div className="flex items-start justify-between gap-3">
                <div className="font-mono text-xs text-stone-500">{s.code}</div>
                <span className={`badge ${s.status === "active" ? "bg-accent-50 text-accent" : "bg-sand-200 text-stone-500"}`}>{STATUS[s.status]}</span>
              </div>
              <div className="mt-2 text-lg font-semibold">{s.name}</div>
              <div className="mt-1 text-sm text-stone-500">{[s.location, s.client].filter(Boolean).join(" · ") || "No location set"}</div>
              <div className="mt-4 text-sm text-stone-700">{(s.site_members as unknown as { count: number }[])[0]?.count ?? 0} team members</div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
