"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { createProject } from "@/app/actions/projects";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TiptapEditor } from "@/components/ui/tiptap-editor";
import { Select, SelectOption } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

type UserOption = { id: string; name: string | null; email: string };

export function CreateProjectButton({ users = [] }: { users?: UserOption[] }) {
  const [open, setOpen] = useState(false);
  const [description, setDescription] = useState("");
  const [editorKey, setEditorKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  function handleClose() {
    if (isPending) return;
    setOpen(false);
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending) return;
    setError(null);
    const form = e.currentTarget;
    const formData = new FormData(form);
    formData.set("description", description);

    startTransition(async () => {
      try {
        await createProject(formData);
        form.reset();
        setDescription("");
        setEditorKey((k) => k + 1);
        setOpen(false);
        router.refresh();
      } catch (err: any) {
        setError(err.message || "Failed to create project");
      }
    });
  }

  return (
    <>
      <Button
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        <Plus className="mr-1.5 h-4 w-4" />
        New Project
      </Button>

      <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : handleClose())}>
        <DialogContent onClose={handleClose} className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create Project</DialogTitle>
            <DialogDescription>
              Add a new company project. Company-wide projects are visible to all members.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4 py-2">
            {error && (
              <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                {error}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="name">Project Name</Label>
              <Input
                id="name"
                name="name"
                placeholder="e.g. Q1 Growth & Operations"
                required
                maxLength={120}
              />
            </div>

            <div className="space-y-2">
              <Label>Description</Label>
              <TiptapEditor
                key={editorKey}
                content={description}
                onChange={setDescription}
                placeholder="Write project goals, scope, checklists..."
                minHeightClass="min-h-[140px]"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="assigneeId">Assignee (Lead)</Label>
              <select
                id="assigneeId"
                name="assigneeId"
                defaultValue=""
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
              >
                <option value="">Unassigned</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name ? `${u.name} (${u.email})` : u.email}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="status">Initial Status</Label>
                <Select id="status" name="status" defaultValue="PLANNING">
                  <SelectOption value="PLANNING">Planning</SelectOption>
                  <SelectOption value="ACTIVE">Active</SelectOption>
                  <SelectOption value="ON_HOLD">On Hold</SelectOption>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="isPrivate">Visibility</Label>
                <Select id="isPrivate" name="isPrivate" defaultValue="false">
                  <SelectOption value="false">Company-wide</SelectOption>
                  <SelectOption value="true">Restricted (Members only)</SelectOption>
                </Select>
              </div>
            </div>

            <DialogFooter className="pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={handleClose}
                disabled={isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? "Creating..." : "Create Project"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
