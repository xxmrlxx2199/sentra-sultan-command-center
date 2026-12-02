import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, FileText, ShieldCheck, Trash2 } from "lucide-react";

type PolicyTab = "privacy" | "data-deletion" | "terms";

interface PublicPolicyShellProps {
  activeTab: PolicyTab;
  title: string;
  subtitle: string;
  lastUpdated: string;
  children: React.ReactNode;
}

const POLICY_TABS: Array<{
  key: PolicyTab;
  href: string;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: "privacy", href: "/privacy", label: "Privacy Policy", Icon: ShieldCheck },
  {
    key: "data-deletion",
    href: "/data-deletion",
    label: "Data Deletion",
    Icon: Trash2,
  },
  { key: "terms", href: "/terms", label: "Terms of Service", Icon: FileText },
];

export default function PublicPolicyShell({
  activeTab,
  title,
  subtitle,
  lastUpdated,
  children,
}: PublicPolicyShellProps) {
  return (
    <main className="min-h-screen bg-[#222124] text-[#f4f4f6] font-sans selection:bg-white selection:text-[#222124]">
      <header className="border-b border-white/10 bg-[#222124]/90 backdrop-blur-xl sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="relative w-9 h-9 rounded-full overflow-hidden border border-white/20 bg-white/5 shrink-0">
              <Image
                src="/logo-badge-only.png"
                alt="Command Center Humas Tangsel"
                fill
                sizes="36px"
                className="object-contain"
              />
            </div>
            <div>
              <p className="text-[10px] font-mono tracking-[0.2em] uppercase text-[#9898a2]">
                ATR / BPN KOTA TANGERANG SELATAN
              </p>
              <p className="text-sm font-medium tracking-tight text-white">
                Command Center Humas Tangsel
              </p>
            </div>
          </div>

          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium bg-white/8 hover:bg-white/15 border border-white/15 text-[#f4f4f6] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Dashboard Login</span>
          </Link>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        <nav
          aria-label="Policy Navigation"
          className="flex items-center flex-wrap gap-2"
        >
          {POLICY_TABS.map(({ key, href, label, Icon }) => {
            const active = activeTab === key;
            return (
              <Link
                key={key}
                href={href}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-mono border transition-colors ${
                  active
                    ? "bg-[#f4f4f6] text-[#222124] border-[#f4f4f6] font-semibold"
                    : "bg-[#29282c]/80 hover:bg-[#313036] text-[#c2c2cc] border-white/12"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <article className="rounded-2xl bg-[#29282c]/85 border border-white/10 p-6 sm:p-8 space-y-6">
          <div className="space-y-2 pb-5 border-b border-white/10">
            <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-cyan-300">
              Official Meta &amp; Threads API Compliance Notice
            </p>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white">
              {title}
            </h1>
            <p className="text-sm text-[#c2c2cc] leading-relaxed">{subtitle}</p>
            <p className="text-[11px] font-mono text-[#8f8f99]">
              Application: Command Center Humas Tangsel &bull; Domain:
              sscc.pantaukantahtangsel.web.id &bull; Updated: {lastUpdated}
            </p>
          </div>

          <div className="space-y-6 text-sm text-[#dcdce4] leading-relaxed">
            {children}
          </div>
        </article>
      </div>
    </main>
  );
}
