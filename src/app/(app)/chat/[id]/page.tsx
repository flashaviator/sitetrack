import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { displayName, type Role } from "@/lib/constants";
import { PageHeader } from "@/components/PageHeader";
import { RoleBadge } from "@/components/RoleBadge";
import { ChatRoom, type Msg } from "./ChatRoom";
import { addMembers, removeMember, renameGroup } from "../actions";

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, profile } = await requireProfile();

  const { data: conv } = await supabase.from("conversations").select("id, name, is_group, sites(code, name)").eq("id", id).maybeSingle();
  if (!conv) notFound();

  const [{ data: memberRows }, { data: msgs }, { data: people }] = await Promise.all([
    supabase.from("conversation_members").select("is_owner, profiles(id, full_name, email, role)").eq("conversation_id", id),
    supabase.from("messages").select("id, sender_id, body, created_at").eq("conversation_id", id).order("created_at", { ascending: false }).limit(200),
    supabase.from("profiles").select("id, full_name, email, role").eq("active", true).order("full_name"),
  ]);
  await supabase.from("conversation_members").update({ last_read_at: new Date().toISOString() }).eq("conversation_id", id).eq("user_id", profile.id);

  type P = { id: string; full_name: string; email: string; role: Role };
  const members = (memberRows ?? []).map((m) => ({ ...(m.profiles as unknown as P), owner: m.is_owner })).filter((m) => m.id);
  const amOwner = profile.role === "admin" || members.some((m) => m.id === profile.id && m.owner);
  const names: Record<string, string> = Object.fromEntries(members.map((m) => [m.id, displayName(m)]));
  const memberIds = new Set(members.map((m) => m.id));
  const addable = ((people ?? []) as P[]).filter((p) => !memberIds.has(p.id));
  const other = members.find((m) => m.id !== profile.id);
  const site = conv.sites as unknown as { code: string; name: string } | null;
  const title = conv.is_group ? conv.name ?? "Group" : displayName(other);

  return (
    <>
      <PageHeader eyebrow={conv.is_group ? `Group${site ? ` · ${site.code}` : ""}` : "Direct message"} title={title}>
        <Link href="/chat" className="btn-secondary">All conversations</Link>
      </PageHeader>
      <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
        <ChatRoom conversationId={id} me={profile.id} initial={((msgs ?? []) as Msg[]).reverse()} names={names} />

        <aside className="space-y-6">
          <section className="card p-5">
            <h2 className="eyebrow mb-3">{members.length} member{members.length === 1 ? "" : "s"}</h2>
            <ul className="space-y-3">
              {members.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{displayName(m)}</div>
                    <RoleBadge role={m.role} />
                  </div>
                  {conv.is_group && amOwner && m.id !== profile.id && (
                    <form action={removeMember}>
                      <input type="hidden" name="conversation_id" value={id} />
                      <input type="hidden" name="user_id" value={m.id} />
                      <button className="text-xs text-stone-500 hover:text-alert">Remove</button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          </section>

          {conv.is_group && amOwner && (
            <>
              <form action={addMembers} className="card space-y-3 p-5">
                <h2 className="eyebrow">Add people</h2>
                <input type="hidden" name="conversation_id" value={id} />
                <select name="members" multiple className="input h-32">
                  {addable.map((p) => <option key={p.id} value={p.id}>{displayName(p)}</option>)}
                </select>
                <button className="btn-secondary w-full">Add to group</button>
              </form>
              <form action={renameGroup} className="card space-y-3 p-5">
                <h2 className="eyebrow">Rename group</h2>
                <input type="hidden" name="conversation_id" value={id} />
                <input name="name" defaultValue={conv.name ?? ""} className="input" required />
                <button className="btn-secondary w-full">Save name</button>
              </form>
            </>
          )}
          {conv.is_group && (
            <form action={removeMember}>
              <input type="hidden" name="conversation_id" value={id} />
              <input type="hidden" name="user_id" value={profile.id} />
              <button className="btn-danger w-full">Leave group</button>
            </form>
          )}
        </aside>
      </div>
    </>
  );
}
