import { redirect } from "next/navigation";
import { getSessionUserWithRole, listUserOptions } from "@/lib/project-access";
import { prisma } from "@/lib/db";
import { InviteUserButton } from "./invite-user-button";

export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    redirect("/login");
  }

  const canInvite = actor.role === "SUPER_ADMIN" || actor.role === "CO_FOUNDER";

  const [users, pendingInvitations] = await Promise.all([
    listUserOptions(),
    canInvite
      ? prisma.invitation.findMany({
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            email: true,
            role: true,
            expiresAt: true,
            createdAt: true,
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
            Company members, roles, and pending email invitations.
          </p>
        </div>
        <InviteUserButton currentUserRole={actor.role} />
      </div>

      <div className="rounded-xl border border-slate-200/80 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60 text-left text-xs font-semibold text-slate-500">
                <th className="p-4">Name</th>
                <th className="p-4">Email</th>
                <th className="p-4">Role</th>
                <th className="p-4">Status</th>
              </tr>
            </thead>
            <tbody>
              {users.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-8 text-center text-sm text-slate-400">
                    No users found.
                  </td>
                </tr>
              ) : (
                users.map((user) => (
                  <tr key={user.id} className="border-b border-slate-100 last:border-0">
                    <td className="p-4 font-medium text-slate-800">
                      {user.name || <span className="text-slate-400">No name</span>}
                    </td>
                    <td className="p-4 text-slate-500">{user.email}</td>
                    <td className="p-4">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          user.role === "SUPER_ADMIN"
                            ? "bg-rose-50 text-rose-700"
                            : user.role === "CO_FOUNDER"
                              ? "bg-amber-50 text-amber-700"
                              : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {user.role.replace("_", " ")}
                      </span>
                    </td>
                    <td className="p-4">
                      <span className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-emerald-500" />
                        <span className="text-xs text-slate-500">Active</span>
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {canInvite && pendingInvitations.length > 0 && (
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Pending Invitations ({pendingInvitations.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60 text-left text-xs font-semibold text-slate-500">
                  <th className="p-4">Email</th>
                  <th className="p-4">Role</th>
                  <th className="p-4">Expires</th>
                </tr>
              </thead>
              <tbody>
                {pendingInvitations.map((inv) => (
                  <tr key={inv.id} className="border-b border-slate-100 last:border-0">
                    <td className="p-4 text-slate-700">{inv.email}</td>
                    <td className="p-4">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        {inv.role.replace("_", " ")}
                      </span>
                    </td>
                    <td className="p-4 text-xs text-slate-500">
                      {new Date(inv.expiresAt).toLocaleDateString("en-US", {
                        timeZone: "Asia/Dhaka",
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
