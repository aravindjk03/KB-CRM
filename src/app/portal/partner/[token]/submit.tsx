"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function PartnerSubmit({ token }: { token: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        const res = await fetch(`/api/portal/partner/${token}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: f.get("name"), phone: f.get("phone"), email: f.get("email") || null, budgetMax: f.get("budget") ? Number(f.get("budget")) : null, locations: f.get("location") ? [f.get("location")] : [], notes: f.get("notes") || null }),
        });
        const j = await res.json();
        setMsg(res.ok ? j.message : j.error);
        if (res.ok) { form.reset(); router.refresh(); }
      }}
    >
      <input name="name" required placeholder="Client name" className="input" />
      <input name="phone" required placeholder="Client phone" className="input" />
      <input name="email" type="email" placeholder="Client email" className="input" />
      <div className="grid grid-cols-2 gap-3"><input name="location" placeholder="Area" className="input" /><input name="budget" type="number" placeholder="Budget" className="input" /></div>
      <textarea name="notes" rows={2} placeholder="Requirement / notes" className="input" />
      <button className="btn-primary w-full">Register client</button>
      {msg && <p className="text-sm">{msg}</p>}
    </form>
  );
}
