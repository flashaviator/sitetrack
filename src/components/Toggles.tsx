import { toggleLanguage, toggleTheme } from "@/app/actions";
import type { Dict } from "@/lib/i18n";
import type { Theme } from "@/lib/theme";

/** Theme and language switches, kept together at the top so nothing floating can cover them. */
export function Toggles({ t, theme }: { t: Dict; theme: Theme }) {
  const btn = "rounded border border-sand-300 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-sand-200 hover:text-ink";
  return (
    <div className="flex items-center gap-1.5">
      <form action={toggleTheme}>
        <button className={btn} title={theme === "dark" ? t.themeAmbient : t.themeDark} aria-label={theme === "dark" ? t.themeAmbient : t.themeDark}>
          {theme === "dark" ? (
            <svg aria-hidden viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="10" cy="10" r="3.5" /><path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.3 4.3l1.4 1.4M14.3 14.3l1.4 1.4M4.3 15.7l1.4-1.4M14.3 5.7l1.4-1.4" /></svg>
          ) : (
            <svg aria-hidden viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M16 12.5A6.5 6.5 0 0 1 7.5 4a6.5 6.5 0 1 0 8.5 8.5Z" /></svg>
          )}
        </button>
      </form>
      <form action={toggleLanguage}>
        <button className={btn}>{t.language}</button>
      </form>
    </div>
  );
}
