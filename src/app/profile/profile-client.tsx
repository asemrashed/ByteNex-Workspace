"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, UserCircle } from "lucide-react";
import { updateMyProfile, updateMyPassword } from "@/app/actions/profile";
import { getRoleLabel, getRoleBadgeClass } from "@/lib/roles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ProfileClient({
  user,
}: {
  user: {
    name: string | null;
    email: string;
    role: string;
    hasPassword: boolean;
  };
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [profileMsg, setProfileMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [passMsg, setPassMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [showPass, setShowPass] = useState(false);

  function handleProfileSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending) return;
    setProfileMsg(null);
    const fd = new FormData(e.currentTarget);

    startTransition(async () => {
      const res = await updateMyProfile(fd);
      if (res.success) {
        setProfileMsg({ type: "ok", text: res.message });
        router.refresh();
      } else {
        setProfileMsg({ type: "err", text: res.error });
      }
    });
  }

  function handlePasswordSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending) return;
    setPassMsg(null);
    const form = e.currentTarget;
    const fd = new FormData(form);

    startTransition(async () => {
      const res = await updateMyPassword(fd);
      if (res.success) {
        setPassMsg({ type: "ok", text: res.message });
        form.reset();
        router.refresh();
      } else {
        setPassMsg({ type: "err", text: res.error });
      }
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Account Info & Name */}
      <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-5">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-primary">
            <UserCircle className="h-7 w-7" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-foreground">
              {user.name || user.email}
            </h2>
            <div className="mt-0.5 flex items-center gap-2">
              <span className="text-xs text-muted-foreground">{user.email}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${getRoleBadgeClass(
                  user.role
                )}`}
              >
                {getRoleLabel(user.role)}
              </span>
            </div>
          </div>
        </div>

        <form onSubmit={handleProfileSubmit} className="space-y-4">
          {profileMsg && (
            <div
              className={`rounded-lg border p-3 text-sm ${
                profileMsg.type === "ok"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                  : "border-destructive/30 bg-destructive/10 text-destructive"
              }`}
            >
              {profileMsg.text}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="profile-name">Full Name</Label>
            <Input
              id="profile-name"
              name="name"
              defaultValue={user.name || ""}
              required
              minLength={2}
              maxLength={100}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="profile-email">Email (read-only)</Label>
            <Input id="profile-email" value={user.email} disabled />
          </div>

          <Button type="submit" disabled={isPending}>
            {isPending ? "Saving..." : "Save Profile"}
          </Button>
        </form>
      </div>

      {/* Password */}
      <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-4">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            {user.hasPassword ? "Change Password" : "Set a Password"}
          </h2>
          <p className="text-xs text-muted-foreground">
            {user.hasPassword
              ? "Enter your current password and choose a new one."
              : "You signed in with Google. You can optionally set a password for email login."}
          </p>
        </div>

        <form onSubmit={handlePasswordSubmit} className="space-y-4">
          {passMsg && (
            <div
              className={`rounded-lg border p-3 text-sm ${
                passMsg.type === "ok"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                  : "border-destructive/30 bg-destructive/10 text-destructive"
              }`}
            >
              {passMsg.text}
            </div>
          )}

          {user.hasPassword && (
            <div className="space-y-2">
              <Label htmlFor="curr-pass">Current Password</Label>
              <Input
                id="curr-pass"
                name="currentPassword"
                type={showPass ? "text" : "password"}
                required
              />
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="new-pass">New Password</Label>
            <div className="relative">
              <Input
                id="new-pass"
                name="newPassword"
                type={showPass ? "text" : "password"}
                required
                minLength={8}
                maxLength={100}
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                aria-label={showPass ? "Hide password" : "Show password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="confirm-pass">Confirm New Password</Label>
            <Input
              id="confirm-pass"
              name="confirmPassword"
              type={showPass ? "text" : "password"}
              required
              minLength={8}
              maxLength={100}
            />
          </div>

          <Button type="submit" disabled={isPending}>
            {isPending ? "Updating..." : user.hasPassword ? "Update Password" : "Set Password"}
          </Button>
        </form>
      </div>
    </div>
  );
}
