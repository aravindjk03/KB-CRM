"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useT } from "@/i18n/client";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const { t } = useT();
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;
  useEffect(() => console.error(error), [error]);
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-20 md:py-28">
      <h1 className="text-3xl font-semibold tracking-tight">{t("errpage.title")}</h1>
      <p className="mt-3 text-muted">{t("errpage.text")}</p>
      {digest && <p className="mt-3 text-sm text-muted">{t("errpage.ref")}: <code>{digest}</code></p>}
      <div className="mt-8 flex flex-wrap gap-2">
        <button className="btn-primary" onClick={() => retry()}>{t("errpage.retry")}</button>
        <Link href="/" className="btn-secondary">{t("errpage.home")}</Link>
      </div>
    </main>
  );
}
