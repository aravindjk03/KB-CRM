"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Bell, Building2, CalendarCheck2, CheckSquare, ChevronDown, Columns3, ExternalLink, FileText, GraduationCap, Handshake, Inbox, Landmark, LayoutDashboard, LineChart, LogOut, Menu, Phone, Search, Settings, Users, Workflow, X,
} from "lucide-react";
import { api } from "@/components/client";
import { LanguageSwitcher, useT } from "@/i18n/client";

const ICONS = {
  dashboard: LayoutDashboard, leads: Users, pipeline: Columns3, properties: Building2, inbox: Inbox, calls: Phone,
  visits: CalendarCheck2, deals: Landmark, tasks: CheckSquare, insights: LineChart, automations: Workflow, partners: Handshake, settings: Settings,
};
export type NavItem = { href: string; label: string; icon: keyof typeof ICONS };
export type NavEntry = NavItem | { label: string; items: NavItem[] };

const BAR_BUTTON = "relative inline-flex h-10 w-10 items-center justify-center rounded-md text-white/85 transition hover:bg-white/10 hover:text-white focus-visible:outline-gold sm:h-9 sm:w-9";
const MENU = "rounded-lg border border-border bg-card p-1.5 text-foreground shadow-[var(--shadow-lg)]";
const MENU_ITEM = "flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-background";

function useActive() {
  const path = usePathname();
  return (h: string) => (h === "/app" ? path === "/app" : path === h || path.startsWith(h + "/"));
}

/** Closes a menu on Escape (returning focus to its button), on a click outside, and when focus leaves it. */
function useDismiss<T extends HTMLElement>(open: boolean, close: () => void) {
  const root = useRef<T>(null);
  const latest = useRef(close);
  useEffect(() => { latest.current = close; });
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      latest.current();
      root.current?.querySelector<HTMLElement>("[aria-expanded]")?.focus();
    };
    const away = (e: Event) => { if (root.current && !root.current.contains(e.target as Node)) latest.current(); };
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", away);
    document.addEventListener("focusin", away);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("focusin", away);
    };
  }, [open]);
  return root;
}

const TAB = "flex h-11 items-center gap-1.5 border-b-2 px-3 text-[13px] whitespace-nowrap transition-colors";
const tabState = (on: boolean) => (on ? "border-brand font-semibold text-foreground" : "border-transparent text-muted hover:border-border-strong hover:text-foreground");

/** Desktop and landscape tablet: section tabs under the application bar. */
export function TopNav({ entries }: { entries: NavEntry[] }) {
  const { t } = useT();
  const active = useActive();
  return (
    <nav aria-label={t("nav.main")} data-tour="nav" className="hidden border-b border-border bg-card lg:block">
      <ul className="mx-auto flex max-w-[88rem] items-center px-3">
        {entries.map((e) =>
          "items" in e ? (
            <NavGroupMenu key={e.label} label={e.label} items={e.items} />
          ) : (
            <li key={e.href} className={e.icon === "settings" ? "ml-auto" : undefined}>
              <Link href={e.href} data-tour={`nav-${e.icon}`} aria-current={active(e.href) ? "page" : undefined} className={`${TAB} ${tabState(active(e.href))}`}>{e.label}</Link>
            </li>
          ),
        )}
      </ul>
    </nav>
  );
}

