import { redirect } from "next/navigation";
import { getSessionUserWithRole, listAccessibleProjectIds } from "@/lib/project-access";
import { listAllAssets } from "@/app/actions/assets";
import { prisma } from "@/lib/db";
import { AssetsClient } from "./assets-client";

export const dynamic = "force-dynamic";

export default async function AssetsPage() {
  const actor = await getSessionUserWithRole();
  if (!actor) redirect("/login");

  const projectIds = await listAccessibleProjectIds(actor.id, actor.role);

  const [assets, projects] = await Promise.all([
    listAllAssets(),
    prisma.project.findMany({
      where: { id: { in: projectIds } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return <AssetsClient initialAssets={assets} projects={projects} />;
}
