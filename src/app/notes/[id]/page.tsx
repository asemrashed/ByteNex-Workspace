import { redirect } from "next/navigation";
import Link from "next/link";
import { getSessionUserWithRole, listAccessibleProjectIds } from "@/lib/project-access";
import { getNote } from "@/app/actions/notes";
import { prisma } from "@/lib/db";
import { NoteDetailClient } from "./note-detail-client";

export const dynamic = "force-dynamic";

export default async function NoteDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await getSessionUserWithRole();
  if (!actor) redirect("/login");

  const { id } = await params;

  try {
    const projectIds = await listAccessibleProjectIds(actor.id, actor.role);
    const [note, projects] = await Promise.all([
      getNote(id),
      prisma.project.findMany({
        where: { id: { in: projectIds } },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
    ]);

    const isAdmin = actor.role === "SUPER_ADMIN" || actor.role === "CO_FOUNDER";
    const canEdit = isAdmin || note.creatorId === actor.id;
    const canDelete = actor.role === "SUPER_ADMIN" || note.creatorId === actor.id;

    return (
      <NoteDetailClient
        initialNote={note}
        projects={projects}
        canEdit={canEdit}
        canDelete={canDelete}
      />
    );
  } catch (err: any) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          {err?.message || "Note not found"}
        </div>
        <Link href="/notes" className="text-sm font-medium text-[#4fa467] hover:underline">
          Back to notes
        </Link>
      </div>
    );
  }
}
