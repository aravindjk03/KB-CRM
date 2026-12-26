"use client";

import Link from "next/link";
import { useState } from "react";
import { api, CopyField, ErrorText, message } from "@/components/client";
import { LINK } from "@/components/ui";
import { money } from "@/lib/format";
import { useT } from "@/i18n/client";

/** Runs one of the writing or pricing tools and keeps its result. */
function useTool<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function run(body?: unknown) {
    setBusy(true);
    setErr(null);
    try {
      setData(await api<T>(url, "POST", body));
    } catch (e) {
      setErr(message(e));
    } finally {
      setBusy(false);
    }
  }
  return { data, busy, err, run };
}

function Tool({ title, hint, ready, children }: { title: string; hint: string; ready: boolean; children: React.ReactNode }) {
  const { t } = useT();
  return (
    <section className="card p-4">
      <h2 className="text-sm font-semibold">{title}</h2>
      <p className="mt-0.5 mb-3 text-xs text-muted">{hint}</p>
      {ready ? children : <p className="text-xs text-muted">{t("dash.connectAi")} <Link className={LINK} href="/app/settings?tab=integrations">{t("dash.openIntegrations")}</Link></p>}
    </section>
  );
}

const List = ({ title, items }: { title: string; items: string[] }) => <div><div className="label">{title}</div><ul className="list-disc space-y-1 pl-5">{items.map((x) => <li key={x}>{x}</li>)}</ul></div>;

type Copy = { portalDescription: string; instagramCaption: string; whatsappBlurb: string; highlights: string[] };

export function AiCopy({ propertyId, ready }: { propertyId: string; ready: boolean }) {
  const { t } = useT();
  const { data, busy, err, run } = useTool<Copy>(`/api/properties/${propertyId}/ai-copy`);
  return (
    <Tool title={t("props.writer")} hint={t("props.writerHint")} ready={ready}>
      <button className="btn-secondary" disabled={busy} onClick={() => run()}>{busy ? t("common.working") : data ? t("props.rewrite") : t("props.write")}</button>
      <ErrorText error={err} />
      {data && (
        <div className="mt-4 space-y-4 text-sm">
          <List title={t("props.highlights")} items={data.highlights} />
          <div><div className="label">{t("props.portalText")}</div><p className="rounded-md bg-background p-3 whitespace-pre-line">{data.portalDescription}</p></div>
          <CopyField label={t("props.instagram")} value={data.instagramCaption} />
          <CopyField label={t("props.whatsappText")} value={data.whatsappBlurb} />
        </div>
      )}
    </Tool>
  );
}

type Neg = { fairRangeLow: number; fairRangeHigh: number; suggestedOpening: number; talkingPoints: string[]; risks: string[]; comparablesUsed: number };

export function Negotiation({ propertyId, currency, ready }: { propertyId: string; currency: string; ready: boolean }) {
  const { t } = useT();
  const { data, busy, err, run } = useTool<Neg>(`/api/properties/${propertyId}/negotiate`);
  return (
    <Tool title={t("props.pricing")} hint={t("props.pricingHint")} ready={ready}>
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const offer = new FormData(e.currentTarget).get("offer");
          void run({ offer: offer ? Number(offer) : null });
        }}
      >
        <label className="block min-w-0 flex-1"><span className="label">{t("props.offer")}</span><input name="offer" className="input" type="number" min={0} /></label>
        <button className="btn-secondary shrink-0" disabled={busy}>{busy ? t("common.working") : t("props.analyse")}</button>
      </form>
      <ErrorText error={err} />
      {data && (
        <div className="mt-4 space-y-3 text-sm">
          <dl className="space-y-1">
            <div className="flex justify-between gap-3"><dt className="text-muted">{t("props.fairRange")}</dt><dd className="text-right font-semibold tabular-nums">{money(data.fairRangeLow, currency)} – {money(data.fairRangeHigh, currency)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">{t("props.opening")}</dt><dd className="text-right font-semibold tabular-nums">{money(data.suggestedOpening, currency)}</dd></div>
          </dl>
          <p className="text-xs text-muted">{t("props.comparables", { n: data.comparablesUsed })}</p>
          <List title={t("props.talking")} items={data.talkingPoints} />
          {data.risks.length > 0 && <List title={t("props.risks")} items={data.risks} />}
        </div>
      )}
    </Tool>
  );
}
