"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createNote } from "@/app/actions/notes";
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

type UserOption = {
  id: string;
  name: string | null;
  email: string;
  role: string;
};

type ProjectOption = {
  id: string;
  name: string;
};

interface NoteCreateFormProps {
  recipients: UserOption[];
  projects: ProjectOption[];
}

export function NoteCreateForm({ recipients, projects }: NoteCreateFormProps) {
  const [open, setOpen] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  function handleClose() {
    if (isPending) return;
    setOpen(false);
    router.push("/notes");
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending) return;
    setError(null);
    const formData = new FormData(e.currentTarget);

    startTransition(async () => {
      try {
        await createNote(formData);
        setOpen(false);
        router.push("/notes");
        router.refresh();
      } catch (err: any) {
        setError(err.message || "Failed to create note");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (!next ? handleClose() : setOpen(true))}>
      <DialogContent onClose={handleClose}>
        <DialogHeader>
          <DialogTitle>Create Note</DialogTitle>
          <DialogDescription>
            Create a new note and optionally share it with team members.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          {error && (
            <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="title">Note Title</Label>
            <Input
              id="title"
              name="title"
              placeholder="e.g. Meeting notes"
              required
              maxLength={255}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="content">Content</Label>
            <Textarea
              id="content"
              name="content"
              placeholder="Write your note content..."
              rows={5}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="isPrivate">Visibility</Label>
              <Select id="isPrivate" name="isPrivate" defaultValue="false">
                <SelectOption value="false">Shared</SelectOption>
                <SelectOption value="true">Private</SelectOption>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="projectId">Project (optional)</Label>
              <Select id="projectId" name="projectId" defaultValue="">
                <SelectOption value="">No project</SelectOption>
                {projects.map((project) => (
                  <SelectOption key={project.id} value={project.id}>
                    {project.name}
                  </SelectOption>
                ))}
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="recipientIds">Share with (optional)</Label>
            <Select
              id="recipientIds"
              name="recipientIds"
              multiple
              defaultValue={[]}
            >
              {recipients.map((user) => (
                <SelectOption key={user.id} value={user.id}>
                  {user.name || user.email}
                </SelectOption>
              ))}
            </Select>
            <p className="text-xs text-muted-foreground">
              Hold Ctrl (or Cmd) to select multiple recipients.
            </p>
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
            <Button
              type="submit"
              disabled={isPending}
              className="bg-[#5fb878] text-white hover:bg-[#4fa467]"
            >
              {isPending ? "Creating..." : "Create Note"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
