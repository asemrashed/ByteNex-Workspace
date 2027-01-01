"use client";

import { useEffect, useRef, useState } from "react";
import { PenTool, StickyNote, Trash2, Plus, Eraser } from "lucide-react";
import { cn } from "@/lib/utils";

type NoteItem = {
  id: string;
  text: string;
  color: string;
};

type ScratchpadData = {
  notes: NoteItem[];
  drawingDataUrl: string | null;
};

const SYNC_EVENT = "bytenex-scratchpad-updated";
const NOTE_COLORS = [
  "bg-amber-100/90 border-amber-300/80 text-amber-950 dark:bg-amber-900/40 dark:border-amber-700/60 dark:text-amber-100",
  "bg-emerald-100/90 border-emerald-300/80 text-emerald-950 dark:bg-emerald-900/40 dark:border-emerald-700/60 dark:text-emerald-100",
  "bg-sky-100/90 border-sky-300/80 text-sky-950 dark:bg-sky-900/40 dark:border-sky-700/60 dark:text-sky-100",
  "bg-rose-100/90 border-rose-300/80 text-rose-950 dark:bg-rose-900/40 dark:border-rose-700/60 dark:text-rose-100",
];

function getStorageKey(userId: string) {
  return `bytenex-scratchpad:${userId}`;
}

