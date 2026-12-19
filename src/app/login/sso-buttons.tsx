"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { api, ErrorText } from "@/components/client";
import { useT } from "@/i18n/client";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" />
    </svg>
  );
}
function MicrosoftIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
      <path fill="#F25022" d="M1 1h10.5v10.5H1z" /><path fill="#7FBA00" d="M12.5 1H23v10.5H12.5z" /><path fill="#00A4EF" d="M1 12.5h10.5V23H1z" /><path fill="#FFB900" d="M12.5 12.5H23V23H12.5z" />
    </svg>
  );
}

export function SsoButtons({ providers, error }: { providers: string[]; error?: string }) {
  const { t } = useT();
  const [email, setEmail] = useState("");
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(error ?? null);
  return (
    <div className="space-y-2.5">
      {err && <p className="rounded-md bg-rose-50 p-3 text-sm text-rose-700 ring-1 ring-rose-200 dark:bg-rose-950 dark:text-rose-200 dark:ring-rose-900">{err}</p>}
      {providers.includes("google") && <a className="btn-secondary w-full py-2.5" href="/api/auth/sso/start?provider=google"><GoogleIcon />{t("login.google")}</a>}
      {providers.includes("microsoft") && <a className="btn-secondary w-full py-2.5" href="/api/auth/sso/start?provider=microsoft"><MicrosoftIcon />{t("login.microsoft")}</a>}
      {!open ? (
        <button className="btn-secondary w-full py-2.5" onClick={() => setOpen(true)}><KeyRound className="h-4 w-4" />{t("login.sso")}</button>
      ) : (
        <form
          className="flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            setErr(null);
            try {
              const r = await api<{ found: boolean; org?: string; providers?: string[] }>("/api/auth/sso/discover", "POST", { email });
              const p = r.providers?.find((x) => x === "oidc") ?? r.providers?.[0];
              if (!r.found || !p) return setErr(t("login.ssoNotFound"));
              window.location.assign(`/api/auth/sso/start?provider=${p}&org=${encodeURIComponent(r.org!)}`);
            } catch (x) {
              setErr(x instanceof Error ? x.message : String(x));
            }
          }}
        >
          <input className="input" type="email" required autoFocus placeholder={t("login.ssoEmail")} value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className="btn-primary shrink-0">{t("login.ssoContinue")}</button>
        </form>
      )}
      <ErrorText error={null} />
      <div className="flex items-center gap-3 py-2 text-xs text-muted"><span className="h-px flex-1 bg-border" />{t("login.or")}<span className="h-px flex-1 bg-border" /></div>
    </div>
  );
}
