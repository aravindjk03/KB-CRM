"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/client";

export function TaskCheck({ id, done, title }: { id: string; done: boolean; title: string }) {
  const router = useRouter();
  const [checked, setChecked] = useState(done);
  return (
    <input
      type="checkbox"
      aria-label={title}
      className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--brand)]"
      checked={checked}
      onChange={async (e) => {
        setChecked(e.target.checked);
        await api(`/api/tasks/${id}`, "PATCH", { done: e.target.checked }).catch(() => setChecked(!e.target.checked));
        router.refresh();
      }}
    />
  );
}
