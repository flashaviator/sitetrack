import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { displayName, type Role } from "@/lib/constants";
import { PageHeader } from "@/components/PageHeader";
import { RoleBadge } from "@/components/RoleBadge";
import { updateSite, addSiteMember, removeSiteMember } from "../actions";

export default async function SitePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireProfile(["admin", "pm"]);
  const [{ data: site }, { data: members }, { data: people }] = await Promise.all([
    supabase.from("sites").select("*").eq("id", id).maybeSingle(),
    supabase.from("site_members").select("profiles!site_members_user_id_fkey(id, full_name, email, role)").eq("site_id", id),
    supabase.from("profiles").select("id, full_name, email, role").eq("active", true).order("full_name"),
  ]);
  if (!site) notFound();
  type P = { id: string; full_name: string; email: string; role: Role };
  const team = (members ?? []).map((m) => m.profiles as unknown as P).filter(Boolean);
  const ids = new Set(team.map((p) => p.id));
  const available = ((people ?? []) as P[]).filter((p) => !ids.has(p.id));

  return (
    <>
      <PageHeader eyebrow={site.code} title={site.name} />
      <div className="grid gap-8 lg:grid-cols-[1fr_1.3fr]">
        <form action={updateSite} className="card space-y-4 p-6">
          <h2 className="text-lg font-semibold">Details</h2>
          <input type="hidden" name="id" value={site.id} />
          <div><label className="label">Project name</label><input name="name" defaultValue={site.name} className="input" required /></div>
          <div><label className="label">Location</label><input name="location" defaultValue={site.location ?? ""} className="input" /></div>
          <div><label className="label">Client / main contractor</label><input name="client" defaultValue={site.client ?? ""} className="input" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Levels (L01 to …)</label><input name="level_count" type="number" min={1} max={200} defaultValue={site.level_count ?? 30} className="input" /></div>
            <div><label className="label">Elevations (E1 to …)</label><input name="elevation_count" type="number" min={1} max={26} defaultValue={site.elevation_count ?? 4} className="input" /></div>
          </div>
          <p className="-mt-2 text-xs text-stone-500">Sets the Level and Elevation dropdowns in daily reports. B1, GF and RF are always included.</p>
          <div>
            <label className="label">Status</label>
            <select name="status" defaultValue={site.status} className="input">
              <option value="active">Active</option><option value="on_hold">On hold</option><option value="closed">Closed</option>
            </select>
          </div>
          <button className="btn-primary">Save</button>
        </form>

        <section className="card p-6">
          <h2 className="mb-1 text-lg font-semibold">Site team</h2>
          <p className="mb-5 text-sm text-stone-500">Team members can submit daily reports for this site. PMs and site engineers on the team receive the report emails. Set who reports to whom under <a className="text-accent underline" href={`/organization?site=${site.id}`}>Organization</a>.</p>
          <form action={addSiteMember} className="mb-5 flex gap-2">
            <input type="hidden" name="site_id" value={site.id} />
            <select name="user_id" className="input" defaultValue="">
              <option value="" disabled>Add a person</option>
              {available.map((p) => <option key={p.id} value={p.id}>{displayName(p)} · {p.role.replace("_", " ")}</option>)}
            </select>
            <button className="btn-secondary shrink-0">Add</button>
          </form>
          <ul className="divide-y divide-sand-200">
            {team.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{displayName(p)}</div>
                  <div className="truncate text-xs text-stone-500">{p.email}</div>
                </div>
                <div className="flex items-center gap-3">
                  <RoleBadge role={p.role} />
                  <form action={removeSiteMember}>
                    <input type="hidden" name="site_id" value={site.id} />
                    <input type="hidden" name="user_id" value={p.id} />
                    <button className="text-sm text-stone-500 hover:text-alert">Remove</button>
                  </form>
                </div>
              </li>
            ))}
            {!team.length && <li className="py-3 text-sm text-stone-500">Nobody assigned yet.</li>}
          </ul>
        </section>
      </div>
    </>
  );
}
