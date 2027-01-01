import { redirect } from "next/navigation";
import Link from "next/link";
import { Globe, Lock, CheckSquare, Ticket, FileText, Bell, CalendarClock } from "lucide-react";
import { prisma } from "@/lib/db";
import { getDailyUpdates } from "@/app/actions/daily-updates";
import { getNotificationsForUser } from "@/lib/notifications";
import { getSessionUserWithRole } from "@/lib/project-access";
import { PersonalWorkspaceClient } from "./personal-workspace-client";

export const dynamic = "force-dynamic";

export default async function PersonalDashboardPage() {
  const actor = await getSessionUserWithRole();
  if (!actor) redirect("/login");

  const now = new Date();
  const weekAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const [
    priorityTasks,
    assignedProjectsRaw,
    assignedTasksCount,
    assignedTickets,
    createdTickets,
    sharedNotes,
    upcomingDeadlinesCount,
    updates,
    notifications,
    recentActivity,
  ] = await Promise.all([
    prisma.task.findMany({
      where: {
        assigneeId: actor.id,
        status: { not: "DONE" },
        priority: { in: ["URGENT", "HIGH"] },
      },
      include: { project: { select: { id: true, name: true } } },
      orderBy: [{ priority: "desc" }, { dueDate: "asc" }, { createdAt: "desc" }],
      take: 5,
    }),
    prisma.project.findMany({
      where: {
        OR: [
          { assigneeId: actor.id },
          { members: { some: { userId: actor.id } } },
        ],
      },
      select: {
        id: true,
        name: true,
        status: true,
        assigneeId: true,
        tasks: { select: { status: true } },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.task.count({
      where: { assigneeId: actor.id, status: { not: "DONE" } },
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
    prisma.task.count({
      where: {
        assigneeId: actor.id,
        status: { not: "DONE" },
        dueDate: { gte: now, lte: weekAhead },
      },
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

  const assignedProjects = assignedProjectsRaw.map((p) => ({
    id: p.id,
    name: p.name,
    status: p.status,
    totalTasks: p.tasks.length,
    doneTasks: p.tasks.filter((t) => t.status === "DONE").length,
    isLead: p.assigneeId === actor.id,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            My Workspace
          </h1>
          <p className="text-sm text-muted-foreground">
            Your urgent tasks, assigned projects, notes, and scratchpad board.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/daily-updates"
            className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90"
          >
            Daily Updates
          </Link>
          <Link
            href="/notifications"
            className="inline-flex h-9 items-center rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground shadow-sm hover:bg-muted"
          >
            Notifications ({unreadCount})
          </Link>
        </div>
      </div>

      {/* KPI Row (2 per row on mobile) */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <div className="min-w-0 rounded-xl border border-border bg-card p-3.5 shadow-sm sm:p-4">
          <div className="flex items-center gap-1.5 truncate text-[11px] font-medium text-muted-foreground sm:gap-2 sm:text-xs">
            <CheckSquare className="h-3.5 w-3.5 shrink-0 text-primary sm:h-4 sm:w-4" />
            <span className="truncate">Open Tasks</span>
          </div>
          <p className="mt-1 text-xl font-bold text-foreground sm:mt-1.5 sm:text-2xl">
            {assignedTasksCount}
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-border bg-card p-3.5 shadow-sm sm:p-4">
          <div className="flex items-center gap-1.5 truncate text-[11px] font-medium text-muted-foreground sm:gap-2 sm:text-xs">
            <Ticket className="h-3.5 w-3.5 shrink-0 text-amber-500 sm:h-4 sm:w-4" />
            <span className="truncate">Assigned Tickets</span>
          </div>
          <p className="mt-1 text-xl font-bold text-foreground sm:mt-1.5 sm:text-2xl">
            {assignedTickets.length}
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-border bg-card p-3.5 shadow-sm sm:p-4">
          <div className="flex items-center gap-1.5 truncate text-[11px] font-medium text-muted-foreground sm:gap-2 sm:text-xs">
            <CalendarClock className="h-3.5 w-3.5 shrink-0 text-blue-500 sm:h-4 sm:w-4" />
            <span className="truncate">Due Next 7d</span>
          </div>
          <p className="mt-1 text-xl font-bold text-foreground sm:mt-1.5 sm:text-2xl">
            {upcomingDeadlinesCount}
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-border bg-card p-3.5 shadow-sm sm:p-4">
          <div className="flex items-center gap-1.5 truncate text-[11px] font-medium text-muted-foreground sm:gap-2 sm:text-xs">
            <Bell className="h-3.5 w-3.5 shrink-0 text-rose-500 sm:h-4 sm:w-4" />
            <span className="truncate">Unread Alerts</span>
          </div>
          <p className="mt-1 text-xl font-bold text-foreground sm:mt-1.5 sm:text-2xl">
            {unreadCount}
          </p>
        </div>
      </div>

      {/* Main 2-column Workspace (Urgent Tasks → Assigned Projects | Right Scratchpad Board) */}
      <PersonalWorkspaceClient
        userId={actor.id}
        priorityTasks={priorityTasks.map((t) => ({
          id: t.id,
          title: t.title,
          description: t.description,
          status: t.status,
          priority: t.priority,
          dueDate: t.dueDate ? t.dueDate.toISOString() : null,
          project: t.project,
        }))}
        assignedProjects={assignedProjects}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {/* Tickets */}
          <section className="rounded-xl border border-border bg-card p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">My Tickets</h2>
              <Link href="/tickets" className="text-xs font-medium text-primary hover:underline">
                View All
              </Link>
            </div>
            {assignedTickets.length === 0 && createdTickets.length === 0 ? (
              <p className="text-xs text-muted-foreground">No tickets yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {[...assignedTickets, ...createdTickets]
                  .filter((t, i, arr) => arr.findIndex((x) => x.id === t.id) === i)
                  .slice(0, 5)
                  .map((ticket) => (
                    <li key={ticket.id} className="py-2 text-xs first:pt-0 last:pb-0">
                      <Link
                        href={`/tickets/${ticket.id}`}
                        className="font-medium text-foreground hover:text-primary hover:underline"
                      >
                        {ticket.title}
                      </Link>
                      <p className="text-[11px] text-muted-foreground">
                        {ticket.status.replace("_", " ")} · {ticket.priority}
                      </p>
                    </li>
                  ))}
              </ul>
            )}
          </section>

          {/* Shared Notes */}
          <section className="rounded-xl border border-border bg-card p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <FileText className="h-4 w-4 text-muted-foreground" />
                Notes
              </h2>
              <Link href="/notes" className="text-xs font-medium text-primary hover:underline">
                View All
              </Link>
            </div>
            {sharedNotes.length === 0 ? (
              <p className="text-xs text-muted-foreground">No notes shared yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {sharedNotes.map((n) => (
                  <li key={n.id} className="py-2 text-xs first:pt-0 last:pb-0">
                    <Link
                      href={`/notes/${n.id}`}
                      className="font-medium text-foreground hover:text-primary hover:underline"
                    >
                      {n.title}
                    </Link>
                    <p className="text-[11px] text-muted-foreground">
                      {n.isPrivate ? "Private" : "Shared"} ·{" "}
                      {new Date(n.updatedAt).toLocaleDateString()}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Today's Updates & Activity */}
        <div className="grid gap-4 sm:grid-cols-2">
          <section className="rounded-xl border border-border bg-card p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">
                Today&apos;s Updates
              </h2>
              <Link href="/daily-updates" className="text-xs font-medium text-primary hover:underline">
                Open
              </Link>
            </div>
            {updates.length === 0 ? (
              <p className="text-xs text-muted-foreground">No updates yet today.</p>
            ) : (
              <div className="space-y-2.5">
                {updates.slice(0, 4).map((u) => (
                  <div key={u.id} className="border-b border-border pb-2 last:border-0">
                    <div className="mb-0.5 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-foreground">
                        {u.user?.name || "Team Member"}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[10px] text-muted-foreground">
                        {u.visibility === "ADMINS_ONLY" ? (
                          <Lock className="h-2.5 w-2.5" />
                        ) : (
                          <Globe className="h-2.5 w-2.5" />
                        )}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-[11px] text-muted-foreground">{u.workingOn}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-border bg-card p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold text-foreground">
              My Recent Activity
            </h2>
            {recentActivity.length === 0 ? (
              <p className="text-xs text-muted-foreground">No recent activity yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {recentActivity.map((a) => (
                  <li key={a.id} className="py-1.5 text-xs first:pt-0 last:pb-0">
                    <span className="font-medium text-foreground">
                      {a.action.replace(/_/g, " ").toLowerCase()}
                    </span>{" "}
                    <span className="text-muted-foreground">
                      · {new Date(a.createdAt).toLocaleDateString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </PersonalWorkspaceClient>
    </div>
  );
}
