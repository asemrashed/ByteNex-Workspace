import { getNotes } from "@/app/actions/notes";
import Link from "next/link";

export default async function NotesPage() {
  let notes: Awaited<ReturnType<typeof getNotes>> = [];
  try {
    notes = await getNotes();
  } catch (err) {
    // handle error
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Shared Notes</h1>
          <p className="text-sm text-muted-foreground">Company and personal notes.</p>
        </div>
        <Link
          href="/notes/new"
          className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow hover:bg-primary/90"
        >
          Create Note
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {notes.length === 0 ? (
          <div className="py-12 text-center text-sm text-muted-foreground col-span-full">
            No shared notes found.
          </div>
        ) : (
          notes.map((note) => (
            <Link key={note.id} href={`/notes/${note.id}`} className="block rounded-lg border bg-card p-6 shadow-sm hover:border-primary transition-colors">
              <h3 className="font-semibold">{note.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground line-clamp-3">{note.content}</p>
              <div className="mt-4 text-xs text-muted-foreground">
                {new Date(note.createdAt).toLocaleDateString()} • {note.isPrivate ? "Private" : "Shared"}
              </div>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
