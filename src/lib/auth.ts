import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile, Role } from "@/lib/constants";

export async function getSessionProfile() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, profile: null };
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single<Profile>();
  return { supabase, user, profile };
}

/** Use at the top of pages and server actions. Redirects if not allowed. */
export async function requireProfile(roles?: Role[]) {
  const ctx = await getSessionProfile();
  if (!ctx.user) redirect("/login");
  if (!ctx.profile || !ctx.profile.active) redirect("/login?error=inactive");
  if (roles && !roles.includes(ctx.profile.role)) redirect("/");
  return ctx as typeof ctx & { profile: Profile };
}

export const isManager = (r: Role) => r === "admin" || r === "pm";
