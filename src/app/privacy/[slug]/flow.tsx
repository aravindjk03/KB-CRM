"use client";

import { useState } from "react";
import { CheckCircle2, Download, FileSpreadsheet, FileText, Trash2 } from "lucide-react";
import { useT } from "@/i18n/client";

export function PrivacyFlow({ slug }: { slug: string }) {
  const { t } = useT();
  const [step, setStep] = useState<"start" | "code" | "done">("start");
  const [type, setType] = useState<"export" | "delete">("export");
  const [format, setFormat] = useState<"pdf" | "csv">("pdf");
  const [contact, setContact] = useState("");
  const [code, setCode] = useState("");
  const [requestId, setRequestId] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function post(path: string, body: unknown) {
    return fetch(`/api/public/privacy/${slug}/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  }

  if (step === "done") return <p className="flex items-start gap-2 text-sm"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-300" />{msg}</p>;

  if (step === "code")
    return (
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr(null);
          try {
            const res = await post("verify", { requestId, code, format });
            if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Error");
            if (type === "export") {
              const blob = await res.blob();
              const a = document.createElement("a");
              a.href = URL.createObjectURL(blob);
              a.download = `my-data.${format}`;
              a.click();
              setMsg(t("pubPrivacy.downloaded"));
            } else setMsg((await res.json()).message);
            setStep("done");
          } catch (x) {
            setErr(x instanceof Error ? x.message : String(x));
          } finally {
            setBusy(false);
          }
        }}
      >
        <p className="text-sm text-muted">{msg}</p>
        <label className="block"><span className="label">{t("pubPrivacy.code")}</span><input className="input text-center text-lg tracking-[0.5em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required pattern="\d{6}" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} /></label>
        {type === "export" && (
          <fieldset>
            <legend className="label">{t("privacy.chooseFormat")}</legend>
            <div className="grid grid-cols-2 gap-2">
              {([["pdf", FileText, "privacy.pdf"], ["csv", FileSpreadsheet, "privacy.csv"]] as const).map(([f, Icon, label]) => (
                <label key={f} className={`flex cursor-pointer items-center gap-2 rounded-md border p-3 text-sm ${format === f ? "border-brand ring-2 ring-[var(--ring)]" : "border-border"}`}>
                  <input type="radio" className="sr-only" checked={format === f} onChange={() => setFormat(f)} /><Icon className="h-5 w-5 text-brand" />{t(label)}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {err && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{err}</p>}
        <button className={type === "delete" ? "btn-danger w-full" : "btn-primary w-full"} disabled={busy}>{type === "delete" ? <Trash2 className="h-4 w-4" /> : <Download className="h-4 w-4" />}{t("pubPrivacy.verify")}</button>
      </form>
    );

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr(null);
        try {
          const res = await post("request", { contact, type });
          const j = await res.json();
          if (!res.ok) throw new Error(j.error || "Error");
          setRequestId(j.requestId);
          setMsg(t("pubPrivacy.codeSent"));
          setStep("code");
        } catch (x) {
          setErr(x instanceof Error ? x.message : String(x));
        } finally {
          setBusy(false);
        }
      }}
    >
      <fieldset>
        <legend className="label">{t("pubPrivacy.want")}</legend>
        <div className="grid gap-2">
          {([["export", Download, "pubPrivacy.export"], ["delete", Trash2, "pubPrivacy.delete"]] as const).map(([v, Icon, label]) => (
            <label key={v} className={`flex cursor-pointer items-center gap-3 rounded-md border p-3 text-sm ${type === v ? "border-brand ring-2 ring-[var(--ring)]" : "border-border"}`}>
              <input type="radio" className="sr-only" checked={type === v} onChange={() => setType(v)} /><Icon className="h-5 w-5 text-brand" />{t(label)}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block"><span className="label">{t("pubPrivacy.contact")}</span><input className="input" required value={contact} onChange={(e) => setContact(e.target.value)} /></label>
      {err && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{err}</p>}
      <button className="btn-primary w-full" disabled={busy}>{t("pubPrivacy.send")}</button>
    </form>
  );
}
