import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthForm } from "../login/auth-form";
import { AuthShell } from "../login/auth-shell";
import { getT } from "@/i18n/server";
import { billingEnabled } from "@/lib/billing";
import { pageMeta } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return pageMeta({ title: t(billingEnabled() ? "auth.trialTitle" : "auth.createTitle"), description: t("meta.signupDesc"), path: "/signup" });
}

export default async function Signup() {
  const { t } = await getT();
  const trial = billingEnabled(); // a self-hosted installation has no trial
  return (
    <AuthShell title={t(trial ? "auth.trialTitle" : "auth.createTitle")} subtitle={t(trial ? "auth.trialSub" : "auth.createSub")}>
      <Suspense><AuthForm mode="signup" /></Suspense>
      <p className="mt-6 text-center text-sm text-muted">{t("auth.haveAccount")} <Link href="/login" className="font-medium text-brand underline-offset-4 hover:underline">{t("auth.signIn")}</Link></p>
    </AuthShell>
  );
}
