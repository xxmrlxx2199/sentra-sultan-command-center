"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  Camera,
  Clock,
  Cpu,
  Maximize2,
  Mic,
  Monitor,
  Moon,
  Puzzle,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import JarvisParticleReactor, {
  JarvisHudState,
} from "@/components/JarvisParticleReactor";

const JARVIS_API_BASE = "/api/jarvis";

interface MonitorInfo {
  name: string;
  width: number;
  height: number;
}

interface AgendaItem {
  time: string;
  title: string;
  location?: string;
}

interface RoutineItem {
  id: string;
  title: string;
  time: string;
  days: string[];
}

interface PluginItem {
  name: string;
  description: string;
}

interface JarvisStatusPayload {
  online: boolean;
  mobile_hud_url?: string;
  state: JarvisHudState;
  state_label: string;
  location: string;
  monitors: MonitorInfo[];
  active_mode: string;
  system: {
    cpu_percent: number;
    ram_percent: number;
    ram_used_gb: number;
    ram_total_gb: number;
    battery_percent: number | null;
    battery_plugged: boolean | null;
  };
  audio: {
    mic_device: string;
    mic_sensitivity_pct: number;
    live_peak: number;
    live_rms: number;
    clap_wake_enabled: boolean;
    wake_keyword: string;
  };
  quiet_hours: {
    enabled: boolean;
    start: string;
    end: string;
    active_now: boolean;
  };
  agenda_today: AgendaItem[];
  routines: RoutineItem[];
  plugins: PluginItem[];
  can_undo: boolean;
  undo_preview: string | null;
  conversation?: {
    last_user_text: string;
    last_user_at: string;
    last_jarvis_reply: string;
    last_jarvis_at: string;
  };
  phone_notify?: {
    app: string;
    title: string;
    text: string;
    at: string;
  } | null;
  clipboard?: {
    count: number;
    latest_preview: string;
    latest_at: string;
  };
  logs: string[];
}

