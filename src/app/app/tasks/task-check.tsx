"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/client";

export function TaskCheck({ id, done }: { id: string; done: boolean }) {
  const router = useRouter();
  const [checked, setChecked] = useState(done);
  return (
    <input
      type="checkbox"
      className="mt-1 h-4 w-4 accent-[var(--brand)]"
      checked={checked}
      onChange={async (e) => {
        setChecked(e.target.checked);
        await api(`/api/tasks/${id}`, "PATCH", { done: e.target.checked }).catch(() => setChecked(!e.target.checked));
        router.refresh();
      }}
    />
  );
}
