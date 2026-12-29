import { listUserOptions, listAccessibleProjectIds, getSessionUserWithRole } from "@/lib/project-access";
import { NoteCreateForm } from "./note-create-form";

export default async function NoteNewPage() {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Create Note</h1>
            <p className="text-sm text-muted-foreground">
              Create a new note and optionally share it with team members.
            </p>
          </div>
        </div>
        <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          You must be signed in.
        </div>
      </div>
    );
  }

  const [recipients, projectIds] = await Promise.all([
    listUserOptions(),
    listAccessibleProjectIds(actor.id, actor.role),
  ]);

  // Fetch project names for the select options
  const { prisma } = await import("@/lib/db");
  const projectList = await prisma.project.findMany({
    where: { id: { in: projectIds } },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Create Note</h1>
          <p className="text-sm text-muted-foreground">
            Create a new note and optionally share it with team members.
          </p>
        </div>
      </div>

      <NoteCreateForm recipients={recipients} projects={projectList} />
    </div>
  );
}
