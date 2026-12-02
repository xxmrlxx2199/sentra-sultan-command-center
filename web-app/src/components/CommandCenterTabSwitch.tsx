"use client";

import React from "react";
import Link from "next/link";
import { Activity, Globe, LayoutGrid, Share2 } from "lucide-react";

export type CommandCenterTabKey = "portal" | "socmed" | "analytic";

interface CommandCenterTabSwitchProps {
  activeTab: CommandCenterTabKey;
}

const TABS: Array<{
  key: CommandCenterTabKey;
  label: string;
  href: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: "portal", label: "Portal Web", href: "/portal", Icon: Globe },
  { key: "socmed", label: "Socmed", href: "/socmed", Icon: Share2 },
  { key: "analytic", label: "Analytic", href: "/analytic", Icon: Activity },
];

export default function CommandCenterTabSwitch({
  activeTab,
}: CommandCenterTabSwitchProps) {
  return (
    <div className="inline-flex items-center gap-1.5 shrink-0 flex-wrap">
      <Link
        href="/"
        title="Kembali ke Tampilan Split 3 Layar"
        className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full border border-white/15 bg-white/5 hover:bg-white/15 text-[#c2c2cc] hover:text-white text-[11px] font-mono tracking-wider uppercase transition-colors whitespace-nowrap"
      >
        <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">3 Layar</span>
      </Link>

      <nav
        aria-label="Navigasi Modul Command Center"
        className="inline-flex items-center p-1 rounded-full border border-white/15 bg-[#18171b]/90 backdrop-blur-xl shadow-inner shrink-0"
      >
        {TABS.map(({ key, label, href, Icon }) => {
          const isActive = activeTab === key;
          return (
            <Link
              key={key}
              href={href}
              aria-current={isActive ? "page" : undefined}
              className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-full text-[11px] font-mono tracking-wider uppercase transition-all whitespace-nowrap ${
                isActive
                  ? "bg-[#f0f2f0] text-[#222124] font-semibold shadow-[0_0_20px_rgba(255,255,255,0.2)]"
                  : "text-[#a4a8a5] hover:text-white hover:bg-white/[0.06]"
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
