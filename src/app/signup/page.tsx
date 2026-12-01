import Link from "next/link";
import { Suspense } from "react";
import { AuthForm } from "../login/auth-form";
import { AuthShell } from "../login/auth-shell";
import { getT } from "@/i18n/server";

export const metadata = { title: "Start free" };

export default async function Signup() {
  const { t } = await getT();
  return (
    <AuthShell title={t("auth.trialTitle")} subtitle={t("auth.trialSub")}>
      <Suspense><AuthForm mode="signup" /></Suspense>
      <p className="mt-6 text-center text-sm text-muted">{t("auth.haveAccount")} <Link href="/login" className="font-medium text-brand">{t("auth.signIn")}</Link></p>
    </AuthShell>
  );
}
