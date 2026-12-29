import { auth } from "@/auth";
import { Role } from "@prisma/client";

export async function getSessionUser() {
  const session = await auth();
  if (!session?.user?.id) return null;
  return session.user as { id: string; email: string; role: Role; name?: string };
}
