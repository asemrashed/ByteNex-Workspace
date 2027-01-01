"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Paperclip, Download, Trash2, Upload, FileText, Image as ImageIcon, Eye, Video } from "lucide-react";
import { FilePreviewModal, type PreviewFileInfo } from "@/components/ui/file-preview-modal";
import {
  listEntityAssets,
  uploadAsset,
  getAssetDownloadUrl,
  deleteAsset,
  type AssetDTO,
  type AssetEntityType,
} from "@/app/actions/assets";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export function EntityAssetsSection({
  entityType,
  entityId,
  title = "Files & Images",
}: {
  entityType: AssetEntityType;
  entityId: string;
  title?: string;
}) {
  const [assets, setAssets] = useState<AssetDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<PreviewFileInfo | null>(null);
  const [isPending, startTransition] = useTransition();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    listEntityAssets(entityType, entityId)
      .then((res) => {
        if (active) {
          setAssets(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err?.message || "Failed to load files");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [entityType, entityId]);

  function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || isPending) return;
    setError(null);
    const input = e.target;

    const fd = new FormData();
    fd.append("entityType", entityType);
    fd.append("entityId", entityId);
    fd.append("file", file);

    startTransition(async () => {
      try {
        const res = await uploadAsset(fd);
        if (res.success) {
          setAssets((prev) => [res.asset, ...prev]);
        } else {
          setError(res.error);
        }
      } catch (err: any) {
        setError(err?.message || "Upload failed");
      } finally {
        input.value = "";
      }
    });
  }

  function handleView(asset: AssetDTO) {
    setError(null);
    if (asset.previewUrl) {
      setPreviewFile({
        fileName: asset.fileName,
        fileType: asset.fileType,
        url: asset.previewUrl,
      });
      return;
    }
    startTransition(async () => {
      const res = await getAssetDownloadUrl(asset.id);
      if (res.success) {
        setPreviewFile({
          fileName: asset.fileName,
          fileType: asset.fileType,
          url: res.url,
        });
      } else {
        setError(res.error);
      }
    });
  }

  function handleDownload(asset: AssetDTO) {
    setError(null);
    startTransition(async () => {
      const res = await getAssetDownloadUrl(asset.id);
      if (res.success) {
        const a = document.createElement("a");
        a.href = res.url;
        a.download = asset.fileName;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      } else {
        setError(res.error);
      }
    });
  }

  function handleDelete(assetId: string) {
    if (isPending) return;
    setConfirmDeleteId(assetId);
  }

  function confirmDeleteFile() {
    if (isPending || !confirmDeleteId) return;
    const assetId = confirmDeleteId;
    setError(null);

    startTransition(async () => {
      const res = await deleteAsset(assetId);
      setConfirmDeleteId(null);
      if (res.success) {
        setAssets((prev) => prev.filter((a) => a.id !== assetId));
      } else {
        setError(res.error);
      }
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
          <Paperclip className="h-4 w-4 text-slate-500" />
          {title} ({assets.length})
        </h3>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isPending}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload className="mr-1.5 h-3.5 w-3.5" />
          {isPending ? "Uploading..." : "Upload File / Image"}
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/mp4,video/webm,video/quicktime,application/pdf,.txt,.md"
          onChange={handleUpload}
          className="hidden"
        />
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-xs text-slate-400">Loading files...</p>
      ) : assets.length === 0 ? (
        <p className="text-xs text-slate-400">
          No files uploaded yet. Supported: JPG, PNG, GIF, WEBP, PDF, TXT, MD, MP4, WEBM, MOV (max 10 MB).
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {assets.map((asset) => {
            const isImage = asset.fileType.startsWith("image/");
            const isVideo = asset.fileType.startsWith("video/");
            return (
              <div
                key={asset.id}
                className="flex flex-col overflow-hidden rounded-lg border border-border bg-muted/40"
              >
                {isImage && asset.previewUrl ? (
                  <img
                    src={asset.previewUrl}
                    alt={asset.fileName}
                    onClick={() => handleView(asset)}
                    className="h-28 w-full cursor-pointer object-cover bg-muted"
                  />
                ) : (
                  <div
                    onClick={() => handleView(asset)}
                    className="flex h-20 cursor-pointer items-center justify-center bg-muted text-muted-foreground hover:text-foreground"
                  >
                    {isImage ? (
                      <ImageIcon className="h-6 w-6" />
                    ) : isVideo ? (
                      <Video className="h-6 w-6" />
                    ) : (
                      <FileText className="h-6 w-6" />
                    )}
                  </div>
                )}

                <div className="flex flex-1 flex-col justify-between gap-2 p-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-foreground">
                      {asset.fileName}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {Math.max(1, Math.round(asset.fileSize / 1024))} KB · {asset.uploaderName}
                    </p>
                  </div>
                  <div className="flex items-center justify-end gap-1">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-primary hover:text-primary"
                      disabled={isPending}
                      onClick={() => handleView(asset)}
                      title="View"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-muted-foreground"
                      disabled={isPending}
                      onClick={() => handleDownload(asset)}
                      title="Download"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-destructive hover:text-destructive"
                      disabled={isPending}
                      onClick={() => handleDelete(asset.id)}
                      title="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <ConfirmDialog
        open={Boolean(confirmDeleteId)}
        onOpenChange={(next) => {
          if (!next) setConfirmDeleteId(null);
        }}
        title="Delete File?"
        description="This file will be permanently deleted and cannot be recovered."
        confirmLabel="Delete File"
        loading={isPending}
        onConfirm={confirmDeleteFile}
      />
      <FilePreviewModal file={previewFile} onClose={() => setPreviewFile(null)} />
    </div>
  );
}
