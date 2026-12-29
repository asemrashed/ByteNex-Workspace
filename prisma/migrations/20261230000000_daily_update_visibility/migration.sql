-- CreateEnum
CREATE TYPE "UpdateVisibility" AS ENUM ('PUBLIC', 'ADMINS_ONLY');

-- AlterTable
ALTER TABLE "DailyUpdate" ADD COLUMN "visibility" "UpdateVisibility" NOT NULL DEFAULT 'PUBLIC';
