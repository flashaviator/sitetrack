"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string; badge?: number };

export function Nav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible">
      {items.map((it) => {
        const active = it.href === "/" ? path === "/" : path.startsWith(it.href);
        return (
          <Link
            key={it.href}
            href={it.href}
            className={`flex shrink-0 items-center justify-between rounded px-3 py-2 text-sm transition-colors ${
              active ? "bg-accent text-white" : "text-stone-700 hover:bg-sand-200"
            }`}
          >
            <span>{it.label}</span>
            {!!it.badge && (
              <span className={`ms-3 rounded-sm px-1.5 text-xs font-semibold ${active ? "bg-white/20" : "bg-bronze text-white"}`}>
                {it.badge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
