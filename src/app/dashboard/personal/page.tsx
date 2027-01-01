import { redirect } from "next/navigation";
import Link from "next/link";
import { Globe, Lock, CheckSquare, Ticket, FileText, Bell, CalendarClock } from "lucide-react";
import { prisma } from "@/lib/db";
import { getDailyUpdates } from "@/app/actions/daily-updates";
import { getNotificationsForUser } from "@/lib/notifications";
import { getSessionUserWithRole } from "@/lib/project-access";

export const dynamic = "force-dynamic";

export default async function PersonalDashboardPage() {
  const actor = await getSessionUserWithRole();
  if (!actor) redirect("/login");

  const now = new Date();
  const weekAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const [
    assignedTasks,
    createdTasks,
    assignedTickets,
    createdTickets,
    sharedNotes,
    upcomingDeadlines,
    updates,
    notifications,
    recentActivity,
  ] = await Promise.all([
    prisma.task.findMany({
      where: { assigneeId: actor.id, status: { not: "DONE" } },
      include: { project: { select: { id: true, name: true } } },
      orderBy: [{ dueDate: "asc" }, { updatedAt: "desc" }],
      take: 6,
    }),
    prisma.task.findMany({
      where: { creatorId: actor.id, NOT: { assigneeId: actor.id } },
      include: {
        project: { select: { id: true, name: true } },
        assignee: { select: { name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
    prisma.ticket.findMany({
      where: { assigneeId: actor.id, status: { notIn: ["RESOLVED", "CLOSED"] } },
      orderBy: { updatedAt: "desc" },
      take: 5,
    }),
    prisma.ticket.findMany({
      where: { creatorId: actor.id },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.note.findMany({
      where: {
        OR: [
          { creatorId: actor.id },
          { recipients: { some: { userId: actor.id } } },
        ],
      },
      orderBy: { updatedAt: "desc" },
      take: 5,
    }),
    prisma.task.findMany({
      where: {
        assigneeId: actor.id,
        status: { not: "DONE" },
        dueDate: { gte: now, lte: weekAhead },
      },
      include: { project: { select: { id: true, name: true } } },
      orderBy: { dueDate: "asc" },
      take: 5,
    }),
    getDailyUpdates(),
    getNotificationsForUser(actor.id),
    prisma.activityLog.findMany({
      where: { actorId: actor.id },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
  ]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            My Workspace
          </h1>
          <p className="text-sm text-slate-500">
            Your assigned tasks, tickets, shared notes, deadlines, and updates.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/daily-updates"
            className="inline-flex h-9 items-center rounded-lg bg-[#5fb878] px-4 text-sm font-medium text-white shadow-sm hover:bg-[#4fa467]"
          >
            Submit Daily Update
          </Link>
          <Link
            href="/notifications"
            className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
          >
            Notifications ({unreadCount})
          </Link>
        </div>
      </div>

      {/* KPI Row (2 per row on mobile) */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <div className="min-w-0 rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-sm sm:p-4">
          <div className="flex items-center gap-1.5 truncate text-[11px] font-medium text-slate-500 sm:gap-2 sm:text-xs">
            <CheckSquare className="h-3.5 w-3.5 shrink-0 text-primary sm:h-4 sm:w-4" />
            <span className="truncate">Open Tasks</span>
          </div>
          <p className="mt-1 text-xl font-bold text-slate-900 sm:mt-1.5 sm:text-2xl">
            {assignedTasks.length}
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-sm sm:p-4">
          <div className="flex items-center gap-1.5 truncate text-[11px] font-medium text-slate-500 sm:gap-2 sm:text-xs">
            <Ticket className="h-3.5 w-3.5 shrink-0 text-amber-500 sm:h-4 sm:w-4" />
            <span className="truncate">Assigned Tickets</span>
          </div>
          <p className="mt-1 text-xl font-bold text-slate-900 sm:mt-1.5 sm:text-2xl">
            {assignedTickets.length}
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-sm sm:p-4">
          <div className="flex items-center gap-1.5 truncate text-[11px] font-medium text-slate-500 sm:gap-2 sm:text-xs">
            <CalendarClock className="h-3.5 w-3.5 shrink-0 text-blue-500 sm:h-4 sm:w-4" />
            <span className="truncate">Due Next 7d</span>
          </div>
          <p className="mt-1 text-xl font-bold text-slate-900 sm:mt-1.5 sm:text-2xl">
            {upcomingDeadlines.length}
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-sm sm:p-4">
          <div className="flex items-center gap-1.5 truncate text-[11px] font-medium text-slate-500 sm:gap-2 sm:text-xs">
            <Bell className="h-3.5 w-3.5 shrink-0 text-rose-500 sm:h-4 sm:w-4" />
            <span className="truncate">Unread Alerts</span>
          </div>
          <p className="mt-1 text-xl font-bold text-slate-900 sm:mt-1.5 sm:text-2xl">
            {unreadCount}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Assigned Tasks */}
        <section className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Assigned to Me
            </h2>
            <Link href={`/tasks?assignee=${actor.id}`} className="text-xs font-medium text-primary hover:underline">
              View All
            </Link>
          </div>
          {assignedTasks.length === 0 ? (
            <p className="text-sm text-slate-400">No open tasks assigned to you.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {assignedTasks.map((t) => (
                <li key={t.id} className="py-2.5 text-sm first:pt-0 last:pb-0">
                  <Link
                    href={`/projects/${t.project.id}`}
                    className="font-medium text-slate-800 hover:text-[#4fa467] hover:underline"
                  >
                    {t.title}
                  </Link>
                  <p className="text-xs text-slate-400">
                    {t.project.name} · {t.status.replace("_", " ")} · {t.priority}
                    {t.dueDate ? ` · due ${new Date(t.dueDate).toLocaleDateString()}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Tasks Created for Others */}
        <section className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">
            Tasks I Created for Others
          </h2>
          {createdTasks.length === 0 ? (
            <p className="text-sm text-slate-400">No delegated tasks yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {createdTasks.map((t) => (
                <li key={t.id} className="py-2.5 text-sm first:pt-0 last:pb-0">
                  <Link
                    href={`/projects/${t.project.id}`}
                    className="font-medium text-slate-800 hover:text-[#4fa467] hover:underline"
                  >
                    {t.title}
                  </Link>
                  <p className="text-xs text-slate-400">
                    {t.assignee ? `→ ${t.assignee.name || t.assignee.email}` : "Unassigned"} ·{" "}
                    {t.status.replace("_", " ")}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Tickets */}
        <section className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">My Tickets</h2>
            <Link href="/tickets" className="text-xs font-medium text-[#4fa467] hover:underline">
              View All
            </Link>
          </div>
          {assignedTickets.length === 0 && createdTickets.length === 0 ? (
            <p className="text-sm text-slate-400">No tickets yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {[...assignedTickets, ...createdTickets]
                .filter((t, i, arr) => arr.findIndex((x) => x.id === t.id) === i)
                .slice(0, 6)
                .map((ticket) => (
                  <li key={ticket.id} className="py-2.5 text-sm first:pt-0 last:pb-0">
                    <Link
                      href={`/tickets/${ticket.id}`}
                      className="font-medium text-slate-800 hover:text-[#4fa467] hover:underline"
                    >
                      {ticket.title}
                    </Link>
                    <p className="text-xs text-slate-400">
                      {ticket.status.replace("_", " ")} · {ticket.priority}
                      {ticket.assigneeId === actor.id ? " · Assigned to me" : " · Created by me"}
                    </p>
                  </li>
                ))}
            </ul>
          )}
        </section>

        {/* Shared Notes */}
        <section className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <FileText className="h-4 w-4 text-slate-400" />
              Shared &amp; Personal Notes
            </h2>
            <Link href="/notes" className="text-xs font-medium text-[#4fa467] hover:underline">
              View All
            </Link>
          </div>
          {sharedNotes.length === 0 ? (
            <p className="text-sm text-slate-400">No notes shared with you yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {sharedNotes.map((n) => (
                <li key={n.id} className="py-2.5 text-sm first:pt-0 last:pb-0">
                  <Link
                    href={`/notes/${n.id}`}
                    className="font-medium text-slate-800 hover:text-[#4fa467] hover:underline"
                  >
                    {n.title}
                  </Link>
                  <p className="text-xs text-slate-400">
                    {n.isPrivate ? "Private" : "Shared"} ·{" "}
                    {new Date(n.updatedAt).toLocaleDateString()}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Team Daily Updates & Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Today&apos;s Daily Updates
            </h2>
            <Link href="/daily-updates" className="text-xs font-medium text-[#4fa467] hover:underline">
              Open Updates
            </Link>
          </div>
          {updates.length === 0 ? (
            <p className="text-sm text-slate-400">No updates visible for today.</p>
          ) : (
            <div className="space-y-3">
              {updates.slice(0, 5).map((u) => (
                <div key={u.id} className="border-b border-slate-100 pb-3 last:border-b-0">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-800">
                      {u.user?.name || u.user?.email}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        u.visibility === "ADMINS_ONLY"
                          ? "bg-amber-50 text-amber-700"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {u.visibility === "ADMINS_ONLY" ? (
                        <>
                          <Lock className="h-2.5 w-2.5" /> Admins
                        </>
                      ) : (
                        <>
                          <Globe className="h-2.5 w-2.5" /> Public
                        </>
                      )}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">{u.workingOn}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">
            My Recent Activity
          </h2>
          {recentActivity.length === 0 ? (
            <p className="text-sm text-slate-400">No recent activity yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentActivity.map((a) => (
                <li key={a.id} className="py-2 text-xs first:pt-0 last:pb-0">
                  <span className="font-medium text-slate-700">
                    {a.action.replace(/_/g, " ").toLowerCase()}
                  </span>{" "}
                  <span className="text-slate-400">
                    · {a.entityType.toLowerCase()} ·{" "}
                    {new Date(a.createdAt).toLocaleDateString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
