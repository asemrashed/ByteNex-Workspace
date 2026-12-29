"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { AppErrorResponse } from "@/lib/auth-utils";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  return (
    <div className="bg-white p-8 rounded-xl shadow-xl max-w-md w-full">
      <h2 className="text-3xl font-bold mb-6">Reset Password</h2>

      <p className="mb-6 text-sm text-muted-foreground">
        Set a new password using the reset link sent to your email.
      </p>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const formData = new FormData(e.target as HTMLFormElement);
          const password = formData.get("password") as string;
          try {
            const res = await fetch("/api/reset-password", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ token, password }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.message || "Reset failed");
            window.location.href = "/login";
          } catch (err: any) {
            alert(err.message);
          }
        }}
      >
        <input
          type="hidden"
          name="token"
          value={token}
        />
        <div className="mb-6">
          <label className="block text-sm font-medium mb-2">New Password</label>
          <input
            type="password"
            name="password"
            required
            minLength={8}
            maxLength={100}
            className="w-full border rounded-xl px-4 py-3"
          />
        </div>

        <button
          type="submit"
          className="w-full bg-primary text-primary-foreground rounded-xl py-3 px-4 font-medium hover:bg-primary/90"
        >
          Reset Password
        </button>
      </form>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-24 bg-background">
      <Suspense fallback={<div>Loading...</div>}>
        <ResetPasswordForm />
      </Suspense>
    </main>
  );
}
