"use client";
import { useEffect, useRef, type HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/**
 * A row that scrolls sideways (tabs, chips). Touch screens swipe it natively; with a mouse (owner 2026-11-27:
 * "웹 마우스로 할 때 안 된다") the wheel moves it sideways and it can be dragged. At either end the wheel goes back
 * to scrolling the page. A drag never counts as a tap on the chip it started on.
 */
export function HScroll({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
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
      el.style.cursor = "grabbing";
    };
    const onUp = () => {
      down = false;
      el.style.cursor = "";
    };
    // After a drag, the click that ends it must not press the chip under the mouse.
    const onClick = (e: MouseEvent) => {
      if (!dragged) return;
      e.preventDefault();
      e.stopPropagation();
      dragged = false;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    el.addEventListener("click", onClick, true);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      el.removeEventListener("click", onClick, true);
    };
  }, []);
  return (
    <div ref={ref} className={cn("overflow-x-auto overscroll-x-contain select-none [scrollbar-width:thin]", className)} {...rest}>
      {children}
    </div>
  );
}
