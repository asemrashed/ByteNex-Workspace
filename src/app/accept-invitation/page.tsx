"use client";

import { Suspense, useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { acceptInvitation } from "@/app/actions/accept-invitation";

function AcceptInvitationForm() {
  const searchParams = useSearchParams();
  const urlToken = searchParams.get("token") ?? "";

  const [token, setToken] = useState(urlToken);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [state, setState] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (urlToken) setToken(urlToken);
  }, [urlToken]);

  async function handleAccept(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state === "loading") return;
    setState("loading");
    setMessage(null);

    const formData = new FormData();
    formData.set("token", token.trim());
    formData.set("name", name.trim());
    formData.set("email", email.trim());
    formData.set("password", password);

    try {
      const result = await acceptInvitation(formData);
      if (result.success) {
        setState("success");
        setMessage("Your account is ready! You can sign in now.");
        return;
      }
      setState("error");
      setMessage("Could not accept this invitation. Check the link and try again.");
    } catch (err: any) {
      setState("error");
      setMessage(
        err?.message ||
          "This invitation is invalid, expired, or already used. Please request a new one."
      );
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#f1f5f4] p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="mb-2 text-2xl font-bold text-slate-900">
          Accept your invitation
        </h1>
        <p className="mb-6 text-sm text-slate-500">
          Set your password to join ByteNex Workspace.
        </p>

        {state === "success" ? (
          <div className="space-y-4">
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              {message}
            </p>
            <Link
              href="/login"
              className="block w-full rounded-xl bg-[#5fb878] px-4 py-3 text-center font-medium text-white hover:bg-[#4fa467]"
            >
              Go to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleAccept} className="space-y-4">
            <div>
              <label htmlFor="token" className="mb-1 block text-sm font-medium text-slate-700">
                Invitation token
              </label>
              <input
                id="token"
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Token from your invite link"
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 font-mono text-sm"
              />
            </div>

            <div>
              <label htmlFor="name" className="mb-1 block text-sm font-medium text-slate-700">
                Full name
              </label>
              <input
                id="name"
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="email" className="mb-1 block text-sm font-medium text-slate-700">
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="password" className="mb-1 block text-sm font-medium text-slate-700">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  maxLength={100}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-4 py-2.5 pr-11 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="mt-1 text-xs text-slate-400">At least 8 characters.</p>
            </div>

            {state === "error" && message && (
              <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {message}
              </p>
            )}

            <button
              type="submit"
              disabled={state === "loading"}
              className="w-full rounded-xl bg-[#5fb878] px-4 py-3 font-medium text-white hover:bg-[#4fa467] disabled:opacity-60"
            >
              {state === "loading" ? "Setting password..." : "Set password & join"}
            </button>

            <div className="pt-2 text-center text-sm">
              <Link href="/login" className="text-[#4fa467] hover:underline">
                Back to sign in
              </Link>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}

export default function AcceptInvitationPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#f1f5f4] p-6 text-sm text-slate-500">
          Loading invitation...
        </main>
      }
    >
      <AcceptInvitationForm />
    </Suspense>
  );
}
