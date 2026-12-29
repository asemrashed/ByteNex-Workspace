"use client";

import { useState } from "react";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<
    "idle" | "loading" | "sent" | "error"
  >("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState("loading");
    setMessage(null);

    try {
      const res = await fetch("/api/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();

      if (res.ok) {
        // Always show the same message: the API does not leak account existence.
        setState("sent");
        setMessage(
          "If an account exists for that email, a password reset link is on its way."
        );
      } else if (res.status === 429) {
        setState("error");
        setMessage("Too many attempts. Please wait a few minutes and try again.");
      } else {
        setState("error");
        setMessage(data?.message ?? "Something went wrong. Please try again.");
      }
    } catch {
      setState("error");
      setMessage("Network error. Please try again.");
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6 bg-background">
      <div className="w-full max-w-md rounded-xl border bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold mb-2">Forgot your password?</h1>
        <p className="text-sm text-muted-foreground mb-6">
          Enter the email on your account and we will send a reset link.
        </p>

        {state === "sent" ? (
          <div className="rounded-lg border bg-muted/40 px-4 py-3 text-sm">
            {message}
            <p className="mt-2 text-muted-foreground">
              The link expires in one hour. Check your spam folder if it does not appear.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="email" className="mb-1 block text-sm font-medium">
                Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border px-4 py-3"
              />
            </div>

            <button
              type="submit"
              disabled={state === "loading"}
              className="w-full rounded-xl bg-primary px-4 py-3 font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
            >
              {state === "loading" ? "Sending..." : "Send reset link"}
            </button>
          </form>
        )}

        {state === "error" && message && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {message}
          </p>
        )}

        <div className="mt-6 text-sm">
          <a href="/login" className="underline text-primary hover:text-primary/90">
            Back to sign in
          </a>
        </div>
      </div>
    </main>
  );
}
