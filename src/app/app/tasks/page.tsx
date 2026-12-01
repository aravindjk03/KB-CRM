import Link from "next/link";
import { requireUser, isManager } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, Empty } from "@/components/ui";
import { timeAgo } from "@/lib/format";
import { TaskCheck } from "./task-check";
import { NewTask } from "./new-task";

export const metadata = { title: "Tasks" };

export default async function TasksPage() {
  const user = await requireUser();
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
      <PageHeader title="Tasks" subtitle={`${open.length} open · ${overdue} overdue`} actions={<NewTask />} />
      <Card>
        {open.length === 0 ? <Empty>All caught up.</Empty> : (
          <ul className="divide-y divide-border">
            {open.map((t) => (
              <li key={t.id} className="flex items-start gap-3 py-3 text-sm">
                <TaskCheck id={t.id} done={t.done} />
                <div className="min-w-0 flex-1">
                  <div>{t.title}</div>
                  <div className="text-xs text-muted">
                    {t.lead && <Link className="text-brand" href={`/app/leads/${t.lead.id}`}>{t.lead.name}</Link>}
                    {t.user && isManager(user) && <> · {t.user.name}</>}
                    {t.dueAt && <span className={t.dueAt < new Date() ? " text-red-600" : ""}> · due {timeAgo(t.dueAt)}</span>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {done.length > 0 && (
        <Card title="Recently completed" className="mt-6">
          <ul className="space-y-2 text-sm text-muted">
            {done.map((t) => <li key={t.id} className="flex gap-3"><TaskCheck id={t.id} done={t.done} /><span className="line-through">{t.title}</span></li>)}
          </ul>
        </Card>
      )}
    </>
  );
}
