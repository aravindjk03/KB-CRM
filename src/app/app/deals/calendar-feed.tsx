"use client";

import { useState } from "react";
import { CalendarPlus } from "lucide-react";
import { api, CopyField, Modal } from "@/components/client";
import { useT } from "@/i18n/client";

/** Personal iCalendar subscription link for site visits (Google / Outlook / Apple Calendar). */
export function CalendarFeed({ hasFeed }: { hasFeed: boolean }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [active, setActive] = useState(hasFeed);
  const load = async (method: "GET" | "POST" | "DELETE") => {
    const r = await api<{ url: string | null }>("/api/me/calendar", method);
    setUrl(r.url);
    setActive(Boolean(r.url));
  };
  return (
    <>
      <button
        className="btn-ghost"
        onClick={async () => {
          setOpen(true);
          await load(active ? "GET" : "POST");
        }}
      >
        <CalendarPlus className="h-4 w-4" />{t("cal.button")}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("cal.title")}>
        <p className="mb-3 text-sm text-muted">{t("cal.help")}</p>
        {url ? <CopyField value={url} /> : <p className="text-sm text-muted">{t("cal.off")}</p>}
        <p className="mt-3 text-xs text-muted">{t("cal.private")}</p>
        <div className="mt-4 flex gap-2">
          <button className="btn-ghost text-xs" onClick={() => load("POST")}>{url ? t("cal.rotate") : t("cal.enable")}</button>
          {url && <button className="btn-ghost text-xs text-rose-700 dark:text-rose-300" onClick={() => load("DELETE")}>{t("cal.disable")}</button>}
        </div>
      </Modal>
    </>
  );
}
