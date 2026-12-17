"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, esc } from "@/lib/email";

export async function createSite(formData: FormData) {
  const { supabase, profile } = await requireProfile(["admin", "pm"]);
  const { data, error } = await supabase
    .from("sites")
    .insert({
      code: String(formData.get("code") ?? "").trim().toUpperCase(),
      name: String(formData.get("name") ?? "").trim(),
      location: String(formData.get("location") ?? "").trim() || null,
      client: String(formData.get("client") ?? "").trim() || null,
      created_by: profile.id,
    })
    .select("id")
    .single();
  if (error || !data) return;
  // The creator is a member of the site they create.
  await supabase.from("site_members").insert({ site_id: data.id, user_id: profile.id });
  revalidatePath("/sites");
  redirect(`/sites/${data.id}`);
}

export async function updateSite(formData: FormData) {
  const { supabase } = await requireProfile(["admin", "pm"]);
  const id = String(formData.get("id"));
  await supabase
    .from("sites")
    .update({
      name: String(formData.get("name") ?? "").trim(),
      location: String(formData.get("location") ?? "").trim() || null,
      client: String(formData.get("client") ?? "").trim() || null,
      status: String(formData.get("status") ?? "active"),
      level_count: Math.min(200, Math.max(1, parseInt(String(formData.get("level_count") ?? "30"), 10) || 30)),
      elevation_count: Math.min(26, Math.max(1, parseInt(String(formData.get("elevation_count") ?? "4"), 10) || 4)),
    })
    .eq("id", id);
  revalidatePath(`/sites/${id}`);
  revalidatePath("/sites");
}

export async function addSiteMember(formData: FormData) {
  const { supabase, profile } = await requireProfile(["admin", "pm"]);
  const siteId = String(formData.get("site_id"));
  const userId = String(formData.get("user_id"));
  if (!userId) return;
  const { error } = await supabase.from("site_members").insert({ site_id: siteId, user_id: userId });
  if (!error) {
    try {
      const admin = createAdminClient();
      const [{ data: site }, { data: user }] = await Promise.all([
        admin.from("sites").select("code, name").eq("id", siteId).single(),
        admin.from("profiles").select("email, email_notifications").eq("id", userId).single(),
      ]);
      if (site && user?.email_notifications) {
        await sendEmail(
          [user.email],
          `You were added to site ${site.code}`,
          "You have been assigned to a site",
          `<p style="font-size:14px;margin:0">${esc(profile.full_name || profile.email)} added you to <strong>${esc(site.code)} · ${esc(site.name)}</strong>. You can now submit daily material reports for this site.</p>`,
          { label: "Submit a daily report", path: `/reports/new?site=${siteId}` },
        );
      }
    } catch (e) {
      console.error("[email] site member notification failed", e);
    }
  }
  revalidatePath(`/sites/${siteId}`);
}

export async function removeSiteMember(formData: FormData) {
  const { supabase } = await requireProfile(["admin", "pm"]);
  const siteId = String(formData.get("site_id"));
  await supabase.from("site_members").delete().eq("site_id", siteId).eq("user_id", String(formData.get("user_id")));
  revalidatePath(`/sites/${siteId}`);
}
