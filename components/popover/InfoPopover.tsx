"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

type InfoPopoverProps = {
  /** Element that opens the popover (e.g. an icon) */
  trigger: ReactNode;
  /** Popover content */
  children: ReactNode;
  /** Accessible label for the trigger */
  label?: string;
};

const GAP = 8; // space between trigger and popover
const EDGE = 8; // min distance from viewport edge

type Position = { top: number; left: number; arrowLeft: number };

export function InfoPopover({ trigger, children, label = "More info" }: InfoPopoverProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<Position | null>(null);
  const id = useId();

  const updatePosition = useCallback(() => {
    const t = triggerRef.current;
    const p = popoverRef.current;
    if (!t || !p) return;

    const r = t.getBoundingClientRect();
    const w = p.offsetWidth;
    const center = r.left + r.width / 2;
    const left = Math.min(
      Math.max(center - w / 2, EDGE),
      window.innerWidth - w - EDGE
    );

    setPos({ top: r.bottom + GAP, left, arrowLeft: center - left });
  }, []);

  // Position before paint, and keep it attached on scroll/resize
  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    updatePosition();
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    return () => {
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [open, updatePosition]);

  // Close on Escape or tap outside
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!triggerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-describedby={open ? id : undefined}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") setOpen(true);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") setOpen(false);
        }}
        onPointerDown={(e) => {
          if (e.pointerType !== "mouse") setOpen((o) => !o);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="inline-flex shrink-0 cursor-help items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-black/30"
      >
        {trigger}
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            id={id}
            role="tooltip"
            style={
              pos
                ? { top: pos.top, left: pos.left }
                : { top: 0, left: 0, visibility: "hidden" }
            }
            className="pointer-events-none fixed z-50 w-max max-w-[calc(100vw-16px)] rounded-[10px] bg-white px-4 py-3 shadow-[0_4px_20px_rgba(0,0,0,0.10)]"          >
            <span
              aria-hidden
              style={{ left: pos?.arrowLeft }}
              className="absolute -top-1 size-2 -translate-x-1/2 rotate-45 rounded-[1px] bg-white"            />
            <div className="relative">{children}</div>
          </div>,
          document.body
        )}
    </>
  );
}