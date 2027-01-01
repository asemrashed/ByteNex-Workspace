import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUserWithRole, requireProjectAccess } from "@/lib/project-access";
import { getStorageProvider } from "@/lib/storage/factory";

/**
 * Same-origin inline streaming proxy for stored PDF/image/file assets.
 * Solves Cloudinary "raw" PDF rendering inside <iframe> modals cleanly
 * while strictly enforcing server-side authentication & project access.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUserWithRole();
  if (!actor) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const asset = await prisma.attachment.findUnique({ where: { id } });
  if (!asset) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  if (asset.entityType === "PROJECT") {
    await requireProjectAccess(actor.id, actor.role, asset.entityId);
  } else if (asset.entityType === "TASK") {
    const task = await prisma.task.findUnique({
      where: { id: asset.entityId },
      select: { projectId: true },
    });
    if (task) {
      await requireProjectAccess(actor.id, actor.role, task.projectId);
    }
  }

  const provider = getStorageProvider();
  const targetUrl = await provider.getUrl({ storageKey: asset.fileUrl });

  // External links redirect directly
  if (asset.fileUrl.startsWith("link:")) {
    return NextResponse.redirect(targetUrl);
  }

  const upstream = await fetch(targetUrl);
  if (!upstream.ok) {
    // Fallback: try non-signed public HTTPS delivery for Cloudinary raw/upload files
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const isPdf = asset.fileType === "application/pdf";
    const fallbackUrl = `https://res.cloudinary.com/${cloudName}/${
      isPdf ? "raw" : asset.fileType.startsWith("image/") ? "image" : "raw"
    }/upload/${asset.fileUrl}`;

    const retry = await fetch(fallbackUrl);
    if (!retry.ok) {
      return NextResponse.json(
        { error: `Failed to fetch file (${upstream.status})` },
        { status: 502 }
      );
    }

    const bytes = await retry.arrayBuffer();
    const urlObj = new URL(request.url);
    const download = urlObj.searchParams.get("download") === "1";

    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": asset.fileType || "application/octet-stream",
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${asset.fileName.replace(/"/g, "")}"`,
        "X-Frame-Options": "SAMEORIGIN",
        "Cache-Control": "private, max-age=300",
      },
    });
  }

  const bytes = await upstream.arrayBuffer();
  const urlObj = new URL(request.url);
  const download = urlObj.searchParams.get("download") === "1";

  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": asset.fileType || "application/octet-stream",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${asset.fileName.replace(/"/g, "")}"`,
      "X-Frame-Options": "SAMEORIGIN",
      "Cache-Control": "private, max-age=300",
    },
  });
}
