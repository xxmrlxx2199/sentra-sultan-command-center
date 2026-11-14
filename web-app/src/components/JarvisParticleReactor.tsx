"use client";

import React, { useEffect, useRef } from "react";

export type JarvisHudState = "idle" | "listening" | "thinking" | "speaking";

interface JarvisParticleReactorProps {
  state: JarvisHudState;
  audioRms?: number;
  stateLabel?: string;
}

interface Particle3D {
  bx: number;
  by: number;
  bz: number;
  layer: number;
  phase: number;
  size: number;
  brightness: number;
}

const STATE_PALETTE: Record<
  JarvisHudState,
  { r: number; g: number; b: number; hex: string; label: string }
> = {
  idle: { r: 20, g: 210, b: 255, hex: "#14D2FF", label: "STANDBY" },
  listening: { r: 16, g: 245, b: 150, hex: "#10F596", label: "LISTENING" },
  thinking: { r: 255, g: 200, b: 30, hex: "#FFC81E", label: "THINKING" },
  speaking: { r: 70, g: 185, b: 255, hex: "#46B9FF", label: "SPEAKING" },
};

function createGlowSprite(r: number, g: number, b: number): HTMLCanvasElement {
  const sprite = document.createElement("canvas");
  sprite.width = 32;
  sprite.height = 32;
  const sctx = sprite.getContext("2d");
  if (sctx) {
    const grad = sctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, "rgba(255, 255, 255, 1)");
    grad.addColorStop(0.22, `rgba(${r}, ${g}, ${b}, 0.9)`);
    grad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, 0.25)`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 32, 32);
  }
  return sprite;
}

export default function JarvisParticleReactor({
  state,
  audioRms = 0,
  stateLabel,
}: JarvisParticleReactorProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<JarvisHudState>(state);
  const rmsRef = useRef<number>(audioRms);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    rmsRef.current = audioRms;
  }, [audioRms]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = 480;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Pre-render soft volumetric particle sprites per state (zero per-frame gradient allocation)
    const sprites: Record<JarvisHudState, HTMLCanvasElement> = {
      idle: createGlowSprite(20, 210, 255),
      listening: createGlowSprite(16, 245, 150),
      thinking: createGlowSprite(255, 200, 30),
      speaking: createGlowSprite(70, 185, 255),
    };

    // 950 partikel terdistribusi merata (Fibonacci sphere + inner core dust)
    const TOTAL = 950;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const particles: Particle3D[] = Array.from({ length: TOTAL }, (_, i) => {
      const y = 1 - (i / (TOTAL - 1)) * 2;
      const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i + (Math.random() - 0.5) * 0.25;
      // 3 lapisan kedalaman: inti padat, cangkang tengah, halo luar
      const shellRoll = Math.random();
      const shellScale =
        shellRoll < 0.25
          ? 0.25 + Math.random() * 0.35
          : shellRoll < 0.85
          ? 0.65 + Math.random() * 0.32
          : 0.96 + Math.random() * 0.14;

      return {
        bx: Math.cos(theta) * radiusAtY * shellScale,
        by: y * shellScale,
        bz: Math.sin(theta) * radiusAtY * shellScale,
        layer: shellScale,
        phase: Math.random() * Math.PI * 2,
        size: shellRoll < 0.25 ? 2.2 + Math.random() * 2.0 : 1.4 + Math.random() * 2.4,
        brightness: 0.45 + Math.random() * 0.55,
      };
    });

    let rotY = 0;
    let rotX = 0.25;
    let ringAngle = 0;
    let smoothRms = 0;
    let smoothSpeed = 0.4;
    let lastTs = performance.now();
    let animId = 0;

    const render = (now: number) => {
      animId = requestAnimationFrame(render);
      const dt = Math.max(0.001, Math.min(0.05, (now - lastTs) / 1000));
      lastTs = now;

      const curState = stateRef.current;
      const pal = STATE_PALETTE[curState] || STATE_PALETTE.idle;
      const targetRms = Math.min(rmsRef.current / 160, 1.0);
      // Smooth exponential interpolation agar gerak partikel tidak patah-patah
      smoothRms += (targetRms - smoothRms) * Math.min(1, dt * 8);

      const targetSpeed =
        curState === "thinking"
          ? 1.55
          : curState === "speaking"
          ? 0.9 + smoothRms * 0.8
          : curState === "listening"
          ? 0.65
          : 0.32;
      smoothSpeed += (targetSpeed - smoothSpeed) * Math.min(1, dt * 5);

      rotY += dt * smoothSpeed;
      rotX = 0.24 + Math.sin(now * 0.00045) * 0.14;
      ringAngle += dt * (0.22 + smoothSpeed * 0.35);

      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;
      const baseR =
        118 +
        Math.sin(now * 0.0022) * 3.5 +
        (curState === "speaking" ? smoothRms * 18 : smoothRms * 6);

      // 1. Soft Volumetric Core Bloom
      const coreGlow = ctx.createRadialGradient(cx, cy, 2, cx, cy, baseR * 1.4);
      coreGlow.addColorStop(0, `rgba(255, 255, 255, ${0.42 + smoothRms * 0.2})`);
      coreGlow.addColorStop(0.18, `rgba(${pal.r}, ${pal.g}, ${pal.b}, 0.32)`);
      coreGlow.addColorStop(0.55, `rgba(${pal.r}, ${pal.g}, ${pal.b}, 0.08)`);
      coreGlow.addColorStop(1, "rgba(4, 11, 20, 0)");
      ctx.fillStyle = coreGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 1.4, 0, Math.PI * 2);
      ctx.fill();

      // 2. Crisp Precision HUD Rings
      ctx.save();
      ctx.translate(cx, cy);

      // Outer faint calibration circle
      ctx.strokeStyle = `rgba(${pal.r}, ${pal.g}, ${pal.b}, 0.18)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, 206, 0, Math.PI * 2);
      ctx.stroke();

      // Rotating dashed ring
      ctx.save();
      ctx.rotate(ringAngle * 0.5);
      ctx.strokeStyle = `rgba(${pal.r}, ${pal.g}, ${pal.b}, 0.42)`;
      ctx.lineWidth = 1.25;
      ctx.setLineDash([24, 12, 4, 12]);
      ctx.beginPath();
      ctx.arc(0, 0, 194, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Counter-rotating segmented bright arcs
      ctx.save();
      ctx.rotate(-ringAngle * 0.85);
      ctx.strokeStyle = `rgba(${pal.r}, ${pal.g}, ${pal.b}, 0.72)`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a0 = (i * Math.PI) / 2 + 0.22;
        ctx.beginPath();
        ctx.arc(0, 0, 174, a0, a0 + 0.88);
        ctx.stroke();
      }
      ctx.restore();

      // 72 precision degree ticks
      ctx.save();
      ctx.rotate(ringAngle * 0.2);
      for (let i = 0; i < 72; i++) {
        const a = (i * Math.PI * 2) / 72;
        const isMajor = i % 6 === 0;
        const rIn = isMajor ? 150 : 156;
        const rOut = 162;
        ctx.strokeStyle = isMajor
          ? `rgba(${pal.r}, ${pal.g}, ${pal.b}, 0.65)`
          : `rgba(${pal.r}, ${pal.g}, ${pal.b}, 0.22)`;
        ctx.lineWidth = isMajor ? 1.4 : 0.8;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
        ctx.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();

      // 3. Additive-Blended 3D Particle Sphere (60fps smooth)
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);
      const sprite = sprites[curState] || sprites.idle;
      const waveT = now * 0.0025;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      for (let i = 0; i < TOTAL; i++) {
        const p = particles[i];
        // Subtle organic ripple per particle
        const ripple =
          1 +
          Math.sin(waveT + p.phase) * 0.035 +
          (curState === "speaking" ? Math.sin(waveT * 3 + p.phase) * smoothRms * 0.14 : 0);

        const px = p.bx * ripple;
        const py = p.by * ripple;
        const pz = p.bz * ripple;

        // Rotate Y then X
        const x1 = px * cosY - pz * sinY;
        const z1 = pz * cosY + px * sinY;
        const y2 = py * cosX - z1 * sinX;
        const z2 = z1 * cosX + py * sinX;

        const persp = 3.2 / (3.2 - z2);
        const sx = cx + x1 * baseR * persp;
        const sy = cy + y2 * baseR * persp;
        const depthAlpha = Math.max(0.12, Math.min(1, (z2 + 1.1) * 0.48)) * p.brightness;
        const drawSize = p.size * persp * 2.2;

        ctx.globalAlpha = depthAlpha;
        ctx.drawImage(
          sprite,
          sx - drawSize * 0.5,
          sy - drawSize * 0.5,
          drawSize,
          drawSize
        );
        // Fallback crisp core dot agar tetap terlihat jelas di semua browser mobile
        ctx.fillStyle = `rgba(${pal.r}, ${pal.g}, ${pal.b}, ${Math.min(1, depthAlpha * 0.9).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(0.8, p.size * 0.45), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, []);

  const palette = STATE_PALETTE[state] || STATE_PALETTE.idle;

  return (
    <div className="relative flex flex-col items-center justify-center select-none">
      <canvas
        ref={canvasRef}
        className="w-[165px] h-[165px] sm:w-[220px] sm:h-[220px] [@media(max-height:500px)]:w-[155px] [@media(max-height:500px)]:h-[155px] lg:w-[400px] lg:h-[400px] block"
      />
      <div
        className="mt-1 px-4 py-1 rounded-full border text-xs font-mono tracking-[0.25em] uppercase transition-colors"
        style={{
          borderColor: palette.hex,
          color: palette.hex,
          boxShadow: `0 0 16px rgba(${palette.r}, ${palette.g}, ${palette.b}, 0.35)`,
          backgroundColor: "rgba(4, 11, 20, 0.78)",
        }}
      >
        {stateLabel || palette.label}
      </div>
    </div>
  );
}
