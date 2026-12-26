"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ErrorText, message, Modal } from "@/components/client";
import { useT } from "@/i18n/client";
import type { Key } from "@/i18n";

type Field = { name: string; label: Key; type?: string; required?: boolean };

function Simple({ title, url, fields }: { title: Key; url: string; fields: Field[] }) {
  const { t } = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      <button className="btn-secondary" onClick={() => setOpen(true)}>{t(title)}</button>
      <Modal open={open} onClose={() => setOpen(false)} title={t(title)}>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget));
            setErr(null);
            try {
              await api(url, "POST", f);
              setOpen(false);
              router.refresh();
            } catch (x) {
              setErr(message(x));
            }
          }}
        >
          {fields.map((f) => <label key={f.name} className="block"><span className="label">{t(f.label)}{f.required && " *"}</span><input name={f.name} type={f.type ?? "text"} step="any" required={f.required} className="input" /></label>)}
          <ErrorText error={err} />
          <button className="btn-primary w-full">{t("common.save")}</button>
        </form>
      </Modal>
    </>
  );
}

const CONTACT: Field[] = [{ name: "phone", label: "partners.phone", type: "tel" }, { name: "email", label: "leads.fEmail", type: "email" }];

export const NewPartner = () => (
  <Simple title="partners.newPartner" url="/api/partners" fields={[{ name: "name", label: "leads.fName", required: true }, { name: "company", label: "partners.company" }, ...CONTACT, { name: "commissionPct", label: "partners.commission", type: "number" }]} />
);
export const NewOwner = () => <Simple title="partners.newOwner" url="/api/owners" fields={[{ name: "name", label: "leads.fName", required: true }, ...CONTACT]} />;
