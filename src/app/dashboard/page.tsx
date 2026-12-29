import { redirect } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { auth } from "@/auth";
import { listAccessibleProjectIds } from "@/lib/project-access";
import { getDailyUpdates } from "@/app/actions/daily-updates";
import {
  FolderKanban,
  CheckSquare,
  AlertTriangle,
  CalendarClock,
  Activity,
  Users,
  Globe,
  Lock,
} from "lucide-react";

export const dynamic = "force-dynamic";

const DAY_MS = 24 * 60 * 60 * 1000;

const PROJECT_STATUS_LABELS: Record<string, string> = {
  PLANNING: "Planning",
  ACTIVE: "Active",
  ON_HOLD: "On Hold",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

const TASK_STATUS_LABELS: Record<string, string> = {
  BACKLOG: "Backlog",
  TO_DO: "To Do",
  IN_PROGRESS: "In Progress",
  REVIEW: "Review",
  TESTING: "Testing",
  DONE: "Done",
  BLOCKED: "Blocked",
};

function formatDhaka(date: Date) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Dhaka",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formatDhakaDateTime(date: Date) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Dhaka",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }

  const userId = session.user.id;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, role: true, isActive: true },
  });
  if (!user || !user.isActive) {
    redirect("/login");
  }

  const projectIds = await listAccessibleProjectIds(userId, user.role);

  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);
  const weekEnd = new Date(todayStart.getTime() + 7 * DAY_MS);

  // Correctly scope Project by `id` and Task by `projectId`
  const projectScope = { id: { in: projectIds } };
  const taskScope = { projectId: { in: projectIds } };
  const isCompanyAdmin =
    user.role === "SUPER_ADMIN" || user.role === "CO_FOUNDER";

  const [
    projectStatusGroups,
    taskStatusGroups,
    overdueTaskCount,
    upcomingTaskCount,
    openTaskCount,
    workloadGroups,
    recentActivity,
    recentTasks,
    todayUpdates,
  ] = await Promise.all([
    prisma.project.groupBy({
      by: ["status"],
      where: projectScope,
      _count: { _all: true },
    }),
    prisma.task.groupBy({
      by: ["status"],
      where: taskScope,
      _count: { _all: true },
    }),
    prisma.task.count({
      where: {
        ...taskScope,
        dueDate: { lt: todayStart },
        status: { not: "DONE" },
      },
    }),
    prisma.task.count({
      where: {
        ...taskScope,
        dueDate: { gte: todayStart, lte: weekEnd },
        status: { not: "DONE" },
      },
    }),
    prisma.task.count({
      where: {
        ...taskScope,
        status: { not: "DONE" },
      },
    }),
    prisma.task.groupBy({
      by: ["assigneeId"],
      where: {
        ...taskScope,
        assigneeId: { not: null },
        status: { not: "DONE" },
      },
      _count: { _all: true },
      orderBy: { _count: { assigneeId: "desc" } },
      take: 6,
    }),
    prisma.activityLog.findMany({
      where: isCompanyAdmin
        ? undefined
        : {
            OR: [
              { actorId: userId },
              { entityType: "PROJECT", entityId: { in: projectIds } },
            ],
          },
      orderBy: { createdAt: "desc" },
      take: 8,
      include: {
        actor: { select: { name: true, email: true } },
      },
    }),
    prisma.task.findMany({
      where: taskScope,
      orderBy: { createdAt: "desc" },
      take: 6,
      include: {
        project: { select: { id: true, name: true } },
        assignee: { select: { name: true, email: true } },
      },
    }),
    getDailyUpdates(),
  ]);

  const projectCount = projectStatusGroups.reduce((sum, g) => sum + g._count._all, 0);
  const taskCount = taskStatusGroups.reduce((sum, g) => sum + g._count._all, 0);
  const activeProjectCount =
    projectStatusGroups.find((g) => g.status === "ACTIVE")?._count._all ?? 0;

  const assigneeIds = workloadGroups
    .map((group) => group.assigneeId)
    .filter((id): id is string => Boolean(id));

  const assignees = assigneeIds.length
    ? await prisma.user.findMany({
        where: { id: { in: assigneeIds } },
        select: { id: true, name: true, email: true },
      })
    : [];

  const assigneeNames = new Map(assignees.map((a) => [a.id, a.name || a.email]));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Company Dashboard
          </h1>
          <p className="text-sm text-slate-500">
            Welcome back{user.name ? `, ${user.name}` : ""}. Overview of your
            workspace activity and workload.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/projects"
            className="inline-flex h-9 items-center rounded-lg bg-[#5fb878] px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#4fa467]"
          >
            View Projects
          </Link>
          <Link
            href="/tasks"
            className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50"
          >
            All Tasks
          </Link>
        </div>
      </div>

      {/* KPI cards + Team workload (inspired by ref/dashbaord.webp) */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
          <div className="flex items-center gap-4 rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700">
              <FolderKanban className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Total Projects</p>
              <p className="mt-0.5 text-2xl font-bold text-slate-900">
                {projectCount}
              </p>
              <p className="text-xs text-slate-400">
                {activeProjectCount} active
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckSquare className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Open Tasks</p>
              <p className="mt-0.5 text-2xl font-bold text-slate-900">
                {openTaskCount}
              </p>
              <p className="text-xs text-slate-400">{taskCount} total tasks</p>
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Overdue Tasks</p>
              <p className="mt-0.5 text-2xl font-bold text-slate-900">
                {overdueTaskCount}
              </p>
              <p className="text-xs text-slate-400">Past due, not Done</p>
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600">
              <CalendarClock className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Due Next 7 Days</p>
              <p className="mt-0.5 text-2xl font-bold text-slate-900">
                {upcomingTaskCount}
              </p>
              <p className="text-xs text-slate-400">Upcoming deadlines</p>
            </div>
          </div>
        </div>

        <section className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Users className="h-4 w-4 text-slate-500" />
              Team Workload
            </h2>
            <Link
              href="/users"
              className="text-xs font-medium text-[#4fa467] hover:underline"
            >
              See All
            </Link>
          </div>
          {workloadGroups.length === 0 ? (
            <p className="mt-6 text-center text-sm text-slate-400">
              No open tasks assigned right now.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {workloadGroups.map((group, idx) => {
                const name = group.assigneeId
                  ? assigneeNames.get(group.assigneeId) ?? "Unassigned"
                  : "Unassigned";
                return (
                  <li
                    key={group.assigneeId ?? "unassigned"}
                    className="flex items-center justify-between py-2.5 text-sm first:pt-0 last:pb-0"
                  >
                    <span className="truncate text-slate-700">
                      <span className="mr-2 font-medium text-slate-400">
                        {idx + 1}.
                      </span>
                      {name}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                      {group._count._all} open
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">
            Projects by Status
          </h2>
          <ul className="mt-4 space-y-3">
            {Object.entries(PROJECT_STATUS_LABELS).map(([status, label]) => {
              const count =
                projectStatusGroups.find((g) => g.status === status)?._count
                  ._all ?? 0;
              const pct = projectCount > 0 ? Math.round((count / projectCount) * 100) : 0;
              return (
                <li key={status} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-600">{label}</span>
                    <span className="font-semibold text-slate-900">{count}</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-[#5fb878]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">
            Tasks by Status
          </h2>
          <ul className="mt-4 space-y-3">
            {Object.entries(TASK_STATUS_LABELS).map(([status, label]) => {
              const count =
                taskStatusGroups.find((g) => g.status === status)?._count
                  ._all ?? 0;
              const pct = taskCount > 0 ? Math.round((count / taskCount) * 100) : 0;
              return (
                <li key={status} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-600">{label}</span>
                    <span className="font-semibold text-slate-900">{count}</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-amber-400"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Activity className="h-4 w-4 text-slate-500" />
            Recent Activity
          </h2>
          {recentActivity.length === 0 ? (
            <p className="mt-4 text-sm text-slate-400">
              No activity recorded yet.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {recentActivity.map((entry) => (
                <li key={entry.id} className="py-2.5 text-sm first:pt-0 last:pb-0">
                  <p className="font-medium text-slate-800">
                    {entry.actor.name || entry.actor.email}
                    <span className="font-normal text-slate-500">
                      {" "}
                      — {entry.action.replace(/_/g, " ").toLowerCase()}
                    </span>
                  </p>
                  <p className="text-xs text-slate-400">
                    {entry.entityType.toLowerCase()} ·{" "}
                    {formatDhaka(new Date(entry.createdAt))}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Latest Tasks</h2>
            <Link
              href="/tasks"
              className="text-xs font-medium text-[#4fa467] hover:underline"
            >
              View All
            </Link>
          </div>
          {recentTasks.length === 0 ? (
            <p className="mt-4 text-sm text-slate-400">
              No tasks in accessible projects yet.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {recentTasks.map((task) => (
                <li key={task.id} className="py-2.5 text-sm first:pt-0 last:pb-0">
                  <Link
                    href={`/projects/${task.project.id}`}
                    className="font-medium text-slate-800 hover:text-[#4fa467] hover:underline"
                  >
                    {task.title}
                  </Link>
                  <span className="text-slate-400"> — {task.project.name}</span>
                  <p className="text-xs text-slate-400">
                    {TASK_STATUS_LABELS[task.status] ?? task.status}
                    {task.assignee
                      ? ` · ${task.assignee.name || task.assignee.email}`
                      : " · Unassigned"}
                    {task.dueDate
                      ? ` · due ${formatDhakaDateTime(new Date(task.dueDate))}`
                      : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Team Daily Updates (visibility enforced server-side) */}
      <section className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Team Daily Updates (Today)
          </h2>
          <Link
            href="/daily-updates"
            className="text-xs font-medium text-[#4fa467] hover:underline"
          >
            Submit / View All
          </Link>
        </div>
        {todayUpdates.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">
            No daily updates submitted yet today.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {todayUpdates.slice(0, 6).map((u) => (
              <div
                key={u.id}
                className="rounded-lg border border-slate-100 bg-slate-50/70 p-3.5 text-sm"
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="truncate font-semibold text-slate-800">
                    {u.user?.name || u.user?.email}
                  </span>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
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
                <p className="line-clamp-2 text-xs text-slate-600">{u.workingOn}</p>
                {u.blockers && (
                  <p className="mt-1 line-clamp-1 text-[11px] text-rose-600">
                    Blocker: {u.blockers}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
