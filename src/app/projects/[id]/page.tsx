import { redirect } from "next/navigation";
import { getSessionUserWithRole } from "@/lib/project-access";
import { getProject, listUsersForAssignment } from "@/app/actions/projects";
import { getProjectTasks } from "@/app/actions/project-tasks";
import { ProjectDetailView } from "./project-detail-view";
import { AppError } from "@/lib/auth-utils";

export const dynamic = "force-dynamic";

export default async function ProjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getSessionUserWithRole();
  if (!user) redirect("/login");

  try {
    const [project, allUsers, tasks] = await Promise.all([
      getProject(id),
      listUsersForAssignment(),
      getProjectTasks(id),
    ]);

    const membership = project.members.find((m) => m.userId === user.id);
    const canManage =
      user.role === "SUPER_ADMIN" ||
      user.role === "ADMIN" ||
      membership?.role === "ADMIN";

    return (
      <ProjectDetailView
        project={project}
        tasks={tasks}
        allUsers={allUsers}
        currentUserId={user.id}
        canManage={canManage}
      />
    );
  } catch (err: any) {
    if (err instanceof AppError && err.status === 404) {
      return (
        <div className="flex h-64 items-center justify-center">
          <p className="text-muted-foreground">
            Project not found or you don&apos;t have access.
          </p>
        </div>
      );
    }
    throw err;
  }
}
