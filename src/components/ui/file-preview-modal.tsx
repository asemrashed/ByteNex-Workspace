"use client";

import { Download, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

export type PreviewFileInfo = {
  fileName: string;
  fileType: string;
  url: string;
};

export function FilePreviewModal({
  file,
  onClose,
}: {
  file: PreviewFileInfo | null;
  onClose: () => void;
}) {
  if (!file) return null;

  const isImage = file.fileType.startsWith("image/");
  const isPdf = file.fileType === "application/pdf";
  const isVideo = file.fileType.startsWith("video/");

  return (
    <Dialog open={Boolean(file)} onOpenChange={(next) => !next && onClose()}>
      <DialogContent onClose={onClose} className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="truncate pr-6 text-base">
            {file.fileName}
          </DialogTitle>
        </DialogHeader>

        <div className="flex max-h-[70vh] min-h-[260px] items-center justify-center overflow-auto rounded-lg border border-border bg-muted/40 p-2">
          {isImage ? (
            <img
              src={file.url}
              alt={file.fileName}
              className="max-h-[65vh] w-auto rounded-md object-contain"
            />
          ) : isVideo ? (
            <video
              src={file.url}
              controls
              className="max-h-[65vh] w-full rounded-md bg-black"
            />
          ) : isPdf ? (
            <iframe
              src={file.url}
              title={file.fileName}
              className="h-[65vh] w-full rounded-md bg-white"
            />
          ) : (
            <div className="p-8 text-center text-sm text-muted-foreground">
              Preview isn&apos;t available for this file type. Download or open in a new tab.
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <a
            href={file.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-muted"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open in Tab
          </a>
          <a
            href={file.url}
            download={file.fileName}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Download className="h-3.5 w-3.5" />
            Download
          </a>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
