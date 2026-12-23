"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ErrorText, Modal } from "@/components/client";
import { useT } from "@/i18n/client";
import { Plus } from "lucide-react";

export function NewTask({ leadId }: { leadId?: string }) {
  const { t } = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      <button className={leadId ? "btn-ghost px-2 py-1 text-xs" : "btn-primary"} onClick={() => setOpen(true)}><Plus className="h-4 w-4" />{t("tasks.new")}</button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("tasks.newTitle")}>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api("/api/tasks", "POST", { title, leadId: leadId ?? null, dueAt: due ? new Date(due).toISOString() : null });
              setOpen(false);
              setTitle("");
              router.refresh();
            } catch (x) {
              setErr(x instanceof Error ? x.message : String(x));
            }
          }}
        >
          <label className="block"><span className="label">{t("tasks.what")}</span><input className="input" required value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <label className="block"><span className="label">{t("tasks.due")}</span><input className="input" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} /></label>
          <ErrorText error={err} />
          <button className="btn-primary w-full">{t("tasks.create")}</button>
        </form>
      </Modal>
    </>
  );
}
