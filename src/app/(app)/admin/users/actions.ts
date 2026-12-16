"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { ROLES, type Role } from "@/lib/constants";

export type InviteState = { error?: string; message?: string };

export async function inviteUser(_: InviteState, formData: FormData): Promise<InviteState> {
  await requireProfile(["admin"]);
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const fullName = String(formData.get("full_name") ?? "").trim();
  const role = String(formData.get("role")) as Role;
  const siteId = String(formData.get("site_id") ?? "");
  if (!email || !ROLES.includes(role)) return { error: "Enter an email and choose a role." };

  const admin = createAdminClient();
  // Supabase sends the invitation email; the link lands on /auth/confirm, then the user sets a password.
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName },
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/confirm?next=/account`,
  });
  if (error) return { error: error.message };

  const id = data.user.id;
  await admin.from("profiles").update({ role, full_name: fullName }).eq("id", id);
  if (siteId) await admin.from("site_members").insert({ site_id: siteId, user_id: id });
  revalidatePath("/admin/users");
  return { message: `Invitation sent to ${email}.` };
}

export async function updateUser(formData: FormData) {
  const { profile } = await requireProfile(["admin"]);
  const id = String(formData.get("id"));
  const role = String(formData.get("role")) as Role;
  const active = formData.get("active") === "on";
  if (!ROLES.includes(role)) return;
  // An admin cannot demote or deactivate themselves, so there is always one admin left.
  if (id === profile.id && (role !== "admin" || !active)) return;
  const admin = createAdminClient();
  await admin.from("profiles").update({ role, active }).eq("id", id);
  // Deactivated users are also blocked from signing in.
  await admin.auth.admin.updateUserById(id, { ban_duration: active ? "none" : "876000h" });
  revalidatePath("/admin/users");
}

export async function resendInvite(formData: FormData) {
  await requireProfile(["admin"]);
  const email = String(formData.get("email"));
  const admin = createAdminClient();
  await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/confirm?next=/account`,
  });
  revalidatePath("/admin/users");
}
