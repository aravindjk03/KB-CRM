"use client";

import { useState } from "react";
import { api, CopyField, ErrorText } from "@/components/client";
import { money } from "@/lib/format";

type Copy = { portalDescription: string; instagramCaption: string; whatsappBlurb: string; highlights: string[] };

export function AiCopy({ propertyId }: { propertyId: string }) {
  const [data, setData] = useState<Copy | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <section className="card p-5">
      <div className="flex items-center justify-between gap-2">
        <div><h2 className="text-sm font-semibold">✨ AI listing writer</h2><p className="text-xs text-muted">Portal description, Instagram caption and WhatsApp blurb in one click.</p></div>
        <button className="btn-primary" disabled={busy} onClick={async () => { setBusy(true); setErr(null); try { setData(await api<Copy>(`/api/properties/${propertyId}/ai-copy`)); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); } }}>
          {busy ? "Writing…" : data ? "Rewrite" : "Generate"}
        </button>
      </div>
      <ErrorText error={err} />
      {data && (
        <div className="mt-4 space-y-4 text-sm">
          <div><div className="label">Highlights</div><ul className="list-disc pl-5">{data.highlights.map((h) => <li key={h}>{h}</li>)}</ul></div>
          <div><div className="label">Portal description</div><p className="whitespace-pre-line rounded-lg bg-background p-3">{data.portalDescription}</p></div>
          <CopyField label="Instagram caption" value={data.instagramCaption} />
          <CopyField label="WhatsApp blurb" value={data.whatsappBlurb} />
        </div>
      )}
    </section>
  );
}

type Neg = { fairRangeLow: number; fairRangeHigh: number; suggestedOpening: number; talkingPoints: string[]; risks: string[]; comparablesUsed: number };

export function Negotiation({ propertyId, currency }: { propertyId: string; currency: string }) {
  const [offer, setOffer] = useState("");
  const [data, setData] = useState<Neg | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <section className="card p-5">
      <h2 className="text-sm font-semibold">🤝 Negotiation assistant</h2>
      <p className="text-xs text-muted">Fair price range from your comparable listings, plus talking points.</p>
      <div className="mt-3 flex gap-2">
        <input className="input" type="number" placeholder="Buyer's offer (optional)" value={offer} onChange={(e) => setOffer(e.target.value)} />
        <button className="btn-primary shrink-0" disabled={busy} onClick={async () => { setBusy(true); setErr(null); try { setData(await api<Neg>(`/api/properties/${propertyId}/negotiate`, "POST", { offer: offer ? Number(offer) : null })); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); } }}>
          {busy ? "Analysing…" : "Analyse"}
        </button>
      </div>
      <ErrorText error={err} />
      {data && (
        <div className="mt-4 space-y-3 text-sm">
          <p>Fair range: <b>{money(data.fairRangeLow, currency)} – {money(data.fairRangeHigh, currency)}</b> · suggested opening: <b>{money(data.suggestedOpening, currency)}</b> <span className="text-xs text-muted">({data.comparablesUsed} comparables)</span></p>
          <div><div className="label">Talking points</div><ul className="list-disc pl-5">{data.talkingPoints.map((t) => <li key={t}>{t}</li>)}</ul></div>
          {data.risks.length > 0 && <div><div className="label">Watch out for</div><ul className="list-disc pl-5">{data.risks.map((t) => <li key={t}>{t}</li>)}</ul></div>}
        </div>
      )}
    </section>
  );
}
