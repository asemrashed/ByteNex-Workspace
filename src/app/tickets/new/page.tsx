import { listUserOptions } from "@/lib/project-access";
import { TicketCreateForm } from "./ticket-create-form";

export default async function TicketNewPage() {
  const assignees = await listUserOptions();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Create Ticket</h1>
          <p className="text-sm text-muted-foreground">
            Create a new support ticket and assign it to a team member.
          </p>
        </div>
      </div>

      <TicketCreateForm assignees={assignees} />
    </div>
  );
}
