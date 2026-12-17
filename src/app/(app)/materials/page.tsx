import { requireProfile, isManager } from "@/lib/auth";
import { MATERIAL_CATEGORIES, UNITS } from "@/lib/constants";
import { PageHeader } from "@/components/PageHeader";
import { addMaterial, toggleMaterial, addActivity, toggleActivity } from "./actions";

export default async function MaterialsPage() {
  const { supabase, profile } = await requireProfile();
  const canEdit = isManager(profile.role);
  const [{ data: materials }, { data: activities }] = await Promise.all([
    supabase.from("materials").select("*").order("category").order("code"),
    supabase.from("activities").select("*").order("sort").order("name"),
  ]);

  return (
    <>
      <PageHeader eyebrow="Catalogue" title="Materials and activities" />

      <section className="mb-12">
        <h2 className="mb-1 text-lg font-semibold">Work activities</h2>
        <p className="mb-4 text-sm text-stone-500">What crews report as work done, each with its unit (e.g. Fascia Panel Fixed in Nos, Adaptor in Meters).</p>
        {canEdit && (
          <form action={addActivity} className="card mb-4 grid gap-3 p-5 md:grid-cols-[2fr_1fr_auto] md:items-end">
            <div><label className="label">Activity</label><input name="name" className="input" placeholder="Bracket Fixing" required /></div>
            <div>
              <label className="label">Unit</label>
              <input name="unit" className="input" list="activity-units" placeholder="Nos" required />
              <datalist id="activity-units">{["Nos", "Meters", "Panels", "m²", "Sets", "Pcs"].map((u) => <option key={u} value={u} />)}</datalist>
            </div>
            <button className="btn-primary">Add</button>
          </form>
        )}
        <div className="card overflow-x-auto">
          <table className="table">
            <thead><tr><th>Activity</th><th>Unit</th><th>Status</th>{canEdit && <th />}</tr></thead>
            <tbody>
              {(activities ?? []).map((a) => (
                <tr key={a.id} className={a.active ? "" : "text-stone-500"}>
                  <td className="font-medium">{a.name}</td>
                  <td>{a.unit}</td>
                  <td>{a.active ? <span className="badge bg-accent-50 text-accent">In use</span> : <span className="badge bg-sand-200 text-stone-500">Archived</span>}</td>
                  {canEdit && (
                    <td className="text-end">
                      <form action={toggleActivity}>
                        <input type="hidden" name="id" value={a.id} />
                        <input type="hidden" name="active" value={String(!a.active)} />
                        <button className="text-sm text-stone-500 hover:text-ink">{a.active ? "Archive" : "Restore"}</button>
                      </form>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <h2 className="mb-4 text-lg font-semibold">Materials</h2>

      {canEdit && (
        <form action={addMaterial} className="card mb-8 grid gap-3 p-5 md:grid-cols-[1fr_2fr_1.4fr_0.8fr_auto] md:items-end">
          <div><label className="label">Code</label><input name="code" className="input" placeholder="AL-MUL-200" required /></div>
          <div><label className="label">Name</label><input name="name" className="input" placeholder="Curtain wall mullion 200mm" required /></div>
          <div>
            <label className="label">Category</label>
            <input name="category" className="input" list="categories" placeholder="Aluminium profiles" required />
            <datalist id="categories">{MATERIAL_CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist>
          </div>
          <div>
            <label className="label">Unit</label>
            <select name="unit" className="input" required>{UNITS.map((u) => <option key={u}>{u}</option>)}</select>
          </div>
          <button className="btn-primary">Add</button>
        </form>
      )}

      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr><th>Code</th><th>Name</th><th>Category</th><th>Unit</th><th>Status</th>{canEdit && <th />}</tr></thead>
          <tbody>
            {(materials ?? []).map((m) => (
              <tr key={m.id} className={m.active ? "" : "text-stone-500"}>
                <td className="font-mono text-xs">{m.code}</td>
                <td className="font-medium">{m.name}</td>
                <td>{m.category}</td>
                <td>{m.unit}</td>
                <td>{m.active ? <span className="badge bg-accent-50 text-accent">In use</span> : <span className="badge bg-sand-200 text-stone-500">Archived</span>}</td>
                {canEdit && (
                  <td className="text-end">
                    <form action={toggleMaterial}>
                      <input type="hidden" name="id" value={m.id} />
                      <input type="hidden" name="active" value={String(!m.active)} />
                      <button className="text-sm text-stone-500 hover:text-ink">{m.active ? "Archive" : "Restore"}</button>
                    </form>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
