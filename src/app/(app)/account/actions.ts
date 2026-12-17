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
    })
    .eq("id", profile.id);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { message: "Saved." };
}

export async function saveNotifications(_: AccountState, formData: FormData): Promise<AccountState> {
  const { supabase, profile } = await requireProfile();
  const mode = String(formData.get("report_email") ?? profile.report_email ?? "instant");
  const hour = parseInt(String(formData.get("digest_hour") ?? profile.digest_hour ?? 19), 10);
  const { error } = await supabase
    .from("profiles")
    .update({
      email_notifications: formData.get("email_notifications") === "on",
      report_email: ["instant", "digest", "off"].includes(mode) ? mode : "instant",
      digest_hour: hour >= 0 && hour <= 23 ? hour : 19,
    })
    .eq("id", profile.id);
  if (error) return { error: error.message };
  revalidatePath("/account");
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