function NavGroupMenu({ label, items }: { label: string; items: NavItem[] }) {
  const active = useActive();
  const [open, setOpen] = useState(false);
  const root = useDismiss<HTMLLIElement>(open, () => setOpen(false));
  const current = items.find((i) => active(i.href));
  return (
    <li className="relative" ref={root}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} data-tour={`nav-group-${items[0].icon}`} className={`${TAB} ${tabState(!!current || open)}`}>
        {label}
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && (
        <ul className={`${MENU} absolute top-full left-0 z-50 mt-1 w-60`}>
          {items.map((i) => {
            const Icon = ICONS[i.icon];
            const on = i === current;
            return (
              <li key={i.href}>
                <Link href={i.href} onClick={() => setOpen(false)} aria-current={on ? "page" : undefined} className={`${MENU_ITEM} ${on ? "bg-background font-semibold" : ""}`}>
                  <Icon className={`h-4 w-4 shrink-0 ${on ? "text-brand" : "text-muted"}`} aria-hidden />{i.label}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

/** Below the desktop width: one button that opens the full menu downwards from the bar. */
export function MobileNav({ entries }: { entries: NavEntry[] }) {
  const { t } = useT();
  const active = useActive();
  const [open, setOpen] = useState(false);
  const root = useDismiss<HTMLDivElement>(open, () => setOpen(false));
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open]);
  const link = (i: NavItem) => {
    const Icon = ICONS[i.icon];
    const on = active(i.href);
    return (
      <Link key={i.href} href={i.href} onClick={() => setOpen(false)} aria-current={on ? "page" : undefined} className={`flex min-h-11 items-center gap-3 rounded-md px-3 text-sm ${on ? "bg-background font-semibold" : "hover:bg-background"}`}>
        <Icon className={`h-[18px] w-[18px] shrink-0 ${on ? "text-brand" : "text-muted"}`} aria-hidden />{i.label}
      </Link>
    );
  };
  return (
    <div className="lg:hidden" ref={root}>
      <button className={BAR_BUTTON} onClick={() => setOpen(!open)} aria-label={t("nav.menu")} aria-expanded={open} data-tour="nav-mobile">
        {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </button>
      {open && (
        <div className="fixed inset-x-0 top-14 bottom-0 z-50 bg-navy/50" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <nav aria-label={t("nav.main")} className="max-h-full overflow-y-auto border-b border-border bg-card p-3 pb-6 text-foreground shadow-[var(--shadow-lg)]">
            <div className="grid gap-0.5 sm:grid-cols-2">{entries.filter((e): e is NavItem => !("items" in e)).map(link)}</div>
            {entries.map((e) => "items" in e && (
              <div key={e.label} className="mt-3 border-t border-border pt-3">
                <div className="eyebrow px-3 pb-1">{e.label}</div>
                <div className="grid gap-0.5 sm:grid-cols-2">{e.items.map(link)}</div>
              </div>
            ))}
            <div className="mt-3 border-t border-border px-3 pt-4 sm:hidden"><LanguageSwitcher /></div>
          </nav>
        </div>
      )}
    </div>
  );
}

/** Phone: thumb-reach bar for the five places agents use most. */
export function BottomNav({ items }: { items: NavItem[] }) {
  const { t } = useT();
  const active = useActive();
  return (
    <nav aria-label={t("nav.quick")} data-tour="nav-bottom" className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
      <div className="mx-auto grid max-w-md grid-cols-5">
        {items.map((i) => {
          const Icon = ICONS[i.icon];
          const on = active(i.href);
          return (
            <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined} className={`flex min-h-14 flex-col items-center justify-center gap-1 border-t-2 text-[10.5px] font-medium ${on ? "border-brand text-brand" : "border-transparent text-muted"}`}>
              <Icon className="h-5 w-5" strokeWidth={on ? 2.2 : 1.8} aria-hidden />
              <span className="max-w-full px-0.5 text-center leading-tight">{i.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/** Jump to a lead by name, phone or email from any page. */
export function QuickSearch() {
  const { t } = useT();
  const router = useRouter();
  return (
    <form
      role="search"
      className="relative hidden md:block"
      onSubmit={(e) => {
        e.preventDefault();
        const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
        if (q) router.push(`/app/leads?q=${encodeURIComponent(q)}`);
      }}
    >
      <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-white/60" aria-hidden />
      <input name="q" type="search" aria-label={t("nav.search")} placeholder={t("nav.search")} className="h-9 w-56 rounded-md border border-white/15 bg-white/8 pr-3 pl-9 text-sm text-white outline-none placeholder:text-white/60 focus:border-gold xl:w-72" />
    </form>
  );
}

export function UserMenu({ name, email, role, publicHref }: { name: string; email: string; role: string; publicHref?: string }) {
  const { t } = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const root = useDismiss<HTMLDivElement>(open, () => setOpen(false));
  const initials = name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div className="relative" ref={root}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label={t("nav.account")} data-tour="account" className="flex h-10 w-10 items-center justify-center rounded-md border border-white/20 text-xs font-semibold text-white transition hover:border-white/50 focus-visible:outline-gold sm:h-9 sm:w-9">{initials}</button>
      {open && (
        <div className={`${MENU} absolute top-11 right-0 z-50 w-64`}>
          <div className="border-b border-border px-3 pt-1.5 pb-3">
            <div className="truncate text-sm font-semibold">{name}</div>
            <div className="truncate text-xs text-muted">{email}</div>
            <div className="mt-1 text-xs text-muted capitalize">{role.toLowerCase()}</div>
          </div>
          <div className="pt-1.5">
            {publicHref && <Link href={publicHref} target="_blank" onClick={() => setOpen(false)} className={MENU_ITEM}><ExternalLink className="h-4 w-4 text-muted" aria-hidden />{t("nav.publicListings")}</Link>}
            <Link href="/app/getting-started" onClick={() => setOpen(false)} className={MENU_ITEM}><GraduationCap className="h-4 w-4 text-muted" aria-hidden />{t("guide.menu")}</Link>
            <Link href="/legal" onClick={() => setOpen(false)} className={MENU_ITEM}><FileText className="h-4 w-4 text-muted" aria-hidden />{t("legal.title")}</Link>
            <button
              className={MENU_ITEM}
              onClick={async () => {
                await api("/api/auth/logout");
                router.push("/login");
              }}
            >
              <LogOut className="h-4 w-4 text-muted" aria-hidden />{t("nav.signOut")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

type Notif = { id: string; title: string; body: string | null; link: string | null; read: boolean; createdAt: string };

export function Notifications({ initialUnread }: { initialUnread: number }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notif[]>([]);
  const [unread, setUnread] = useState(initialUnread);
  useEffect(() => {
    const load = () =>
      api<{ items: Notif[]; unread: number }>("/api/notifications", "GET")
        .then((r) => {
          setItems(r.items);
          setUnread(r.unread);
        })
        .catch(() => {});
    load();
    const timer = setInterval(load, 30_000);
    return () => clearInterval(timer);
  }, []);
  const root = useDismiss<HTMLDivElement>(open, () => setOpen(false));
  return (
    <div className="relative" ref={root}>
      <button
        className={BAR_BUTTON}
        aria-label={unread ? `${t("nav.notifications")} (${unread})` : t("nav.notifications")}
        aria-expanded={open}
        data-tour="alerts"
        onClick={async () => {
          setOpen(!open);
          if (!open && unread) {
            await api("/api/notifications", "PATCH").catch(() => {});
            setUnread(0);
          }
        }}
      >
        <Bell className="h-[18px] w-[18px]" />
        {unread > 0 && <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-gold px-1 text-center text-[10px] leading-4 font-semibold text-navy">{unread > 99 ? "99+" : unread}</span>}
      </button>
      {open && (
        <div className="fixed inset-x-4 top-15 z-50 max-h-[70vh] overflow-y-auto rounded-lg border border-border bg-card p-1.5 text-foreground shadow-[var(--shadow-lg)] sm:absolute sm:inset-x-auto sm:top-11 sm:right-0 sm:w-96">
          <div className="eyebrow px-3 pb-1 pt-2">{t("nav.notifications")}</div>
          {items.length === 0 && <p className="p-4 text-center text-sm text-muted">{t("nav.noNotifications")}</p>}
          {items.map((n) => (
            <Link key={n.id} href={n.link || "#"} onClick={() => setOpen(false)} className={`block rounded-md p-3 transition-colors hover:bg-background ${n.read ? "" : "bg-brand-soft"}`}>
              <div className="text-sm font-medium">{n.title}</div>
              {n.body && <div className="mt-0.5 whitespace-pre-line text-xs text-muted">{n.body}</div>}
              <div className="mt-1 text-[10px] text-muted">{new Date(n.createdAt).toLocaleString()}</div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