export default function JarvisHudPage() {
  const [status, setStatus] = useState<JarvisStatusPayload | null>(null);
  const [connected, setConnected] = useState(false);
  const [clock, setClock] = useState({ time: "--:--:--", date: "--" });
  const [cmdText, setCmdText] = useState("");
  const [sending, setSending] = useState(false);
  const [silentReply, setSilentReply] = useState(false);
  const [mobileTab, setMobileTab] = useState<"hud" | "system" | "logs">("hud");
  const [snapshotImg, setSnapshotImg] = useState<string | null>(null);
  const [snapshotAt, setSnapshotAt] = useState<string>("");
  const [snapshotMonitor, setSnapshotMonitor] = useState<number>(0);
  const [snapshotLoading, setSnapshotLoading] = useState<boolean>(false);
  const [snapshotZoom, setSnapshotZoom] = useState<boolean>(false);
  const [waveHistory, setWaveHistory] = useState<number[]>(
    Array.from({ length: 28 }, () => 8)
  );
  const logEndRef = useRef<HTMLDivElement | null>(null);

  // Otomatis aktifkan mode senyap laptop jika dibuka dari layar HP (< 768px)
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setSilentReply(true);
    }
  }, []);

  // Jam digital real-time
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setClock({
        time: now.toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        }),
        date: now.toLocaleDateString("id-ID", {
          weekday: "long",
          day: "2-digit",
          month: "short",
          year: "numeric",
        }),
      });
    };
    updateClock();
    const id = setInterval(updateClock, 1000);
    return () => clearInterval(id);
  }, []);

  // Polling status real-time via Next.js Proxy (/api/jarvis/status)
  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const res = await fetch(`${JARVIS_API_BASE}/status`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error("Bridge error");
        const data: JarvisStatusPayload = await res.json();
        if (!active) return;
        setStatus(data);
        setConnected(true);
        const rmsVal = Math.min(100, Math.max(6, Math.round((data.audio.live_rms / 160) * 100)));
        setWaveHistory((prev) => [...prev.slice(1), rmsVal]);
      } catch {
        if (!active) return;
        setConnected(false);
      }
    };
    poll();
    const id = setInterval(poll, 450);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [status?.logs?.length]);

  const triggerCommand = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;
    setSending(true);
    try {
      await fetch(`${JARVIS_API_BASE}/command`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: trimmed, silent: silentReply }),
      });
    } catch {
      // ignore
    } finally {
      setSending(false);
    }
  };

  const sendCommand = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = cmdText.trim();
    if (!trimmed || sending) return;
    setCmdText("");
    await triggerCommand(trimmed);
  };

  const sendControl = async (action: string, value?: unknown) => {
    try {
      await fetch(`${JARVIS_API_BASE}/control`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, value }),
      });
    } catch {
      // ignore
    }
  };

  const fetchSnapshot = async (monIdx: number = snapshotMonitor) => {
    if (snapshotLoading) return;
    setSnapshotLoading(true);
    setSnapshotMonitor(monIdx);
    try {
      const res = await fetch(`${JARVIS_API_BASE}/screenshot?monitor=${monIdx}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (data?.ok && data?.image) {
        setSnapshotImg(data.image);
        setSnapshotAt(data.at || "");
      }
    } catch {
      // ignore
    } finally {
      setSnapshotLoading(false);
    }
  };

  const toggleFullscreen = () => {
    if (typeof document === "undefined") return;
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const cpu = status?.system?.cpu_percent ?? 0;
  const ram = status?.system?.ram_percent ?? 0;
  const bat = status?.system?.battery_percent ?? 100;
  const micPct = status?.audio?.mic_sensitivity_pct ?? 60;

  return (
    <div
      className="h-[100dvh] lg:min-h-screen lg:h-auto w-full text-cyan-100 font-mono flex flex-col justify-between p-2.5 sm:p-4 md:p-6 relative overflow-hidden"
      style={{
        backgroundColor: "#040B14",
        backgroundImage:
          "linear-gradient(rgba(0, 229, 255, 0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(0, 229, 255, 0.05) 1px, transparent 1px)",
        backgroundSize: "32px 32px",
      }}
    >
      {/* Corner HUD Brackets */}
      <div className="pointer-events-none fixed inset-2 lg:inset-3 border border-cyan-500/15 rounded-xl" />

      {/* TOP HEADER BAR */}
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/25 pb-2 shrink-0">
        <div className="flex items-center gap-2">
          <Link
            href="/"
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded border border-cyan-500/30 bg-cyan-950/30 hover:bg-cyan-900/40 text-xs text-cyan-300 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Humas Center</span>
          </Link>
          <div>
            <div className="text-xs sm:text-sm md:text-base font-bold tracking-[0.16em] text-cyan-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              J.A.R.V.I.S. HUD
            </div>
            <div className="text-[10px] sm:text-[11px] text-cyan-400/70 hidden sm:block">
              MODE: {(status?.active_mode || "STANDBY").toUpperCase()} • WAKE: &quot;HEY JARVIS&quot;
              {status?.mobile_hud_url ? ` • HP: ${status.mobile_hud_url}` : ""}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[10px] sm:text-[11px]">
          <span
            className={`px-2 py-0.5 sm:py-1 rounded border ${
              connected
                ? "border-emerald-400/50 bg-emerald-950/40 text-emerald-300"
                : "border-rose-400/50 bg-rose-950/40 text-rose-300"
            }`}
          >
            ● {connected ? "ONLINE" : "OFFLINE"}
          </span>

          <button
            onClick={toggleFullscreen}
            className="px-2 py-0.5 sm:py-1 rounded border border-cyan-500/30 bg-cyan-950/30 text-cyan-300 hover:bg-cyan-900/40 cursor-pointer"
            title="Mode Fullscreen"
          >
            ⛶ FULL
          </button>

          <button
            onClick={() => sendControl("toggle_quiet_hours")}
            className={`px-2 py-0.5 sm:py-1 rounded border flex items-center gap-1 transition cursor-pointer ${
              status?.quiet_hours?.enabled
                ? "border-amber-400/60 bg-amber-950/40 text-amber-300"
                : "border-cyan-500/30 bg-cyan-950/30 text-cyan-300 hover:bg-cyan-900/40"
            }`}
          >
            <Moon className="w-3 h-3" />
            <span>{status?.quiet_hours?.enabled ? "QUIET ON" : "QUIET"}</span>
          </button>

          <button
            onClick={() => sendControl("toggle_clap_wake")}
            className={`hidden sm:flex px-2.5 py-1 rounded border items-center gap-1.5 transition cursor-pointer ${
              status?.audio?.clap_wake_enabled
                ? "border-cyan-400/50 bg-cyan-950/40 text-cyan-200"
                : "border-slate-600 bg-slate-900/40 text-slate-400"
            }`}
          >
            <Volume2 className="w-3 h-3" />
            CLAP WAKE: {status?.audio?.clap_wake_enabled ? "ON" : "OFF"}
          </button>

          <button
            onClick={() => setSilentReply((v) => !v)}
            title="Jika aktif, balasan perintah dari HP hanya tampil sebagai teks di layar tanpa bersuara di speaker laptop"
            className={`px-2 py-0.5 sm:py-1 rounded border flex items-center gap-1 transition cursor-pointer ${
              silentReply
                ? "border-emerald-400/60 bg-emerald-950/40 text-emerald-200"
                : "border-cyan-500/30 bg-cyan-950/30 text-cyan-300 hover:bg-cyan-900/40"
            }`}
          >
            <span>{silentReply ? "🔇 TEXT" : "🔊 AUDIO"}</span>
          </button>

          {status?.can_undo && (
            <button
              onClick={() => sendControl("undo")}
              title={status.undo_preview || "Undo aksi terakhir"}
              className="px-2 py-0.5 sm:py-1 rounded border border-amber-400/50 bg-amber-950/30 text-amber-200 hover:bg-amber-900/40 flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              UNDO
            </button>
          )}
        </div>
      </header>

      {/* MOBILE TAB SWITCHER (< lg) */}
      <nav className="relative z-10 lg:hidden grid grid-cols-3 gap-1.5 my-2 shrink-0 text-[11px]">
        {(
          [
            { id: "hud", label: "⚡ HUD & REPORT" },
            { id: "system", label: "📊 SYSTEM" },
            { id: "logs", label: "📜 LIVE LOGS" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMobileTab(tab.id)}
            className={`py-1.5 rounded border font-semibold transition cursor-pointer ${
              mobileTab === tab.id
                ? "border-cyan-400 bg-cyan-500/20 text-cyan-100"
                : "border-cyan-500/20 bg-[#071322]/70 text-cyan-400/70"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* MAIN 3-COLUMN HUD GRID */}
      <main className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4 my-1 lg:my-4 flex-1 min-h-0 items-stretch lg:items-center overflow-y-auto lg:overflow-visible">
        {/* LEFT COLUMN: TELEMETRY + LIVE LOGS */}
        <section
          className={`${
            mobileTab === "hud" ? "hidden lg:flex" : "flex"
          } order-2 lg:order-1 lg:col-span-4 flex-col gap-3 h-full justify-start lg:justify-center`}
        >
          {/* SYSTEM TELEMETRY */}
          <div
            className={`${
              mobileTab === "logs" ? "hidden lg:block" : "block"
            } rounded-lg border border-cyan-500/30 bg-[#071322]/80 backdrop-blur-sm p-3.5 shadow-[0_0_20px_rgba(0,229,255,0.08)]`}
          >
            <div className="flex items-center justify-between text-xs text-cyan-300 font-semibold tracking-wider mb-3">
              <span className="flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5" /> SYSTEM TELEMETRY
              </span>
              <span className="text-[10px] text-cyan-400/70">REAL-TIME</span>
            </div>

            <div className="space-y-2.5 text-xs">
              <TelemetryBar label="CPU LOAD" value={cpu} text={`${cpu}%`} />
              <TelemetryBar
                label="MEMORY"
                value={ram}
                text={`${status?.system?.ram_used_gb ?? 0}/${status?.system?.ram_total_gb ?? 0} GB (${ram}%)`}
              />
              <TelemetryBar
                label="BATTERY"
                value={bat ?? 100}
                text={
                  bat !== null
                    ? `${bat}% ${status?.system?.battery_plugged ? "(AC)" : "(BAT)"}`
                    : "AC POWER"
                }
              />
              <TelemetryBar
                label="MIC GAIN"
                value={Math.min(100, micPct)}
                text={`${micPct}%`}
              />
            </div>

            <div className="mt-3 pt-2 border-t border-cyan-500/20 text-[11px] text-cyan-300/80 flex items-center gap-1.5 truncate">
              <Mic className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="truncate">{status?.audio?.mic_device || "Detecting mic..."}</span>
            </div>
          </div>

          {/* LIVE TELEMETRY LOG */}
          <div
            className={`${
              mobileTab === "system" ? "hidden lg:flex" : "flex"
            } rounded-lg border border-cyan-500/30 bg-[#071322]/80 backdrop-blur-sm p-3.5 flex-col h-full min-h-[260px] lg:h-64`}
          >
            <div className="flex items-center justify-between text-xs text-cyan-300 font-semibold tracking-wider mb-2">
              <span className="flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5" /> LIVE TELEMETRY LOG
              </span>
              <span className="text-[10px] text-emerald-400">STREAMING</span>
            </div>
            <div className="flex-1 overflow-y-auto space-y-1 text-[11px] leading-relaxed pr-1">
              {(status?.logs || ["Menunggu koneksi ke Jarvis Bridge (127.0.0.1:8765)..."]).map(
                (line, idx) => (
                  <div
                    key={idx}
                    className={`break-words ${
                      line.includes("[WARNING]") || line.includes("[ERROR]")
                        ? "text-amber-300"
                        : "text-cyan-200/85"
                    }`}
                  >
                    {line}
                  </div>
                )
              )}
              <div ref={logEndRef} />
            </div>
          </div>
        </section>

        {/* CENTER COLUMN: SWIRLING PARTICLE ARC REACTOR + TRANSKRIP TERAKHIR */}
        <section
          className={`${
            mobileTab !== "hud" ? "hidden lg:flex" : "flex"
          } order-1 lg:order-2 lg:col-span-4 flex-col [@media(max-height:500px)]:flex-row lg:flex-col items-center justify-between [@media(max-height:500px)]:justify-center lg:justify-center py-1 gap-2 [@media(max-height:500px)]:gap-4 lg:gap-4 h-full`}
        >
          <JarvisParticleReactor
            state={status?.state || "idle"}
            audioRms={status?.audio?.live_rms || 0}
            stateLabel={status?.state_label}
          />

          <div className="w-full max-w-md rounded-lg border border-cyan-500/30 bg-[#071322]/85 backdrop-blur-sm p-3.5 space-y-2.5 shadow-[0_0_20px_rgba(0,229,255,0.08)]">
            <div className="flex items-center justify-between text-[11px] text-cyan-400/80 font-semibold tracking-wider">
              <span>TRANSKRIP &amp; REPORT TERAKHIR</span>
              <span>{status?.conversation?.last_jarvis_at || status?.conversation?.last_user_at || "--:--:--"}</span>
            </div>

            <div className="space-y-1.5 text-xs md:text-sm">
              <div className="rounded border border-emerald-500/25 bg-emerald-950/20 px-2.5 py-1.5">
                <span className="text-[10px] uppercase tracking-wider text-emerald-400 block">
                  Anda {status?.conversation?.last_user_at ? `(${status.conversation.last_user_at})` : ""}
                </span>
                <p className="text-emerald-100 leading-snug">
                  {status?.conversation?.last_user_text || "Belum ada perintah suara/teks di sesi ini."}
                </p>
              </div>

              <div className="rounded border border-cyan-500/25 bg-cyan-950/25 px-2.5 py-1.5">
                <span className="text-[10px] uppercase tracking-wider text-cyan-400 block">
                  J.A.R.V.I.S. {status?.conversation?.last_jarvis_at ? `(${status.conversation.last_jarvis_at})` : ""}
                </span>
                <p className="text-cyan-50 leading-snug">
                  {status?.conversation?.last_jarvis_reply || "Menunggu instruksi Anda, Boss."}
                </p>
              </div>

              {status?.phone_notify && (
                <div className="rounded border border-amber-400/35 bg-amber-950/25 px-2.5 py-1.5">
                  <span className="text-[10px] uppercase tracking-wider text-amber-300 block">
                    📱 NOTIF HP • {status.phone_notify.app} ({status.phone_notify.at})
                  </span>
                  <p className="text-amber-100 leading-snug">
                    {status.phone_notify.title ? `${status.phone_notify.title}: ` : ""}
                    {status.phone_notify.text}
                  </p>
                </div>
              )}
            </div>

            {/* QUICK REPORT BUTTONS (1-TAP DARI HP) */}
            <div className="pt-1 grid grid-cols-2 gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => triggerCommand("berikan briefing pagi")}
                className="px-2 py-1.5 rounded border border-cyan-500/30 bg-cyan-950/40 hover:bg-cyan-900/50 text-cyan-200 transition cursor-pointer text-left"
              >
                📋 Report Situasi
              </button>
              <button
                type="button"
                onClick={() => triggerCommand("cek agenda hari ini")}
                className="px-2 py-1.5 rounded border border-cyan-500/30 bg-cyan-950/40 hover:bg-cyan-900/50 text-cyan-200 transition cursor-pointer text-left"
              >
                📅 Agenda Hari Ini
              </button>
              <button
                type="button"
                onClick={() => triggerCommand("cek cpu dan ram")}
                className="px-2 py-1.5 rounded border border-cyan-500/30 bg-cyan-950/40 hover:bg-cyan-900/50 text-cyan-200 transition cursor-pointer text-left"
              >
                💻 Status Hardware
              </button>
              <button
                type="button"
                onClick={() => triggerCommand("cek rutinitas")}
                className="px-2 py-1.5 rounded border border-cyan-500/30 bg-cyan-950/40 hover:bg-cyan-900/50 text-cyan-200 transition cursor-pointer text-left"
              >
                ⏰ Cek Rutinitas
              </button>
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: CLOCK + MONITORS + WAVEFORM + AGENDA/PLUGINS */}
        <section
          className={`${
            mobileTab === "system" ? "flex" : "hidden lg:flex"
          } order-3 lg:order-3 lg:col-span-4 flex-col gap-3 h-full justify-start lg:justify-center`}
        >
          {/* CLOCK & 3-MONITOR RADAR */}
          <div className="rounded-lg border border-cyan-500/30 bg-[#071322]/80 backdrop-blur-sm p-3.5">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-3xl font-bold tracking-widest text-cyan-200">
                  {clock.time}
                </div>
                <div className="text-[11px] text-cyan-400/80 uppercase mt-0.5">
                  {clock.date}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] px-2 py-0.5 rounded border border-cyan-400/40 bg-cyan-950/50 text-cyan-300">
                  {status?.location || "KANTOR"}
                </div>
                <div className="text-[10px] text-cyan-400/70 mt-1">
                  {status?.monitors?.length || 0} DISPLAYS
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {(status?.monitors?.length
                ? status.monitors
                : [{ name: "PRIMARY", width: 1920, height: 1080 }]
              ).map((m, i) => (
                <div
                  key={i}
                  className="flex items-center gap-1 px-2 py-1 rounded border border-cyan-500/25 bg-cyan-950/30 text-[10px] text-cyan-200"
                >
                  <Monitor className="w-3 h-3 text-cyan-400" />
                  <span>{m.name}</span>
                </div>
              ))}
            </div>
          </div>

          {/* AUDIO WAVEFORM */}
          <div className="rounded-lg border border-cyan-500/30 bg-[#071322]/80 backdrop-blur-sm p-3">
            <div className="flex items-center justify-between text-xs text-cyan-300 font-semibold mb-2">
              <span>AUDIO WAVEFORM</span>
              <span className="text-[10px] text-cyan-400/80">
                RMS: {status?.audio?.live_rms ?? 0}
              </span>
            </div>
            <div className="h-12 flex items-end justify-between gap-1 px-1">
              {waveHistory.map((val, idx) => (
                <div
                  key={idx}
                  className="flex-1 rounded-t bg-gradient-to-t from-cyan-600 to-cyan-300 transition-all duration-150"
                  style={{ height: `${Math.max(10, val)}%` }}
                />
              ))}
            </div>
          </div>

          {/* AGENDA & PLUGINS */}
          <div className="rounded-lg border border-cyan-500/30 bg-[#071322]/80 backdrop-blur-sm p-3.5 space-y-2.5">
            <div>
              <div className="flex items-center gap-1.5 text-xs text-cyan-300 font-semibold mb-1.5">
                <Clock className="w-3.5 h-3.5" /> AGENDA & RUTINITAS
              </div>
              {status?.agenda_today?.length ? (
                <ul className="space-y-1 text-[11px] text-cyan-100/90">
                  {status.agenda_today.slice(0, 3).map((ev, i) => (
                    <li key={i} className="truncate">
                      <span className="text-cyan-400">{ev.time}</span> — {ev.title}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="text-[11px] text-cyan-400/60">
                  Tidak ada agenda mendesak hari ini.
                </div>
              )}
              {status?.routines?.length ? (
                <div className="mt-1.5 text-[10px] text-emerald-300/85">
                  Rutinitas aktif: {status.routines.length} jadwal
                </div>
              ) : null}
            </div>

            <div className="pt-2 border-t border-cyan-500/20">
              <div className="flex items-center justify-between text-xs text-cyan-300 font-semibold mb-1">
                <span className="flex items-center gap-1.5">
                  <Puzzle className="w-3.5 h-3.5" /> PLUGINS ({status?.plugins?.length ?? 0})
                </span>
                <button
                  onClick={() => sendControl("reload_plugins")}
                  className="text-[10px] text-cyan-400 hover:text-cyan-200 underline cursor-pointer"
                >
                  Reload
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(status?.plugins || []).map((p) => (
                  <span
                    key={p.name}
                    title={p.description}
                    className="px-2 py-0.5 rounded border border-cyan-500/30 bg-cyan-950/40 text-[10px] text-cyan-200"
                  >
                    {p.name}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* REMOTE SCREEN SNAPSHOT (INTIP LAYAR PC) */}
          <div className="rounded-lg border border-cyan-500/30 bg-[#071322]/80 backdrop-blur-sm p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs text-cyan-300 font-semibold">
                <Camera className="w-3.5 h-3.5" /> INTIP LAYAR PC
              </span>
              <button
                onClick={() => fetchSnapshot(snapshotMonitor)}
                disabled={snapshotLoading || !connected}
                className="px-2.5 py-1 rounded border border-cyan-400/50 bg-cyan-500/15 hover:bg-cyan-500/30 text-[10px] text-cyan-200 font-semibold transition disabled:opacity-40 cursor-pointer"
              >
                {snapshotLoading ? "CAPTURING..." : snapshotImg ? "REFRESH" : "AMBIL SNAPSHOT"}
              </button>
            </div>
            <div className="flex flex-wrap gap-1">
              {[
                { idx: 0, label: "SEMUA" },
                ...(status?.monitors || []).map((m, i) => ({
                  idx: i + 1,
                  label: m.name,
                })),
              ].map((opt) => (
                <button
                  key={opt.idx}
                  onClick={() => fetchSnapshot(opt.idx)}
                  disabled={snapshotLoading || !connected}
                  className={`px-2 py-0.5 rounded border text-[10px] transition cursor-pointer ${
                    snapshotMonitor === opt.idx
                      ? "border-cyan-400 bg-cyan-500/25 text-cyan-100"
                      : "border-cyan-500/25 bg-cyan-950/30 text-cyan-400/80 hover:border-cyan-400/50"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {snapshotImg ? (
              <div
                onClick={() => setSnapshotZoom(true)}
                className="relative group rounded border border-cyan-500/30 overflow-hidden cursor-pointer bg-black/40"
              >
                <img
                  src={snapshotImg}
                  alt="PC Screen Snapshot"
                  className="w-full max-h-36 object-cover"
                />
                <div className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/70 text-[9px] text-cyan-200 flex items-center gap-1">
                  <Maximize2 className="w-2.5 h-2.5" /> {snapshotAt || "LIVE"}
                </div>
              </div>
            ) : (
              <div className="text-[10px] text-cyan-400/60">
                Ketuk AMBIL SNAPSHOT untuk melihat layar PC langsung dari HP.
              </div>
            )}
          </div>
        </section>
      </main>

      {/* BOTTOM VOICE LINK COMMAND BAR */}
      <footer className="relative z-10 pt-2">
        <form
          onSubmit={sendCommand}
          className="max-w-3xl mx-auto flex items-center gap-2 rounded-lg border border-cyan-400/40 bg-[#071322]/90 px-3 py-2 shadow-[0_0_24px_rgba(0,229,255,0.12)]"
        >
          <span className="text-[11px] text-cyan-400 font-semibold whitespace-nowrap hidden sm:inline">
            VOICE LINK :
          </span>
          <input
            type="text"
            value={cmdText}
            onChange={(e) => setCmdText(e.target.value)}
            placeholder="Ketik perintah untuk Jarvis (misal: cek cpu, mulai fokus 25 menit, buka mode editor)..."
            className="flex-1 bg-transparent text-xs md:text-sm text-cyan-100 placeholder-cyan-500/50 focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !cmdText.trim()}
            className="px-3.5 py-1.5 rounded bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/60 text-cyan-200 text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-40 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            SEND
          </button>
        </form>
      </footer>

      {/* FULLSCREEN SNAPSHOT MODAL */}
      {snapshotZoom && snapshotImg && (
        <div
          onClick={() => setSnapshotZoom(false)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center p-3"
        >
          <div className="w-full max-w-5xl flex items-center justify-between mb-2 text-xs text-cyan-200">
            <span>
              PC SNAPSHOT • {snapshotAt} (Tap di mana saja untuk tutup)
            </span>
            <button
              onClick={() => setSnapshotZoom(false)}
              className="p-1.5 rounded border border-cyan-500/40 bg-cyan-950/60 text-cyan-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <img
            src={snapshotImg}
            alt="PC Screen Snapshot Fullscreen"
            className="max-w-full max-h-[85vh] object-contain rounded border border-cyan-400/40"
          />
        </div>
      )}
    </div>
  );
}

function TelemetryBar({
  label,
  value,
  text,
}: {
  label: string;
  value: number;
  text: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div>
      <div className="flex justify-between text-[11px] mb-1">
        <span className="text-cyan-300/80">{label}</span>
        <span className="text-cyan-100">{text}</span>
      </div>
      <div className="h-2 w-full rounded-full bg-cyan-950/70 border border-cyan-500/20 overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-sky-300 transition-all duration-300"
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
