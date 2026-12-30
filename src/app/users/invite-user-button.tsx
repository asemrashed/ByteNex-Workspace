"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { UserPlus, Copy, Check } from "lucide-react";
import { inviteUser } from "@/app/actions/auth";
import { ROLE_OPTIONS, isCompanyAdminRole } from "@/lib/roles";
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

export function InviteUserButton({
  currentUserRole,
}: {
  currentUserRole: string;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  if (!isCompanyAdminRole(currentUserRole)) return null;

  function handleClose() {
    if (isPending) return;
    setOpen(false);
    setError(null);
    setFallbackUrl(null);
    setSuccess(null);
    setCopied(false);
  }

  function handleCopyLink() {
    if (!fallbackUrl) return;
    navigator.clipboard.writeText(fallbackUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending) return;
    setError(null);
    setFallbackUrl(null);
    setSuccess(null);
    const form = e.currentTarget;
    const formData = new FormData(form);

    startTransition(async () => {
      try {
        const res = await inviteUser(formData);
        if (!res.success) {
          setError(res.error);
          if (res.inviteUrl) setFallbackUrl(res.inviteUrl);
          router.refresh();
          return;
        }
        setSuccess(`Invitation sent to ${res.email}`);
        form.reset();
        router.refresh();
        setTimeout(() => {
          setOpen(false);
          setSuccess(null);
        }, 900);
      } catch (err: any) {
        setError(err?.message || "Failed to send invitation.");
      }
    });
  }

  return (
    <>
      <Button
        onClick={() => {
          setError(null);
          setFallbackUrl(null);
          setSuccess(null);
          setOpen(true);
        }}
        className="bg-[#5fb878] text-white hover:bg-[#4fa467]"
      >
        <UserPlus className="mr-2 h-4 w-4" />
        Invite Member
      </Button>

      <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : handleClose())}>
        <DialogContent onClose={handleClose}>
          <DialogHeader>
            <DialogTitle>Invite Team Member</DialogTitle>
            <DialogDescription>
              Enter their name, email (e.g. Gmail), and role. Invited users can
              sign in with Google or set a password.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4 py-2">
            {error && (
              <div className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                <p>{error}</p>
                {fallbackUrl && (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      readOnly
                      value={fallbackUrl}
                      className="min-w-0 flex-1 rounded border border-destructive/30 bg-white px-2 py-1 font-mono text-xs text-slate-800"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleCopyLink}
                      className="shrink-0 bg-white text-slate-700"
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
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                {success}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="invite-name">Full Name</Label>
              <Input
                id="invite-name"
                name="name"
                type="text"
                placeholder="e.g. Adnan Hasan"
                required
                minLength={2}
                maxLength={100}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="invite-email">Email Address</Label>
              <Input
                id="invite-email"
                name="email"
                type="email"
                placeholder="teammate@gmail.com"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="invite-role">Role</Label>
              <Select id="invite-role" name="role" defaultValue="MEMBER">
                {ROLE_OPTIONS.map((opt) => (
                  <SelectOption key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectOption>
                ))}
                {currentUserRole === "SUPER_ADMIN" && (
                  <SelectOption value="SUPER_ADMIN">Super Admin</SelectOption>
                )}
              </Select>
            </div>

            <DialogFooter className="pt-2">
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
                {isPending ? "Sending..." : "Send Invitation"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
