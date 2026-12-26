import Link from "next/link";
import { Card, LINK } from "@/components/ui";
import { getT } from "@/i18n/server";
import { isManager, type CurrentUser } from "@/lib/auth";
import { RELEASED_AT, currentProgress, savedProgress } from "@/lib/onboarding";
import { NotStarted } from "./not-started";
import { RankMark } from "./parts";

/**
 * Dashboard entry to the programme. It gives way to the docked tracker once the programme is started, so there is
 * never more than one checklist on screen, and stays away after the tracker is dismissed.
 */
export async function SetupCard({ user }: { user: CurrentUser }) {
  const saved = savedProgress(user);
  if (saved.started || saved.dismissed || saved.complete) return null;
  const { t } = await getT();
  const p = await currentProgress(user);
  const setup = p.levels.find((l) => l.id === "agency");
  // Established accounts: managers see it while something is still to set up, everyone else finds it in the account menu
  if (user.createdAt < RELEASED_AT && (!isManager(user) || !setup || setup.complete)) return null;
  const left = setup?.missions.filter((m) => !m.doneAt) ?? [];
  return (
    <NotStarted>
      <Card className="mb-5">
        <div className="flex flex-col gap-x-6 gap-y-3 sm:flex-row sm:items-center">
          <RankMark rank={p.rank} className="hidden h-7 w-7 shrink-0 sm:block" />
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold">{t("guide.title")}</h2>
            <p className="mt-0.5 text-sm text-pretty text-muted">{t("guide.cardBody")}</p>
            {left.length > 0 && (
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                <span className="text-muted">{t("guide.cardSetup")}:</span>
                {left.map((m) => <Link key={m.id} href={m.href} className={LINK}>{t(`guide.m.${m.id}`)}</Link>)}
              </p>
            )}
          </div>
          <Link href="/app/getting-started" className="btn-secondary shrink-0">{t("guide.cardOpen")}</Link>
        </div>
      </Card>
    </NotStarted>
  );
}
