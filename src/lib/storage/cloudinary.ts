import type { UploadApiOptions } from "cloudinary";
import { v2 as cloudinary } from "cloudinary";
import type { StorageProvider } from "./types";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME!,
  api_key: process.env.CLOUDINARY_API_KEY!,
  api_secret: process.env.CLOUDINARY_API_SECRET!,
  secure: true,
});

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

function getResourceTypeFromKey(storageKey: string): "image" | "video" | "raw" {
  const lower = storageKey.toLowerCase();
  if (lower.endsWith(".pdf") || lower.endsWith(".txt") || lower.endsWith(".md")) {
    return "raw";
  }
  if (lower.endsWith(".mp4") || lower.endsWith(".webm") || lower.endsWith(".mov")) {
    return "video";
  }
  return "image";
}

export class CloudinaryProvider implements StorageProvider {
  async upload({
    buffer,
    mimeType,
  }: {
    buffer: Buffer;
    mimeType: string;
    fileName: string;
  }) {
    if (buffer.length > MAX_FILE_SIZE) {
      throw new Error(
        `File size exceeds 10 MB limit. File was ${Math.round(buffer.length / 1024 / 1024)} MB`
      );
    }

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/gif",
      "image/webp",
      "application/pdf",
      "text/plain",
      "text/markdown",
      "video/mp4",
      "video/webm",
      "video/quicktime",
    ];
    if (!allowedTypes.includes(mimeType)) {
      throw new Error(
        `File type ${mimeType} is not allowed. Allowed: ${allowedTypes.join(", ")}`
      );
    }

    const isImage = mimeType.startsWith("image/");
    const isVideo = mimeType.startsWith("video/");
    const ext =
      mimeType === "application/pdf"
        ? ".pdf"
        : mimeType.startsWith("text/")
          ? ".txt"
          : mimeType === "video/mp4"
            ? ".mp4"
            : mimeType === "video/webm"
              ? ".webm"
              : mimeType === "video/quicktime"
                ? ".mov"
                : "";
    const opaqueId = `task-${Date.now()}-${Math.random().toString(36).slice(2, 11)}${isImage ? "" : ext}`;

    const result = await cloudinary.uploader.upload(
      `data:${mimeType};base64,${buffer.toString("base64")}`,
      {
        public_id: opaqueId,
        folder: "bytenex/tasks",
        resource_type: isImage ? "image" : isVideo ? "video" : "raw",
      } as UploadApiOptions
    );

    return { storageKey: result.public_id, publicId: result.public_id };
  }

  async getUrl({
    storageKey,
    expiresInSeconds = 24 * 60 * 60,
  }: {
    storageKey: string;
    expiresInSeconds?: number;
  }) {
    // External link attachments (videos/images/PDFs added by URL)
    if (storageKey.startsWith("link:")) {
      return storageKey.slice(5);
    }
    if (/^https?:\/\//i.test(storageKey)) {
      return storageKey;
    }

    const resourceType = getResourceTypeFromKey(storageKey);

    // Fix: explicitly pass analytics: false so Next.js serverless bundles
    // never throw "Must supply sdk_semver" inside Cloudinary's URL helper.
    return cloudinary.url(storageKey, {
      resource_type: resourceType,
      secure: true,
      sign_url: true,
      url_analytics: false,
      analytics: false,
      expires_at: Math.floor(Date.now() / 1000) + expiresInSeconds,
      ...(resourceType === "image"
        ? { transformation: [{ quality: "auto:good", fetch_format: "auto" }] }
        : {}),
    } as any);
  }

  async delete({ storageKey }: { storageKey: string }) {
    if (storageKey.startsWith("link:") || /^https?:\/\//i.test(storageKey)) {
      return;
    }
    const resourceType = getResourceTypeFromKey(storageKey);
    await cloudinary.uploader.destroy(storageKey, {
      resource_type: resourceType,
    });
  }
}

export const cloudinaryProvider: CloudinaryProvider = new CloudinaryProvider();
