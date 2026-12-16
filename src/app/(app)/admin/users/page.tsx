import { requireProfile } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { createAdminClient } from "@/lib/supabase/admin";
import { ROLES, displayName, type Profile } from "@/lib/constants";
import { PageHeader } from "@/components/PageHeader";
import { InviteForm } from "./InviteForm";
import { updateUser, resendInvite } from "./actions";

export default async function UsersPage() {
  const { supabase, profile: me } = await requireProfile(["admin"]);
  const t = await getDict();
  const [{ data: users }, { data: sites }, { data: memberships }] = await Promise.all([
    supabase.from("profiles").select("*").order("role").order("full_name"),
    supabase.from("sites").select("id, code, name").eq("status", "active").order("code"),
    supabase.from("site_members").select("user_id, sites(code)"),
  ]);

  // Who has not accepted their invitation yet
  const pending = new Set<string>();
  try {
    const { data } = await createAdminClient().auth.admin.listUsers({ perPage: 1000 });
    data.users.forEach((u) => !u.last_sign_in_at && pending.add(u.id));
  } catch {}

  const siteCodes = new Map<string, string[]>();
  (memberships ?? []).forEach((m) => {
    const code = (m.sites as unknown as { code: string } | null)?.code;
    if (code) siteCodes.set(m.user_id, [...(siteCodes.get(m.user_id) ?? []), code]);
  });
  const roleLabels = Object.fromEntries(ROLES.map((r) => [r, t[`role_${r}`]]));

  return (
    <>
      <PageHeader eyebrow="Administration" title="Users and roles" />
      <InviteForm sites={sites ?? []} roleLabels={roleLabels} />

      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr><th>Name</th><th>Sites</th><th>Role</th><th>Active</th><th /></tr></thead>
          <tbody>
            {((users ?? []) as Profile[]).map((u) => (
              <tr key={u.id} className={u.active ? "" : "text-stone-500"}>
                <td>
                  <div className="font-medium">{displayName(u)}{u.id === me.id && <span className="ms-2 text-xs text-stone-500">(you)</span>}</div>
                  <div className="text-xs text-stone-500">{u.email}</div>
                  {pending.has(u.id) && (
                    <form action={resendInvite} className="mt-1">
                      <input type="hidden" name="email" value={u.email} />
                      <span className="badge me-2 bg-bronze-50 text-bronze">Invite pending</span>
                      <button className="text-xs text-accent hover:underline">Resend</button>
                    </form>
                  )}
                </td>
                <td className="text-xs text-stone-700">{siteCodes.get(u.id)?.join(", ") || "–"}</td>
                <td colSpan={3}>
                  <form action={updateUser} className="flex flex-wrap items-center gap-4">
                    <input type="hidden" name="id" value={u.id} />
                    <select name="role" defaultValue={u.role} className="input w-auto py-1.5" disabled={u.id === me.id}>
                      {ROLES.map((r) => <option key={r} value={r}>{roleLabels[r]}</option>)}
                    </select>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" name="active" defaultChecked={u.active} disabled={u.id === me.id} className="size-4 accent-accent" /> Active
                    </label>
                    {u.id !== me.id && <button className="btn-secondary py-1.5">Save</button>}
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-sm text-stone-500">
        Administrators manage users and everything else. Project managers manage sites, the material catalogue and review reports.
        Site engineers and foremen submit daily reports for the sites they are assigned to.
      </p>
    </>
  );
}
