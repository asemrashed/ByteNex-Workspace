import { NextResponse } from "next/server";
import { v2 as cloudinary } from "cloudinary";
import { prisma } from "@/lib/db";
import { getSessionUserWithRole, requireProjectAccess } from "@/lib/project-access";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME!,
  api_key: process.env.CLOUDINARY_API_KEY!,
  api_secret: process.env.CLOUDINARY_API_SECRET!,
  secure: true,
});

/**
 * Fetch file bytes from Cloudinary using multiple official fallbacks:
 * 1. Direct Admin API resource lookup (handles image/raw/video & exact secure_url)
 * 2. Official private_download_url (works even when PDF public delivery is restricted)
 * 3. Direct signed URL with image/raw resource_type variants
 */
async function fetchCloudinaryAssetBytes(
  publicId: string,
  fileType: string
): Promise<Response | null> {
  const isPdf = fileType === "application/pdf";
  const isVideo = fileType.startsWith("video/");
  const isImage = fileType.startsWith("image/");

  const candidateTypes: ("raw" | "image" | "video")[] = isPdf
    ? ["raw", "image"]
    : isVideo
      ? ["video", "raw"]
      : isImage
        ? ["image", "raw"]
        : ["raw", "image"];

  const candidateIds = [publicId];
  if (isPdf && !publicId.toLowerCase().endsWith(".pdf")) {
    candidateIds.push(`${publicId}.pdf`);
  }
  if (isPdf && publicId.toLowerCase().endsWith(".pdf")) {
    candidateIds.push(publicId.slice(0, -4));
  }

  // 1) Try official private_download_url (signed with API_SECRET, works on restricted PDFs!)
  const expiresAt = Math.floor(Date.now() / 1000) + 300;
  for (const rt of candidateTypes) {
    for (const id of candidateIds) {
      try {
        const format = isPdf ? (rt === "raw" ? "" : "pdf") : "";
        const dlUrl = cloudinary.utils.private_download_url(id, format, {
          resource_type: rt,
          type: "upload",
          expires_at: expiresAt,
        });
        const res = await fetch(dlUrl);
        if (res.ok) return res;
      } catch {
        // continue to next candidate
      }
    }
  }

  // 2) Try Admin API resource lookup to get Cloudinary's exact secure_url
  for (const rt of candidateTypes) {
    for (const id of candidateIds) {
      try {
        const meta = (await cloudinary.api.resource(id, {
          resource_type: rt,
        })) as { secure_url?: string };
        if (meta?.secure_url) {
          const res = await fetch(meta.secure_url);
          if (res.ok) return res;
        }
      } catch {
        // continue
      }
    }
  }

  // 3) Try plain HTTPS delivery URL
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  if (cloudName) {
    for (const rt of candidateTypes) {
      for (const id of candidateIds) {
        const directUrl = `https://res.cloudinary.com/${cloudName}/${rt}/upload/${id}`;
        const res = await fetch(directUrl);
        if (res.ok) return res;
      }
    }
  }

  return null;
}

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

  // External links redirect directly
  if (asset.fileUrl.startsWith("link:")) {
    return NextResponse.redirect(asset.fileUrl.slice(5));
  }
  if (/^https?:\/\//i.test(asset.fileUrl)) {
    return NextResponse.redirect(asset.fileUrl);
  }

  const upstream = await fetchCloudinaryAssetBytes(asset.fileUrl, asset.fileType);
  if (!upstream) {
    console.error("[assets-proxy] Could not fetch asset from Cloudinary:", {
      assetId: asset.id,
      publicId: asset.fileUrl,
      fileType: asset.fileType,
    });
    return NextResponse.json(
      { error: "Unable to load file from Cloudinary storage." },
      { status: 502 }
    );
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
