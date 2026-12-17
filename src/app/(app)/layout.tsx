import { requireProfile, isManager } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { displayName } from "@/lib/constants";
import { signOut } from "@/app/actions";
import { getTheme } from "@/lib/theme";
import { Toggles } from "@/components/Toggles";
import { Nav, type NavItem } from "@/components/Nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, profile } = await requireProfile();
  const [t, theme] = await Promise.all([getDict(), getTheme()]);

  // Unread conversations for the badge
  const { data: memberships } = await supabase
    .from("conversation_members")
    .select("last_read_at, conversations(last_message_at)")
    .eq("user_id", profile.id);
  const unread = (memberships ?? []).filter((m) => {
    const c = m.conversations as unknown as { last_message_at: string } | null;
    return c && new Date(c.last_message_at) > new Date(m.last_read_at);
  }).length;

  const items: NavItem[] = [
    { href: "/", label: t.dashboard },
    { href: "/reports/new", label: t.dailyReport },
    { href: "/reports/day", label: t.siteReport },
    { href: "/reports", label: t.reports },
    { href: "/organization", label: t.organization },
    { href: "/chat", label: t.chat, badge: unread },
    { href: "/materials", label: t.materials },
    ...(isManager(profile.role) ? [{ href: "/sites", label: t.sites }] : []),
    ...(profile.role === "admin" ? [{ href: "/admin/users", label: t.users }] : []),
  ];

  return (
    <div className="min-h-screen md:grid md:grid-cols-[240px_1fr]">
      <aside className="border-b border-sand-300 bg-sand-50 md:sticky md:top-0 md:flex md:h-screen md:flex-col md:border-b-0 md:border-e">
        <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-5 md:pb-8">
          <div>
            <div className="text-lg font-semibold text-accent">{t.appName}</div>
            <div className="hidden text-xs text-stone-500 md:block">{t.tagline}</div>
          </div>
          <Toggles t={t} theme={theme} />
        </div>
        <div className="px-3 pb-3 md:flex-1">
          <Nav items={items} />
        </div>
        <div className="hidden border-t border-sand-300 p-4 text-sm md:block">
          <a href="/account" className="block font-medium hover:underline">{displayName(profile)}</a>
          <div className="text-xs text-stone-500">{t[`role_${profile.role}`]}</div>
          <div className="mt-3 flex gap-4 text-xs text-stone-500">
            <a href="/account" className="hover:text-ink">{t.account}</a>
            <form action={signOut}><button className="hover:text-ink">{t.signOut}</button></form>
          </div>
        </div>
      </aside>
      <main className="min-w-0 px-5 py-8 md:px-10 md:py-10">
        <div className="mx-auto max-w-6xl">{children}</div>
        <div className="mt-16 flex gap-4 border-t border-sand-300 pt-4 text-xs text-stone-500 md:hidden">
          <a href="/account">{displayName(profile)}</a>
          <form action={signOut}><button>{t.signOut}</button></form>
        </div>
      </main>
    </div>
  );
}
