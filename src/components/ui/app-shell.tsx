import { auth } from "@/auth";
import { Navbar } from "@/components/ui/navbar";
import { Sidebar } from "@/components/ui/sidebar";
import { FloatingPenWidget } from "@/components/ui/floating-pen-widget";

export async function AppShell({ children }: { children: React.ReactNode }) {
  const session = await auth();

  if (!session?.user?.id) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-background">
        {children}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full overflow-x-clip bg-background">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar />
        <main className="min-w-0 flex-1 overflow-x-hidden p-4 sm:p-6">
          {children}
        </main>
      </div>
      <FloatingPenWidget userId={session.user.id} />
    </div>
  );
}
