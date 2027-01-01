"use client";

import * as React from "react";
import { useState, useTransition, useRef } from "react";
import {
  getTaskAttachments,
  validateUploadedFile,
  type AttachmentDTO,
  uploadTaskAttachment,
  deleteTaskAttachment,
  getAttachmentDownloadUrl,
} from "@/app/actions/task-attachments";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Paperclip, Download, Trash2, Eye } from "lucide-react";
import { FilePreviewModal, type PreviewFileInfo } from "@/components/ui/file-preview-modal";

type TaskAttachmentsSectionProps = {
  taskId: string;
};

export function TaskAttachmentsSection({ taskId }: TaskAttachmentsSectionProps) {
  const [attachments, setAttachments] = useState<AttachmentDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<PreviewFileInfo | null>(null);
  const [isPending, startTransition] = useTransition();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    let active = true;
    getTaskAttachments(taskId)
      .then((res) => {
        if (active) {
          setAttachments(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          console.error("Failed to load attachments:", err);
          setError("Failed to load attachments");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [taskId]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    const inputEl = e.target;

    const validation = await validateUploadedFile(file);
    if (!validation.valid) {
      setError(validation.error);
      inputEl.value = "";
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    startTransition(async () => {
      try {
        const result = await uploadTaskAttachment(taskId, formData);
        if (result.success) {
          setAttachments((prev) => [result.attachment, ...prev]);
          setError(null);
        } else {
          setError(result.error);
        }
      } catch (err: any) {
        setError(err.message || "Failed to upload attachment");
      } finally {
        inputEl.value = "";
      }
    });
  };

  const handleDelete = (attachmentId: string) => {
    setError(null);
    startTransition(async () => {
      const result = await deleteTaskAttachment(attachmentId);
      if (result.success) {
        setAttachments((prev) => prev.filter((a) => a.id !== attachmentId));
      } else {
        setError(result.error);
      }
    });
  };

  const handleView = async (attachment: AttachmentDTO) => {
    setError(null);
    const result = await getAttachmentDownloadUrl(attachment.id);
    if (result.success) {
      setPreviewFile({
        fileName: attachment.fileName,
        fileType: attachment.mimeType,
        url: result.url,
      });
    } else {
      setError(result.error);
    }
  };

  const handleDownload = async (attachment: AttachmentDTO) => {
    setError(null);
    const result = await getAttachmentDownloadUrl(attachment.id);
    if (result.success) {
      const link = document.createElement("a");
      link.href = result.url;
      link.download = attachment.fileName;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else {
      setError(result.error);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
          <Paperclip className="h-4 w-4 text-slate-500" />
          Attachments ({attachments.length})
        </h3>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => fileInputRef.current?.click()}
          disabled={isPending}
        >
          {isPending ? "Uploading..." : "Upload File"}
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/mp4,video/webm,video/quicktime,application/pdf,.txt,.md"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>

      {error && <p className="text-xs text-destructive">{error}</p>}

      {loading ? (
        <p className="text-xs text-muted-foreground">Loading attachments...</p>
      ) : attachments.length === 0 ? (
        <p className="text-xs text-muted-foreground">No attachments yet.</p>
      ) : (
        <div className="max-h-48 space-y-2 overflow-y-auto">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
            >
              <div className="flex min-w-0 items-center gap-2">
                <Badge variant="secondary" className="shrink-0 text-[10px]">
                  {att.mimeType.startsWith("image/")
                    ? "IMG"
                    : att.mimeType === "application/pdf"
                      ? "PDF"
                      : "FILE"}
                </Badge>
                <span className="truncate text-xs font-medium text-slate-800">
                  {att.fileName}
                </span>
                {att.fileSize > 0 && (
                  <span className="shrink-0 text-[11px] text-slate-400">
                    ({Math.max(1, Math.round(att.fileSize / 1024))} KB)
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-primary hover:text-primary"
                  disabled={isPending}
                  onClick={() => handleView(att)}
                  title="View"
                >
                  <Eye className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-muted-foreground"
                  disabled={isPending}
                  onClick={() => handleDownload(att)}
                  title="Download"
                >
                  <Download className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-destructive hover:text-destructive"
                  disabled={isPending}
                  onClick={() => handleDelete(att.id)}
                  title="Delete"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
      <FilePreviewModal file={previewFile} onClose={() => setPreviewFile(null)} />
    </div>
  );
}
