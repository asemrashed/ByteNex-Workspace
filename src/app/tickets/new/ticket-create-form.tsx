"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createTicket } from "@/app/actions/tickets";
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

interface TicketCreateFormProps {
  assignees: UserOption[];
}

export function TicketCreateForm({ assignees }: TicketCreateFormProps) {
  const [open, setOpen] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  function handleClose() {
    if (isPending) return;
    setOpen(false);
    router.push("/tickets");
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending) return;
    setError(null);
    const formData = new FormData(e.currentTarget);

    startTransition(async () => {
      try {
        await createTicket(formData);
        setOpen(false);
        router.push("/tickets");
        router.refresh();
      } catch (err: any) {
        setError(err.message || "Failed to create ticket");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (!next ? handleClose() : setOpen(true))}>
      <DialogContent onClose={handleClose}>
        <DialogHeader>
          <DialogTitle>Create Ticket</DialogTitle>
          <DialogDescription>
            Create a new support ticket and assign it to a team member.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          {error && (
            <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="title">Ticket Title</Label>
            <Input
              id="title"
              name="title"
              placeholder="e.g. Login fails on mobile"
              required
              maxLength={255}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              name="description"
              placeholder="Describe the issue..."
              rows={4}
              maxLength={10000}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="priority">Priority</Label>
              <Select id="priority" name="priority" defaultValue="MEDIUM">
                <SelectOption value="LOW">Low</SelectOption>
                <SelectOption value="MEDIUM">Medium</SelectOption>
                <SelectOption value="HIGH">High</SelectOption>
                <SelectOption value="URGENT">Urgent</SelectOption>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="assigneeId">Assign To</Label>
              <Select id="assigneeId" name="assigneeId" defaultValue="">
                <SelectOption value="">Unassigned</SelectOption>
                {assignees.map((user) => (
                  <SelectOption key={user.id} value={user.id}>
                    {user.name || user.email}
                  </SelectOption>
                ))}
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
            <Button
              type="submit"
              disabled={isPending}
              className="bg-[#5fb878] text-white hover:bg-[#4fa467]"
            >
              {isPending ? "Creating..." : "Create Ticket"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
