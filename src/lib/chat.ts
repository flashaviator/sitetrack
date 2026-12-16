import type { SupabaseClient } from "@supabase/supabase-js";
import { displayName } from "@/lib/constants";

export type ConvSummary = { id: string; title: string; isGroup: boolean; lastAt: string; unread: boolean; siteCode: string | null };

export async function listConversations(supabase: SupabaseClient, userId: string): Promise<ConvSummary[]> {
  const { data } = await supabase
    .from("conversation_members")
    .select("last_read_at, conversations(id, name, is_group, last_message_at, sites(code), conversation_members(profiles(id, full_name, email)))")
    .eq("user_id", userId);
  type C = {
    id: string; name: string | null; is_group: boolean; last_message_at: string; sites: { code: string } | null;
    conversation_members: { profiles: { id: string; full_name: string; email: string } }[];
  };
  return (data ?? [])
    .map((m) => {
      const c = m.conversations as unknown as C;
      if (!c) return null;
      const other = c.conversation_members.map((x) => x.profiles).find((p) => p && p.id !== userId);
      return {
        id: c.id,
        title: c.is_group ? c.name ?? "Group" : displayName(other),
        isGroup: c.is_group,
        lastAt: c.last_message_at,
        unread: new Date(c.last_message_at) > new Date(m.last_read_at),
        siteCode: c.sites?.code ?? null,
      };
    })
    .filter((x): x is ConvSummary => !!x)
    .sort((a, b) => b.lastAt.localeCompare(a.lastAt));
}