function loadData(userId: string): ScratchpadData {
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (raw) {
      const parsed = JSON.parse(raw) as ScratchpadData;
      return {
        notes: Array.isArray(parsed.notes) ? parsed.notes : [],
        drawingDataUrl: parsed.drawingDataUrl ?? null,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { notes: [], drawingDataUrl: null };
}

function saveData(userId: string, data: ScratchpadData) {
  try {
    localStorage.setItem(getStorageKey(userId), JSON.stringify(data));
    window.dispatchEvent(
      new CustomEvent(SYNC_EVENT, { detail: { userId, data } })
    );
  } catch {
    // ignore storage quota errors
  }
}

export function ScratchpadBoard({
  userId,
  compact = false,
}: {
  userId: string;
  compact?: boolean;
}) {
  const [tab, setTab] = useState<"notes" | "draw">("notes");
  const [data, setData] = useState<ScratchpadData>({ notes: [], drawingDataUrl: null });
  const [newText, setNewText] = useState("");
  const [selectedColor, setSelectedColor] = useState(0);
  const [penColor, setPenColor] = useState("#5fb878");
  const [eraser, setEraser] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);

  // Load initial data & listen for sync events from floating pen or workspace board
  useEffect(() => {
    setData(loadData(userId));
    function onSync(e: Event) {
      const custom = e as CustomEvent<{ userId: string; data: ScratchpadData }>;
      if (custom.detail?.userId === userId) {
        setData(custom.detail.data);
      }
    }
    window.addEventListener(SYNC_EVENT, onSync);
    return () => window.removeEventListener(SYNC_EVENT, onSync);
  }, [userId]);

  // Repaint saved drawing onto canvas when switching to draw tab
  useEffect(() => {
    if (tab !== "draw") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (data.drawingDataUrl) {
      const img = new Image();
      img.onload = () => ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      img.src = data.drawingDataUrl;
    }
  }, [tab, data.drawingDataUrl]);

  function addNote() {
    const trimmed = newText.trim();
    if (!trimmed) return;
    const next: ScratchpadData = {
      ...data,
      notes: [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          text: trimmed,
          color: NOTE_COLORS[selectedColor],
        },
        ...data.notes,
      ],
    };
    setData(next);
    setNewText("");
    saveData(userId, next);
  }

  function updateNoteText(id: string, text: string) {
    const next: ScratchpadData = {
      ...data,
      notes: data.notes.map((n) => (n.id === id ? { ...n, text } : n)),
    };
    setData(next);
    saveData(userId, next);
  }

  function deleteNote(id: string) {
    const next: ScratchpadData = {
      ...data,
      notes: data.notes.filter((n) => n.id !== id),
    };
    setData(next);
    saveData(userId, next);
  }

  function getCanvasPos(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function startDraw(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const { x, y } = getCanvasPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function moveDraw(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getCanvasPos(e);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (eraser) {
      ctx.globalCompositeOperation = "destination-out";
      ctx.lineWidth = 18;
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = penColor;
      ctx.lineWidth = 2.5;
    }
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function endDraw() {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const next: ScratchpadData = {
      ...data,
      drawingDataUrl: canvas.toDataURL("image/png"),
    };
    setData(next);
    saveData(userId, next);
  }

  function clearCanvas() {
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    }
    const next: ScratchpadData = { ...data, drawingDataUrl: null };
    setData(next);
    saveData(userId, next);
  }

  return (
    <div className="flex h-full flex-col gap-3">
      {/* Mode Toggle */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setTab("notes")}
            className={cn(
              "inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors",
              tab === "notes"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <StickyNote className="h-3.5 w-3.5" />
            Sticky Notes
          </button>
          <button
            type="button"
            onClick={() => setTab("draw")}
            className={cn(
              "inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors",
              tab === "draw"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <PenTool className="h-3.5 w-3.5" />
            Draw
          </button>
        </div>
        <span className="text-[10px] text-muted-foreground">Auto-saved</span>
      </div>

      {tab === "notes" ? (
        <div className="flex flex-1 flex-col gap-2.5">
          {/* Quick add sticky note */}
          <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-2">
            <textarea
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) addNote();
              }}
              placeholder="Write a quick note... (Ctrl+Enter to add)"
              rows={2}
              className="w-full resize-none rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary"
            />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                {["bg-amber-300", "bg-emerald-300", "bg-sky-300", "bg-rose-300"].map(
                  (swatch, i) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => setSelectedColor(i)}
                      className={cn(
                        "h-4 w-4 rounded-full border",
                        swatch,
                        selectedColor === i ? "ring-2 ring-primary ring-offset-1" : "border-transparent"
                      )}
                    />
                  )
                )}
              </div>
              <button
                type="button"
                onClick={addNote}
                disabled={!newText.trim()}
                className="inline-flex h-7 items-center gap-1 rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
          </div>

          {/* Editable sticky notes list */}
          <div
            className={cn(
              "slim-scroll flex-1 space-y-2 overflow-y-auto pr-0.5",
              compact ? "max-h-[240px]" : "max-h-[460px]"
            )}
          >
            {data.notes.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                No sticky notes yet. Jot down ideas anytime!
              </div>
            ) : (
              data.notes.map((note) => (
                <div
                  key={note.id}
                  className={cn(
                    "group relative rounded-lg border p-2.5 text-xs shadow-sm",
                    note.color
                  )}
                >
                  <button
                    type="button"
                    aria-label="Delete sticky note"
                    onClick={() => deleteNote(note.id)}
                    className="absolute right-1.5 top-1.5 rounded p-0.5 opacity-60 transition-opacity hover:bg-black/10 hover:opacity-100"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                  <textarea
                    value={note.text}
                    onChange={(e) => updateNoteText(note.id, e.target.value)}
                    rows={Math.max(2, note.text.split("\n").length)}
                    className="w-full resize-none bg-transparent pr-5 text-xs leading-relaxed outline-none"
                  />
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-2 py-1.5">
            <div className="flex items-center gap-1.5">
              {["#5fb878", "#f05a37", "#9b51e0", "#3b82f6", "#eab308", "#1e293b"].map(
                (c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setEraser(false);
                      setPenColor(c);
                    }}
                    style={{ backgroundColor: c }}
                    className={cn(
                      "h-4 w-4 rounded-full border",
                      !eraser && penColor === c
                        ? "ring-2 ring-primary ring-offset-1"
                        : "border-white/50"
                    )}
                  />
                )
              )}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setEraser((v) => !v)}
                className={cn(
                  "inline-flex h-6 items-center gap-1 rounded px-2 text-[10px] font-medium",
                  eraser
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-background text-muted-foreground hover:text-foreground"
                )}
              >
                <Eraser className="h-3 w-3" />
                Erase
              </button>
              <button
                type="button"
                onClick={clearCanvas}
                className="inline-flex h-6 items-center gap-1 rounded border border-border bg-background px-2 text-[10px] font-medium text-destructive hover:bg-destructive/10"
              >
                Clear
              </button>
            </div>
          </div>

          <canvas
            ref={canvasRef}
            width={520}
            height={300}
            onPointerDown={startDraw}
            onPointerMove={moveDraw}
            onPointerUp={endDraw}
            onPointerCancel={endDraw}
            className="w-full touch-none rounded-lg border border-border bg-white dark:bg-slate-900 cursor-crosshair"
            style={{ height: compact ? "200px" : "260px" }}
          />
        </div>
      )}
    </div>
  );
}
