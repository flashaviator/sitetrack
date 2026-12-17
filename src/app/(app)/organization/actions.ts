"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth";

/** Admins and PMs set who a person reports to on a site. Loops (A > B > A) are refused. */
export async function setReportsTo(formData: FormData) {
  const { supabase } = await requireProfile(["admin", "pm"]);
  const siteId = String(formData.get("site_id"));
  const userId = String(formData.get("user_id"));
  const bossId = String(formData.get("reports_to") ?? "") || null;
  if (bossId === userId) return;

  if (bossId) {
    const { data: rows } = await supabase.from("site_members").select("user_id, reports_to").eq("site_id", siteId);
    const up = new Map((rows ?? []).map((r) => [r.user_id as string, r.reports_to as string | null]));
    let cur: string | null | undefined = bossId;
    for (let i = 0; cur && i < 50; i++) {
      if (cur === userId) return;
      cur = up.get(cur);
    }
  }
  await supabase.from("site_members").update({ reports_to: bossId }).eq("site_id", siteId).eq("user_id", userId);
  revalidatePath("/organization");
}
