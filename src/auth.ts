import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { prisma } from "@/lib/db";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { checkRateLimit } from "@/lib/rate-limit";

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt" },
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      // Safe only because we strictly enforce email_verified === true AND
      // require the user to already exist and be active in the database below.
      allowDangerousEmailAccountLinking: true,
      async profile(profile) {
        const email = profile.email?.toLowerCase();
        if (!email || !profile.email_verified) {
          throw new Error("Google email must be verified.");
        }

        const user = await prisma.user.findUnique({
          where: { email },
        });

        // Google OAuth must not create unrestricted accounts; users must be invited/approved.
        if (!user || !user.isActive) {
          throw new Error("Access denied. Please contact an administrator.");
        }

        return {
          id: user.id,
          name: user.name || profile.name,
          email: user.email,
          image: user.image || profile.picture,
          role: user.role,
        };
      },
    }),
    Credentials({
      async authorize(credentials) {
        const parsedCredentials = z
          .object({ email: z.string().email(), password: z.string().min(6) })
          .safeParse(credentials);

        if (!parsedCredentials.success) return null;

        const email = parsedCredentials.data.email.toLowerCase();
        const { password } = parsedCredentials.data;

        // PostgreSQL-backed rate limit: 10 attempts per 15 minutes per email
        const rl = await checkRateLimit(`login:${email}`, 10, 15 * 60 * 1000);
        if (!rl.success) {
          return null;
        }

        const user = await prisma.user.findUnique({ where: { email } });
        if (!user || !user.passwordHash || !user.isActive) return null;

        const passwordsMatch = await bcrypt.compare(password, user.passwordHash);
        if (!passwordsMatch) return null;

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
          role: user.role,
        };
      },
    }),
  ],
  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider === "google") {
        const email = (profile?.email ?? user.email)?.toLowerCase();
        const emailVerified = Boolean((profile as { email_verified?: boolean } | undefined)?.email_verified);
        if (!email || !emailVerified) return false;

        const dbUser = await prisma.user.findUnique({
          where: { email },
          select: { id: true, isActive: true, emailVerified: true },
        });
        if (!dbUser || !dbUser.isActive) return false;

        if (!dbUser.emailVerified) {
          await prisma.user.update({
            where: { id: dbUser.id },
            data: { emailVerified: new Date() },
          });
        }
      }
      return true;
    },
    async jwt({ token, user, trigger }) {
      if (user) {
        token.id = user.id;
        token.role = (user as { role?: string }).role;
        token.name = user.name;
        token.picture = user.image;
        token.checkedAt = Date.now();
        return token;
      }

      // Cache DB verification for 5 minutes to avoid hitting Neon on every single render/action.
      const lastCheck = typeof token.checkedAt === "number" ? token.checkedAt : 0;
      const shouldRefresh =
        trigger === "update" || Date.now() - lastCheck > 5 * 60 * 1000;

      if (token.id && shouldRefresh) {
        const dbUser = await prisma.user.findUnique({
          where: { id: String(token.id) },
          select: { role: true, isActive: true, name: true, image: true },
        });
        if (!dbUser || !dbUser.isActive) {
          return {};
        }
        token.role = dbUser.role;
        token.name = dbUser.name;
        token.picture = dbUser.image;
        token.checkedAt = Date.now();
      }
      return token;
    },
    async session({ session, token }) {
      if (!token.id) {
        return { ...session, user: undefined } as unknown as typeof session;
      }
      if (session.user) {
        (session.user as { id?: string; role?: string }).id = String(token.id);
        (session.user as { id?: string; role?: string }).role = String(token.role ?? "MEMBER");
      }
      return session;
    },
    async redirect({ url, baseUrl }) {
      if (url.startsWith("/")) return `${baseUrl}${url}`;
      if (new URL(url).origin === baseUrl) return url;
      return `${baseUrl}/dashboard`;
    },
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  trustHost: true,
  secret: process.env.AUTH_SECRET,
});
