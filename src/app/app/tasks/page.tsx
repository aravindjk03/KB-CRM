import Link from "next/link";
import { requireUser, isManager } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, Empty } from "@/components/ui";
import { dateTime, today } from "@/components/labels";
import { TaskCheck } from "./task-check";
import { NewTask } from "./new-task";
import { getT } from "@/i18n/server";
import { LOCALE } from "@/i18n";

export const metadata = { title: "Tasks" };

export default async function TasksPage() {
  const user = await requireUser();
  const { t, lang } = await getT();
  const loc = LOCALE[lang];
  const tz = user.organization.timezone;
  const day = today(tz);
  const tasks = await db.task.findMany({
    where: { organizationId: user.organizationId, ...(isManager(user) ? {} : { userId: user.id }) },
    orderBy: [{ done: "asc" }, { dueAt: { sort: "asc", nulls: "last" } }],
    include: { lead: { select: { id: true, name: true } }, user: { select: { name: true } } },
    take: 300,
  });
  const open = tasks.filter((x) => !x.done);
  const done = tasks.filter((x) => x.done).slice(0, 30);
  const overdue = open.filter((x) => x.dueAt && x.dueAt < day.now);
  const groups = [
    { key: "overdue", items: overdue },
    { key: "today", items: open.filter((x) => x.dueAt && x.dueAt >= day.now && x.dueAt < day.end) },
    { key: "later", items: open.filter((x) => x.dueAt && x.dueAt >= day.end) },
    { key: "noDate", items: open.filter((x) => !x.dueAt) },
  ] as const;
  return (
    <>
      <PageHeader title={t("tasks.title")} subtitle={t("tasks.summary", { open: open.length, overdue: overdue.length })} actions={<NewTask />} />
      <div className="space-y-4">
        {open.length === 0 && <div className="card"><Empty>{t("tasks.allCaught")}</Empty></div>}
        {groups.filter((g) => g.items.length > 0).map((g) => (
          <Card key={g.key} flush title={t(`tasks.group.${g.key}`)} count={g.items.length}>
            <ul className="divide-y divide-border">
              {g.items.map((task) => (
                <li key={task.id} className="flex items-start gap-3 px-4 py-2.5 text-sm">
                  <TaskCheck id={task.id} done={task.done} title={task.title} />
                  <div className="grid min-w-0 flex-1 gap-x-4 sm:grid-cols-[1fr_10rem_10rem_9rem]">
                    <span className="wrap-anywhere">{task.title}</span>
                    <span className="truncate text-xs sm:text-sm">{task.lead && <Link className="font-medium hover:underline" href={`/app/leads/${task.lead.id}`}>{task.lead.name}</Link>}</span>
                    <span className="truncate text-xs text-muted sm:text-sm">{isManager(user) && task.user?.name}</span>
                    <span className={`text-xs sm:text-right sm:text-sm ${g.key === "overdue" ? "font-medium text-rose-700 dark:text-rose-300" : "text-muted"}`}>{task.dueAt && dateTime(task.dueAt, loc, tz)}</span>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        ))}
        {done.length > 0 && (
          <Card flush title={t("tasks.recent")}>
            <ul className="divide-y divide-border text-sm text-muted">
              {done.map((task) => <li key={task.id} className="flex items-start gap-3 px-4 py-2.5"><TaskCheck id={task.id} done={task.done} title={task.title} /><span className="line-through">{task.title}</span></li>)}
            </ul>
          </Card>
        )}
      </div>
    </>
  );
}
