"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { EmailOtpType } from "@supabase/supabase-js";

// Lands invitation and password-reset links. Handles all three link styles
// Supabase can send: token_hash (custom templates), ?code= (PKCE) and
// #access_token= (default templates).
export default function ConfirmPage() {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    (async () => {
      const supabase = createClient();
      const url = new URL(window.location.href);
      const q = url.searchParams;
      const h = new URLSearchParams(url.hash.slice(1));
      const nextParam = q.get("next") ?? "/account";
      const next = nextParam.startsWith("/") ? nextParam : "/account";

      let ok = false;
      if (q.get("token_hash") && q.get("type")) {
        ok = !(await supabase.auth.verifyOtp({ type: q.get("type") as EmailOtpType, token_hash: q.get("token_hash")! })).error;
      } else if (q.get("code")) {
        ok = !(await supabase.auth.exchangeCodeForSession(q.get("code")!)).error;
      } else if (h.get("access_token") && h.get("refresh_token")) {
        ok = !(await supabase.auth.setSession({ access_token: h.get("access_token")!, refresh_token: h.get("refresh_token")! })).error;
      }
      if (ok) window.location.replace(`${next}${next.includes("?") ? "&" : "?"}welcome=1`);
      else setFailed(true);
    })();
  }, []);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center">
      <div className="eyebrow">SiteTrack</div>
      {failed ? (
        <>
          <h1 className="page-title">This link has expired or was already used.</h1>
          <a href="/login" className="btn-primary mt-4">Go to sign in</a>
        </>
      ) : (
        <h1 className="text-lg text-stone-700">Signing you in…</h1>
      )}
    </main>
  );
}
