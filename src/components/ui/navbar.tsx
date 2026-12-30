import Link from "next/link";
import { Bell, LogOut } from "lucide-react";
import { auth, signOut } from "@/auth";
import { countUnreadNotifications } from "@/lib/notifications";
import { MobileSidebarDrawer } from "@/components/ui/sidebar";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export async function Navbar() {
  const session = await auth();
  const userId = session?.user?.id;
  const unread = userId ? await countUnreadNotifications(userId) : 0;
  const displayName = session?.user?.name || session?.user?.email || "Account";

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-border bg-card px-4 sm:px-6">
      <div className="flex items-center gap-3">
        <MobileSidebarDrawer />
        <span className="text-sm font-bold text-foreground lg:hidden">
          ByteNex
        </span>
        <span className="hidden text-sm font-medium text-muted-foreground lg:inline">
          ByteNex Workspace
        </span>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <ThemeToggle />

        <Link
          href="/notifications"
          aria-label="Notifications"
          className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Bell className="h-4 w-4" />
          {unread > 0 && (
            <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </Link>

        <Link
          href="/profile"
          className="hidden max-w-[160px] truncate rounded-md px-2 py-1 text-sm font-medium text-foreground transition-colors hover:bg-muted sm:inline"
          title="Edit Profile"
        >
          {displayName}
        </Link>

        <form
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/login" });
          }}
        >
          <button
            type="submit"
            className="flex h-9 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:px-3"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </form>
      </div>
    </header>
  );
}
