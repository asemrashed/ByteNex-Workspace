import { getTickets } from "@/app/actions/tickets";
import Link from "next/link";

export default async function TicketsPage() {
  let tickets: Awaited<ReturnType<typeof getTickets>> = [];
  try {
    tickets = await getTickets();
  } catch (err) {
    // handle error or unauthorized
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Support Tickets</h1>
          <p className="text-sm text-muted-foreground">Manage and resolve internal and operational support tickets.</p>
        </div>
        <Link
          href="/tickets/new"
          className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow hover:bg-primary/90"
        >
          Create Ticket
        </Link>
      </div>

      <div className="rounded-md border bg-card">
        <div className="p-6">
          {tickets.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No tickets found. Create your first support ticket.
            </div>
          ) : (
            <div className="divide-y">
              {tickets.map((ticket) => (
                <div key={ticket.id} className="flex items-center justify-between py-4 first:pt-0 last:pb-0">
                  <div className="space-y-1">
                    <Link href={`/tickets/${ticket.id}`} className="font-medium hover:underline">
                      {ticket.title}
                    </Link>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="capitalize px-2 py-0.5 rounded bg-muted font-semibold">{ticket.status}</span>
                      <span className="capitalize px-2 py-0.5 rounded bg-muted font-semibold">{ticket.priority} Priority</span>
                      <span>Created by {ticket.creator?.email}</span>
                      {ticket.assignee && <span>• Assigned to {ticket.assignee.email}</span>}
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {new Date(ticket.createdAt).toLocaleDateString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
