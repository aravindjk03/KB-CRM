"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ErrorText, Modal } from "@/components/client";

function Simple({ label, url, fields }: { label: string; url: string; fields: { name: string; label: string; type?: string; required?: boolean }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      <button className="btn-secondary text-xs" onClick={() => setOpen(true)}>+ {label}</button>
      <Modal open={open} onClose={() => setOpen(false)} title={`New ${label.toLowerCase()}`}>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget));
            try {
              await api(url, "POST", f);
              setOpen(false);
              router.refresh();
            } catch (x) {
              setErr(x instanceof Error ? x.message : String(x));
            }
          }}
        >
          {fields.map((f) => <label key={f.name} className="block"><span className="label">{f.label}</span><input name={f.name} type={f.type ?? "text"} step="any" required={f.required} className="input" /></label>)}
          <ErrorText error={err} />
          <button className="btn-primary w-full">Create</button>
        </form>
      </Modal>
    </>
  );
}

export const NewPartner = () => (
  <Simple label="Partner" url="/api/partners" fields={[{ name: "name", label: "Name", required: true }, { name: "company", label: "Company" }, { name: "phone", label: "Phone" }, { name: "email", label: "Email", type: "email" }, { name: "commissionPct", label: "Commission %", type: "number" }]} />
);
export const NewOwner = () => (
  <Simple label="Owner" url="/api/owners" fields={[{ name: "name", label: "Name", required: true }, { name: "phone", label: "Phone" }, { name: "email", label: "Email", type: "email" }]} />
);
