import Link from "next/link";
import { requireUser, isManager } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, Empty } from "@/components/ui";
import { timeAgo } from "@/lib/format";
import { TaskCheck } from "./task-check";
import { NewTask } from "./new-task";
import { getT } from "@/i18n/server";
import { LOCALE } from "@/i18n";


export const metadata = { title: "Tasks" };

export default async function TasksPage() {
  const user = await requireUser();
  const { t, lang } = await getT();
  const loc = LOCALE[lang];
  const tasks = await db.task.findMany({
    where: { organizationId: user.organizationId, ...(isManager(user) ? {} : { userId: user.id }) },
    orderBy: [{ done: "asc" }, { dueAt: { sort: "asc", nulls: "last" } }],
    include: { lead: { select: { id: true, name: true } }, user: { select: { name: true } } },
    take: 300,
  });
  const open = tasks.filter((t) => !t.done);
  const done = tasks.filter((t) => t.done).slice(0, 30);
  const overdue = open.filter((t) => t.dueAt && t.dueAt < new Date()).length;
  return (
    <>
      <PageHeader title={t("tasks.title")} subtitle={t("tasks.summary", { open: open.length, overdue })} actions={<NewTask />} />
      <Card>
        {open.length === 0 ? <Empty>{t("tasks.allCaught")}</Empty> : (
          <ul className="divide-y divide-border">
            {open.map((task) => (
              <li key={task.id} className="flex items-start gap-3 py-3 text-sm">
                <TaskCheck id={task.id} done={task.done} title={task.title} />
                <div className="min-w-0 flex-1">
                  <div>{task.title}</div>
                  <div className="text-xs text-muted">
                    {task.lead && <Link className="text-brand" href={`/app/leads/${task.lead.id}`}>{task.lead.name}</Link>}
                    {task.user && isManager(user) && <> · {task.user.name}</>}
                    {task.dueAt && <span className={task.dueAt < new Date() ? " text-red-700 dark:text-red-300" : ""}> · {t("dash.due", { t: timeAgo(task.dueAt, loc) })}</span>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {done.length > 0 && (
        <Card title={t("tasks.recent")} className="mt-6">
          <ul className="space-y-2 text-sm text-muted">
            {done.map((task) => <li key={task.id} className="flex gap-3"><TaskCheck id={task.id} done={task.done} title={task.title} /><span className="line-through">{task.title}</span></li>)}
          </ul>
        </Card>
      )}
    </>
  );
}
