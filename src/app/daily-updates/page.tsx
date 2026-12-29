import { redirect } from "next/navigation";
import { Globe, Lock } from "lucide-react";
import {
  getDailyUpdates,
  getUserDailyUpdate,
} from "@/app/actions/daily-updates";
import { DailyUpdateClientForm } from "./daily-update-form";
import { getSessionUserWithRole } from "@/lib/project-access";

export const dynamic = "force-dynamic";

export default async function DailyUpdatesPage() {
  const actor = await getSessionUserWithRole();
  if (!actor) redirect("/login");

  const [updates, myUpdate] = await Promise.all([
    getDailyUpdates(),
    getUserDailyUpdate(actor.id),
  ]);

  const isAdmin = actor.role === "SUPER_ADMIN" || actor.role === "CO_FOUNDER";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Daily Progress Updates
        </h1>
        <p className="text-sm text-slate-500">
          {isAdmin
            ? "Viewing all public and admin-only team updates for today."
            : "Share your progress publicly with the team or privately with admins."}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="mb-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
              {myUpdate ? "Edit Today's Update" : "Submit Your Daily Update"}
            </h2>
            <DailyUpdateClientForm initialUpdate={myUpdate} />
          </div>

          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-slate-800">
              Today&apos;s Updates ({updates.length})
            </h2>
            {updates.length === 0 ? (
              <div className="rounded-xl border border-slate-200/80 bg-white p-8 text-center text-sm text-slate-400 shadow-sm">
                No updates submitted for today yet.
              </div>
            ) : (
              updates.map((update) => (
                <div
                  key={update.id}
                  className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-slate-900">
                        {update.user?.name || update.user?.email}
                      </h3>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          update.visibility === "ADMINS_ONLY"
                            ? "bg-amber-50 text-amber-700"
                            : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {update.visibility === "ADMINS_ONLY" ? (
                          <>
                            <Lock className="h-3 w-3" /> Admins Only
                          </>
                        ) : (
                          <>
                            <Globe className="h-3 w-3" /> Public
                          </>
                        )}
                      </span>
                    </div>
                    <span className="text-xs text-slate-400">{update.date}</span>
                  </div>
                  <div className="space-y-3 text-sm">
                    <div>
                      <h4 className="text-xs font-semibold uppercase text-slate-400">
                        Completed
                      </h4>
                      <p className="mt-0.5 whitespace-pre-wrap text-slate-700">
                        {update.completed}
                      </p>
                    </div>
                    <div>
                      <h4 className="text-xs font-semibold uppercase text-slate-400">
                        Working On
                      </h4>
                      <p className="mt-0.5 whitespace-pre-wrap text-slate-700">
                        {update.workingOn}
                      </p>
                    </div>
                    {update.blockers && (
                      <div>
                        <h4 className="text-xs font-semibold uppercase text-rose-400">
                          Blockers
                        </h4>
                        <p className="mt-0.5 whitespace-pre-wrap text-rose-600">
                          {update.blockers}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div>
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm lg:sticky lg:top-20">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Your Today&apos;s Status
            </h2>
            {myUpdate ? (
              <div className="space-y-3 text-sm">
                <div className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                  {myUpdate.visibility === "ADMINS_ONLY" ? (
                    <>
                      <Lock className="h-3 w-3 text-amber-600" /> Visible to Admins Only
                    </>
                  ) : (
                    <>
                      <Globe className="h-3 w-3 text-[#5fb878]" /> Visible to Everyone
                    </>
                  )}
                </div>
                <div>
                  <h4 className="text-xs font-semibold uppercase text-slate-400">
                    Completed
                  </h4>
                  <p className="mt-0.5 text-slate-700">{myUpdate.completed}</p>
                </div>
                <div>
                  <h4 className="text-xs font-semibold uppercase text-slate-400">
                    Working On
                  </h4>
                  <p className="mt-0.5 text-slate-700">{myUpdate.workingOn}</p>
                </div>
                {myUpdate.blockers && (
                  <div>
                    <h4 className="text-xs font-semibold uppercase text-rose-400">
                      Blockers
                    </h4>
                    <p className="mt-0.5 text-rose-600">{myUpdate.blockers}</p>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm text-slate-400">
                You haven&apos;t submitted an update for today yet.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
