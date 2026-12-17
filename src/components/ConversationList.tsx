import Link from "next/link";
import type { ConvSummary } from "@/lib/chat";

function when(iso: string) {
  const d = new Date(iso);
  const day = (x: Date) => x.toLocaleDateString("en-GB", { timeZone: "Asia/Dubai" });
  const sameDay = day(d) === day(new Date());
  return sameDay
    ? d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dubai" })
    : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "Asia/Dubai" });
}

export function ConversationList({ items, activeId }: { items: ConvSummary[]; activeId?: string }) {
  if (!items.length) return <p className="p-5 text-sm text-stone-500">No conversations yet.</p>;
  return (
    <ul className="divide-y divide-sand-200">
      {items.map((c) => (
        <li key={c.id}>
          <Link href={`/chat/${c.id}`} className={`flex items-center justify-between gap-3 px-4 py-3 ${c.id === activeId ? "bg-accent-50" : "hover:bg-sand-50"}`}>
            <div className="min-w-0">
              <div className={`truncate text-sm ${c.unread ? "font-semibold" : "font-medium"}`}>{c.title}</div>
              <div className="text-xs text-stone-500">{c.isGroup ? "Group" : "Direct"}{c.siteCode ? ` · ${c.siteCode}` : ""}</div>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <span className="text-xs text-stone-500">{when(c.lastAt)}</span>
              {c.unread && <span className="size-2 rounded-full bg-bronze" aria-label="Unread" />}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
