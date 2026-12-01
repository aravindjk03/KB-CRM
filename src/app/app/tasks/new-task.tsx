"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ErrorText, Modal } from "@/components/client";

export function NewTask({ leadId }: { leadId?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      <button className="btn-primary" onClick={() => setOpen(true)}>+ Task</button>
      <Modal open={open} onClose={() => setOpen(false)} title="New task">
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
          <div><label className="label">What needs doing?</label><input className="input" required value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          <div><label className="label">Due</label><input className="input" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} /></div>
          <ErrorText error={err} />
          <button className="btn-primary w-full">Create task</button>
        </form>
      </Modal>
    </>
  );
}
