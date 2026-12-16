"use client";

import { useActionState } from "react";
import { signIn, sendReset, type LoginState } from "./actions";

export function LoginForm({ labels }: { labels: { email: string; password: string; signIn: string } }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(signIn, {});
  const [resetState, resetAction, resetPending] = useActionState<LoginState, FormData>(sendReset, {});
  const msg = state.error ?? resetState.error;

  return (
    <form action={action} className="space-y-5">
      <div>
        <label className="label" htmlFor="email">{labels.email}</label>
        <input className="input" id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div>
        <label className="label" htmlFor="password">{labels.password}</label>
        <input className="input" id="password" name="password" type="password" autoComplete="current-password" />
      </div>
      {msg && <p className="rounded bg-alert-50 px-3 py-2 text-sm text-alert">{msg}</p>}
      {resetState.message && <p className="rounded bg-accent-50 px-3 py-2 text-sm text-accent">{resetState.message}</p>}
      <button className="btn-primary w-full" disabled={pending}>{pending ? "…" : labels.signIn}</button>
      <button formAction={resetAction} formNoValidate className="block text-sm text-stone-500 underline-offset-4 hover:underline" disabled={resetPending}>
        Forgot password? Email me a reset link
      </button>
    </form>
  );
}
