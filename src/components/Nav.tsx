"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string; badge?: number };

export function Nav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  // Only the most specific match is highlighted, so /reports/new lights "Daily report" and not "Reports" too.
  const matches = items.filter((it) => (it.href === "/" ? path === "/" : path === it.href || path.startsWith(it.href + "/")));
  const current = matches.sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible">
      {items.map((it) => {
        const active = it.href === current;
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={active ? "page" : undefined}
            className={`flex shrink-0 items-center justify-between rounded px-3 py-2 text-sm transition-colors ${
              active ? "bg-accent text-on-accent" : "text-stone-700 hover:bg-sand-200"
            }`}
          >
            <span>{it.label}</span>
            {!!it.badge && (
              <span className={`ms-3 rounded-sm px-1.5 text-xs font-semibold ${active ? "bg-on-accent/20" : "bg-bronze text-sand-50"}`}>
                {it.badge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
