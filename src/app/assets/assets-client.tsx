"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Upload,
  Download,
  Trash2,
  FileText,
  Image as ImageIcon,
  Search,
  FolderOpen,
  LayoutGrid,
  List,
} from "lucide-react";
import { FilePreviewModal, type PreviewFileInfo } from "@/components/ui/file-preview-modal";
import {
  uploadAsset,
  addLinkAsset,
  getAssetDownloadUrl,
  deleteAsset,
  type AssetDTO,
} from "@/app/actions/assets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

type ProjectOption = { id: string; name: string };

const ENTITY_TABS = [
  { key: "", label: "All Assets" },
  { key: "PROJECT", label: "Projects" },
  { key: "TASK", label: "Tasks" },
  { key: "TICKET", label: "Tickets" },
  { key: "NOTE", label: "Notes" },
  { key: "GENERAL", label: "General" },
];

export function AssetsClient({
  initialAssets,
  projects,
}: {
  initialAssets: AssetDTO[];
  projects: ProjectOption[];
}) {
  const [assets, setAssets] = useState<AssetDTO[]>(initialAssets);
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [entityFilter, setEntityFilter] = useState("");
  const [fileFilter, setFileFilter] = useState<"" | "image" | "document">("");
  const [search, setSearch] = useState("");
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [uploadMode, setUploadMode] = useState<"file" | "link">("file");
  const [linkKind, setLinkKind] = useState<"video" | "image" | "pdf">("video");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkName, setLinkName] = useState("");
  const [previewFile, setPreviewFile] = useState<PreviewFileInfo | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [uploadTargetType, setUploadTargetType] = useState<"GENERAL" | "PROJECT">("GENERAL");
  const [uploadProjectId, setUploadProjectId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const router = useRouter();

  const filtered = assets.filter((a) => {
    if (entityFilter && a.entityType !== entityFilter) return false;
    if (fileFilter === "image" && !a.fileType.startsWith("image/")) return false;
    if (fileFilter === "document" && a.fileType.startsWith("image/")) return false;
    if (
      search &&
      !a.fileName.toLowerCase().includes(search.toLowerCase()) &&
      !a.entityLabel.toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  function handleUploadSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending) return;
    setError(null);

    if (uploadMode === "link") {
      if (!linkUrl.trim()) {
        setError("Please enter a valid URL.");
        return;
      }
      const entityType =
        uploadTargetType === "PROJECT" && uploadProjectId ? "PROJECT" : "GENERAL";
      const entityId =
        uploadTargetType === "PROJECT" && uploadProjectId
          ? uploadProjectId
          : "workspace";

      startTransition(async () => {
        try {
          const res = await addLinkAsset({
            entityType,
            entityId,
            url: linkUrl,
            fileName: linkName,
            kind: linkKind,
          });
          if (!res.success) {
            setError(res.error);
            return;
          }
          const project =
            uploadTargetType === "PROJECT"
              ? projects.find((p) => p.id === uploadProjectId)
              : null;
          setAssets((prev) => [
            { ...res.asset, entityLabel: project ? project.name : "General" },
            ...prev,
          ]);
          setIsUploadOpen(false);
          setLinkUrl("");
          setLinkName("");
          setUploadTargetType("GENERAL");
          setUploadProjectId("");
          router.refresh();
        } catch (err: any) {
          setError(err?.message || "Failed to add link");
        }
      });
      return;
    }

    const file = fileRef.current?.files?.[0];
    if (!file) {
      setError("Please select a file or image.");
      return;
    }

    const fd = new FormData();
    fd.append("file", file);
    if (uploadTargetType === "PROJECT" && uploadProjectId) {
      fd.append("entityType", "PROJECT");
      fd.append("entityId", uploadProjectId);
    } else {
      fd.append("entityType", "GENERAL");
      fd.append("entityId", "workspace");
    }

    startTransition(async () => {
      try {
        const res = await uploadAsset(fd);
        if (!res.success) {
          setError(res.error);
          return;
        }
        const project =
          uploadTargetType === "PROJECT"
            ? projects.find((p) => p.id === uploadProjectId)
            : null;
        setAssets((prev) => [
          {
            ...res.asset,
            entityLabel: project ? project.name : "General",
          },
          ...prev,
        ]);
        setIsUploadOpen(false);
        setUploadTargetType("GENERAL");
        setUploadProjectId("");
        if (fileRef.current) fileRef.current.value = "";
        router.refresh();
      } catch (err: any) {
        setError(err?.message || "Upload failed");
      }
    });
  }

  function handleView(asset: AssetDTO) {
    setError(null);
    if (asset.previewUrl) {
      setPreviewFile({
        id: asset.id,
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
          id: asset.id,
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

  function confirmDeleteAsset() {
    if (isPending || !confirmDeleteId) return;
    const assetId = confirmDeleteId;
    setError(null);

    startTransition(async () => {
      const res = await deleteAsset(assetId);
      setConfirmDeleteId(null);
      if (res.success) {
        setAssets((prev) => prev.filter((a) => a.id !== assetId));
        router.refresh();
      } else {
        setError(res.error);
      }
    });
  }

  const totalBytes = assets.reduce((sum, a) => sum + a.fileSize, 0);
  const totalMB = (totalBytes / (1024 * 1024)).toFixed(2);
  const imageCount = assets.filter((a) => a.fileType.startsWith("image/")).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Assets Library
          </h1>
          <p className="text-sm text-slate-500">
            {assets.length} file{assets.length === 1 ? "" : "s"} · {imageCount} image
            {imageCount === 1 ? "" : "s"} · {totalMB} MB stored
          </p>
        </div>

        <Button
          onClick={() => {
            setError(null);
            setIsUploadOpen(true);
          }}
          className="bg-[#5fb878] text-white hover:bg-[#4fa467]"
        >
          <Upload className="mr-2 h-4 w-4" />
          Upload Asset
        </Button>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Structured filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {ENTITY_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setEntityFilter(tab.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                entityFilter === tab.key
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search files..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 w-44 pl-8 text-xs"
            />
          </div>
          <select
            value={fileFilter}
            onChange={(e) => setFileFilter(e.target.value as any)}
            className="h-8 rounded-md border border-border bg-card px-2 text-xs"
          >
            <option value="">All types</option>
            <option value="image">Images</option>
            <option value="document">Documents</option>
          </select>
          <div className="flex items-center rounded-lg border border-border bg-card p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors ${
                viewMode === "list"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted"
              }`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors ${
                viewMode === "grid"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-14 text-center shadow-sm">
          <FolderOpen className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
          <p className="text-sm font-medium text-foreground">No assets found</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Upload files or images here, or attach them directly inside any project or task.
          </p>
        </div>
      ) : viewMode === "list" ? (
        <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-left text-xs font-semibold text-muted-foreground">
                <th className="p-3.5">File</th>
                <th className="p-3.5">Category</th>
                <th className="p-3.5">Attached To</th>
                <th className="p-3.5">Size</th>
                <th className="p-3.5">Uploaded By</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((asset) => (
                <tr key={asset.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                  <td className="p-3.5">
                    <button
                      type="button"
                      onClick={() => handleView(asset)}
                      className="text-left font-medium text-primary hover:underline"
                    >
                      {asset.fileName}
                    </button>
                  </td>
                  <td className="p-3.5">
                    <Badge variant="secondary" className="text-[10px]">
                      {asset.entityType}
                    </Badge>
                  </td>
                  <td className="p-3.5 text-xs text-muted-foreground">
                    {asset.projectId ? (
                      <Link href={`/projects/${asset.projectId}`} className="text-primary hover:underline">
                        {asset.entityLabel}
                      </Link>
                    ) : (
                      asset.entityLabel
                    )}
                  </td>
                  <td className="p-3.5 text-xs text-muted-foreground">
                    {Math.max(1, Math.round(asset.fileSize / 1024))} KB
                  </td>
                  <td className="p-3.5 text-xs text-muted-foreground">{asset.uploaderName}</td>
                  <td className="p-3.5 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isPending}
                        onClick={() => handleDownload(asset)}
                        className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                      >
                        <Download className="mr-1 h-3.5 w-3.5" />
                        Download
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isPending}
                        onClick={() => handleDelete(asset.id)}
                        className="h-8 px-2 text-xs text-destructive hover:text-destructive"
                      >
                        <Trash2 className="mr-1 h-3.5 w-3.5" />
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((asset) => {
            const isImage = asset.fileType.startsWith("image/");
            return (
              <div
                key={asset.id}
                className="flex flex-col overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm transition-shadow hover:shadow-md"
              >
                {isImage && asset.previewUrl ? (
                  <img
                    src={asset.previewUrl}
                    alt={asset.fileName}
                    className="h-36 w-full bg-slate-100 object-cover"
                  />
                ) : (
                  <div className="flex h-36 items-center justify-center bg-slate-50 text-slate-300">
                    {isImage ? (
                      <ImageIcon className="h-10 w-10" />
                    ) : (
                      <FileText className="h-10 w-10" />
                    )}
                  </div>
                )}

                <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleView(asset)}
                        className="line-clamp-1 text-left text-sm font-medium text-primary hover:underline"
                        title={asset.fileName}
                      >
                        {asset.fileName}
                      </button>
                      <Badge variant="secondary" className="shrink-0 text-[10px]">
                        {asset.entityType}
                      </Badge>
                    </div>
                    <p className="truncate text-xs text-slate-500">
                      {asset.projectId ? (
                        <Link
                          href={`/projects/${asset.projectId}`}
                          className="text-[#4fa467] hover:underline"
                        >
                          {asset.entityLabel}
                        </Link>
                      ) : (
                        asset.entityLabel
                      )}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {Math.max(1, Math.round(asset.fileSize / 1024))} KB ·{" "}
                      {asset.uploaderName} ·{" "}
                      {new Date(asset.createdAt).toLocaleDateString()}
                    </p>
                  </div>

                  <div className="flex items-center justify-end gap-1 border-t border-border pt-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isPending}
                      onClick={() => handleDownload(asset)}
                      className="h-7 px-2 text-xs text-muted-foreground"
                    >
                      <Download className="mr-1 h-3.5 w-3.5" />
                      Download
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={isPending}
                      onClick={() => handleDelete(asset.id)}
                      className="h-7 w-7 text-destructive hover:text-destructive"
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

      {/* Upload Asset Modal */}
      <Dialog
        open={isUploadOpen}
        onOpenChange={(next) => {
          if (!next && !isPending) setIsUploadOpen(false);
          else if (next) setIsUploadOpen(true);
        }}
      >
        <DialogContent
          onClose={() => {
            if (!isPending) setIsUploadOpen(false);
          }}
        >
          <DialogHeader>
            <div className="flex flex-wrap items-center justify-between gap-2 pr-4">
              <DialogTitle>Add Asset</DialogTitle>
              <div className="flex items-center rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setUploadMode("file")}
                  className={`rounded-md px-3 py-1 font-medium transition-colors ${
                    uploadMode === "file"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Upload File
                </button>
                <button
                  type="button"
                  onClick={() => setUploadMode("link")}
                  className={`rounded-md px-3 py-1 font-medium transition-colors ${
                    uploadMode === "link"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Add Link
                </button>
              </div>
            </div>
            <DialogDescription>
              {uploadMode === "file"
                ? "Upload images or documents (max 10 MB). Supported: JPG, PNG, GIF, WEBP, PDF, TXT, MD."
                : "Attach a Video (Google Drive / YouTube / direct MP4), Image, or PDF link."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleUploadSubmit} className="space-y-4 py-2">
            {error && (
              <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                {error}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="asset-target">Folder / Category</Label>
              <select
                id="asset-target"
                value={uploadTargetType}
                onChange={(e) =>
                  setUploadTargetType(e.target.value as "GENERAL" | "PROJECT")
                }
                className="flex h-9 w-full rounded-md border border-input bg-white px-3 py-1 text-sm shadow-sm"
              >
                <option value="GENERAL">General Workspace Assets</option>
                <option value="PROJECT">Attach to a Project</option>
              </select>
            </div>

            {uploadTargetType === "PROJECT" && (
              <div className="space-y-2">
                <Label htmlFor="asset-project">Project</Label>
                <select
                  id="asset-project"
                  required
                  value={uploadProjectId}
                  onChange={(e) => setUploadProjectId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-white px-3 py-1 text-sm shadow-sm"
                >
                  <option value="">Select a project...</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {uploadMode === "file" ? (
              <div className="space-y-2">
                <Label htmlFor="asset-file">File or Image</Label>
                <input
                  ref={fileRef}
                  id="asset-file"
                  type="file"
                  required
                  accept="image/*,application/pdf,.txt,.md"
                  className="block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-1 file:text-xs file:font-medium file:text-foreground hover:file:bg-muted/80"
                />
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="asset-link-kind">Type</Label>
                    <select
                      id="asset-link-kind"
                      value={linkKind}
                      onChange={(e) =>
                        setLinkKind(e.target.value as "video" | "image" | "pdf")
                      }
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
                    >
                      <option value="video">Video URL</option>
                      <option value="image">Image URL</option>
                      <option value="pdf">PDF URL</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="asset-link-name">Title</Label>
                    <Input
                      id="asset-link-name"
                      type="text"
                      required
                      value={linkName}
                      onChange={(e) => setLinkName(e.target.value)}
                      placeholder="e.g. Promo Video"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="asset-link-url">URL (Google Drive / YouTube / Direct)</Label>
                  <Input
                    id="asset-link-url"
                    type="url"
                    required
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/..."
                  />
                </div>
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => setIsUploadOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isPending}
              >
                {isPending
                  ? "Saving..."
                  : uploadMode === "link"
                    ? "Save Link"
                    : "Upload"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={Boolean(confirmDeleteId)}
        onOpenChange={(next) => {
          if (!next) setConfirmDeleteId(null);
        }}
        title="Delete Asset?"
        description="This file will be permanently removed from storage and the Assets library."
        confirmLabel="Delete Asset"
        loading={isPending}
        onConfirm={confirmDeleteAsset}
      />
      <FilePreviewModal file={previewFile} onClose={() => setPreviewFile(null)} />
    </div>
  );
}
