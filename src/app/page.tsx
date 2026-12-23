import Link from "next/link";
import {
  ArrowRight, BellRing, Bot, Building2, CheckCircle2, Clock3, Code2, Gauge, Languages, Lock, MessageCircle, Mic, PhoneCall, RefreshCcw, Server, Sparkles, Sun, Users,
} from "lucide-react";
import { PLANS, billingEnabled } from "@/lib/billing";
import { currentUser } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { LanguageSwitcher } from "@/i18n/client";
import type { Key } from "@/i18n";

const FLOW: { t: string; title: Key; desc: Key; icon: typeof Bot }[] = [
  { t: "0s", title: "land.flow1t", desc: "land.flow1d", icon: Users },
  { t: "10s", title: "land.flow2t", desc: "land.flow2d", icon: MessageCircle },
  { t: "60s", title: "land.flow3t", desc: "land.flow3d", icon: Bot },
  { t: "🔥", title: "land.flow4t", desc: "land.flow4d", icon: PhoneCall },
  { t: "↻", title: "land.flow5t", desc: "land.flow5d", icon: RefreshCcw },
];

const FEATURES: { title: Key; desc: Key; icon: typeof Bot }[] = [
  { title: "land.f1t", desc: "land.f1d", icon: Bot },
  { title: "land.f2t", desc: "land.f2d", icon: MessageCircle },
  { title: "land.f3t", desc: "land.f3d", icon: Gauge },
  { title: "land.f4t", desc: "land.f4d", icon: BellRing },
  { title: "land.f5t", desc: "land.f5d", icon: RefreshCcw },
  { title: "land.f6t", desc: "land.f6d", icon: Sun },
  { title: "land.f7t", desc: "land.f7d", icon: Mic },
  { title: "land.f8t", desc: "land.f8d", icon: Building2 },
];

