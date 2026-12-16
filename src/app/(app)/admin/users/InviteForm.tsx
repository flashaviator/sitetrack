"use client";

import { useActionState } from "react";
import { inviteUser, type InviteState } from "./actions";

export function InviteForm({ sites, roleLabels }: { sites: { id: string; code: string; name: string }[]; roleLabels: Record<string, string> }) {
  const [state, action, pending] = useActionState<InviteState, FormData>(inviteUser, {});
  return (
    <form action={action} className="card mb-8 p-5">
      <h2 className="mb-4 text-lg font-semibold">Invite a person</h2>
      <div className="grid gap-3 md:grid-cols-[1.3fr_1.3fr_1fr_1.3fr_auto] md:items-end">
        <div><label className="label">Full name</label><input name="full_name" className="input" placeholder="Ahmed Al Mansoori" required /></div>
        <div><label className="label">Email</label><input name="email" type="email" className="input" required /></div>
        <div>
          <label className="label">Role</label>
          <select name="role" className="input" defaultValue="foreman">
            {Object.entries(roleLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Assign to site</label>
          <select name="site_id" className="input" defaultValue="">
            <option value="">Later</option>
            {sites.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
          </select>
        </div>
        <button className="btn-primary" disabled={pending}>{pending ? "Sending…" : "Send invite"}</button>
      </div>
      {state.error && <p className="mt-3 text-sm text-alert">{state.error}</p>}
      {state.message && <p className="mt-3 text-sm text-accent">{state.message}</p>}
    </form>
  );
}
