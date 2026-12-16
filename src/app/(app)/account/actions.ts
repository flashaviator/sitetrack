"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth";

export type AccountState = { error?: string; message?: string };

export async function saveProfile(_: AccountState, formData: FormData): Promise<AccountState> {
  const { supabase, profile } = await requireProfile();
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: String(formData.get("full_name") ?? "").trim(),
      phone: String(formData.get("phone") ?? "").trim() || null,
      email_notifications: formData.get("email_notifications") === "on",
    })
    .eq("id", profile.id);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { message: "Saved." };
}

export async function setPassword(_: AccountState, formData: FormData): Promise<AccountState> {
  const { supabase } = await requireProfile();
  const password = String(formData.get("password") ?? "");
  if (password.length < 8) return { error: "Use at least 8 characters." };
  if (password !== formData.get("confirm")) return { error: "The two passwords do not match." };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  return { message: "Password updated." };
}
