"use client";

import { useEffect, useRef, useState } from "react";
import { PenTool, X, GripHorizontal } from "lucide-react";
import { ScratchpadBoard } from "@/components/ui/scratchpad-board";

/**
 * Global draggable floating Pen FAB + non-blurring, draggable &
 * freely resizable (width AND height) digital whiteboard modal.
 * Syncs live with My Workspace's right-side board.
 */
export function FloatingPenWidget({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);

  // FAB position (draggable on mobile & desktop)
  const [fabPos, setFabPos] = useState<{ x: number; y: number } | null>(null);
  const fabDrag = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  // Modal position & explicit width/height (smooth pointer resize on both axes!)
  const [winPos, setWinPos] = useState({ x: 32, y: 80 });
  const [winSize, setWinSize] = useState({ w: 460, h: 420 });
  const winDrag = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const winResize = useRef<{
    startX: number;
    startY: number;
    origW: number;
    origH: number;
  } | null>(null);

  useEffect(() => {
    try {
      const savedFab = localStorage.getItem("bytenex-fab-pos");
      if (savedFab) setFabPos(JSON.parse(savedFab));
      const savedSize = localStorage.getItem("bytenex-board-win-size");
      if (savedSize) setWinSize(JSON.parse(savedSize));
    } catch {
      // ignore
    }
  }, []);

  function onFabDown(e: React.PointerEvent<HTMLButtonElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    fabDrag.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: rect.left,
      origY: rect.top,
      moved: false,
    };
  }

  function onFabMove(e: React.PointerEvent<HTMLButtonElement>) {
    if (!fabDrag.current) return;
    const dx = e.clientX - fabDrag.current.startX;
    const dy = e.clientY - fabDrag.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) fabDrag.current.moved = true;
    setFabPos({
      x: Math.max(8, Math.min(window.innerWidth - 56, fabDrag.current.origX + dx)),
      y: Math.max(8, Math.min(window.innerHeight - 56, fabDrag.current.origY + dy)),
    });
  }

  function onFabUp() {
    if (!fabDrag.current) return;
    const wasMoved = fabDrag.current.moved;
    fabDrag.current = null;
    if (wasMoved && fabPos) {
      try {
        localStorage.setItem("bytenex-fab-pos", JSON.stringify(fabPos));
      } catch {
        // ignore
      }
    } else {
      setOpen((v) => !v);
    }
  }

  function onHeaderDown(e: React.PointerEvent<HTMLDivElement>) {
    // Fix: do NOT capture pointer if clicking the Close button!
    if ((e.target as HTMLElement).closest("button")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    winDrag.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: winPos.x,
      origY: winPos.y,
    };
  }

  function onHeaderMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!winDrag.current) return;
    const dx = e.clientX - winDrag.current.startX;
    const dy = e.clientY - winDrag.current.startY;
    setWinPos({
      x: Math.max(4, Math.min(window.innerWidth - 180, winDrag.current.origX + dx)),
      y: Math.max(4, Math.min(window.innerHeight - 80, winDrag.current.origY + dy)),
    });
  }

  function onHeaderUp() {
    winDrag.current = null;
  }

  function onResizeDown(e: React.PointerEvent<HTMLDivElement>) {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    winResize.current = {
      startX: e.clientX,
      startY: e.clientY,
      origW: winSize.w,
      origH: winSize.h,
    };
  }

  function onResizeMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!winResize.current) return;
    const dx = e.clientX - winResize.current.startX;
    const dy = e.clientY - winResize.current.startY;
    const next = {
      w: Math.max(300, Math.min(window.innerWidth - 16, winResize.current.origW + dx)),
      h: Math.max(280, Math.min(window.innerHeight - 16, winResize.current.origH + dy)),
    };
    setWinSize(next);
  }

  function onResizeUp() {
    if (!winResize.current) return;
    winResize.current = null;
    try {
      localStorage.setItem("bytenex-board-win-size", JSON.stringify(winSize));
    } catch {
      // ignore
    }
  }

  return (
    <>
      {/* Draggable Floating Pen Button */}
      <button
        type="button"
        title="Quick Digital Board (drag to move)"
        aria-label="Open quick digital board"
        onPointerDown={onFabDown}
        onPointerMove={onFabMove}
        onPointerUp={onFabUp}
        style={
          fabPos
            ? { left: fabPos.x, top: fabPos.y, touchAction: "none" }
            : { right: 20, bottom: 20, touchAction: "none" }
        }
        className="fixed z-40 flex h-12 w-12 cursor-grab items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform hover:scale-105 active:cursor-grabbing"
      >
        <PenTool className="h-5 w-5" />
      </button>

      {/* Non-blurring, Draggable & Width/Height Resizable Digital Board */}
      {open && (
        <div
          style={{
            left: winPos.x,
            top: winPos.y,
            width: Math.min(winSize.w, typeof window !== "undefined" ? window.innerWidth - 16 : winSize.w),
            height: Math.min(winSize.h, typeof window !== "undefined" ? window.innerHeight - 16 : winSize.h),
          }}
          className="fixed z-50 flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl"
        >
          <div
            onPointerDown={onHeaderDown}
            onPointerMove={onHeaderMove}
            onPointerUp={onHeaderUp}
            className="flex shrink-0 cursor-grab touch-none items-center justify-between border-b border-border bg-muted/60 px-3 py-2 active:cursor-grabbing"
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <GripHorizontal className="h-4 w-4 text-muted-foreground" />
              Digital Board
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close digital board"
              className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-hidden p-2.5">
            <ScratchpadBoard userId={userId} />
          </div>

          {/* Explicit Width + Height Resize Handle (works on mouse & mobile touch!) */}
          <div
            onPointerDown={onResizeDown}
            onPointerMove={onResizeMove}
            onPointerUp={onResizeUp}
            title="Drag to resize width & height"
            className="absolute bottom-0 right-0 flex h-5 w-5 cursor-nwse-resize touch-none items-end justify-end p-0.5 text-muted-foreground/60 hover:text-primary"
          >
            <svg viewBox="0 0 12 12" className="h-3.5 w-3.5 fill-current">
              <path d="M11 1L1 11h2L11 3V1zm0 4L5 11h2l4-4V5zm0 4L9 11h2V9z" />
            </svg>
          </div>
        </div>
      )}
    </>
  );
}
