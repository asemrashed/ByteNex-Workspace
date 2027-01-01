"use client";

import { useEffect, useRef, useState } from "react";
import {
  Download,
  ExternalLink,
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

export type PreviewFileInfo = {
  id?: string;
  fileName: string;
  fileType: string;
  url: string;
};

/**
 * Convert Google Drive, YouTube, or Vimeo share URLs into embeddable iframe URLs.
 */
function getEmbedVideoUrl(url: string): string | null {
  // Google Drive: /file/d/<ID>/view or ?id=<ID>
  const driveMatch =
    url.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i) ||
    url.match(/drive\.google\.com\/open\?id=([^&#]+)/i);
  if (driveMatch?.[1]) {
    return `https://drive.google.com/file/d/${driveMatch[1]}/preview`;
  }

  // YouTube: watch?v=<ID> or youtu.be/<ID> or shorts/<ID>
  const ytMatch =
    url.match(/youtube\.com\/watch\?v=([^&#]+)/i) ||
    url.match(/youtu\.be\/([^?&#]+)/i) ||
    url.match(/youtube\.com\/shorts\/([^?&#]+)/i);
  if (ytMatch?.[1]) {
    return `https://www.youtube.com/embed/${ytMatch[1]}?rel=0`;
  }

  // Vimeo: vimeo.com/<ID>
  const vimeoMatch = url.match(/vimeo\.com\/(\d+)/i);
  if (vimeoMatch?.[1]) {
    return `https://player.vimeo.com/video/${vimeoMatch[1]}`;
  }

  return null;
}

/** Convert Google Drive PDF links to embeddable /preview URLs */
function getPdfPreviewUrl(file: PreviewFileInfo): string {
  const driveMatch =
    file.url.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i) ||
    file.url.match(/drive\.google\.com\/open\?id=([^&#]+)/i);
  if (driveMatch?.[1]) {
    return `https://drive.google.com/file/d/${driveMatch[1]}/preview`;
  }
  // Prefer same-origin inline proxy for stored Cloudinary PDFs so <iframe> always renders
  if (file.id && !/^https?:\/\/(?!res\.cloudinary\.com)/i.test(file.url)) {
    return `/api/assets/${file.id}`;
  }
  return file.url;
}

function CustomVideoPlayer({ src }: { src: string }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [volume, setVolume] = useState(0.8);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = volume;
    v.muted = muted;
  }, [volume, muted]);

  function togglePlay() {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
    }
  }

  function skip(seconds: number) {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + seconds));
  }

  function changeSpeed(next: number) {
    setSpeed(next);
    if (videoRef.current) videoRef.current.playbackRate = next;
  }

  function fmt(sec: number) {
    if (!Number.isFinite(sec)) return "0:00";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  return (
    <div className="flex w-full flex-col gap-2.5">
      {/* Standard YouTube 16:9 video ratio */}
      <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-black">
        <video
          ref={videoRef}
          src={src}
          onClick={togglePlay}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
          className="h-full w-full cursor-pointer object-contain"
        />
      </div>

      {/* Seek Bar */}
      <div className="flex items-center gap-2 text-[11px] tabular-nums text-muted-foreground">
        <span>{fmt(currentTime)}</span>
        <input
          type="range"
          min={0}
          max={duration || 0}
          step={0.1}
          value={currentTime}
          onChange={(e) => {
            const t = Number(e.target.value);
            setCurrentTime(t);
            if (videoRef.current) videoRef.current.currentTime = t;
          }}
          className="h-1.5 flex-1 cursor-pointer accent-primary"
        />
        <span>{fmt(duration)}</span>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => skip(-5)}
            title="Back 5 seconds"
            className="flex h-8 items-center gap-1 rounded-md border border-border px-2 text-xs hover:bg-muted"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>-5s</span>
          </button>

          <button
            type="button"
            onClick={togglePlay}
            title={playing ? "Pause" : "Play"}
            className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => skip(5)}
            title="Forward 5 seconds"
            className="flex h-8 items-center gap-1 rounded-md border border-border px-2 text-xs hover:bg-muted"
          >
            <span>+5s</span>
            <RotateCw className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1 text-xs text-muted-foreground">
            <span>Speed</span>
            <select
              value={speed}
              onChange={(e) => changeSpeed(Number(e.target.value))}
              className="h-7 rounded-md border border-border bg-background px-1.5 text-xs text-foreground"
            >
              {[0.5, 0.75, 1, 1.25, 1.5, 2].map((s) => (
                <option key={s} value={s}>
                  {s}x
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              title={muted ? "Unmute" : "Mute"}
              className="text-muted-foreground hover:text-foreground"
            >
              {muted || volume === 0 ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <input
              type="range"
              aria-label="Volume"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => {
                const v = Number(e.target.value);
                setVolume(v);
                if (v > 0 && muted) setMuted(false);
              }}
              className="h-1.5 w-20 cursor-pointer accent-primary"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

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
  const embedVideoUrl = isVideo ? getEmbedVideoUrl(file.url) : null;
  const pdfSrc = isPdf ? getPdfPreviewUrl(file) : file.url;

  // Big modal for PDF, YouTube 16:9 medium-wide modal for Video & Image
  const sizeClass = isPdf
    ? "sm:max-w-6xl w-[95vw]"
    : "sm:max-w-3xl w-[94vw]";

  return (
    <Dialog open={Boolean(file)} onOpenChange={(next) => !next && onClose()}>
      <DialogContent onClose={onClose} className={sizeClass}>
        <DialogHeader>
          <DialogTitle className="truncate pr-6 text-base">
            {file.fileName}
          </DialogTitle>
        </DialogHeader>

        <div className="flex max-h-[75vh] min-h-[240px] items-center justify-center overflow-auto rounded-lg border border-border bg-muted/40 p-2.5">
          {isImage ? (
            <img
              src={file.url}
              alt={file.fileName}
              className="max-h-[62vh] w-auto rounded-md object-contain"
            />
          ) : isVideo && embedVideoUrl ? (
            <div className="aspect-video w-full overflow-hidden rounded-lg bg-black">
              <iframe
                src={embedVideoUrl}
                title={file.fileName}
                allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                allowFullScreen
                className="h-full w-full border-0"
              />
            </div>
          ) : isVideo ? (
            <CustomVideoPlayer src={file.url} />
          ) : isPdf ? (
            <iframe
              src={pdfSrc}
              title={file.fileName}
              className="h-[72vh] w-full rounded-md border-0 bg-white"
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
            href={file.id && isPdf ? `/api/assets/${file.id}?download=1` : file.url}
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
