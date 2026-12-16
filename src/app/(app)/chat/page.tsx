import { requireProfile } from "@/lib/auth";
import { listConversations } from "@/lib/chat";
import { displayName, type Role } from "@/lib/constants";
import { PageHeader } from "@/components/PageHeader";
import { ConversationList } from "@/components/ConversationList";
import { createGroup, startDirect } from "./actions";

export default async function ChatPage() {
  const { supabase, profile } = await requireProfile();
  const [convs, { data: people }, { data: sites }] = await Promise.all([
    listConversations(supabase, profile.id),
    supabase.from("profiles").select("id, full_name, email, role").eq("active", true).neq("id", profile.id).order("full_name"),
    supabase.from("sites").select("id, code, name").eq("status", "active").order("code"),
  ]);
  const team = (people ?? []) as { id: string; full_name: string; email: string; role: Role }[];

  return (
    <>
      <PageHeader eyebrow="Team" title="Messages" />
      <div className="grid gap-8 lg:grid-cols-[1fr_1.2fr]">
        <section className="card overflow-hidden">
          <h2 className="border-b border-sand-300 px-4 py-3 eyebrow">Conversations</h2>
          <ConversationList items={convs} />
        </section>

        <div className="space-y-8">
          <form action={startDirect} className="card p-5">
            <h2 className="mb-3 text-lg font-semibold">Message a person</h2>
            <div className="flex gap-2">
              <select name="user_id" className="input" defaultValue="" required>
                <option value="" disabled>Choose someone</option>
                {team.map((p) => <option key={p.id} value={p.id}>{displayName(p)} · {p.role.replace("_", " ")}</option>)}
              </select>
              <button className="btn-primary shrink-0">Open chat</button>
            </div>
          </form>

          <form action={createGroup} className="card space-y-4 p-5">
            <h2 className="text-lg font-semibold">Create a group</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label className="label">Group name</label><input name="name" className="input" placeholder="Tower B · glazing crew" required /></div>
              <div>
                <label className="label">Site (optional)</label>
                <select name="site_id" className="input" defaultValue="">
                  <option value="">None</option>
                  {(sites ?? []).map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
                </select>
              </div>
            </div>
            <fieldset>
              <legend className="label">Members</legend>
              <div className="max-h-64 overflow-y-auto rounded border border-sand-300">
                {team.map((p) => (
                  <label key={p.id} className="flex cursor-pointer items-center gap-3 border-b border-sand-200 px-3 py-2 text-sm last:border-0 hover:bg-sand-50">
                    <input type="checkbox" name="members" value={p.id} className="size-4 accent-accent" />
                    <span className="flex-1">{displayName(p)}</span>
                    <span className="text-xs text-stone-500">{p.role.replace("_", " ")}</span>
                  </label>
                ))}
                {!team.length && <p className="p-3 text-sm text-stone-500">No other users yet.</p>}
              </div>
            </fieldset>
            <button className="btn-primary">Create group</button>
          </form>
        </div>
      </div>
    </>
  );
}
