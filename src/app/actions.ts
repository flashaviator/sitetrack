"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function toggleLanguage() {
  const c = await cookies();
  const next = c.get("lang")?.value === "ar" ? "en" : "ar";
  c.set("lang", next, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/", "layout");
}

export async function toggleTheme() {
  const c = await cookies();
  const next = c.get("theme")?.value === "dark" ? "ambient" : "dark";
  c.set("theme", next, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/", "layout");
}
