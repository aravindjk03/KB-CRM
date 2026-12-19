import Link from "next/link";
import { Suspense } from "react";
import { AuthForm } from "./auth-form";
import { AuthShell } from "./auth-shell";
import { SsoButtons } from "./sso-buttons";
import { getT } from "@/i18n/server";
import { platformProviders } from "@/lib/sso";

export const metadata = { title: "Sign in" };

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { t } = await getT();
  const { error } = await searchParams;
  return (
    <AuthShell title={t("auth.signInTitle")}>
      <SsoButtons providers={platformProviders()} error={error?.slice(0, 200)} />
      <Suspense><AuthForm mode="login" /></Suspense>
      <p className="mt-6 text-center text-sm text-muted">{t("auth.newAgency")} <Link href="/signup" className="font-medium text-brand">{t("auth.startFree")}</Link></p>
    </AuthShell>
  );
}
