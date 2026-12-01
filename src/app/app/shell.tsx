"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/components/client";

type Item = { href: string; label: string; icon: string };

export function NavLinks({ items, mobile }: { items: Item[]; mobile?: boolean }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const active = (h: string) => (h === "/app" ? path === "/app" : path.startsWith(h));
  const list = (
    <nav className="flex flex-col gap-0.5">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          onClick={() => setOpen(false)}
          className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${active(i.href) ? "bg-brand/10 font-medium text-brand" : "text-muted hover:bg-background hover:text-foreground"}`}
        >
          <span className="w-4 text-center">{i.icon}</span>
          {i.label}
        </Link>
      ))}
    </nav>
  );
  if (!mobile) return list;
  return (
    <>
      <button className="btn-secondary px-2.5" onClick={() => setOpen(true)} aria-label="Menu">☰</button>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/40" onClick={() => setOpen(false)}>
          <div className="h-full w-64 bg-card p-4" onClick={(e) => e.stopPropagation()}>{list}</div>
        </div>
      )}
    </>
  );
}

export function UserMenu({ name, role }: { name: string; role: string }) {
  const router = useRouter();
  return (
    <div className="flex items-center justify-between rounded-lg border border-border p-2">
      <div className="min-w-0">
        <div className="truncate text-sm font-medium">{name}</div>
        <div className="text-[11px] text-muted">{role.toLowerCase()}</div>
      </div>
      <button
        className="btn-ghost px-2 py-1 text-xs"
        onClick={async () => {
          await api("/api/auth/logout");
          router.push("/login");
        }}
      >
        Sign out
      </button>
    </div>
  );
}

type Notif = { id: string; title: string; body: string | null; link: string | null; read: boolean; createdAt: string };

export function Notifications({ initialUnread }: { initialUnread: number }) {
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
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="relative">
      <button
        className="btn-secondary relative px-2.5"
        aria-label="Notifications"
        onClick={async () => {
          setOpen(!open);
          if (!open && unread) {
            await api("/api/notifications", "PATCH").catch(() => {});
            setUnread(0);
          }
        }}
      >
        🔔
        {unread > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white">{unread}</span>}
      </button>
      {open && (
        <div className="card absolute right-0 top-11 z-40 max-h-[70vh] w-[min(380px,calc(100vw-32px))] overflow-y-auto p-2 shadow-xl">
          {items.length === 0 && <p className="p-4 text-center text-sm text-muted">No notifications yet</p>}
          {items.map((n) => (
            <Link key={n.id} href={n.link || "#"} onClick={() => setOpen(false)} className={`block rounded-lg p-3 hover:bg-background ${n.read ? "" : "bg-brand/5"}`}>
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
