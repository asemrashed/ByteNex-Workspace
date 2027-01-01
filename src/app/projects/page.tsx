import { redirect } from "next/navigation";
import { getSessionUserWithRole, listUserOptions } from "@/lib/project-access";
import { isCompanyAdminRole } from "@/lib/roles";
import { listProjects } from "@/app/actions/projects";
import { CreateProjectButton } from "./create-project-button";
import { ProjectsClient } from "./projects-client";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const user = await getSessionUserWithRole();
  if (!user) redirect("/login");

  const [data, users] = await Promise.all([
    listProjects(1, 100),
    listUserOptions(),
  ]);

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

      <ProjectsClient
        projects={data.items}
        users={users}
        canManageAll={isCompanyAdminRole(user.role)}
      />
    </div>
  );
}
