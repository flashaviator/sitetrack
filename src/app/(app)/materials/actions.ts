"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth";

export async function addMaterial(formData: FormData) {
  const { supabase } = await requireProfile(["admin", "pm"]);
  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  const name = String(formData.get("name") ?? "").trim();
  const category = String(formData.get("category") ?? "").trim();
  const unit = String(formData.get("unit") ?? "").trim();
  if (!code || !name || !category || !unit) return;
  await supabase.from("materials").insert({ code, name, category, unit });
  revalidatePath("/materials");
}

export async function toggleMaterial(formData: FormData) {
  const { supabase } = await requireProfile(["admin", "pm"]);
  await supabase.from("materials").update({ active: formData.get("active") === "true" }).eq("id", String(formData.get("id")));
  revalidatePath("/materials");
}
