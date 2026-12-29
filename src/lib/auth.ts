import { auth } from "@/auth";
import { authorizeUser } from "@/lib/auth-utils";
import { Role } from "@prisma/client";

export async function getAuthenticatedUser(requiredRole?: Role) {
  const session = await auth();
  if (!session?.user?.id) {
    throw new Error("UNAUTHORIZED");
  }
  return await authorizeUser(session.user.id, requiredRole);
}