function Preview() {
  const rows = [
    ["Rahul Verma", "Whitefield · 3BHK", 92, "bg-gradient-to-r from-orange-500 to-rose-500"],
    ["Ananya Iyer", "HSR Layout · 2BHK", 78, "bg-gradient-to-r from-orange-500 to-rose-500"],
    ["Mohammed Faisal", "Sarjapur · Villa", 64, "bg-amber-500"],
    ["Sneha Kapoor", "Bellandur · Rent", 51, "bg-amber-500"],
  ] as const;
  return (
    <div className="relative rounded-2xl bg-gradient-to-br from-orange-100 to-white p-2 ring-1 ring-orange-200/70 shadow-[0_40px_80px_-24px_rgb(194_65_12/0.35)]">
      <div className="overflow-hidden rounded-xl bg-white text-stone-900 ring-1 ring-stone-200">
        <div className="flex items-center gap-1.5 border-b border-stone-200 px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-orange-400" /><span className="h-2.5 w-2.5 rounded-full bg-amber-300" /><span className="h-2.5 w-2.5 rounded-full bg-stone-300" />
          <span className="ml-3 text-[11px] text-stone-500">PropPulse · Dashboard</span>
        </div>
        <div className="grid grid-cols-3 gap-3 p-4">
          {[["New leads", "128"], ["Hot leads", "23"], ["Visits booked", "41"]].map(([l, v]) => (
            <div key={l} className="rounded-lg border border-stone-200 p-3"><div className="text-[10px] text-stone-500">{l}</div><div className="text-xl font-semibold">{v}</div></div>
          ))}
        </div>
        <div className="px-4 pb-4 sm:pb-10">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-stone-600"><Sparkles className="h-3.5 w-3.5 text-orange-600" />AI briefing · call these first</div>
          <div className="divide-y divide-stone-100 rounded-lg border border-stone-200">
            {rows.map(([n, d, s, c]) => (
              <div key={n} className="flex items-center justify-between px-3 py-2 text-xs">
                <div><div className="font-medium">{n}</div><div className="text-stone-500">{d}</div></div>
                <div className="flex items-center gap-2"><span className="h-1.5 w-12 rounded-full bg-stone-200"><span className={`block h-full rounded-full ${c}`} style={{ width: `${s}%` }} /></span><span className="w-6 text-right font-semibold">{s}</span></div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="absolute -bottom-5 -left-5 hidden items-center gap-3 rounded-xl bg-white px-4 py-3 text-stone-900 shadow-xl ring-1 ring-stone-200 sm:flex">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><PhoneCall className="h-4 w-4" /></span>
        <div className="text-xs"><div className="font-semibold">AI call · 0:58</div><div className="text-stone-500">Site visit booked — Sat 11:00</div></div>
      </div>
    </div>
  );
}

export default async function Home() {
  const user = await currentUser();
  const { t, lang } = await getT();
  const currency = lang === "en" ? "USD" : "INR";
  return (
    <div className="light-only bg-white text-stone-900">
      <header className="sticky top-0 z-30 border-b border-border/80 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-orange-500 to-orange-700 text-white shadow-[0_4px_12px_-4px_rgb(234_88_12/0.6)]">P</span>PropPulse</Link>
          <nav className="flex items-center gap-1 text-sm">
            <a href="#features" className="hidden rounded-lg px-3 py-1.5 text-stone-600 hover:bg-orange-50 hover:text-stone-900 md:inline">{t("land.features")}</a>
            {billingEnabled() && <a href="#pricing" className="hidden rounded-lg px-3 py-1.5 text-stone-600 hover:bg-orange-50 hover:text-stone-900 md:inline">{t("land.pricing")}</a>}
            <Link href="/docs" className="hidden rounded-lg px-3 py-1.5 text-stone-600 hover:bg-orange-50 hover:text-stone-900 md:inline">{t("land.api")}</Link>
            <span className="mx-1 hidden sm:inline"><LanguageSwitcher /></span>
            {user ? (
              <Link href="/app" className="btn-primary">{t("land.openCrm")}</Link>
            ) : (
              <>
                <Link href="/login" className="btn-secondary sm:border-transparent sm:bg-transparent sm:shadow-none">{t("auth.signIn")}</Link>
                {/* phones: the hero right below already leads with this button */}
                <span className="hidden sm:inline"><Link href="/signup" className="btn-primary">{t("auth.startFree")}</Link></span>
              </>
            )}
          </nav>
        </div>
      </header>

      <section className="relative overflow-hidden bg-white">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_30rem_at_85%_-10%,rgb(255_237_213),transparent_70%),radial-gradient(40rem_24rem_at_-10%_110%,rgb(255_247_237),transparent_70%)]" aria-hidden />
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgb(28_25_23/0.035)_1px,transparent_1px),linear-gradient(to_bottom,rgb(28_25_23/0.035)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_at_top,black,transparent_75%)]" aria-hidden />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 md:py-24 lg:grid-cols-2">
          <div className="animate-in">
            <p className="inline-flex items-center gap-2 rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-800 ring-1 ring-orange-200"><Sparkles className="h-3.5 w-3.5 text-orange-600" />{t("land.badge")}</p>
            <h1 className="mt-5 text-4xl leading-[1.08] font-semibold tracking-tight text-balance text-stone-900 sm:text-5xl lg:text-[56px]">{t("land.h1").replace("follow-up", "follow\u2011up")}</h1>
            <p className="mt-5 max-w-xl text-lg text-pretty text-stone-600">{t("land.sub")}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/signup" className="btn-primary px-6 py-3 text-base">{t("land.ctaTrial")}<ArrowRight className="h-4 w-4" /></Link>
              <a href="#embed" className="btn-secondary px-6 py-3 text-base">{t("land.ctaEmbed")}</a>
            </div>
          </div>
          <Preview />
        </div>
        <div className="relative border-t border-orange-100 bg-orange-50/60">
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-3 px-4 py-5 text-sm text-stone-700 sm:grid-cols-2 md:grid-cols-4">
            {([[Clock3, "land.trust1"], [MessageCircle, "land.trust2"], [Languages, "land.trust3"], [Lock, "land.trust4"]] as const).map(([Icon, k]) => (
              <div key={k} className="flex items-center gap-2.5"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-orange-600 ring-1 ring-orange-200"><Icon className="h-4 w-4" /></span>{t(k)}</div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-b border-border bg-background py-16 md:py-20">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-center text-3xl font-semibold tracking-tight">{t("land.flowTitle")}</h2>
          <ol className="mt-12 grid gap-4 md:grid-cols-5">
            {FLOW.map((f, i) => (
              <li key={f.title} className="card relative p-5 transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]">
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-orange-700 text-white shadow-[0_4px_12px_-4px_rgb(234_88_12/0.6)]"><f.icon className="h-5 w-5" strokeWidth={1.8} /></span>
                  <span className="text-xs font-semibold text-muted">{String(i + 1).padStart(2, "0")} · {f.t}</span>
                </div>
                <div className="mt-4 font-semibold">{t(f.title)}</div>
                <p className="mt-1.5 text-sm text-muted">{t(f.desc)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-6xl px-4 py-16 md:py-20">
        <h2 className="mx-auto max-w-2xl text-center text-3xl font-semibold tracking-tight">{t("land.featTitle")}</h2>
        <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <div key={f.title} className="bg-card p-6 transition-colors hover:bg-orange-50/50">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-700 ring-1 ring-orange-100"><f.icon className="h-5 w-5" strokeWidth={1.8} /></span>
              <div className="mt-4 font-semibold">{t(f.title)}</div>
              <p className="mt-1.5 text-sm text-muted">{t(f.desc)}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="embed" className="relative overflow-hidden bg-gradient-to-br from-orange-600 via-orange-700 to-orange-900 py-16 text-white md:py-20">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10 blur-3xl" aria-hidden />
        <div className="relative mx-auto max-w-6xl px-4">
          <h2 className="text-center text-3xl font-semibold tracking-tight">{t("land.embedTitle")}</h2>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {([[Users, "land.o1t", "land.o1d"], [Code2, "land.o2t", "land.o2d"], [Server, "land.o3t", "land.o3d"]] as const).map(([Icon, ti, d], i) => (
              <div key={ti} className="rounded-2xl bg-white/10 p-6 ring-1 ring-white/20 backdrop-blur-sm transition hover:bg-white/15">
                <div className="flex items-center justify-between"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-orange-700"><Icon className="h-5 w-5" strokeWidth={1.8} /></span><span className="text-xs font-semibold text-white/70">0{i + 1}</span></div>
                <h3 className="mt-4 text-lg font-semibold">{t(ti)}</h3>
                <p className="mt-2 text-sm text-white/85">{t(d)}</p>
                {i === 1 && <Link href="/docs" className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-white">{t("land.api")} <ArrowRight className="h-3.5 w-3.5" /></Link>}
              </div>
            ))}
          </div>
        </div>
      </section>

      {billingEnabled() && (
        <section id="pricing" className="mx-auto max-w-6xl px-4 py-20">
          <h2 className="text-center text-3xl font-semibold tracking-tight">{t("land.pricingTitle")}</h2>
          <p className="mt-2 text-center text-sm text-muted">{t("land.pricingSub")}</p>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {PLANS.map((p, i) => (
              <div key={p.id} className={`card flex flex-col p-6 ${i === 1 ? "relative ring-2 ring-accent shadow-[0_24px_48px_-16px_rgb(234_88_12/0.35)]" : ""}`}>
                {i === 1 && <div className="eyebrow mb-2 !text-brand">{t("land.popular")}</div>}
                <h3 className="text-lg font-semibold">{p.name}</h3>
                <p className="mt-3"><span className="text-4xl font-semibold tracking-tight">{currency === "INR" ? `₹${p.priceMonthly.INR.toLocaleString("en-IN")}` : `$${p.priceMonthly.USD}`}</span><span className="text-muted">{t("land.perMonth")}</span></p>
                <p className="mt-1 text-xs text-muted">{p.users >= 1000 ? "∞" : p.users} users · {p.leadsPerMonth.toLocaleString()} leads · {p.aiCallsPerMonth.toLocaleString()} AI calls</p>
                <ul className="mt-5 flex-1 space-y-2 text-sm">{p.features.map((f) => <li key={f} className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />{f}</li>)}</ul>
                <Link href="/signup" className={`mt-6 w-full ${i === 1 ? "btn-primary" : "btn-secondary"}`}>{t("land.ctaTrial")}</Link>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="border-t border-orange-100 bg-orange-50/70">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 py-14 sm:flex-row sm:items-center">
          <h2 className="max-w-xl text-2xl font-semibold tracking-tight">{t("land.finalTitle")}</h2>
          <Link href="/signup" className="btn-primary px-6 py-3 text-base">{t("land.finalCta")}<ArrowRight className="h-4 w-4" /></Link>
        </div>
      </section>
      <footer className="bg-[#1f1611] px-4 py-8 text-center text-xs text-white/70">
        <div className="mb-5 flex justify-center sm:hidden"><LanguageSwitcher variant="dark" /></div>
        © {new Date().getFullYear()} PropPulse · <Link href="/docs" className="hover:text-white">{t("land.api")}</Link> · <Link href="/security" className="hover:text-white">{t("land.security")}</Link>
      </footer>
    </div>
  );
}
