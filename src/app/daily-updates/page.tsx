import { redirect } from "next/navigation";
import { getAutoDailyUpdates } from "@/app/actions/daily-updates";
import { getSessionUserWithRole } from "@/lib/project-access";
import { DailyUpdatesClient } from "./daily-updates-client";

export const dynamic = "force-dynamic";

export default async function DailyUpdatesPage() {
  const actor = await getSessionUserWithRole();
  if (!actor) redirect("/login");

  const summaries = await getAutoDailyUpdates();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Daily Progress Updates
        </h1>
        <p className="text-sm text-muted-foreground">
          Automatically tracked from today&apos;s projects and tasks. Click any member to
          view their progress chart and details, or leave a reaction.
        </p>
      </div>

      <DailyUpdatesClient initialSummaries={summaries} />
    </div>
  );
}
