"use client";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const SEEN = "gm_icon_tips";

/**
 * Phones have no hover, so the header labels show by themselves for 3 s on the first visit (feedback M1-1.4).
 * Remembered on the device; without storage they simply show again next time.
 */
export function useFirstVisitTips(): boolean {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!window.matchMedia("(hover: none)").matches) return;
    try {
      if (localStorage.getItem(SEEN)) return;
    } catch {
      /* no storage */
    }
    const on = setTimeout(() => {
      setShow(true);
      try {
        localStorage.setItem(SEEN, "1");
      } catch {
        /* no storage */
      }
    }, 500);
    const off = setTimeout(() => setShow(false), 3500);
    return () => {
      clearTimeout(on);
      clearTimeout(off);
    };
  }, []);
  return show;
}

/**
 * A small label under an icon button: on hover and keyboard focus with a mouse, on long-press with a finger (which then
 * doesn't press the button), and whenever `show` is set. The button keeps its own aria-label; this is for the eye.
 */
export function IconTip({
  label,
  show = false,
  align = "center",
  above = false,
  children,
}: {
  label: string;
  show?: boolean;
  align?: "center" | "end";
  /** Over the icon instead of under it, so two long labels next to each other don't overlap when all of them show. */
  above?: boolean;
  children: React.ReactNode;
}) {
  const [held, setHeld] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const long = useRef(false);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!held) return;
    const t = setTimeout(() => setHeld(false), 2000);
    return () => clearTimeout(t);
  }, [held]);
  const cancel = () => clearTimeout(timer.current);

  return (
    <span
      className="group relative inline-flex [-webkit-touch-callout:none] select-none"
      onPointerDown={(e) => {
        long.current = false;
        if (e.pointerType === "mouse") return;
        cancel();
        timer.current = setTimeout(() => {
          long.current = true;
          setHeld(true);
        }, 450);
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onPointerLeave={cancel}
      onContextMenu={(e) => long.current && e.preventDefault()}
      onClickCapture={(e) => {
        if (!long.current) return;
        long.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {children}
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute z-20 rounded-full bg-foreground px-1.5 py-1 text-[11px] leading-none font-semibold whitespace-nowrap text-background opacity-0 transition-opacity duration-150",
          "group-hover:opacity-100 group-has-focus-visible:opacity-100",
          align === "end" ? "right-0" : "left-1/2 -translate-x-1/2",
          above ? "bottom-full -mb-1.5" : "top-full mt-0.5",
          (show || held) && "opacity-100",
        )}
      >
        {label}
      </span>
    </span>
  );
}
