import { prisma } from "@/lib/db";
import { Role } from "@prisma/client";

export class AppError extends Error {
  constructor(
    public code: string,
    public message: string,
    public status: number = 400
  ) {
    super(message);
    this.name = "AppError";
  }
}

import { NextResponse } from "next/server";

export function AppErrorResponse(
  code: string,
  message: string,
  status: number
) {
  return NextResponse.json({ code, message }, { status });
}

export async function authorizeUser(userId: string, requiredRole?: Role) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.isActive) {
    throw new AppError("UNAUTHORIZED", "User not found or inactive", 401);
  }
  if (requiredRole && user.role !== requiredRole && user.role !== "SUPER_ADMIN") {
    throw new AppError("FORBIDDEN", "You do not have permission to perform this action", 403);
  }
  return user;
}
