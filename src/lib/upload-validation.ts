// Extension allowlist for uploads
export const ALLOWED_EXTENSIONS = [
  "jpg",
  "jpeg",
  "png",
  "gif",
  "webp",
  "pdf",
  "txt",
  "md",
  "mp4",
  "webm",
  "mov",
];

// MIME type allowlist
export const ALLOWED_MIME_TYPES = [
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

function verifyMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 4) return mimeType.startsWith("text/");

  switch (mimeType) {
    case "image/jpeg":
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case "image/png":
      return (
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47
      );
    case "image/gif":
      return (
        buffer[0] === 0x47 &&
        buffer[1] === 0x49 &&
        buffer[2] === 0x46 &&
        buffer[3] === 0x38
      );
    case "image/webp":
      return (
        buffer.length >= 12 &&
        buffer.toString("ascii", 0, 4) === "RIFF" &&
        buffer.toString("ascii", 8, 12) === "WEBP"
      );
    case "application/pdf":
      return buffer.toString("ascii", 0, 5) === "%PDF-";
    case "text/plain":
    case "text/markdown":
      // Reject files containing null bytes (likely binary disguised as text)
      return !buffer.subarray(0, 512).includes(0x00);
    case "video/mp4":
    case "video/quicktime":
      // ISO base media file box signature ("ftyp" at offset 4)
      return buffer.length >= 12 && buffer.toString("ascii", 4, 8) === "ftyp";
    case "video/webm":
      // EBML signature
      return (
        buffer.length >= 4 &&
        buffer[0] === 0x1a &&
        buffer[1] === 0x45 &&
        buffer[2] === 0xdf &&
        buffer[3] === 0xa3
      );
    default:
      return false;
  }
}

/**
 * Validate an uploaded file buffer (allowlist + size + path check + magic bytes).
 */
export function validateUploadFile(
  buffer: Buffer,
  mimeType: string,
  fileName?: string
): { valid: true; extension: string } | { valid: false; error: string } {
  if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
    return {
      valid: false,
      error: `File type ${mimeType} is not allowed. Allowed types: ${ALLOWED_MIME_TYPES.join(", ")}`,
    };
  }

  const extension =
    (fileName ? fileName.split(".").pop()?.toLowerCase() : mimeType.split("/")[1]) ?? "";
  if (extension && !ALLOWED_EXTENSIONS.includes(extension)) {
    return {
      valid: false,
      error: `File extension .${extension} is not allowed. Allowed extensions: ${ALLOWED_EXTENSIONS.join(", ")}`,
    };
  }

  const MAX_SIZE = 10 * 1024 * 1024;
  if (buffer.length > MAX_SIZE) {
    return {
      valid: false,
      error: `File size exceeds 10 MB limit. File was ${Math.round(buffer.length / 1024 / 1024)} MB`,
    };
  }

  if (fileName && /[/\\]/.test(fileName)) {
    return {
      valid: false,
      error: "File name contains path separators which are not allowed",
    };
  }

  if (!verifyMagicBytes(buffer, mimeType)) {
    return {
      valid: false,
      error: "File content does not match the declared file type.",
    };
  }

  return { valid: true, extension };
}
