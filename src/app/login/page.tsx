import { getDict } from "@/lib/i18n";
import { toggleLanguage } from "@/app/actions";
import { LoginForm } from "./LoginForm";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const t = await getDict();
  const { error } = await searchParams;

  return (
    <main className="grid min-h-screen md:grid-cols-[1fr_minmax(420px,520px)]">
      <section className="relative hidden flex-col justify-between bg-accent p-12 text-sand-100 md:flex">
        <div className="eyebrow !text-sand-300/80">{t.appName}</div>
        <div className="max-w-md">
          <h1 className="text-4xl font-semibold leading-tight">Every metre of profile, every pane of glass, accounted for daily.</h1>
          <p className="mt-6 text-sand-300/90">
            Daily material reports from the foreman, site engineer and project manager, gathered in one place for
            aluminium window, curtain wall and cladding sites.
          </p>
        </div>
        {/* Simple mullion and transom grid, the shape of a curtain wall elevation */}
        <svg aria-hidden className="absolute inset-y-0 end-0 h-full w-1/3 opacity-[0.08]" preserveAspectRatio="none" viewBox="0 0 100 300">
          {[0, 25, 50, 75, 100].map((x) => <line key={x} x1={x} y1="0" x2={x} y2="300" stroke="currentColor" strokeWidth="1.2" />)}
          {[0, 40, 80, 120, 160, 200, 240, 280].map((y) => <line key={y} x1="0" y1={y} x2="100" y2={y} stroke="currentColor" strokeWidth="0.6" />)}
        </svg>
        <div className="text-sm text-sand-300/70">Facade · Glazing · Aluminium works</div>
      </section>

      <section className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mb-10 flex items-center justify-between">
          <div>
            <div className="text-xl font-semibold text-accent">{t.appName}</div>
            <div className="text-sm text-stone-500">{t.tagline}</div>
          </div>
          <form action={toggleLanguage}>
            <button className="text-sm text-stone-500 hover:text-ink">{t.language}</button>
          </form>
        </div>
        <h2 className="mb-2 text-2xl font-semibold">{t.signIn}</h2>
        <p className="mb-8 text-sm text-stone-500">Accounts are created by your administrator. Check your email for an invitation.</p>
        {error === "inactive" && (
          <p className="mb-6 rounded bg-alert-50 px-3 py-2 text-sm text-alert">Your account is deactivated. Contact your administrator.</p>
        )}
        {error === "link" && (
          <p className="mb-6 rounded bg-alert-50 px-3 py-2 text-sm text-alert">That link has expired or was already used.</p>
        )}
        <LoginForm labels={{ email: t.email, password: t.password, signIn: t.signIn }} />
      </section>
    </main>
  );
}
