"use client";

import React, { useEffect, useRef } from "react";

export default function StardustCursor() {
  const orbRef = useRef<HTMLDivElement | null>(null);
  const haloRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(pointer: coarse)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let mouseX = window.innerWidth * 0.5;
    let mouseY = window.innerHeight * 0.5;
    let curX = mouseX;
    let curY = mouseY;
    let hoverScale = 1;
    let targetScale = 1;
    let visible = false;
    let rafId = 0;

    const onMove = (e: MouseEvent) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      visible = true;
      const target = e.target as HTMLElement | null;
      const isInteractive = Boolean(
        target?.closest("a, button, input, select, textarea, [role='button'], [data-cursor='hover']")
      );
      targetScale = isInteractive ? 2.1 : 1;
    };

    const onLeave = () => {
      visible = false;
    };

    const tick = () => {
      curX += (mouseX - curX) * 0.16;
      curY += (mouseY - curY) * 0.16;
      hoverScale += (targetScale - hoverScale) * 0.14;

      if (orbRef.current) {
        orbRef.current.style.opacity = visible ? "1" : "0";
        orbRef.current.style.transform = `translate3d(${curX}px, ${curY}px, 0) translate(-50%, -50%) scale(${hoverScale.toFixed(3)})`;
      }
      if (haloRef.current) {
        haloRef.current.style.opacity = visible ? "0.22" : "0";
        haloRef.current.style.transform = `translate3d(${curX}px, ${curY}px, 0) translate(-50%, -50%) scale(${(hoverScale * 1.15).toFixed(3)})`;
      }
      rafId = requestAnimationFrame(tick);
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    document.addEventListener("mouseleave", onLeave);
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseleave", onLeave);
    };
  }, []);

  return (
    <div className="fixed inset-0 pointer-events-none z-[70] hidden md:block dark-only-fx" aria-hidden="true">
      <div
        ref={haloRef}
        className="fixed top-0 left-0 w-9 h-9 rounded-full opacity-0 transition-opacity duration-300 mix-blend-screen"
        style={{
          background:
            "radial-gradient(circle, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0.12) 45%, rgba(255,255,255,0) 75%)",
        }}
      />
      <div
        ref={orbRef}
        className="fixed top-0 left-0 w-2.5 h-2.5 rounded-full bg-white opacity-0 transition-opacity duration-300 shadow-[0_0_16px_4px_rgba(255,255,255,0.65)]"
      />
    </div>
  );
}
