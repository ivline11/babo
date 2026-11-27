"use client";
import { useEffect, useRef, useState, type HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/**
 * A row that scrolls sideways (tabs, chips). Touch screens swipe it natively. With a mouse (owner 2026-11-27: sideways
 * scrolling is awkward on a PC) the row unfolds on hover: every chip shows, wrapped onto extra lines in a panel laid
 * over what is below (nothing jumps), and folds back when the mouse leaves. The wheel and dragging still work too.
 */
export function HScroll({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  const outer = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLDivElement>(null);
  /** Height of the folded row while unfolded, so the page keeps its place. */
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    const el = ref.current;
    const box = outer.current;
    if (!el || !box) return;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const onEnter = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || !fine.matches || el.scrollWidth <= el.clientWidth + 1) return;
      setOpen(el.offsetHeight);
    };
    const onLeave = () => setOpen(null);
    const onWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const atStart = el.scrollLeft <= 0 && e.deltaY < 0;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 && e.deltaY > 0;
      if (atStart || atEnd) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    let startX = 0;
    let startLeft = 0;
    let down = false;
    let dragged = false;
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0 || el.scrollWidth <= el.clientWidth) return;
      down = true;
      dragged = false;
      startX = e.clientX;
      startLeft = el.scrollLeft;
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      const dx = e.clientX - startX;
      if (!dragged && Math.abs(dx) < 5) return;
      dragged = true;
      el.scrollLeft = startLeft - dx;
    };
    const onUp = () => {
      down = false;
    };
    // After a drag, the click that ends it must not press the chip under the mouse.
    const onClick = (e: MouseEvent) => {
      if (!dragged) return;
      e.preventDefault();
      e.stopPropagation();
      dragged = false;
    };
    box.addEventListener("pointerenter", onEnter);
    box.addEventListener("pointerleave", onLeave);
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    el.addEventListener("click", onClick, true);
    return () => {
      box.removeEventListener("pointerenter", onEnter);
      box.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      el.removeEventListener("click", onClick, true);
    };
  }, []);

  return (
    <div ref={outer} className="relative" style={open != null ? { height: open } : undefined}>
      <div
        ref={ref}
        className={cn(
          "select-none",
          open != null
            ? "absolute inset-x-0 top-0 z-30 flex-wrap overflow-visible rounded-b-2xl bg-background shadow-[0_12px_24px_-12px_rgba(42,39,50,.35)]"
            : "overflow-x-auto overscroll-x-contain [scrollbar-width:thin]",
          className,
        )}
        {...rest}
      >
        {children}
      </div>
    </div>
  );
}
