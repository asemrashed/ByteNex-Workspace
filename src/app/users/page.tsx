import { redirect } from "next/navigation";
import { getSessionUserWithRole } from "@/lib/project-access";
import { isCompanyAdminRole } from "@/lib/roles";
import { prisma } from "@/lib/db";
import { InviteUserButton } from "./invite-user-button";
import { UsersClient } from "./users-client";

export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    redirect("/login");
  }

  const canManage = isCompanyAdminRole(actor.role);

  const [users, pendingInvitations] = await Promise.all([
    prisma.user.findMany({
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
      },
    }),
    canManage
      ? prisma.invitation.findMany({
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            expiresAt: true,
          },
        })
      : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Users &amp; Team
          </h1>
          <p className="text-sm text-slate-500">
            Manage team members, roles, statuses, and pending email invitations.
          </p>
        </div>
        <InviteUserButton currentUserRole={actor.role} />
      </div>

      <UsersClient
        users={users}
        pendingInvitations={pendingInvitations.map((inv) => ({
          ...inv,
          expiresAt: inv.expiresAt.toISOString(),
        }))}
        currentUserId={actor.id}
        currentUserRole={actor.role}
      />
    </div>
  );
}
