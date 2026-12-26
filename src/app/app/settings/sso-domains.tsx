"use client";

import { useEffect, useState } from "react";
import { api, CopyField, ErrorText } from "@/components/client";
import { Badge } from "@/components/ui";
import { useT } from "@/i18n/client";

type Domain = { domain: string; status: "verified" | "grace" | "pending"; graceUntil: string | null; record: { name: string; value: string } };

/** Proof of ownership for each saved SSO domain: the DNS record to add, a Verify button and the current state. */
export function SsoDomains({ saved }: { saved: string[] }) {
  const { t, lang } = useT();
  const [domains, setDomains] = useState<Domain[]>([]);
  const [checking, setChecking] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const key = saved.join(",");

  useEffect(() => {
    if (!key) return;
    let stale = false;
    api<{ domains: Domain[] }>("/api/settings/sso/domains", "GET")
      .then((r) => { if (!stale) setDomains(r.domains); })
      .catch((e) => { if (!stale) setErr(e instanceof Error ? e.message : String(e)); });
    return () => { stale = true; };
  }, [key]);

  async function verify(domain: string) {
    setErr(null);
    setChecking(domain);
    try {
      const r = await api<{ verified: boolean; reason?: "not_found" | "dns_error" }>("/api/settings/sso/domains", "POST", { domain });
      if (r.verified) setDomains((ds) => ds.map((d) => (d.domain === domain ? { ...d, status: "verified", graceUntil: null } : d)));
      else setErr(t(r.reason === "dns_error" ? "sso.dnsError" : "sso.notFound", { domain }));
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setChecking(null);
    }
  }

  const shown = domains.filter((d) => saved.includes(d.domain));
  const date = (iso: string) => new Date(iso).toLocaleDateString(`${lang}-IN`, { day: "numeric", month: "long", year: "numeric" });
  return (
    <div className="space-y-3 rounded-md border border-border p-4">
      <h3 className="text-sm font-semibold">{t("sso.domains")}</h3>
      <p className="text-sm text-muted">{t(saved.length ? "sso.domainsHint" : "sso.save")}</p>
      {shown.map((d) => (
        <div key={d.domain} className="space-y-3 border-t border-border pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-medium"><span className="break-all">{d.domain}</span>
              <Badge tone={d.status === "verified" ? "green" : "amber"}>{d.status === "grace" ? t("sso.grace", { date: date(d.graceUntil!) }) : t(`sso.${d.status}`)}</Badge>
            </span>
            {d.status !== "verified" && <button type="button" className="btn-secondary" disabled={checking !== null} onClick={() => verify(d.domain)}>{checking === d.domain ? t("sso.checking") : t("sso.verify")}</button>}
          </div>
          {d.status !== "verified" && (
            <>
              {d.graceUntil && <p className="text-sm text-muted">{t("sso.graceHint", { date: date(d.graceUntil) })}</p>}
              <CopyField label={t("sso.recName", { domain: d.domain })} value={d.record.name} />
              <CopyField label={t("sso.recValue")} value={d.record.value} />
            </>
          )}
        </div>
      ))}
      <ErrorText error={err} />
    </div>
  );
}
