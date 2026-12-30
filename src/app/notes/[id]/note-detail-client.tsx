"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Trash2, Edit3 } from "lucide-react";
import { updateNote, deleteNote, type NoteDTO } from "@/app/actions/notes";
import { EntityAssetsSection } from "@/components/ui/entity-assets-section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectOption } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

type ProjectOption = { id: string; name: string };

export function NoteDetailClient({
  initialNote,
  projects,
  canEdit,
  canDelete,
}: {
  initialNote: NoteDTO;
  projects: ProjectOption[];
  canEdit: boolean;
  canDelete: boolean;
}) {
  const [note, setNote] = useState(initialNote);
  const [isEditing, setIsEditing] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  function handleUpdate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending) return;
    setError(null);
    const fd = new FormData(e.currentTarget);

    startTransition(async () => {
      try {
        const updated = await updateNote(note.id, fd);
        setNote(updated);
        setIsEditing(false);
        router.refresh();
      } catch (err: any) {
        setError(err?.message || "Failed to update note");
      }
    });
  }

  function handleDelete() {
    if (isPending) return;
    setConfirmDeleteOpen(true);
  }

  function confirmDelete() {
    if (isPending) return;
    setError(null);

    startTransition(async () => {
      try {
        await deleteNote(note.id);
        setConfirmDeleteOpen(false);
        router.push("/notes");
        router.refresh();
      } catch (err: any) {
        setConfirmDeleteOpen(false);
        setError(err?.message || "Failed to delete note");
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {note.title}
          </h1>
          <p className="text-sm text-slate-500">
            {note.isPrivate ? "Private note" : "Shared note"} · Created by{" "}
            {note.creator?.email} on{" "}
            {new Date(note.createdAt).toLocaleDateString()}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/notes"
            className="text-sm font-medium text-[#4fa467] hover:underline mr-2"
          >
            Back to notes
          </Link>
          {canEdit && (
            <Button variant="outline" size="sm" onClick={() => setIsEditing(true)}>
              <Edit3 className="mr-1.5 h-3.5 w-3.5" />
              Edit
            </Button>
          )}
          {canDelete && (
            <Button
              variant="destructive"
              size="sm"
              disabled={isPending}
              onClick={handleDelete}
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
              Delete
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className="space-y-6 md:col-span-2">
          <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Content
            </h2>
            <div className="whitespace-pre-wrap break-words text-sm text-slate-700">
              {note.content}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <EntityAssetsSection
              entityType="NOTE"
              entityId={note.id}
              title="Note Attachments"
            />
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <h2 className="mb-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Details
            </h2>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <dt className="text-slate-500">Visibility</dt>
                <dd>{note.isPrivate ? "Private" : "Shared"}</dd>
              </div>
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <dt className="text-slate-500">Creator</dt>
                <dd className="truncate max-w-[160px]">{note.creator?.email}</dd>
              </div>
              {note.projectId && note.project && (
                <div className="flex justify-between border-b border-slate-100 pb-2">
                  <dt className="text-slate-500">Project</dt>
                  <dd>
                    <Link
                      href={`/projects/${note.projectId}`}
                      className="text-[#4fa467] hover:underline"
                    >
                      {note.project.name}
                    </Link>
                  </dd>
                </div>
              )}
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <dt className="text-slate-500">Created</dt>
                <dd>{new Date(note.createdAt).toLocaleDateString()}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Updated</dt>
                <dd>{new Date(note.updatedAt).toLocaleDateString()}</dd>
              </div>
            </dl>
          </div>

          {note.recipients && note.recipients.length > 0 && (
            <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Shared With
              </h2>
              <ul className="space-y-2 text-sm">
                {note.recipients.map((r) => (
                  <li
                    key={r.userId}
                    className="flex justify-between border-b border-slate-100 pb-1 last:border-0"
                  >
                    <span className="truncate">{r.user.name || r.user.email}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Edit Note Modal */}
      <Dialog
        open={isEditing}
        onOpenChange={(next) => {
          if (!next && !isPending) setIsEditing(false);
          else if (next) setIsEditing(true);
        }}
      >
        <DialogContent
          onClose={() => {
            if (!isPending) setIsEditing(false);
          }}
        >
          <DialogHeader>
            <DialogTitle>Edit Note</DialogTitle>
            <DialogDescription>Update note title, content, or visibility.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdate} className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="n-title">Title</Label>
              <Input id="n-title" name="title" defaultValue={note.title} required maxLength={255} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="n-content">Content</Label>
              <Textarea id="n-content" name="content" defaultValue={note.content} required rows={6} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="n-visibility">Visibility</Label>
                <Select
                  id="n-visibility"
                  name="isPrivate"
                  defaultValue={note.isPrivate ? "true" : "false"}
                >
                  <SelectOption value="false">Shared</SelectOption>
                  <SelectOption value="true">Private</SelectOption>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="n-project">Project</Label>
                <Select
                  id="n-project"
                  name="projectId"
                  defaultValue={note.projectId || ""}
                >
                  <SelectOption value="">No project</SelectOption>
                  {projects.map((p) => (
                    <SelectOption key={p.id} value={p.id}>
                      {p.name}
                    </SelectOption>
                  ))}
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={isPending} onClick={() => setIsEditing(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending} className="bg-[#5fb878] text-white hover:bg-[#4fa467]">
                {isPending ? "Saving..." : "Save Changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title="Delete Note?"
        description={`Permanently delete "${note.title}"? This action cannot be undone.`}
        confirmLabel="Delete Note"
        loading={isPending}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
