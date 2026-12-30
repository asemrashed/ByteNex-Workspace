"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LayoutGrid, List, Edit3, Trash2 } from "lucide-react";
import { deleteNote, type NoteDTO } from "@/app/actions/notes";
import { Button } from "@/components/ui/button";
import { CardActionMenu } from "@/components/ui/card-action-menu";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { cn } from "@/lib/utils";

export function NotesClient({
  notes,
  currentUserId,
  isAdmin,
}: {
  notes: NoteDTO[];
  currentUserId: string;
  isAdmin: boolean;
}) {
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [confirmDelete, setConfirmDelete] = useState<NoteDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  function handleConfirmDelete() {
    if (isPending || !confirmDelete) return;
    setError(null);
    startTransition(async () => {
      try {
        await deleteNote(confirmDelete.id);
        setConfirmDelete(null);
        router.refresh();
      } catch (err: any) {
        setConfirmDelete(null);
        setError(err?.message || "Failed to delete note");
      }
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">
          {notes.length} note{notes.length === 1 ? "" : "s"}
        </span>
        <div className="flex items-center rounded-lg border border-border bg-card p-0.5">
          <button
            type="button"
            onClick={() => setViewMode("list")}
            className={cn(
              "flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
              viewMode === "list"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted"
            )}
          >
            <List className="h-3.5 w-3.5" />
            List
          </button>
          <button
            type="button"
            onClick={() => setViewMode("grid")}
            className={cn(
              "flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
              viewMode === "grid"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted"
            )}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Grid
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {notes.length === 0 ? (
        <div className="rounded-xl border border-border bg-card py-12 text-center text-sm text-muted-foreground">
          No shared notes found.
        </div>
      ) : viewMode === "list" ? (
        <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-left text-xs font-semibold text-muted-foreground">
                <th className="p-3.5">Title</th>
                <th className="p-3.5">Visibility</th>
                <th className="p-3.5">Project</th>
                <th className="p-3.5">Created</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {notes.map((note) => {
                const canDelete = isAdmin || note.creatorId === currentUserId;
                return (
                  <tr key={note.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                    <td className="p-3.5">
                      <Link
                        href={`/notes/${note.id}`}
                        className="font-semibold text-foreground hover:text-primary hover:underline"
                      >
                        {note.title}
                      </Link>
                      <p className="line-clamp-1 max-w-sm text-xs text-muted-foreground">
                        {note.content}
                      </p>
                    </td>
                    <td className="p-3.5 text-xs text-muted-foreground">
                      {note.isPrivate ? "Private" : "Shared"}
                    </td>
                    <td className="p-3.5 text-xs text-muted-foreground">
                      {note.project?.name || "—"}
                    </td>
                    <td className="p-3.5 text-xs text-muted-foreground">
                      {new Date(note.createdAt).toLocaleDateString()}
                    </td>
                    <td className="p-3.5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          href={`/notes/${note.id}`}
                          className="inline-flex h-8 items-center rounded-md px-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <Edit3 className="mr-1 h-3.5 w-3.5" />
                          View / Edit
                        </Link>
                        {canDelete && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setConfirmDelete(note)}
                            className="h-8 px-2 text-xs text-destructive hover:text-destructive"
                          >
                            <Trash2 className="mr-1 h-3.5 w-3.5" />
                            Delete
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {notes.map((note) => {
            const canDelete = isAdmin || note.creatorId === currentUserId;
            return (
              <Link
                key={note.id}
                href={`/notes/${note.id}`}
                className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 shadow-sm transition-colors hover:border-primary"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-foreground">{note.title}</h3>
                    {canDelete && (
                      <CardActionMenu
                        onEdit={() => router.push(`/notes/${note.id}`)}
                        onDelete={() => setConfirmDelete(note)}
                      />
                    )}
                  </div>
                  <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">
                    {note.content}
                  </p>
                </div>
                <div className="mt-4 border-t border-border pt-2 text-xs text-muted-foreground">
                  {new Date(note.createdAt).toLocaleDateString()} ·{" "}
                  {note.isPrivate ? "Private" : "Shared"}
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onOpenChange={(next) => {
          if (!next) setConfirmDelete(null);
        }}
        title="Delete Note?"
        description={`Permanently delete "${confirmDelete?.title}"?`}
        confirmLabel="Delete Note"
        loading={isPending}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
