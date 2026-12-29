import { redirect } from "next/navigation";
import { getSessionUserWithRole } from "@/lib/project-access";
import { fetchMyNotifications } from "@/app/actions/notifications";
import { NotificationsClient } from "./notifications-client";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    redirect("/login");
  }

  const notifications = await fetchMyNotifications();

  return <NotificationsClient initialNotifications={notifications} />;
}
