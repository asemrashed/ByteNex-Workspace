import { redirect } from "next/navigation";
import Link from "next/link";
import { Plus } from "lucide-react";
import { getSessionUserWithRole } from "@/lib/project-access";
import { isCompanyAdminRole } from "@/lib/roles";
import { getNotes } from "@/app/actions/notes";
import { NotesClient } from "./notes-client";

export const dynamic = "force-dynamic";

export default async function NotesPage() {
  const actor = await getSessionUserWithRole();
  if (!actor) redirect("/login");

  const notes = await getNotes();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Shared Notes
          </h1>
          <p className="text-sm text-muted-foreground">
            Company and personal notes.
          </p>
        </div>
        <Link
          href="/notes/new"
          className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90"
        >
          <Plus className="mr-1.5 h-4 w-4" />
          Create Note
        </Link>
      </div>

      <NotesClient
        notes={notes}
        currentUserId={actor.id}
        isAdmin={isCompanyAdminRole(actor.role)}
      />
    </div>
  );
}
