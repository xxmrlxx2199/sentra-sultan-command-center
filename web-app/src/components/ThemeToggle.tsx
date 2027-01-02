"use client";

import React, { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

type ThemeMode = "dark" | "light";

export default function ThemeToggle() {
  const [theme, setTheme] = useState<ThemeMode>("dark");

  useEffect(() => {
    const isLight = document.documentElement.classList.contains("light");
    const next: ThemeMode = isLight ? "light" : "dark";
    const id = window.setTimeout(() => setTheme(next), 0);
    return () => window.clearTimeout(id);
  }, []);

  const toggleTheme = () => {
    const next: ThemeMode = theme === "light" ? "dark" : "light";
    setTheme(next);
    const root = document.documentElement;
    root.classList.toggle("light", next === "light");
    root.classList.toggle("dark", next === "dark");
    try {
      localStorage.setItem("sscc_theme", next);
    } catch {
      // ignore storage quota/privacy errors
    }
  };

  const isLight = theme === "light";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-pressed={isLight}
      aria-label={isLight ? "Aktifkan tema gelap" : "Aktifkan tema terang"}
      title={isLight ? "Ganti ke tema gelap" : "Ganti ke tema terang"}
      className="inline-flex items-center justify-center p-1.5 rounded-full text-xs border border-white/15 bg-white/5 hover:bg-white/15 text-[#f0f2f0] transition-colors cursor-pointer shrink-0"
    >
      {isLight ? (
        <Moon className="w-3.5 h-3.5" aria-hidden="true" />
      ) : (
        <Sun className="w-3.5 h-3.5 text-[#f4ce15]" aria-hidden="true" />
      )}
    </button>
  );
}
