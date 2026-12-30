import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUserWithRole, listUserOptions } from "@/lib/project-access";
import { isCompanyAdminRole } from "@/lib/roles";
import { listProjects } from "@/app/actions/projects";
import { CreateProjectButton } from "./create-project-button";
import { ProjectsClient } from "./projects-client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; search?: string; status?: string }>;
}) {
  const user = await getSessionUserWithRole();
  if (!user) redirect("/login");

  const resolvedParams = await searchParams;
  const page = Number(resolvedParams.page) || 1;
  const search = resolvedParams.search || "";
  const status = resolvedParams.status || "";

  const [data, users] = await Promise.all([
    listProjects(page, 12, search, status),
    listUserOptions(),
  ]);

  const canManageAll = isCompanyAdminRole(user.role);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Projects</h1>
          <p className="text-sm text-muted-foreground">
            Manage company projects, assignees, and progress.
          </p>
        </div>
        <CreateProjectButton users={users} />
      </div>

      <form method="GET" className="flex flex-col gap-3 sm:flex-row">
        <Input
          name="search"
          placeholder="Search projects..."
          defaultValue={search}
          className="sm:max-w-xs"
        />
        <select
          name="status"
          defaultValue={status}
          className="flex h-9 w-full rounded-md border border-input bg-card px-3 py-1 text-sm shadow-sm sm:w-48"
        >
          <option value="">All statuses</option>
          <option value="PLANNING">Planning</option>
          <option value="ACTIVE">Active</option>
          <option value="ON_HOLD">On Hold</option>
          <option value="COMPLETED">Completed</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
        <Button type="submit" variant="secondary" className="sm:w-auto">
          Filter
        </Button>
      </form>

      <ProjectsClient
        projects={data.items}
        users={users}
        canManageAll={canManageAll}
      />

      {data.total > data.pageSize && (
        <div className="flex items-center justify-between pt-2 text-sm">
          <span className="text-xs text-muted-foreground">
            Page {data.page} of {Math.ceil(data.total / data.pageSize)} ({data.total} total)
          </span>
          <div className="flex items-center gap-2">
            {data.page > 1 && (
              <Link
                href={`/projects?page=${data.page - 1}${search ? `&search=${encodeURIComponent(search)}` : ""}${status ? `&status=${encodeURIComponent(status)}` : ""}`}
                className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
              >
                Previous
              </Link>
            )}
            {data.page * data.pageSize < data.total && (
              <Link
                href={`/projects?page=${data.page + 1}${search ? `&search=${encodeURIComponent(search)}` : ""}${status ? `&status=${encodeURIComponent(status)}` : ""}`}
                className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
              >
                Next
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
