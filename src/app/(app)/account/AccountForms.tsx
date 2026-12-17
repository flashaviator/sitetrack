"use client";

import { useActionState } from "react";
import { useState } from "react";
import { saveProfile, saveNotifications, setPassword, type AccountState } from "./actions";
import { hourLabel, type Profile } from "@/lib/constants";

function Msg({ s }: { s: AccountState }) {
  if (s.error) return <p className="text-sm text-alert">{s.error}</p>;
  if (s.message) return <p className="text-sm text-accent">{s.message}</p>;
  return null;
}

export function AccountForms({ profile, welcome }: { profile: Profile; welcome: boolean }) {
  const [ps, profileAction, pp] = useActionState<AccountState, FormData>(saveProfile, {});
  const [pw, passwordAction, pwp] = useActionState<AccountState, FormData>(setPassword, {});
  const [ns, notifyAction, np] = useActionState<AccountState, FormData>(saveNotifications, {});
  const [mode, setMode] = useState(profile.report_email ?? "instant");
  const showReportEmail = profile.role !== "foreman";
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
        <Msg s={ps} />
        <button className="btn-primary" disabled={pp}>Save profile</button>
      </form>

      <form action={notifyAction} className="card space-y-5 p-6 lg:col-span-2">
        <div>
          <h2 className="text-lg font-semibold">Email notifications</h2>
          <p className="text-sm text-stone-500">All times are Dubai time.</p>
        </div>
        {showReportEmail && (
          <fieldset className="space-y-3">
            <legend className="label">Daily reports from my sites</legend>
            {[
              { v: "instant", title: "Each report as it comes in", note: "One email per foreman or engineer report." },
              { v: "digest", title: "One combined site report a day", note: "All of the day's reports merged per site, with total manpower and the PDF attached." },
              { v: "off", title: "Off", note: "Check reports in the app instead." },
            ].map((o) => (
              <label key={o.v} className={`flex cursor-pointer items-start gap-3 rounded border p-3 text-sm ${mode === o.v ? "border-accent bg-accent-50" : "border-sand-300"}`}>
                <input type="radio" name="report_email" value={o.v} checked={mode === o.v} onChange={() => setMode(o.v as typeof mode)} className="mt-0.5 size-4 accent-accent" />
                <span>
                  <span className="block font-medium">{o.title}</span>
                  <span className="text-stone-500">{o.note}</span>
                </span>
              </label>
            ))}
            {mode === "digest" && (
              <div className="max-w-xs ps-7">
                <label className="label" htmlFor="digest_hour">Send it at</label>
                <select id="digest_hour" name="digest_hour" defaultValue={profile.digest_hour ?? 19} className="input">
                  {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
                </select>
                <p className="mt-1.5 text-xs text-stone-500">Covers reports for that day submitted before this time.</p>
              </div>
            )}
          </fieldset>
        )}
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="email_notifications" defaultChecked={profile.email_notifications} className="mt-0.5 size-4 accent-accent" />
          <span>Email me when I am added to a site or group, and about new messages</span>
        </label>
        <Msg s={ns} />
        <button className="btn-primary" disabled={np}>Save notifications</button>
      </form>
    </div>
  );
}
