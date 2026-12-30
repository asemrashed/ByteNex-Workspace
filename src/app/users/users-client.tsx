"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Edit3, Trash2, RefreshCw, Copy, Check } from "lucide-react";
import {
  deleteInvitation,
  resendInvitation,
  updateUser,
  deleteUser,
} from "@/app/actions/auth";
import {
  ROLE_OPTIONS,
  getRoleLabel,
  getRoleBadgeClass,
  isCompanyAdminRole,
} from "@/lib/roles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

type UserRow = {
  id: string;
  name: string | null;
  email: string;
  role: string;
  isActive: boolean;
};

type InvitationRow = {
  id: string;
  name: string | null;
  email: string;
  role: string;
  expiresAt: string;
};

export function UsersClient({
  users,
  pendingInvitations,
  currentUserId,
  currentUserRole,
}: {
  users: UserRow[];
  pendingInvitations: InvitationRow[];
  currentUserId: string;
  currentUserRole: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [editingUser, setEditingUser] = useState<UserRow | null>(null);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<UserRow | null>(null);
  const [confirmDeleteInvite, setConfirmDeleteInvite] =
    useState<InvitationRow | null>(null);

  const canManage = isCompanyAdminRole(currentUserRole);
  const isSuperAdmin = currentUserRole === "SUPER_ADMIN";

  function clearFeedback() {
    setError(null);
    setSuccess(null);
    setFallbackUrl(null);
    setCopied(false);
  }

  function handleEditUserSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending || !editingUser) return;
    clearFeedback();
    const fd = new FormData(e.currentTarget);

    startTransition(async () => {
      try {
        const res = await updateUser(editingUser.id, fd);
        if (!res.success) {
          setError(res.error);
          return;
        }
        setSuccess("User updated successfully.");
        setEditingUser(null);
        router.refresh();
      } catch (err: any) {
        setError(err?.message || "Failed to update user.");
      }
    });
  }

  function handleConfirmDeleteUser() {
    if (isPending || !confirmDeleteUser) return;
    clearFeedback();
    startTransition(async () => {
      try {
        const res = await deleteUser(confirmDeleteUser.id);
        setConfirmDeleteUser(null);
        if (!res.success) {
          setError(res.error);
          return;
        }
        setSuccess("User deleted.");
        router.refresh();
      } catch (err: any) {
        setConfirmDeleteUser(null);
        setError(err?.message || "Failed to delete user.");
      }
    });
  }

  function handleConfirmDeleteInvite() {
    if (isPending || !confirmDeleteInvite) return;
    clearFeedback();
    startTransition(async () => {
      try {
        const res = await deleteInvitation(confirmDeleteInvite.id);
        setConfirmDeleteInvite(null);
        if (!res.success) {
          setError(res.error);
          return;
        }
        setSuccess("Invitation deleted.");
        router.refresh();
      } catch (err: any) {
        setConfirmDeleteInvite(null);
        setError(err?.message || "Failed to delete invitation.");
      }
    });
  }

  function handleResendInvite(inv: InvitationRow) {
    if (isPending) return;
    clearFeedback();
    startTransition(async () => {
      try {
        const res = await resendInvitation(inv.id);
        if (!res.success) {
          setError(res.error);
          if (res.inviteUrl) setFallbackUrl(res.inviteUrl);
          return;
        }
        setSuccess(`Invitation resent to ${res.email}.`);
        router.refresh();
      } catch (err: any) {
        setError(err?.message || "Failed to resend invitation.");
      }
    });
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="space-y-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 text-sm text-destructive">
          <p>{error}</p>
          {fallbackUrl && (
            <div className="flex items-center gap-2 pt-1">
              <input
                readOnly
                value={fallbackUrl}
                className="min-w-0 flex-1 rounded border border-destructive/30 bg-white px-2.5 py-1 font-mono text-xs text-slate-800"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="shrink-0 bg-white text-slate-700"
                onClick={() => {
                  navigator.clipboard.writeText(fallbackUrl).then(() => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  });
                }}
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </Button>
            </div>
          )}
        </div>
      )}

      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          {success}
        </div>
      )}

      {/* Active & Inactive Users Table */}
      <div className="rounded-xl border border-slate-200/80 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60 text-left text-xs font-semibold text-slate-500">
                <th className="p-4">Name</th>
                <th className="p-4">Email</th>
                <th className="p-4">Role</th>
                <th className="p-4">Status</th>
                {canManage && <th className="p-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {users.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManage ? 5 : 4}
                    className="p-8 text-center text-sm text-slate-400"
                  >
                    No users found.
                  </td>
                </tr>
              ) : (
                users.map((user) => {
                  const canEditThis =
                    canManage &&
                    (isSuperAdmin || user.role !== "SUPER_ADMIN");
                  const canDeleteThis =
                    isSuperAdmin && user.id !== currentUserId;
                  return (
                    <tr
                      key={user.id}
                      className="border-b border-slate-100 last:border-0"
                    >
                      <td className="p-4 font-medium text-slate-800">
                        {user.name || (
                          <span className="text-slate-400">No name</span>
                        )}
                      </td>
                      <td className="p-4 text-slate-500">{user.email}</td>
                      <td className="p-4">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${getRoleBadgeClass(
                            user.role
                          )}`}
                        >
                          {getRoleLabel(user.role)}
                        </span>
                      </td>
                      <td className="p-4">
                        <span className="flex items-center gap-2">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              user.isActive ? "bg-emerald-500" : "bg-slate-300"
                            }`}
                          />
                          <span className="text-xs text-slate-500">
                            {user.isActive ? "Active" : "Inactive"}
                          </span>
                        </span>
                      </td>
                      {canManage && (
                        <td className="p-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {canEditThis && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={isPending}
                                onClick={() => {
                                  clearFeedback();
                                  setEditingUser(user);
                                }}
                                className="h-8 px-2 text-xs text-slate-600"
                              >
                                <Edit3 className="mr-1 h-3.5 w-3.5" />
                                Edit
                              </Button>
                            )}
                            {canDeleteThis && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                disabled={isPending}
                                onClick={() => {
                                  clearFeedback();
                                  setConfirmDeleteUser(user);
                                }}
                                className="h-8 w-8 text-destructive hover:text-destructive"
                                title="Delete user"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pending Invitations Table */}
      {canManage && (
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Pending Invitations ({pendingInvitations.length})
            </h2>
          </div>
          {pendingInvitations.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-400">
              No pending invitations.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/60 text-left text-xs font-semibold text-slate-500">
                    <th className="p-4">Name</th>
                    <th className="p-4">Email</th>
                    <th className="p-4">Role</th>
                    <th className="p-4">Expires</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingInvitations.map((inv) => (
                    <tr
                      key={inv.id}
                      className="border-b border-slate-100 last:border-0"
                    >
                      <td className="p-4 font-medium text-slate-800">
                        {inv.name || (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="p-4 text-slate-600">{inv.email}</td>
                      <td className="p-4">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${getRoleBadgeClass(
                            inv.role
                          )}`}
                        >
                          {getRoleLabel(inv.role)}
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
                      <td className="p-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={isPending}
                            onClick={() => handleResendInvite(inv)}
                            className="h-8 px-2 text-xs text-[#4fa467]"
                          >
                            <RefreshCw className="mr-1 h-3.5 w-3.5" />
                            Resend
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={isPending}
                            onClick={() => {
                              clearFeedback();
                              setConfirmDeleteInvite(inv);
                            }}
                            className="h-8 w-8 text-destructive hover:text-destructive"
                            title="Delete invitation"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Edit User Modal */}
      <Dialog
        open={Boolean(editingUser)}
        onOpenChange={(next) => {
          if (!next && !isPending) setEditingUser(null);
        }}
      >
        <DialogContent
          onClose={() => {
            if (!isPending) setEditingUser(null);
          }}
        >
          {editingUser && (
            <>
              <DialogHeader>
                <DialogTitle>Edit User</DialogTitle>
                <DialogDescription>{editingUser.email}</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleEditUserSubmit} className="space-y-4 py-2">
                <div className="space-y-2">
                  <Label htmlFor="edit-user-name">Full Name</Label>
                  <Input
                    id="edit-user-name"
                    name="name"
                    defaultValue={editingUser.name || ""}
                    required
                    minLength={2}
                    maxLength={100}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="edit-user-role">Role</Label>
                  <Select
                    id="edit-user-role"
                    name="role"
                    defaultValue={editingUser.role}
                  >
                    {ROLE_OPTIONS.map((opt) => (
                      <SelectOption key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectOption>
                    ))}
                    {isSuperAdmin && (
                      <SelectOption value="SUPER_ADMIN">Super Admin</SelectOption>
                    )}
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="edit-user-active">Status</Label>
                  <Select
                    id="edit-user-active"
                    name="isActive"
                    defaultValue={editingUser.isActive ? "true" : "false"}
                  >
                    <SelectOption value="true">Active</SelectOption>
                    <SelectOption value="false">Inactive</SelectOption>
                  </Select>
                </div>
                <DialogFooter className="pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isPending}
                    onClick={() => setEditingUser(null)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={isPending}
                    className="bg-[#5fb878] text-white hover:bg-[#4fa467]"
                  >
                    {isPending ? "Saving..." : "Save Changes"}
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Invitation Confirmation Popup */}
      <ConfirmDialog
        open={Boolean(confirmDeleteInvite)}
        onOpenChange={(next) => {
          if (!next) setConfirmDeleteInvite(null);
        }}
        title="Delete Invitation?"
        description={`Remove the pending invitation for ${confirmDeleteInvite?.email}? They will no longer be able to use that link.`}
        confirmLabel="Delete Invitation"
        loading={isPending}
        onConfirm={handleConfirmDeleteInvite}
      />

      {/* Delete User Confirmation Popup */}
      <ConfirmDialog
        open={Boolean(confirmDeleteUser)}
        onOpenChange={(next) => {
          if (!next) setConfirmDeleteUser(null);
        }}
        title="Delete User Account?"
        description={`Permanently delete ${confirmDeleteUser?.name || confirmDeleteUser?.email}? If they own projects or tasks, deactivate them instead.`}
        confirmLabel="Delete User"
        loading={isPending}
        onConfirm={handleConfirmDeleteUser}
      />
    </div>
  );
}
