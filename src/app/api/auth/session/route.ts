import { NextResponse } from "next/server";
import { auth, signIn, signOut } from "@/auth";

export async function GET(req: Request) {
  const session = await auth();
  return NextResponse.json({ authenticated: !!session, session });
}
