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

function NavList({ groups, onNavigate }: { groups: NavGroup[]; onNavigate?: () => void }) {
  const path = usePathname();
  const active = (h: string) => (h === "/app" ? path === "/app" : path.startsWith(h));
  return (
    <nav className="space-y-5 overflow-y-auto">
      {groups.map((g) => (
        <div key={g.label}>
          <div className="mb-1.5 px-3 text-[10px] font-semibold tracking-[0.12em] text-white/40 uppercase">{g.label}</div>
          <div className="space-y-0.5">
            {g.items.map((i) => {
              const Icon = ICONS[i.icon];
              const on = active(i.href);
              return (
                <Link
                  key={i.href}
                  href={i.href}
                  onClick={onNavigate}
                  className={`group relative flex items-center gap-3 rounded-md px-3 py-2 text-[13px] transition ${on ? "bg-white/10 font-medium text-white" : "text-white/65 hover:bg-white/5 hover:text-white"}`}
                >
                  {on && <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-[var(--brand)]" />}
                  <Icon className={`h-4 w-4 shrink-0 ${on ? "text-white" : "text-white/50 group-hover:text-white/80"}`} strokeWidth={1.8} />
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

export function MobileNav({ groups, brand }: { groups: NavGroup[]; brand: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn-secondary px-2" onClick={() => setOpen(true)} aria-label="Menu"><Menu className="h-4 w-4" /></button>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/50" onClick={() => setOpen(false)}>
          <div className="flex h-full w-72 flex-col gap-6 bg-navy p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">{brand}<button onClick={() => setOpen(false)} className="text-white/70" aria-label="Close"><X className="h-5 w-5" /></button></div>
            <NavList groups={groups} onNavigate={() => setOpen(false)} />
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
    <div className="flex items-center gap-3 rounded-md bg-white/5 p-2.5 ring-1 ring-white/10">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gold/90 text-xs font-semibold text-navy">{initials}</div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-white">{name}</div>
        <div className="text-[11px] capitalize text-white/50">{role.toLowerCase()}</div>
      </div>
      <button
        className="rounded-md p-1.5 text-white/60 hover:bg-white/10 hover:text-white"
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
        className="btn-secondary relative px-2.5"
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
        {unread > 0 && <span className="absolute -right-1.5 -top-1.5 min-w-5 rounded-full bg-red-600 px-1.5 text-center text-[10px] leading-5 font-semibold text-white">{unread}</span>}
      </button>
      {open && (
        <div className="card absolute right-0 top-12 z-40 max-h-[70vh] w-[min(380px,calc(100vw-32px))] overflow-y-auto p-1.5 shadow-xl">
          <div className="eyebrow px-3 pb-1 pt-2">{t("nav.notifications")}</div>
          {items.length === 0 && <p className="p-4 text-center text-sm text-muted">{t("nav.noNotifications")}</p>}
          {items.map((n) => (
            <Link key={n.id} href={n.link || "#"} onClick={() => setOpen(false)} className={`block rounded-md p-3 hover:bg-background ${n.read ? "" : "bg-brand/5"}`}>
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
