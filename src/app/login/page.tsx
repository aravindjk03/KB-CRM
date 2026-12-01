import Link from "next/link";
import { Suspense } from "react";
import { AuthForm } from "./auth-form";
import { AuthShell } from "./auth-shell";
import { getT } from "@/i18n/server";

export const metadata = { title: "Sign in" };

export default async function Login() {
  const { t } = await getT();
  return (
    <AuthShell title={t("auth.signInTitle")}>
      <Suspense><AuthForm mode="login" /></Suspense>
      <p className="mt-6 text-center text-sm text-muted">{t("auth.newAgency")} <Link href="/signup" className="font-medium text-brand">{t("auth.startFree")}</Link></p>
    </AuthShell>
  );
}
