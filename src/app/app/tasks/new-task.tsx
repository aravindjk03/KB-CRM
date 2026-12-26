"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ErrorText, LocalDateTime, message, Modal } from "@/components/client";
import { LINK } from "@/components/ui";
import { useT } from "@/i18n/client";
import { Plus } from "lucide-react";

export function NewTask({ leadId }: { leadId?: string }) {
  const { t } = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      <button data-tour="task-new" className={leadId ? `${LINK} min-h-8 text-xs` : "btn-primary"} onClick={() => setOpen(true)}>{!leadId && <Plus className="h-4 w-4" aria-hidden />}{t("tasks.newTitle")}</button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("tasks.newTitle")}>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const due = String(new FormData(e.currentTarget).get("due") || "");
            setErr(null);
            try {
              await api("/api/tasks", "POST", { title, leadId: leadId ?? null, dueAt: due ? new Date(due).toISOString() : null });
              setOpen(false);
              setTitle("");
              router.refresh();
            } catch (x) {
              setErr(message(x));
            }
          }}
        >
          <label className="block"><span className="label">{t("tasks.what")}</span><input className="input" required value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <label className="block"><span className="label">{t("tasks.due")}</span><LocalDateTime name="due" /></label>
          <ErrorText error={err} />
          <button className="btn-primary w-full">{t("tasks.create")}</button>
        </form>
      </Modal>
    </>
  );
}
