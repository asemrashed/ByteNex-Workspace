"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Trash2, Edit3, MessageSquare } from "lucide-react";
import { updateTicket, deleteTicket, type TicketDTO } from "@/app/actions/tickets";
import { addTicketComment, type TicketCommentDTO } from "@/app/actions/ticket-comments";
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

type UserOption = { id: string; name: string | null; email: string };

export function TicketDetailClient({
  initialTicket,
  initialComments,
  users,
  canManage,
  canDelete,
}: {
  initialTicket: TicketDTO;
  initialComments: TicketCommentDTO[];
  users: UserOption[];
  canManage: boolean;
  canDelete: boolean;
}) {
  const [ticket, setTicket] = useState(initialTicket);
  const [comments, setComments] = useState(initialComments);
  const [commentText, setCommentText] = useState("");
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
        const updated = await updateTicket(ticket.id, fd);
        setTicket(updated);
        setIsEditing(false);
        router.refresh();
      } catch (err: any) {
        setError(err?.message || "Failed to update ticket");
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
        await deleteTicket(ticket.id);
        setConfirmDeleteOpen(false);
        router.push("/tickets");
        router.refresh();
      } catch (err: any) {
        setConfirmDeleteOpen(false);
        setError(err?.message || "Failed to delete ticket");
      }
    });
  }

  function handleComment(e: React.FormEvent) {
    e.preventDefault();
    if (isPending || !commentText.trim()) return;
    setError(null);
    const fd = new FormData();
    fd.append("content", commentText.trim());

    startTransition(async () => {
      try {
        const created = await addTicketComment(ticket.id, fd);
        setComments((prev) => [...prev, created]);
        setCommentText("");
        router.refresh();
      } catch (err: any) {
        setError(err?.message || "Failed to post comment");
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {ticket.title}
          </h1>
          <p className="text-sm text-slate-500">
            Created by {ticket.creator?.email} on{" "}
            {new Date(ticket.createdAt).toLocaleDateString()}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/tickets"
            className="text-sm font-medium text-[#4fa467] hover:underline mr-2"
          >
            Back to tickets
          </Link>
          {canManage && (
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
              Description
            </h2>
            <p className="whitespace-pre-wrap break-words text-sm text-slate-700">
              {ticket.description || "No description provided."}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <EntityAssetsSection
              entityType="TICKET"
              entityId={ticket.id}
              title="Ticket Attachments"
            />
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <MessageSquare className="h-4 w-4 text-slate-500" />
              Comments ({comments.length})
            </h2>

            {comments.length === 0 ? (
              <p className="text-xs text-slate-400">No comments yet.</p>
            ) : (
              <div className="space-y-3">
                {comments.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-lg border border-slate-100 bg-slate-50 p-3"
                  >
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800">
                        {c.author.name || c.author.email}
                      </span>
                      <span className="text-slate-400">
                        {new Date(c.createdAt).toLocaleString("en-US", {
                          timeZone: "Asia/Dhaka",
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap text-sm text-slate-700">
                      {c.content}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleComment} className="space-y-2 pt-2">
              <Textarea
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write a comment... (use @name to mention)"
                rows={2}
              />
              <div className="flex justify-end">
                <Button
                  type="submit"
                  size="sm"
                  disabled={isPending || !commentText.trim()}
                  className="bg-[#5fb878] text-white hover:bg-[#4fa467]"
                >
                  {isPending ? "Posting..." : "Post Comment"}
                </Button>
              </div>
            </form>
          </div>
        </div>

        <div>
          <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <h2 className="mb-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Details
            </h2>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <dt className="text-slate-500">Status</dt>
                <dd className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold">
                  {ticket.status.replace("_", " ")}
                </dd>
              </div>
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <dt className="text-slate-500">Priority</dt>
                <dd className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold">
                  {ticket.priority}
                </dd>
              </div>
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <dt className="text-slate-500">Creator</dt>
                <dd className="truncate max-w-[160px]">{ticket.creator?.email}</dd>
              </div>
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <dt className="text-slate-500">Assignee</dt>
                <dd className="truncate max-w-[160px]">
                  {ticket.assignee ? ticket.assignee.email : "Unassigned"}
                </dd>
              </div>
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <dt className="text-slate-500">Created</dt>
                <dd>{new Date(ticket.createdAt).toLocaleDateString()}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Updated</dt>
                <dd>{new Date(ticket.updatedAt).toLocaleDateString()}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      {/* Edit Ticket Modal */}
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
            <DialogTitle>Edit Ticket</DialogTitle>
            <DialogDescription>Update ticket details, status, or assignee.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdate} className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="t-title">Title</Label>
              <Input id="t-title" name="title" defaultValue={ticket.title} required maxLength={255} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="t-desc">Description</Label>
              <Textarea id="t-desc" name="description" defaultValue={ticket.description || ""} rows={4} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="t-status">Status</Label>
                <Select id="t-status" name="status" defaultValue={ticket.status}>
                  <SelectOption value="OPEN">Open</SelectOption>
                  <SelectOption value="IN_PROGRESS">In Progress</SelectOption>
                  <SelectOption value="RESOLVED">Resolved</SelectOption>
                  <SelectOption value="CLOSED">Closed</SelectOption>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="t-priority">Priority</Label>
                <Select id="t-priority" name="priority" defaultValue={ticket.priority}>
                  <SelectOption value="LOW">Low</SelectOption>
                  <SelectOption value="MEDIUM">Medium</SelectOption>
                  <SelectOption value="HIGH">High</SelectOption>
                  <SelectOption value="URGENT">Urgent</SelectOption>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="t-assignee">Assignee</Label>
              <select
                id="t-assignee"
                name="assigneeId"
                defaultValue={ticket.assigneeId || ""}
                className="flex h-9 w-full rounded-md border border-input bg-white px-3 py-1 text-sm shadow-sm"
              >
                <option value="">Unassigned</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name ? `${u.name} (${u.email})` : u.email}
                  </option>
                ))}
              </select>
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
        title="Delete Ticket?"
        description={`Permanently delete "${ticket.title}" and all its comments? This cannot be undone.`}
        confirmLabel="Delete Ticket"
        loading={isPending}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
