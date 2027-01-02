"use client";

import { useEffect, useRef, useState } from "react";
import {
  MousePointer2,
  PenTool,
  Eraser,
  Type,
  Square,
  ArrowRight,
  Undo2,
  Redo2,
  Trash2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getMyBoard, saveMyBoard } from "@/app/actions/board";

type Tool = "select" | "pen" | "eraser" | "text" | "rect" | "arrow";

type Point = { x: number; y: number };

type Stroke = {
  id: string;
  tool: "pen" | "eraser" | "rect" | "arrow";
  color: string;
  size: number;
  points: Point[];
};

type TextElement = {
  id: string;
  x: number; // % 0..100
  y: number; // % 0..100
  width: number; // % width of box
  fontSize: number; // px
  text: string;
  color: string;
};

type BoardState = {
  strokes: Stroke[];
  texts: TextElement[];
};

type BBox = { minX: number; minY: number; maxX: number; maxY: number };

const SYNC_EVENT = "bytenex-board-v2-sync";
const COLOR_SWATCHES = [
  { key: "auto", label: "Auto (Theme)", css: "linear-gradient(135deg, #1e293b 50%, #f8fafc 50%)" },
  { key: "#5fb878", label: "Green", css: "#5fb878" },
  { key: "#f05a37", label: "Coral", css: "#f05a37" },
  { key: "#3b82f6", label: "Blue", css: "#3b82f6" },
  { key: "#9b51e0", label: "Purple", css: "#9b51e0" },
  { key: "#eab308", label: "Amber", css: "#eab308" },
];

function getStorageKey(userId: string) {
  return `bytenex-board-v2:${userId}`;
}

function parseBoardData(raw: string): BoardState | null {
  try {
    const parsed = JSON.parse(raw) as Partial<BoardState>;
    return {
      strokes: Array.isArray(parsed.strokes) ? parsed.strokes : [],
      texts: Array.isArray(parsed.texts)
        ? parsed.texts.map((t) => ({
            ...t,
            width: typeof t.width === "number" ? t.width : 28,
            fontSize: typeof t.fontSize === "number" ? t.fontSize : 13,
          }))
        : [],
    };
  } catch {
    return null;
  }
}

