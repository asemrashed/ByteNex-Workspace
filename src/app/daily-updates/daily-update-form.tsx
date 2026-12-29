"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Globe, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { submitDailyUpdate } from "@/app/actions/daily-updates";

export function DailyUpdateClientForm({
  initialUpdate,
}: {
  initialUpdate: {
    completed: string;
    workingOn: string;
    blockers: string | null;
    visibility: "PUBLIC" | "ADMINS_ONLY";
  } | null;
}) {
  const [visibility, setVisibility] = useState<"PUBLIC" | "ADMINS_ONLY">(
    initialUpdate?.visibility ?? "PUBLIC"
  );
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending) return;
    setError(null);
    setSuccess(null);
    const formData = new FormData(e.currentTarget);
    formData.set("visibility", visibility);

    startTransition(async () => {
      try {
        await submitDailyUpdate(formData);
        setSuccess(
          initialUpdate ? "Daily update saved!" : "Daily update submitted!"
        );
        router.refresh();
      } catch (err: any) {
        setError(err.message || "Failed to submit update");
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {success}
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="completed">Completed</Label>
        <Textarea
          id="completed"
          name="completed"
          defaultValue={initialUpdate?.completed ?? ""}
          placeholder="What did you complete today?"
          required
          rows={3}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="workingOn">Working On</Label>
        <Textarea
          id="workingOn"
          name="workingOn"
          defaultValue={initialUpdate?.workingOn ?? ""}
          placeholder="What are you working on now?"
          required
          rows={3}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="blockers">Blockers (optional)</Label>
        <Textarea
          id="blockers"
          name="blockers"
          defaultValue={initialUpdate?.blockers ?? ""}
          placeholder="Any blockers or help needed?"
          rows={2}
        />
      </div>

      <div className="space-y-2">
        <Label>Who can view this update?</Label>
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setVisibility("PUBLIC")}
            className={`flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-left text-xs transition-colors ${
              visibility === "PUBLIC"
                ? "border-[#5fb878] bg-emerald-50 text-slate-900 ring-1 ring-[#5fb878]"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Globe className="h-4 w-4 shrink-0 text-[#5fb878]" />
            <div>
              <p className="font-semibold">Everyone (Public)</p>
              <p className="text-[11px] text-slate-500">
                Visible to all team members
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setVisibility("ADMINS_ONLY")}
            className={`flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-left text-xs transition-colors ${
              visibility === "ADMINS_ONLY"
                ? "border-amber-500 bg-amber-50 text-slate-900 ring-1 ring-amber-500"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Lock className="h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">Admins Only</p>
              <p className="text-[11px] text-slate-500">
                Super Admin &amp; Co-founder only
              </p>
            </div>
          </button>
        </div>
      </div>

      <Button
        type="submit"
        disabled={isPending}
        className="bg-[#5fb878] text-white hover:bg-[#4fa467]"
      >
        {isPending
          ? "Saving..."
          : initialUpdate
            ? "Save Today's Update"
            : "Submit Update"}
      </Button>
    </form>
  );
}
