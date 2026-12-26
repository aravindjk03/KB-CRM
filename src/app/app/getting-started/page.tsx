import { requireUser } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { PageHeader } from "@/components/ui";
import { Programme } from "@/components/onboarding/programme";

export const metadata = { title: "Getting started" };

export default async function GettingStartedPage() {
  const user = await requireUser();
  const { t } = await getT();
  return (
    <>
      <PageHeader title={t("guide.title")} subtitle={t("guide.subtitle")} />
      <Programme name={user.name} org={user.organization.name} />
    </>
  );
}
