import { redirect } from "next/navigation";
import Link from "next/link";
import { getSessionUserWithRole, listUserOptions } from "@/lib/project-access";
import { getTicket } from "@/app/actions/tickets";
import { getTicketComments } from "@/app/actions/ticket-comments";
import { TicketDetailClient } from "./ticket-detail-client";

export const dynamic = "force-dynamic";

export default async function TicketDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await getSessionUserWithRole();
  if (!actor) redirect("/login");

  const { id } = await params;

  try {
    const [ticket, comments, users] = await Promise.all([
      getTicket(id),
      getTicketComments(id),
      listUserOptions(),
    ]);

    const isAdmin = actor.role === "SUPER_ADMIN" || actor.role === "CO_FOUNDER";
    const canManage =
      isAdmin || ticket.creatorId === actor.id || ticket.assigneeId === actor.id;
    const canDelete = isAdmin || ticket.creatorId === actor.id;

    return (
      <TicketDetailClient
        initialTicket={ticket}
        initialComments={comments}
        users={users}
        canManage={canManage}
        canDelete={canDelete}
      />
    );
  } catch (err: any) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          {err?.message || "Ticket not found"}
        </div>
        <Link href="/tickets" className="text-sm font-medium text-[#4fa467] hover:underline">
          Back to tickets
        </Link>
      </div>
    );
  }
}
