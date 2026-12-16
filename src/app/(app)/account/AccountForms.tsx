"use client";

import { useActionState } from "react";
import { saveProfile, setPassword, type AccountState } from "./actions";
import type { Profile } from "@/lib/constants";

function Msg({ s }: { s: AccountState }) {
  if (s.error) return <p className="text-sm text-alert">{s.error}</p>;
  if (s.message) return <p className="text-sm text-accent">{s.message}</p>;
  return null;
}

export function AccountForms({ profile, welcome }: { profile: Profile; welcome: boolean }) {
  const [ps, profileAction, pp] = useActionState<AccountState, FormData>(saveProfile, {});
  const [pw, passwordAction, pwp] = useActionState<AccountState, FormData>(setPassword, {});
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <form action={passwordAction} className={`card space-y-4 p-6 ${welcome ? "border-accent ring-2 ring-accent/15" : ""}`}>
        <h2 className="text-lg font-semibold">{welcome ? "Set your password to finish" : "Change password"}</h2>
        <div><label className="label">New password</label><input name="password" type="password" autoComplete="new-password" className="input" required minLength={8} /></div>
        <div><label className="label">Repeat password</label><input name="confirm" type="password" autoComplete="new-password" className="input" required /></div>
        <Msg s={pw} />
        <button className="btn-primary" disabled={pwp}>Save password</button>
      </form>

      <form action={profileAction} className="card space-y-4 p-6">
        <h2 className="text-lg font-semibold">Profile</h2>
        <div><label className="label">Full name</label><input name="full_name" defaultValue={profile.full_name} className="input" /></div>
        <div><label className="label">Email</label><input value={profile.email} disabled className="input bg-sand-50 text-stone-500" /></div>
        <div><label className="label">Mobile</label><input name="phone" defaultValue={profile.phone ?? ""} className="input" placeholder="+971 50 000 0000" dir="ltr" /></div>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="email_notifications" defaultChecked={profile.email_notifications} className="mt-0.5 size-4 accent-accent" />
          <span>Email me about daily reports, site assignments and new messages</span>
        </label>
        <Msg s={ps} />
        <button className="btn-primary" disabled={pp}>Save profile</button>
      </form>
    </div>
  );
}
