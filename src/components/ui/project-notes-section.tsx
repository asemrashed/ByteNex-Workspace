"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MessageSquare, Trash2 } from "lucide-react";
import { createNote, deleteNote, getNotes, type NoteDTO } from "@/app/actions/notes";
import { TiptapEditor } from "@/components/ui/tiptap-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  const [html, setHtml] = useState("");
  const [editorKey, setEditorKey] = useState(0);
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

  const plainTextLength = html.replace(/<[^>]+>/g, "").trim().length;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isPending || plainTextLength === 0) return;
    setError(null);

    const fd = new FormData();
    fd.append("title", title.trim() || "Project Note");
    fd.append("content", html);
    fd.append("isPrivate", "false");
    fd.append("projectId", projectId);

    startTransition(async () => {
      try {
        const created = await createNote(fd);
        setNotes((prev) => [created, ...prev]);
        setTitle("");
        setHtml("");
        setEditorKey((k) => k + 1);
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
    <div className="w-full rounded-xl border border-border bg-card p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
          <MessageSquare className="h-4 w-4 text-primary" />
          Team Notes &amp; Discussion ({notes.length})
        </h2>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
          {error}
        </div>
      )}

      {/* Full-width single container: Editor (left) | Notes list (right) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Tiptap Editor */}
        <form onSubmit={handleSubmit} className="space-y-3 lg:col-span-7">
          <Input
            placeholder="Note title (optional)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={255}
          />
          <TiptapEditor
            key={editorKey}
            content={html}
            onChange={setHtml}
            placeholder="Write a rich note with headings, highlights, links, or images..."
            minHeightClass="min-h-[240px]"
          />
          <div className="flex justify-end">
            <Button type="submit" disabled={isPending || plainTextLength === 0}>
              {isPending ? "Posting..." : "Post Note"}
            </Button>
          </div>
        </form>

        {/* Right: Notes List */}
        <div className="flex max-h-[420px] flex-col space-y-2.5 overflow-y-auto pr-1 lg:col-span-5">
          {loading ? (
            <p className="text-xs text-muted-foreground">Loading notes...</p>
          ) : notes.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
              No project notes yet. Write one using the editor on the left.
            </div>
          ) : (
            notes.map((n) => {
              const canDelete = canManage || n.creatorId === currentUserId;
              return (
                <div
                  key={n.id}
                  className="rounded-lg border border-border bg-muted/30 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">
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
                        className="h-7 w-7 shrink-0 text-destructive hover:text-destructive"
                        onClick={() => setConfirmDeleteId(n.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                  <div
                    className="tiptap-content mt-2 text-sm text-foreground"
                    dangerouslySetInnerHTML={{ __html: n.content }}
                  />
                </div>
              );
            })
          )}
        </div>
      </div>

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
