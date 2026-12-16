"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, esc } from "@/lib/email";
import { displayName } from "@/lib/constants";

export async function createGroup(formData: FormData) {
  const { supabase, profile } = await requireProfile();
  const name = String(formData.get("name") ?? "").trim();
  const siteId = String(formData.get("site_id") ?? "") || null;
  const memberIds = formData.getAll("members").map(String).filter((id) => id !== profile.id);
  if (!name) return;

  const { data: conv, error } = await supabase
    .from("conversations")
    .insert({ name, is_group: true, site_id: siteId, created_by: profile.id })
    .select("id")
    .single();
  if (error || !conv) return;
  await supabase.from("conversation_members").insert([
    { conversation_id: conv.id, user_id: profile.id, is_owner: true },
    ...memberIds.map((id) => ({ conversation_id: conv.id, user_id: id })),
  ]);
  await notifyAdded(conv.id, name, memberIds, displayName(profile));
  redirect(`/chat/${conv.id}`);
}

export async function startDirect(formData: FormData) {
  const { supabase, profile } = await requireProfile();
  const otherId = String(formData.get("user_id") ?? "");
  if (!otherId || otherId === profile.id) return;

  // Reuse an existing one-to-one conversation if there is one.
  const { data: mine } = await supabase
    .from("conversation_members")
    .select("conversation_id, conversations!inner(is_group)")
    .eq("user_id", profile.id)
    .eq("conversations.is_group", false);
  const ids = (mine ?? []).map((m) => m.conversation_id);
  if (ids.length) {
    const { data: shared } = await supabase.from("conversation_members").select("conversation_id").eq("user_id", otherId).in("conversation_id", ids).limit(1);
    if (shared?.length) redirect(`/chat/${shared[0].conversation_id}`);
  }

  const { data: conv } = await supabase.from("conversations").insert({ is_group: false, created_by: profile.id }).select("id").single();
  if (!conv) return;
  await supabase.from("conversation_members").insert([
    { conversation_id: conv.id, user_id: profile.id, is_owner: true },
    { conversation_id: conv.id, user_id: otherId, is_owner: true },
  ]);
  redirect(`/chat/${conv.id}`);
}

export async function sendMessage(conversationId: string, body: string) {
  const { supabase, profile } = await requireProfile();
  const text = body.trim().slice(0, 4000);
  if (!text) return { error: "Empty message" };

  const { data: before } = await supabase.from("conversations").select("name, is_group, last_message_at").eq("id", conversationId).single();
  const { error } = await supabase.from("messages").insert({ conversation_id: conversationId, sender_id: profile.id, body: text });
  if (error) return { error: error.message };
  await supabase.from("conversation_members").update({ last_read_at: new Date().toISOString() }).eq("conversation_id", conversationId).eq("user_id", profile.id);

  // Email members who were caught up before this message. Later messages wait
  // until they read the conversation, so a busy chat does not flood inboxes.
  if (before) {
    try {
      const admin = createAdminClient();
      const { data: members } = await admin
        .from("conversation_members")
        .select("last_read_at, profiles(id, email, active, email_notifications)")
        .eq("conversation_id", conversationId)
        .neq("user_id", profile.id);
      const to = (members ?? [])
        .filter((m) => new Date(m.last_read_at) >= new Date(before.last_message_at))
        .map((m) => m.profiles as unknown as { email: string; active: boolean; email_notifications: boolean })
        .filter((p) => p && p.active && p.email_notifications)
        .map((p) => p.email);
      const from = displayName(profile);
      const where = before.is_group ? `in ${before.name}` : "to you";
      await sendEmail(
        to,
        before.is_group ? `${from} in ${before.name}` : `New message from ${from}`,
        `New message ${where}`,
        `<p style="font-size:14px;margin:0 0 8px;color:#4a4336"><strong>${esc(from)}</strong> wrote:</p>
         <blockquote style="margin:0;padding:12px 16px;border-inline-start:3px solid #9a6b3a;background:#faf8f4;font-size:15px;white-space:pre-wrap">${esc(text.slice(0, 600))}</blockquote>`,
        { label: "Reply", path: `/chat/${conversationId}` },
      );
    } catch (e) {
      console.error("[email] message notification failed", e);
    }
  }
  return {};
}

export async function markRead(conversationId: string) {
  const { supabase, profile } = await requireProfile();
  await supabase.from("conversation_members").update({ last_read_at: new Date().toISOString() }).eq("conversation_id", conversationId).eq("user_id", profile.id);
}

export async function addMembers(formData: FormData) {
  const { supabase, profile } = await requireProfile();
  const id = String(formData.get("conversation_id"));
  const memberIds = formData.getAll("members").map(String);
  if (!memberIds.length) return;
  const { error } = await supabase.from("conversation_members").insert(memberIds.map((u) => ({ conversation_id: id, user_id: u })));
  if (!error) {
    const { data: c } = await supabase.from("conversations").select("name").eq("id", id).single();
    await notifyAdded(id, c?.name ?? "a group", memberIds, displayName(profile));
  }
  revalidatePath(`/chat/${id}`);
}

export async function removeMember(formData: FormData) {
  const { supabase, profile } = await requireProfile();
  const id = String(formData.get("conversation_id"));
  const userId = String(formData.get("user_id"));
  await supabase.from("conversation_members").delete().eq("conversation_id", id).eq("user_id", userId);
  if (userId === profile.id) redirect("/chat");
  revalidatePath(`/chat/${id}`);
}

export async function renameGroup(formData: FormData) {
  const { supabase } = await requireProfile();
  const id = String(formData.get("conversation_id"));
  const name = String(formData.get("name") ?? "").trim();
  if (name) await supabase.from("conversations").update({ name }).eq("id", id);
  revalidatePath(`/chat/${id}`);
}

async function notifyAdded(conversationId: string, name: string, userIds: string[], by: string) {
  if (!userIds.length) return;
  try {
    const admin = createAdminClient();
    const { data } = await admin.from("profiles").select("email, active, email_notifications").in("id", userIds);
    const to = (data ?? []).filter((p) => p.active && p.email_notifications).map((p) => p.email);
    await sendEmail(
      to,
      `You were added to ${name}`,
      `You were added to a group`,
      `<p style="font-size:14px;margin:0">${esc(by)} added you to the group <strong>${esc(name)}</strong>.</p>`,
      { label: "Open group", path: `/chat/${conversationId}` },
    );
  } catch (e) {
    console.error("[email] group notification failed", e);
  }
}
