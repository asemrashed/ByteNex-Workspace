import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUserWithRole } from "@/lib/project-access";
import { listProjects } from "@/app/actions/projects";
import { CreateProjectButton } from "./create-project-button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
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

  const data = await listProjects(page, 12, search, status);

  const statusVariant: Record<string, "default" | "secondary" | "destructive" | "outline" | "success" | "warning"> = {
    PLANNING: "outline",
    ACTIVE: "success",
    ON_HOLD: "warning",
    COMPLETED: "default",
    CANCELLED: "destructive",
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Projects</h1>
          <p className="text-sm text-muted-foreground">
            Manage company projects, assignees, and progress.
          </p>
        </div>
        <CreateProjectButton />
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
          className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm sm:w-48"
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

      {data.items.length === 0 ? (
        <Card className="p-12 text-center">
          <CardTitle className="text-base font-medium">No projects found</CardTitle>
          <CardDescription className="mt-1">
            Get started by creating a new project.
          </CardDescription>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.items.map((project) => (
              <Link key={project.id} href={`/projects/${project.id}`} className="group block">
                <Card className="h-full border-slate-200/80 shadow-sm transition-shadow hover:shadow-md">
                  <CardHeader>
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="line-clamp-1 text-base group-hover:text-[#4fa467]">
                        {project.name}
                      </CardTitle>
                      <Badge variant={statusVariant[project.status] || "outline"}>
                        {project.status.replace("_", " ")}
                      </Badge>
                    </div>
                    <CardDescription className="line-clamp-2 min-h-[40px]">
                      {project.description || "No description provided."}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center justify-between border-t pt-2 text-xs text-muted-foreground">
                      <span>{project.isPrivate ? "Restricted" : "Company-wide"}</span>
                      <span>Created {new Date(project.createdAt).toLocaleDateString()}</span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>

          {data.total > data.pageSize && (
            <div className="flex items-center justify-between pt-2 text-sm">
              <span className="text-xs text-slate-500">
                Page {data.page} of {Math.ceil(data.total / data.pageSize)} ({data.total} total)
              </span>
              <div className="flex items-center gap-2">
                {data.page > 1 && (
                  <Link
                    href={`/projects?page=${data.page - 1}${search ? `&search=${encodeURIComponent(search)}` : ""}${status ? `&status=${encodeURIComponent(status)}` : ""}`}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Previous
                  </Link>
                )}
                {data.page * data.pageSize < data.total && (
                  <Link
                    href={`/projects?page=${data.page + 1}${search ? `&search=${encodeURIComponent(search)}` : ""}${status ? `&status=${encodeURIComponent(status)}` : ""}`}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Next
                  </Link>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}