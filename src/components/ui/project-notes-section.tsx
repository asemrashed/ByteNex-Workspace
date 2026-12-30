"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MessageSquare, Trash2 } from "lucide-react";
import { createNote, deleteNote, getNotes, type NoteDTO } from "@/app/actions/notes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export function ProjectNotesSection({
  projectId,
  currentUserId,
  canManage,
}: {
  projectId: string;
  currentUserId: string;
  canManage: boolean;
}) {
  const [notes, setNotes] = useState<NoteDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  useEffect(() => {
    let active = true;
    getNotes()
      .then((all) => {
        if (active) {
          setNotes(all.filter((n) => n.projectId === projectId));
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err?.message || "Failed to load project notes");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [projectId]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isPending || !content.trim()) return;
    setError(null);

    const fd = new FormData();
    fd.append("title", title.trim() || "Project Note");
    fd.append("content", content.trim());
    fd.append("isPrivate", "false");
    fd.append("projectId", projectId);

    startTransition(async () => {
      try {
        const created = await createNote(fd);
        setNotes((prev) => [created, ...prev]);
        setTitle("");
        setContent("");
        router.refresh();
      } catch (err: any) {
        setError(err?.message || "Failed to post note");
      }
    });
  }

  function handleConfirmDelete() {
    if (isPending || !confirmDeleteId) return;
    const id = confirmDeleteId;
    setError(null);
    startTransition(async () => {
      try {
        await deleteNote(id);
        setNotes((prev) => prev.filter((n) => n.id !== id));
        setConfirmDeleteId(null);
        router.refresh();
      } catch (err: any) {
        setConfirmDeleteId(null);
        setError(err?.message || "Failed to delete note");
      }
    });
  }

  return (
    <div className="space-y-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <MessageSquare className="h-4 w-4 text-primary" />
        Team Notes &amp; Comments ({notes.length})
      </h3>

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-2.5 rounded-lg border border-border bg-muted/40 p-3">
        <Input
          placeholder="Note title (optional)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={255}
        />
        <Textarea
          placeholder="Write a note or update for project members..."
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={2}
          required
        />
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={isPending || !content.trim()}>
            {isPending ? "Posting..." : "Post Note"}
          </Button>
        </div>
      </form>

      {loading ? (
        <p className="text-xs text-muted-foreground">Loading project notes...</p>
      ) : notes.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No notes or comments on this project yet.
        </p>
      ) : (
        <div className="space-y-2.5">
          {notes.map((n) => {
            const canDelete = canManage || n.creatorId === currentUserId;
            return (
              <div
                key={n.id}
                className="rounded-lg border border-border bg-muted/30 p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-foreground">
                      {n.title}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {n.creator?.name || n.creator?.email} ·{" "}
                      {new Date(n.createdAt).toLocaleString("en-US", {
                        timeZone: "Asia/Dhaka",
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                  {canDelete && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-destructive hover:text-destructive"
                      onClick={() => setConfirmDeleteId(n.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm text-foreground">
                  {n.content}
                </p>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDeleteId)}
        onOpenChange={(next) => {
          if (!next) setConfirmDeleteId(null);
        }}
        title="Delete Project Note?"
        description="Remove this note permanently from the project?"
        confirmLabel="Delete Note"
        loading={isPending}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
