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

type Tool = "select" | "pen" | "eraser" | "text" | "rect" | "arrow";

type Stroke = {
  id: string;
  tool: "pen" | "eraser" | "rect" | "arrow";
  color: string; // "auto" adapts to light/dark theme automatically!
  size: number;
  points: { x: number; y: number }[];
};

type TextElement = {
  id: string;
  x: number; // percentage 0..100
  y: number; // percentage 0..100
  text: string;
  color: string; // "auto" adapts to theme!
};

type BoardState = {
  strokes: Stroke[];
  texts: TextElement[];
};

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

function loadBoard(userId: string): BoardState {
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (raw) {
      const parsed = JSON.parse(raw) as BoardState;
      return {
        strokes: Array.isArray(parsed.strokes) ? parsed.strokes : [],
        texts: Array.isArray(parsed.texts) ? parsed.texts : [],
      };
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

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const dragTextRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  // Watch document theme class so canvas ink & text always contrast perfectly!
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

  // Load saved board & subscribe to live sync events
  useEffect(() => {
    setBoard(loadBoard(userId));
    function onSync(e: Event) {
      const ev = e as CustomEvent<{ userId: string; state: BoardState }>;
      if (ev.detail?.userId === userId) {
        setBoard(ev.detail.state);
      }
    }
    window.addEventListener(SYNC_EVENT, onSync);
    return () => window.removeEventListener(SYNC_EVENT, onSync);
  }, [userId]);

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
    saveBoard(userId, next);
  }

  function handleUndo() {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s, board]);
    setBoard(prev);
    saveBoard(userId, prev);
  }

  function handleRedo() {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s, board]);
    setBoard(next);
    saveBoard(userId, next);
  }

  function handleClear() {
    if (board.strokes.length === 0 && board.texts.length === 0) return;
    setSelectedTextId(null);
    commitBoard({ strokes: [], texts: [] });
  }

  // Redraw canvas whenever board, theme, or active stroke changes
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
        ctx.lineTo(
          x1 - head * Math.cos(angle - Math.PI / 6),
          y1 - head * Math.sin(angle - Math.PI / 6)
        );
        ctx.moveTo(x1, y1);
        ctx.lineTo(
          x1 - head * Math.cos(angle + Math.PI / 6),
          y1 - head * Math.sin(angle + Math.PI / 6)
        );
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

  function getPctPos(e: React.PointerEvent) {
    const rect = containerRef.current!.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)),
      y: Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100)),
    };
  }

  function onCanvasPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (tool === "select") {
      setSelectedTextId(null);
      return;
    }

    const pos = getPctPos(e);

    if (tool === "text") {
      const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const next: BoardState = {
        ...board,
        texts: [
          ...board.texts,
          { id, x: Math.min(pos.x, 78), y: Math.min(pos.y, 88), text: "", color },
        ],
      };
      commitBoard(next);
      setSelectedTextId(id);
      setTool("select");
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    activeStrokeRef.current = {
      id: `s-${Date.now()}`,
      tool: tool as Stroke["tool"],
      color,
      size: 2.8,
      points: [pos],
    };
  }

  function onCanvasPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const active = activeStrokeRef.current;
    if (!active) return;
    const pos = getPctPos(e);
    if (active.tool === "rect" || active.tool === "arrow") {
      active.points = [active.points[0], pos];
    } else {
      active.points.push(pos);
    }
    // Trigger lightweight repaint without pushing undo stack
    setBoard((prev) => ({ ...prev }));
  }

  function onCanvasPointerUp() {
    const active = activeStrokeRef.current;
    if (!active) return;
    activeStrokeRef.current = null;
    commitBoard({
      ...board,
      strokes: [...board.strokes, active],
    });
  }

  function onTextPointerDown(e: React.PointerEvent, item: TextElement) {
    if (tool !== "select") return;
    if ((e.target as HTMLElement).tagName === "TEXTAREA" || (e.target as HTMLElement).closest("button")) {
      setSelectedTextId(item.id);
      return;
    }
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setSelectedTextId(item.id);
    dragTextRef.current = {
      id: item.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: item.x,
      origY: item.y,
    };
  }

  function onTextPointerMove(e: React.PointerEvent) {
    const drag = dragTextRef.current;
    if (!drag || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const dx = ((e.clientX - drag.startX) / rect.width) * 100;
    const dy = ((e.clientY - drag.startY) / rect.height) * 100;
    setBoard((prev) => ({
      ...prev,
      texts: prev.texts.map((t) =>
        t.id === drag.id
          ? {
              ...t,
              x: Math.max(0, Math.min(82, drag.origX + dx)),
              y: Math.max(0, Math.min(90, drag.origY + dy)),
            }
          : t
      ),
    }));
  }

  function onTextPointerUp() {
    if (!dragTextRef.current) return;
    dragTextRef.current = null;
    saveBoard(userId, board);
  }

  function updateText(id: string, text: string) {
    const next: BoardState = {
      ...board,
      texts: board.texts.map((t) => (t.id === id ? { ...t, text } : t)),
    };
    setBoard(next);
    saveBoard(userId, next);
  }

  function deleteText(id: string) {
    setSelectedTextId(null);
    commitBoard({
      ...board,
      texts: board.texts.filter((t) => t.id !== id),
    });
  }

  const tools: { key: Tool; label: string; icon: typeof PenTool }[] = [
    { key: "select", label: "Select & Move", icon: MousePointer2 },
    { key: "pen", label: "Pen", icon: PenTool },
    { key: "eraser", label: "Eraser", icon: Eraser },
    { key: "text", label: "Add Text", icon: Type },
    { key: "rect", label: "Rectangle", icon: Square },
    { key: "arrow", label: "Arrow", icon: ArrowRight },
  ];

  return (
    <div className={cn("flex h-full min-h-[340px] flex-col gap-2.5", className)}>
      {/* Combined Canvas + Live Text Layer (theme-aware!) */}
      <div
        ref={containerRef}
        className="relative flex-1 min-h-[260px] w-full overflow-hidden rounded-xl border border-border bg-white dark:bg-slate-900"
        style={{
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
          onPointerDown={onCanvasPointerDown}
          onPointerMove={onCanvasPointerMove}
          onPointerUp={onCanvasPointerUp}
          onPointerCancel={onCanvasPointerUp}
          className={cn(
            "absolute inset-0 h-full w-full touch-none",
            tool === "select"
              ? "cursor-default"
              : tool === "text"
                ? "cursor-text"
                : tool === "eraser"
                  ? "cursor-cell"
                  : "cursor-crosshair"
          )}
        />

        {/* Type anywhere text overlay items */}
        {board.texts.map((item) => {
          const isSelected = selectedTextId === item.id;
          return (
            <div
              key={item.id}
              onPointerDown={(e) => onTextPointerDown(e, item)}
              onPointerMove={onTextPointerMove}
              onPointerUp={onTextPointerUp}
              style={{
                left: `${item.x}%`,
                top: `${item.y}%`,
                pointerEvents: tool === "select" ? "auto" : "none",
              }}
              className={cn(
                "absolute min-w-[90px] max-w-[70%] rounded-md border px-1.5 py-0.5 transition-colors",
                isSelected
                  ? "border-primary bg-primary/5 ring-1 ring-primary/40"
                  : "border-transparent hover:border-border"
              )}
            >
              {isSelected && (
                <button
                  type="button"
                  aria-label="Delete text"
                  onClick={() => deleteText(item.id)}
                  className="absolute -right-2.5 -top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-white shadow"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
              <textarea
                value={item.text}
                autoFocus={isSelected && item.text === ""}
                onChange={(e) => updateText(item.id, e.target.value)}
                onFocus={() => setSelectedTextId(item.id)}
                placeholder="Type here..."
                rows={Math.max(1, item.text.split("\n").length)}
                style={{
                  backgroundColor: "transparent",
                  color: resolveColor(item.color),
                }}
                className="w-full resize-none border-0 text-xs font-medium leading-snug outline-none placeholder:opacity-40"
              />
            </div>
          );
        })}
      </div>

      {/* Bottom Floating Toolbar (inspired by reference image) */}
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
