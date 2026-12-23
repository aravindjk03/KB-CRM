"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  Bell, Building2, CalendarCheck2, CheckSquare, Columns3, Handshake, Inbox, LayoutDashboard, LogOut, Menu, Phone, Settings, Sparkles, Users, Workflow, X, Landmark } from "lucide-react";
import { api } from "@/components/client";
import { useT } from "@/i18n/client";

const ICONS = {
  dashboard: LayoutDashboard, leads: Users, pipeline: Columns3, properties: Building2, inbox: Inbox, calls: Phone,
  visits: CalendarCheck2, deals: Landmark, tasks: CheckSquare, insights: Sparkles, automations: Workflow, partners: Handshake, settings: Settings,
};
export type NavItem = { href: string; label: string; icon: keyof typeof ICONS };
export type NavGroup = { label: string; items: NavItem[] };

function useActive() {
  const path = usePathname();
  return (h: string) => (h === "/app" ? path === "/app" : path === h || path.startsWith(h + "/"));
}

function NavList({ groups, onNavigate }: { groups: NavGroup[]; onNavigate?: () => void }) {
  const active = useActive();
  return (
    <nav className="no-scrollbar -mx-1 flex-1 space-y-6 overflow-y-auto px-1" aria-label="Main">
      {groups.map((g) => (
        <div key={g.label}>
          <div className="mb-1.5 px-3 text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">{g.label}</div>
          <div className="space-y-0.5">
            {g.items.map((i) => {
              const Icon = ICONS[i.icon];
              const on = active(i.href);
              return (
                <Link
                  key={i.href}
                  href={i.href}
                  onClick={onNavigate}
                  aria-current={on ? "page" : undefined}
                  className={`group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] transition-colors ${on ? "bg-brand-soft font-semibold text-brand-strong dark:text-brand" : "text-foreground/75 hover:bg-background hover:text-foreground"}`}
                >
                  {on && <span className="absolute inset-y-2 -left-1 w-1 rounded-full bg-accent" aria-hidden />}
                  <Icon className={`h-[18px] w-[18px] shrink-0 transition-colors ${on ? "text-brand" : "text-muted group-hover:text-foreground"}`} strokeWidth={on ? 2.1 : 1.8} />
                  <span className="truncate">{i.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

export function Sidebar({ groups }: { groups: NavGroup[] }) {
  return <NavList groups={groups} />;
}

/** Phone / tablet: slide-in drawer with the full navigation. */
export function MobileNav({ groups, brand, footer }: { groups: NavGroup[]; brand: ReactNode; footer?: ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <>
      <button className="btn-secondary h-10 w-10 px-0" onClick={() => setOpen(true)} aria-label="Menu" aria-expanded={open}><Menu className="h-[18px] w-[18px]" /></button>
      {open && (
        <div className="fixed inset-0 z-50 bg-[#1c1917]/40 backdrop-blur-[2px] [animation:pp-fade_160ms_ease-out]" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            className="flex h-full w-[min(20rem,86vw)] flex-col gap-5 border-r border-border bg-card px-3 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[var(--shadow-lg)] [animation:pp-slide-in_220ms_cubic-bezier(0.2,0,0,1)]"
            onClick={(e) => { if (!(e.target as HTMLElement).closest("a")) e.stopPropagation(); }}
          >
            <div className="flex items-center justify-between px-1">{brand}<button onClick={() => setOpen(false)} className="btn-ghost h-9 w-9 px-0" aria-label="Close"><X className="h-5 w-5" /></button></div>
            <NavList groups={groups} onNavigate={() => setOpen(false)} />
            {footer}
          </div>
        </div>
      )}
    </>
  );
}

/** Phone: thumb-reach tab bar for the five places agents use most. */
export function BottomNav({ items, moreLabel, groups, brand }: { items: NavItem[]; moreLabel: string; groups: NavGroup[]; brand: ReactNode }) {
  const active = useActive();
  const [more, setMore] = useState(false);
  return (
    <>
      <nav aria-label="Quick" className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_-8px_rgb(28_25_23/0.12)] backdrop-blur-md md:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5">
          {items.map((i) => {
            const Icon = ICONS[i.icon];
            const on = active(i.href);
            return (
              <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium transition-colors ${on ? "text-brand" : "text-muted active:text-foreground"}`}>
                <span className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${on ? "bg-brand-soft" : ""}`}><Icon className="h-5 w-5" strokeWidth={on ? 2.2 : 1.8} /></span>
                <span className="max-w-full truncate px-1">{i.label}</span>
              </Link>
            );
          })}
          <button onClick={() => setMore(true)} className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium text-muted" aria-label={moreLabel}>
            <span className="flex h-7 w-12 items-center justify-center"><Menu className="h-5 w-5" strokeWidth={1.8} /></span>
            {moreLabel}
          </button>
        </div>
      </nav>
      {more && (
        <div className="fixed inset-0 z-50 flex items-end bg-[#1c1917]/40 backdrop-blur-[2px] [animation:pp-fade_160ms_ease-out] md:hidden" onClick={() => setMore(false)}>
          <div role="dialog" aria-modal="true" className="max-h-[80vh] w-full overflow-y-auto rounded-t-2xl border-t border-border bg-card px-3 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[var(--shadow-lg)] animate-in" onClick={(e) => { if (!(e.target as HTMLElement).closest("a")) e.stopPropagation(); }}>
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-border-strong" aria-hidden />
            <div className="mb-3 flex items-center justify-between px-1">{brand}<button onClick={() => setMore(false)} className="btn-ghost h-9 w-9 px-0" aria-label="Close"><X className="h-5 w-5" /></button></div>
            <NavList groups={groups} onNavigate={() => setMore(false)} />
          </div>
        </div>
      )}
    </>
  );
}

export function UserMenu({ name, role, signOut }: { name: string; role: string; signOut: string }) {
  const router = useRouter();
  const initials = name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-background p-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-accent to-brand text-xs font-semibold text-white shadow-sm">{initials}</div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold">{name}</div>
        <div className="text-[11px] capitalize text-muted">{role.toLowerCase()}</div>
      </div>
      <button
        className="rounded-lg p-2 text-muted transition hover:bg-brand-soft hover:text-brand"
        title={signOut}
        aria-label={signOut}
        onClick={async () => {
          await api("/api/auth/logout");
          router.push("/login");
        }}
      >
        <LogOut className="h-4 w-4" />
      </button>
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
  return (
    <div className="relative">
      <button
        className="btn-secondary relative h-10 w-10 px-0 sm:h-9 sm:w-9"
        aria-label={t("nav.notifications")}
        onClick={async () => {
          setOpen(!open);
          if (!open && unread) {
            await api("/api/notifications", "PATCH").catch(() => {});
            setUnread(0);
          }
        }}
      >
        <Bell className="h-4 w-4" />
        {unread > 0 && <span className="absolute -right-1.5 -top-1.5 min-w-5 rounded-full bg-accent px-1.5 text-center text-[10px] leading-5 font-bold text-white ring-2 ring-card">{unread > 99 ? "99+" : unread}</span>}
      </button>
      {open && (
        <div className="card animate-in absolute right-0 top-12 z-40 max-h-[70vh] w-[min(380px,calc(100vw-32px))] overflow-y-auto p-1.5 shadow-[var(--shadow-lg)]">
          <div className="eyebrow px-3 pb-1 pt-2">{t("nav.notifications")}</div>
          {items.length === 0 && <p className="p-4 text-center text-sm text-muted">{t("nav.noNotifications")}</p>}
          {items.map((n) => (
            <Link key={n.id} href={n.link || "#"} onClick={() => setOpen(false)} className={`block rounded-lg p-3 transition-colors hover:bg-background ${n.read ? "" : "bg-brand-soft"}`}>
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
