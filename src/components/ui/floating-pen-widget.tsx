"use client";

import { useEffect, useRef, useState } from "react";
import { PenTool, X, GripHorizontal } from "lucide-react";
import { ScratchpadBoard } from "@/components/ui/scratchpad-board";

/**
 * Global floating draggable Pen FAB + non-blurring, draggable & resizable
 * Scratchpad modal. Works seamlessly on both desktop and mobile touch.
 * Everything written/drawn syncs instantly with My Workspace's right board.
 */
export function FloatingPenWidget({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);

  // FAB position (draggable on mobile & desktop so it never blocks UI)
  const [fabPos, setFabPos] = useState<{ x: number; y: number } | null>(null);
  const fabDrag = useRef<{ startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null);

  // Floating board window position (draggable by header, resizable via CSS resize)
  const [winPos, setWinPos] = useState({ x: 24, y: 80 });
  const winDrag = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  useEffect(() => {
    try {
      const savedFab = localStorage.getItem("bytenex-fab-pos");
      if (savedFab) setFabPos(JSON.parse(savedFab));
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
    const x = Math.max(8, Math.min(window.innerWidth - 56, fabDrag.current.origX + dx));
    const y = Math.max(8, Math.min(window.innerHeight - 56, fabDrag.current.origY + dy));
    setFabPos({ x, y });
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
      x: Math.max(4, Math.min(window.innerWidth - 200, winDrag.current.origX + dx)),
      y: Math.max(4, Math.min(window.innerHeight - 100, winDrag.current.origY + dy)),
    });
  }

  function onHeaderUp() {
    winDrag.current = null;
  }

  return (
    <>
      {/* Draggable Floating Pen Button */}
      <button
        type="button"
        title="Quick Notes & Drawing Board (drag to move)"
        aria-label="Open quick notes board"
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

      {/* Non-blurring, Draggable & Resizable Floating Board */}
      {open && (
        <div
          style={{
            left: winPos.x,
            top: winPos.y,
            width: "min(360px, 92vw)",
            minWidth: "260px",
            minHeight: "320px",
            resize: "both",
          }}
          className="fixed z-50 flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl"
        >
          <div
            onPointerDown={onHeaderDown}
            onPointerMove={onHeaderMove}
            onPointerUp={onHeaderUp}
            className="flex cursor-grab touch-none items-center justify-between border-b border-border bg-muted/60 px-3 py-2 active:cursor-grabbing"
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <GripHorizontal className="h-4 w-4 text-muted-foreground" />
              Quick Board
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close quick board"
              className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 overflow-auto p-3">
            <ScratchpadBoard userId={userId} compact />
          </div>
        </div>
      )}
    </>
  );
}
