"use client";

import * as React from "react";
import { useState, useTransition } from "react";

import { validateUploadFile } from "@/lib/upload-validation";
import { getStorageProvider } from "@/lib/storage/factory";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from "@/components/ui/dialog";
import { useRouter } from "next/navigation";

type UploadStatus = "idle" | "validating" | "uploading" | "success" | "error";

type FileUploaderProps = {
  /** Optional taskId to associate the attachment with a task */
  taskId?: string;
  /** Maximum number of files allowed */
  maxFiles?: number;
  /** Accepted MIME types (defaults to task-appropriate types) */
  accept?: string;
  /** Disabled state */
  disabled?: boolean;
};

export type UploadedFile = {
  id: string;
  storageKey: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  uploadedAt: string;
  url: string;
};

export function FileUploader({
  taskId,
  maxFiles = 5,
  accept = "image/*,application/pdf,.txt,.md",
  disabled = false
}: FileUploaderProps) {
  const [status, setStatus] = useState<UploadStatus>("idle");
  const [files, setFiles] = useState<UploadedFile[]>(() => {
    // Pre-load any existing attachments for this task if taskId provided
    return [];
  });
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = e.target.files;
    if (!selectedFiles || selectedFiles.length === 0) return;

    const newFiles = Array.from(selectedFiles);

    if (files.length + newFiles.length > maxFiles) {
      setError(`Maximum ${maxFiles} files allowed`);
      return;
    }

    setStatus("validating");

    const validatedFiles: UploadedFile[] = [];

    for (const file of newFiles) {
      // Read file as ArrayBuffer, then convert to Buffer
      const bytes = await file.arrayBuffer();
      const buffer = Buffer.from(bytes);

      // Validate the file
      const validation = validateUploadFile(buffer, file.type, file.name);
      if (!validation.valid) {
        setError(validation.error);
        setStatus("idle");
        return;
      }

      // Upload to storage provider
      setStatus("uploading");
      const provider = getStorageProvider();
      try {
        const { storageKey, publicId } = await provider.upload({
          buffer,
          mimeType: file.type,
          fileName: file.name,
        });

        // Get signed URL for download
        const url = await provider.getUrl({ storageKey });

        validatedFiles.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          storageKey,
          fileName: file.name,
          fileSize: file.size,
          mimeType: file.type,
          uploadedAt: new Date().toISOString(),
          url,
        });
      } catch (err: any) {
        setError(err.message || "Upload failed");
        setStatus("idle");
        return;
      }
    }

    if (validatedFiles.length > 0) {
      setFiles((prev) => [...prev, ...validatedFiles]);
      setStatus("success");
      // Clear the input by creating a new one
      // Note: We can't directly reset the <input> element, but we can prompt the user
    }
  };

  const handleDelete = async (fileId: string) => {
    setStatus("idle");
    const provider = getStorageProvider();
    const fileToDelete = files.find(f => f.id === fileId);

    if (fileToDelete) {
      try {
        await provider.delete({ storageKey: fileToDelete.storageKey });
        setFiles((prev) => prev.filter(f => f.id !== fileId));
        setStatus("success");
      } catch (err: any) {
        setError(err.message || "Failed to delete file");
        setStatus("error");
      }
    }
  };

  // Auto-clear error when user starts a new upload
  React.useEffect(() => {
    if (status === "success" || status === "idle") {
      setError(null);
    }
  }, [status]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {taskId ? `Task Attachments` : "File Upload"}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {error && (
          <p className="text-sm text-destructive mb-2">{error}</p>
        )}

        {/* Upload zone */}
        <div className="border rounded-md p-4 text-center mb-4 cursor-pointer hover:bg-muted/50 transition-colors"
          onClick={(e: React.MouseEvent<HTMLDivElement>) => (e.target as HTMLElement)?.click()}
          style={{ borderColor: borderColor(status) }}>
          <svg
            className="w-6 h-6 mx-auto mb-2 text-muted-foreground"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="17" y1="8" x2="23" y2="8" />
            <line x1="12" y1="3" x2="12" y2="9" />
          </svg>
          <p className="text-sm text-muted-foreground">Click to upload or drag files here</p>
          <p className="text-xs text-muted-foreground mt-1">Max {maxFiles} files, 10 MB each</p>
          <input
            type="file"
            multiple
            accept={accept}
            onChange={handleFileSelect}
            style={{ display: "none" }}
            disabled={disabled}
          />
        </div>

        {/* Upload status */}
        {status === "uploading" && (
          <p className="text-xs text-muted-foreground mb-2">Uploading...</p>
        )}

        {/* Uploaded files list */}
        {files.length > 0 && (
          <div className="mt-3 space-y-2 max-h-40 overflow-y-auto">
            {files.map((file) => (
              <div
                key={file.id}
                className="flex items-center justify-between p-3 rounded-lg bg-muted/50"
              >
                <div className="flex items-center gap-3">
                  <Badge variant="secondary" className="text-xs">
                    {getFileIcon(file.mimeType)}
                  </Badge>
                  <span className="text-sm text-foreground">
                    {file.fileName}
                    {file.fileSize > 0 && `
                      <span className="text-xs text-muted-foreground">
                        ({Math.round(file.fileSize / 1024)} KB)
                      </span>
                    `}
                  </span>
                </div>
                <button
                  onClick={() => handleDelete(file.id)}
                  className="text-xs text-destructive hover:text-destructive"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}

        {/* No files message */}
        {files.length === 0 && !error && (
          <p className="text-xs text-muted-foreground">No files uploaded yet</p>
        )}
      </CardContent>
      <CardFooter>
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={disabled || status === "uploading" || isPending}
            onClick={() => (document.querySelector('input[type="file"]') as HTMLInputElement | null)?.click()}
          >
            {isPending ? "Uploading..." : "Upload Files"}
          </Button>
          {taskId && (
            <Button
              variant="ghost"
              size="sm"
              disabled={isPending}
            >
              Done
            </Button>
          )}
        </div>
      </CardFooter>
    </Card>
  );
}

/** Return a suitable badge icon based on MIME type */
function getFileIcon(mimeType: string): string {
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType === "application/pdf") return "file-text";
  if (mimeType.startsWith("text/")) return "file";
  return "file";
}

/** Apply appropriate border color based on upload status */
function borderColor(status: UploadStatus): string {
  switch (status) {
    case "uploading": return "border-blue-500";
    case "success": return "border-green-500";
    case "error": return "border-red-500";
    default: return "border-muted-foreground";
  }
}