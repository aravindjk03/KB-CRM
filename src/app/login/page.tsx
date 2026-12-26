import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthForm } from "./auth-form";
import { AuthShell } from "./auth-shell";
import { SsoButtons } from "./sso-buttons";
import { getT } from "@/i18n/server";
import { platformProviders } from "@/lib/sso";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("auth.signIn"), robots: { index: false, follow: true } };
}

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { t } = await getT();
  const { error } = await searchParams;
  return (
    <AuthShell title={t("auth.signInTitle")}>
      <SsoButtons providers={platformProviders()} error={error?.slice(0, 200)} />
      <Suspense><AuthForm mode="login" /></Suspense>
      <p className="mt-6 text-center text-sm text-muted">{t("auth.newAgency")} <Link href="/signup" className="font-medium text-brand underline-offset-4 hover:underline">{t("auth.startFree")}</Link></p>
    </AuthShell>
  );
}