function loadBoard(userId: string): BoardState {
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (raw) {
      const parsed = parseBoardData(raw);
      if (parsed) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return { strokes: [], texts: [] };
}

function saveBoard(userId: string, state: BoardState) {
  try {
    localStorage.setItem(getStorageKey(userId), JSON.stringify(state));
    window.dispatchEvent(
      new CustomEvent(SYNC_EVENT, { detail: { userId, state } })
    );
  } catch {
    // ignore quota errors
  }
}

function getStrokeBBox(s: Stroke): BBox {
  let minX = 100,
    minY = 100,
    maxX = 0,
    maxY = 0;
  for (const p of s.points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  // Give thin horizontal/vertical lines a comfortable hit box padding
  const pad = 2;
  return {
    minX: Math.max(0, minX - pad),
    minY: Math.max(0, minY - pad),
    maxX: Math.min(100, maxX + pad),
    maxY: Math.min(100, maxY + pad),
  };
}

function hitTestStroke(s: Stroke, pt: Point): boolean {
  if (s.tool === "eraser" || s.points.length === 0) return false;
  const b = getStrokeBBox(s);
  return pt.x >= b.minX && pt.x <= b.maxX && pt.y >= b.minY && pt.y <= b.maxY;
}

function AutoGrowTextarea({
  value,
  color,
  fontSize,
  autoFocus,
  onChange,
  onFocus,
}: {
  value: string;
  color: string;
  fontSize: number;
  autoFocus?: boolean;
  onChange: (val: string) => void;
  onFocus: () => void;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value, fontSize]);

  return (
    <textarea
      ref={ref}
      value={value}
      autoFocus={autoFocus}
      onChange={(e) => onChange(e.target.value)}
      onFocus={onFocus}
      placeholder="Type here..."
      rows={1}
      style={{
        backgroundColor: "transparent",
        color,
        fontSize: `${fontSize}px`,
        overflow: "hidden",
      }}
      className="block w-full resize-none border-0 leading-snug outline-none placeholder:opacity-40"
    />
  );
}

export function ScratchpadBoard({
  userId,
  className,
}: {
  userId: string;
  compact?: boolean;
  className?: string;
}) {
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState<string>("auto");
  const [board, setBoard] = useState<BoardState>({ strokes: [], texts: [] });
  const [undoStack, setUndoStack] = useState<BoardState[]>([]);
  const [redoStack, setRedoStack] = useState<BoardState[]>([]);
  const [isDark, setIsDark] = useState(false);

  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [selectedStrokeId, setSelectedStrokeId] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<"idle" | "saving" | "saved">("idle");

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedFadeRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const actionRef = useRef<
    | null
    | {
        kind: "drag-stroke";
        id: string;
        start: Point;
        origPoints: Point[];
      }
    | {
        kind: "resize-stroke";
        id: string;
        origPoints: Point[];
        origBBox: BBox;
      }
    | {
        kind: "drag-text";
        id: string;
        start: Point;
        origX: number;
        origY: number;
      }
    | {
        kind: "resize-text";
        id: string;
        start: Point;
        origWidth: number;
        origFont: number;
      }
  >(null);

  useEffect(() => {
    const checkDark = () =>
      setIsDark(document.documentElement.classList.contains("dark"));
    checkDark();
    const obs = new MutationObserver(checkDark);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    const localBoard = loadBoard(userId);
    setBoard(localBoard);

    getMyBoard().then((res) => {
      if (!active || !res.success) return;
      if (res.data) {
        const cloudBoard = parseBoardData(res.data);
        if (cloudBoard) {
          setBoard(cloudBoard);
          try {
            localStorage.setItem(getStorageKey(userId), JSON.stringify(cloudBoard));
          } catch {
            // ignore quota errors
          }
        }
      } else if (localBoard.strokes.length > 0 || localBoard.texts.length > 0) {
        // Auto-migrate existing local board data to Neon on first load
        setSyncStatus("saving");
        saveMyBoard(JSON.stringify(localBoard)).then((saveRes) => {
          if (!active) return;
          setSyncStatus(saveRes.success ? "saved" : "idle");
        });
      }
    });

    function onSync(e: Event) {
      const ev = e as CustomEvent<{ userId: string; state: BoardState }>;
      if (ev.detail?.userId === userId) {
        setBoard(ev.detail.state);
      }
    }
    window.addEventListener(SYNC_EVENT, onSync);
    return () => {
      active = false;
      window.removeEventListener(SYNC_EVENT, onSync);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (savedFadeRef.current) clearTimeout(savedFadeRef.current);
    };
  }, [userId]);

  function persistToCloud(next: BoardState) {
    saveBoard(userId, next);
    setSyncStatus("saving");
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    if (savedFadeRef.current) clearTimeout(savedFadeRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveMyBoard(JSON.stringify(next)).then((res) => {
        if (res.success) {
          setSyncStatus("saved");
          savedFadeRef.current = setTimeout(() => setSyncStatus("idle"), 2000);
        } else {
          setSyncStatus("idle");
        }
      });
    }, 500);
  }

  function resolveColor(c: string): string {
    if (c === "auto") return isDark ? "#f1f5f9" : "#1e293b";
    return c;
  }

  function commitBoard(next: BoardState, pushUndo = true) {
    if (pushUndo) {
      setUndoStack((prev) => [...prev.slice(-29), board]);
      setRedoStack([]);
    }
    setBoard(next);
    persistToCloud(next);
  }

  function handleUndo() {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s, board]);
    setBoard(prev);
    persistToCloud(prev);
  }

  function handleRedo() {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s, board]);
    setBoard(next);
    persistToCloud(next);
  }

  function handleClear() {
    if (board.strokes.length === 0 && board.texts.length === 0) return;
    setSelectedTextId(null);
    setSelectedStrokeId(null);
    commitBoard({ strokes: [], texts: [] });
  }

  // Redraw canvas whenever strokes or theme change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const drawStroke = (s: Stroke) => {
      if (s.points.length === 0) return;
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      if (s.tool === "eraser") {
        ctx.globalCompositeOperation = "destination-out";
        ctx.lineWidth = 20;
      } else {
        ctx.globalCompositeOperation = "source-over";
        ctx.strokeStyle = resolveColor(s.color);
        ctx.lineWidth = s.size;
      }

      if (s.tool === "rect" && s.points.length >= 2) {
        const p0 = s.points[0];
        const p1 = s.points[s.points.length - 1];
        ctx.strokeRect(
          (p0.x / 100) * w,
          (p0.y / 100) * h,
          ((p1.x - p0.x) / 100) * w,
          ((p1.y - p0.y) / 100) * h
        );
      } else if (s.tool === "arrow" && s.points.length >= 2) {
        const p0 = s.points[0];
        const p1 = s.points[s.points.length - 1];
        const x0 = (p0.x / 100) * w;
        const y0 = (p0.y / 100) * h;
        const x1 = (p1.x / 100) * w;
        const y1 = (p1.y / 100) * h;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();

        const angle = Math.atan2(y1 - y0, x1 - x0);
        const head = 12;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 - head * Math.cos(angle - Math.PI / 6), y1 - head * Math.sin(angle - Math.PI / 6));
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 - head * Math.cos(angle + Math.PI / 6), y1 - head * Math.sin(angle + Math.PI / 6));
        ctx.stroke();
      } else {
        ctx.beginPath();
        s.points.forEach((p, idx) => {
          const px = (p.x / 100) * w;
          const py = (p.y / 100) * h;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
      }
      ctx.restore();
    };

    board.strokes.forEach(drawStroke);
    if (activeStrokeRef.current) drawStroke(activeStrokeRef.current);
  }, [board.strokes, isDark]);

  function getPctPos(e: React.PointerEvent): Point {
    const rect = containerRef.current!.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)),
      y: Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100)),
    };
  }

  function onContainerPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    // Only handle direct canvas clicks here (overlays call stopPropagation)
    if ((e.target as HTMLElement).closest("[data-board-item]")) return;
    const pos = getPctPos(e);

    if (tool === "select") {
      // Hit-test drawn strokes from top (newest) to bottom
      const hit = [...board.strokes].reverse().find((s) => hitTestStroke(s, pos));
      setSelectedTextId(null);
      setSelectedStrokeId(hit ? hit.id : null);
      return;
    }

    if (tool === "text") {
      const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const next: BoardState = {
        ...board,
        texts: [
          ...board.texts,
          {
            id,
            x: Math.min(pos.x, 70),
            y: Math.min(pos.y, 85),
            width: 28,
            fontSize: 13,
            text: "",
            color,
          },
        ],
      };
      commitBoard(next);
      setSelectedStrokeId(null);
      setSelectedTextId(id);
      setTool("select");
      return;
    }

    setSelectedTextId(null);
    setSelectedStrokeId(null);
    e.currentTarget.setPointerCapture(e.pointerId);
    activeStrokeRef.current = {
      id: `s-${Date.now()}`,
      tool: tool as Stroke["tool"],
      color,
      size: 2.8,
      points: [pos],
    };
  }

  function onContainerPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const pos = getPctPos(e);

    // 1) Active freehand/shape drawing
    const active = activeStrokeRef.current;
    if (active) {
      if (active.tool === "rect" || active.tool === "arrow") {
        active.points = [active.points[0], pos];
      } else {
        active.points.push(pos);
      }
      setBoard((prev) => ({ ...prev }));
      return;
    }

    // 2) Active drag/resize on selected element
    const act = actionRef.current;
    if (!act) return;

    if (act.kind === "drag-stroke") {
      const dx = pos.x - act.start.x;
      const dy = pos.y - act.start.y;
      setBoard((prev) => ({
        ...prev,
        strokes: prev.strokes.map((s) =>
          s.id === act.id
            ? {
                ...s,
                points: act.origPoints.map((p) => ({
                  x: Math.max(0, Math.min(100, p.x + dx)),
                  y: Math.max(0, Math.min(100, p.y + dy)),
                })),
              }
            : s
        ),
      }));
    } else if (act.kind === "resize-stroke") {
      const origW = Math.max(2, act.origBBox.maxX - act.origBBox.minX);
      const origH = Math.max(2, act.origBBox.maxY - act.origBBox.minY);
      const newW = Math.max(4, pos.x - act.origBBox.minX);
      const newH = Math.max(4, pos.y - act.origBBox.minY);
      const scaleX = newW / origW;
      const scaleY = newH / origH;
      setBoard((prev) => ({
        ...prev,
        strokes: prev.strokes.map((s) =>
          s.id === act.id
            ? {
                ...s,
                points: act.origPoints.map((p) => ({
                  x: Math.max(0, Math.min(100, act.origBBox.minX + (p.x - act.origBBox.minX) * scaleX)),
                  y: Math.max(0, Math.min(100, act.origBBox.minY + (p.y - act.origBBox.minY) * scaleY)),
                })),
              }
            : s
        ),
      }));
    } else if (act.kind === "drag-text") {
      const dx = pos.x - act.start.x;
      const dy = pos.y - act.start.y;
      setBoard((prev) => ({
        ...prev,
        texts: prev.texts.map((t) =>
          t.id === act.id
            ? {
                ...t,
                x: Math.max(0, Math.min(82, act.origX + dx)),
                y: Math.max(0, Math.min(90, act.origY + dy)),
              }
            : t
        ),
      }));
    } else if (act.kind === "resize-text") {
      const dx = pos.x - act.start.x;
      const nextWidth = Math.max(14, Math.min(90, act.origWidth + dx));
      const scale = nextWidth / act.origWidth;
      const nextFont = Math.max(10, Math.min(32, Math.round(act.origFont * scale)));
      setBoard((prev) => ({
        ...prev,
        texts: prev.texts.map((t) =>
          t.id === act.id ? { ...t, width: nextWidth, fontSize: nextFont } : t
        ),
      }));
    }
  }

  function onContainerPointerUp() {
    if (activeStrokeRef.current) {
      const active = activeStrokeRef.current;
      activeStrokeRef.current = null;
      commitBoard({ ...board, strokes: [...board.strokes, active] });
      return;
    }
    if (actionRef.current) {
      actionRef.current = null;
      persistToCloud(board);
    }
  }

  function deleteStroke(id: string) {
    setSelectedStrokeId(null);
    commitBoard({
      ...board,
      strokes: board.strokes.filter((s) => s.id !== id),
    });
  }

  function updateText(id: string, text: string) {
    const next: BoardState = {
      ...board,
      texts: board.texts.map((t) => (t.id === id ? { ...t, text } : t)),
    };
    setBoard(next);
    persistToCloud(next);
  }

  function deleteText(id: string) {
    setSelectedTextId(null);
    commitBoard({
      ...board,
      texts: board.texts.filter((t) => t.id !== id),
    });
  }

  const selectedStroke = board.strokes.find((s) => s.id === selectedStrokeId) || null;
  const selectedStrokeBox = selectedStroke ? getStrokeBBox(selectedStroke) : null;

  const tools: { key: Tool; label: string; icon: typeof PenTool }[] = [
    { key: "select", label: "Select, Move & Resize", icon: MousePointer2 },
    { key: "pen", label: "Pen", icon: PenTool },
    { key: "eraser", label: "Eraser", icon: Eraser },
    { key: "text", label: "Add Text", icon: Type },
    { key: "rect", label: "Rectangle", icon: Square },
    { key: "arrow", label: "Arrow", icon: ArrowRight },
  ];

  return (
    <div className={cn("flex h-full min-h-[340px] flex-col gap-2.5", className)}>
      {/* Unified Canvas + Interactive Selection/Text Layer */}
      <div
        ref={containerRef}
        onPointerDown={onContainerPointerDown}
        onPointerMove={onContainerPointerMove}
        onPointerUp={onContainerPointerUp}
        onPointerCancel={onContainerPointerUp}
        className={cn(
          "relative min-h-[260px] w-full flex-1 overflow-hidden rounded-xl border border-border bg-white dark:bg-slate-900",
          tool === "select"
            ? "cursor-default"
            : tool === "text"
              ? "cursor-text"
              : tool === "eraser"
                ? "cursor-cell"
                : "cursor-crosshair"
        )}
        style={{
          touchAction: "none",
          backgroundImage: isDark
            ? "radial-gradient(rgba(148,163,184,0.16) 1px, transparent 1px)"
            : "radial-gradient(rgba(100,116,139,0.18) 1px, transparent 1px)",
          backgroundSize: "18px 18px",
        }}
      >
        <canvas
          ref={canvasRef}
          width={900}
          height={600}
          className="pointer-events-none absolute inset-0 h-full w-full"
        />

        {/* Selected Drawn Stroke / Shape Box (Drag to Move, Corner to Resize, X to Delete) */}
        {tool === "select" && selectedStroke && selectedStrokeBox && (
          <div
            data-board-item="stroke"
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest("button") || (e.target as HTMLElement).dataset.resize) {
                return;
              }
              e.stopPropagation();
              containerRef.current?.setPointerCapture(e.pointerId);
              actionRef.current = {
                kind: "drag-stroke",
                id: selectedStroke.id,
                start: getPctPos(e),
                origPoints: selectedStroke.points.map((p) => ({ ...p })),
              };
            }}
            style={{
              left: `${selectedStrokeBox.minX}%`,
              top: `${selectedStrokeBox.minY}%`,
              width: `${Math.max(4, selectedStrokeBox.maxX - selectedStrokeBox.minX)}%`,
              height: `${Math.max(4, selectedStrokeBox.maxY - selectedStrokeBox.minY)}%`,
            }}
            className="absolute cursor-move rounded border-2 border-dashed border-primary bg-primary/5"
          >
            <button
              type="button"
              aria-label="Delete shape"
              onClick={(e) => {
                e.stopPropagation();
                deleteStroke(selectedStroke.id);
              }}
              className="absolute -right-2.5 -top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-white shadow"
            >
              <X className="h-3 w-3" />
            </button>
            <div
              data-resize="true"
              onPointerDown={(e) => {
                e.stopPropagation();
                containerRef.current?.setPointerCapture(e.pointerId);
                actionRef.current = {
                  kind: "resize-stroke",
                  id: selectedStroke.id,
                  origPoints: selectedStroke.points.map((p) => ({ ...p })),
                  origBBox: selectedStrokeBox,
                };
              }}
              title="Drag to resize"
              className="absolute -bottom-1.5 -right-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-white bg-primary shadow"
            />
          </div>
        )}

        {/* Bordered Auto-Growing Text Boxes (ZERO scrollbar, Drag, Resize, Delete) */}
        {board.texts.map((item) => {
          const isSelected = selectedTextId === item.id;
          return (
            <div
              key={item.id}
              data-board-item="text"
              onPointerDown={(e) => {
                if (tool !== "select") return;
                if (
                  (e.target as HTMLElement).closest("button") ||
                  (e.target as HTMLElement).dataset.resize
                ) {
                  return;
                }
                e.stopPropagation();
                setSelectedStrokeId(null);
                setSelectedTextId(item.id);
                if ((e.target as HTMLElement).tagName !== "TEXTAREA") {
                  containerRef.current?.setPointerCapture(e.pointerId);
                  actionRef.current = {
                    kind: "drag-text",
                    id: item.id,
                    start: getPctPos(e),
                    origX: item.x,
                    origY: item.y,
                  };
                }
              }}
              style={{
                left: `${item.x}%`,
                top: `${item.y}%`,
                width: `${item.width}%`,
                pointerEvents: tool === "select" ? "auto" : "none",
              }}
              className={cn(
                "absolute rounded-md border px-2 py-1.5 shadow-sm transition-colors",
                isSelected
                  ? "border-primary bg-background/80 ring-1 ring-primary/40"
                  : "border-border/80 bg-background/50 hover:border-primary/60"
              )}
            >
              {/* Small drag strip at top of selected text box */}
              {isSelected && (
                <>
                  <div
                    title="Drag to move text"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      containerRef.current?.setPointerCapture(e.pointerId);
                      actionRef.current = {
                        kind: "drag-text",
                        id: item.id,
                        start: getPctPos(e),
                        origX: item.x,
                        origY: item.y,
                      };
                    }}
                    className="mb-1 h-1.5 w-10 cursor-move rounded-full bg-primary/40"
                  />
                  <button
                    type="button"
                    aria-label="Delete text"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteText(item.id);
                    }}
                    className="absolute -right-2.5 -top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-white shadow"
                  >
                    <X className="h-3 w-3" />
                  </button>
                  <div
                    data-resize="true"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      containerRef.current?.setPointerCapture(e.pointerId);
                      actionRef.current = {
                        kind: "resize-text",
                        id: item.id,
                        start: getPctPos(e),
                        origWidth: item.width,
                        origFont: item.fontSize,
                      };
                    }}
                    title="Drag to resize text box"
                    className="absolute -bottom-1.5 -right-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-white bg-primary shadow"
                  />
                </>
              )}

              <AutoGrowTextarea
                value={item.text}
                color={resolveColor(item.color)}
                fontSize={item.fontSize}
                autoFocus={isSelected && item.text === ""}
                onChange={(val) => updateText(item.id, val)}
                onFocus={() => {
                  setSelectedStrokeId(null);
                  setSelectedTextId(item.id);
                }}
              />
            </div>
          );
        })}
      </div>

      {/* Bottom Floating Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-2 py-1.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-0.5">
          {tools.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              title={label}
              aria-label={label}
              onClick={() => setTool(key)}
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
                tool === key
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}

          <span className="mx-1 h-4 w-px bg-border" />

          {COLOR_SWATCHES.map((s) => (
            <button
              key={s.key}
              type="button"
              title={s.label}
              aria-label={s.label}
              onClick={() => setColor(s.key)}
              style={{ background: s.css }}
              className={cn(
                "h-4 w-4 rounded-full border border-border transition-transform hover:scale-110",
                color === s.key && "ring-2 ring-primary ring-offset-1"
              )}
            />
          ))}
        </div>

        <div className="flex items-center gap-0.5">
          {syncStatus !== "idle" && (
            <span className="mr-1.5 text-[10px] font-medium text-muted-foreground">
              {syncStatus === "saving" ? "Saving..." : "Synced"}
            </span>
          )}
          <button
            type="button"
            title="Undo"
            aria-label="Undo"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-35"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Redo"
            aria-label="Redo"
            disabled={redoStack.length === 0}
            onClick={handleRedo}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-35"
          >
            <Redo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Clear All"
            aria-label="Clear All"
            onClick={handleClear}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-destructive hover:bg-destructive/10"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
