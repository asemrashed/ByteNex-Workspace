import { PrismaClient } from "@prisma/client";
import { env } from "../src/config/env";
import { sendEmail } from "../src/lib/email";

const prisma = new PrismaClient();

async function main() {
  const superAdminEmail = env.INITIAL_SUPER_ADMIN_EMAIL.toLowerCase();
  console.log(`Seeding initial Super Admin: ${superAdminEmail}`);

  const existing = await prisma.user.findUnique({
    where: { email: superAdminEmail },
  });

  if (existing) {
    console.log("Super Admin already exists:", existing.email);
    if (existing.role !== "SUPER_ADMIN" || !existing.isActive) {
      await prisma.user.update({
        where: { email: superAdminEmail },
        data: { role: "SUPER_ADMIN", isActive: true },
      });
      console.log("Updated existing user to active SUPER_ADMIN role.");
    }
    return;
  }

  const superAdmin = await prisma.user.create({
    data: {
      email: superAdminEmail,
      name: "Super Admin",
      role: "SUPER_ADMIN",
      isActive: true,
      emailVerified: new Date(),
    },
  });

  // Generate a one-time set-password link for the initial Super Admin
  const token = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await prisma.passwordResetToken.create({
    data: { email: superAdminEmail, token, expiresAt },
  });

  const setPasswordUrl = `${env.NEXT_PUBLIC_APP_URL}/reset-password?token=${token}`;
  const emailResult = await sendEmail({
    to: superAdminEmail,
    subject: "Set your ByteNex Workspace Super Admin password",
    text: `Hello,\n\nYour Super Admin account for ByteNex Workspace has been created.\n\nSet your password using this link (expires in 24 hours):\n${setPasswordUrl}\n\nYou can also sign in with Google if your Google account uses ${superAdminEmail}.\n\nBest regards,\nByteNex Team`,
    html: `<p>Hello,</p><p>Your <strong>Super Admin</strong> account for ByteNex Workspace has been created.</p><p><a href="${setPasswordUrl}">Set your password</a> (expires in 24 hours).</p><p>You can also sign in with Google if your Google account uses <strong>${superAdminEmail}</strong>.</p><p>Best regards,<br/>ByteNex Team</p>`,
  });

  if (!emailResult.success) {
    console.warn("Could not send set-password email (check SMTP config).");
    console.warn(`Set password URL (copy securely): ${setPasswordUrl}`);
  } else {
    console.log("Set-password link emailed to:", superAdminEmail);
  }

  console.log("Created initial Super Admin successfully:", superAdmin.id);
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
