"use client";

import { useState } from "react";
import { Star } from "lucide-react";
import { api, ErrorText, message } from "@/components/client";
import { useT } from "@/i18n/client";

export function Feedback({ id }: { id: string }) {
  const { t } = useT();
  const [rating, setRating] = useState(0);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (done) return <p role="status" className="font-medium">{t("fb.thanks")}</p>;
  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        const feedback = String(new FormData(e.currentTarget).get("feedback") || "").trim();
        setBusy(true);
        setErr(null);
        try {
          await api(`/api/public/visits/${id}`, "POST", { rating, feedback: feedback || undefined });
          setDone(true);
        } catch (x) {
          setErr(message(x));
        } finally {
          setBusy(false);
        }
      }}
    >
      <fieldset>
        <legend className="label">{t("fb.rating")}</legend>
        <div className="-ml-1.5 flex">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer rounded-md p-1.5 has-focus-visible:outline-2 has-focus-visible:outline-brand">
              <input type="radio" name="rating" value={n} required checked={rating === n} onChange={() => setRating(n)} className="sr-only" aria-label={`${n}/5`} />
              <Star className={`h-8 w-8 ${n <= rating ? "fill-foreground text-foreground" : "text-muted"}`} strokeWidth={1.5} aria-hidden />
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block"><span className="label">{t("fb.comment")}</span><textarea name="feedback" className="input" rows={3} /></label>
      <button className="btn-primary w-full" disabled={!rating || busy}>{busy ? t("common.working") : t("fb.send")}</button>
      <ErrorText error={err} />
    </form>
  );
}
