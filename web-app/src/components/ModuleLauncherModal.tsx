"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

interface ModuleLauncherModalProps {
  open: boolean;
  onClose: () => void;
  onSelectPortalMedia: () => void;
}

// ---------- Synthesized Web Audio SFX ----------
let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) sharedAudioCtx = new Ctx();
  if (sharedAudioCtx.state === "suspended") sharedAudioCtx.resume().catch(() => {});
  return sharedAudioCtx;
}

function playSmoothOpenAudio() {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  // Soft warm sub-swell
  const sub = ctx.createOscillator();
  const subGain = ctx.createGain();
  sub.type = "sine";
  sub.frequency.setValueAtTime(125, now);
  sub.frequency.exponentialRampToValueAtTime(44, now + 0.65);
  subGain.gain.setValueAtTime(0.0001, now);
  subGain.gain.linearRampToValueAtTime(0.14, now + 0.05);
  subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
  sub.connect(subGain).connect(ctx.destination);
  sub.start(now);
  sub.stop(now + 0.72);

  // Airy silk-shimmer sweep synced to sin(progress * PI) scatter -> condense
  const len = Math.floor(ctx.sampleRate * 1.45);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

  const noise = ctx.createBufferSource();
  noise.buffer = buf;

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 2.6;
  filter.frequency.setValueAtTime(360, now);
  filter.frequency.exponentialRampToValueAtTime(1850, now + 0.65);
  filter.frequency.exponentialRampToValueAtTime(2900, now + 1.25);

  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(0.0001, now);
  nGain.gain.linearRampToValueAtTime(0.065, now + 0.25);
  nGain.gain.linearRampToValueAtTime(0.075, now + 1.05);
  nGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.42);

  noise.connect(filter).connect(nGain).connect(ctx.destination);
  noise.start(now);
  noise.stop(now + 1.45);

  // Three staggered crystal glass chimes as the 3 tabs solidify
  const notes = [523.25, 659.25, 783.99];
  notes.forEach((freq, idx) => {
    const t0 = now + 1.18 + idx * 0.09;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.06, t0 + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.7);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.72);
  });
}

function playSmoothCloseAudio() {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const len = Math.floor(ctx.sampleRate * 0.72);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

  const noise = ctx.createBufferSource();
  noise.buffer = buf;

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 2.4;
  filter.frequency.setValueAtTime(2200, now);
  filter.frequency.exponentialRampToValueAtTime(260, now + 0.68);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(0.055, now + 0.08);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);

  noise.connect(filter).connect(g).connect(ctx.destination);
  noise.start(now);
  noise.stop(now + 0.72);
}

// ---------- WebGL GLSL Shaders (Curl Noise + Soft Bokeh Sprites) ----------
const VERTEX_SHADER = `
  attribute vec2 aStart;
  attribute vec2 aTarget;
  attribute vec3 aSeed; // x = stagger delay, y = base size, z = swirl phase
  attribute vec3 aColor;

  uniform vec2 uResolution;
  uniform float uProgress;
  uniform float uTime;
  uniform float uDpr;
  uniform vec2 uSpread;

  varying vec3 vColor;
  varying float vAlpha;

  // Smooth 2D simplex-style value noise for organic curl ribbons
  vec2 hash22(vec2 p) {
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
  }

  float noise2d(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(dot(hash22(i + vec2(0.0, 0.0)), f - vec2(0.0, 0.0)),
          dot(hash22(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0)), u.x),
      mix(dot(hash22(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)),
          dot(hash22(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  vec2 curl2d(vec2 p) {
    float eps = 0.08;
    float n1 = noise2d(vec2(p.x, p.y + eps));
    float n2 = noise2d(vec2(p.x, p.y - eps));
    float a = (n1 - n2) / (2.0 * eps);
    float n3 = noise2d(vec2(p.x + eps, p.y));
    float n4 = noise2d(vec2(p.x - eps, p.y));
    float b = (n3 - n4) / (2.0 * eps);
    return vec2(a, -b);
  }

  void main() {
    float delay = aSeed.x * 0.24;
    float p = clamp((uProgress - delay) / (1.0 - delay), 0.0, 1.0);
    // Smooth S-curve without any discontinuities
    float smoothP = p * p * (3.0 - 2.0 * p);

    // Base interpolation from logo ring -> tab boundary
    vec2 pos = mix(aStart, aTarget, smoothP);

    // Full-screen curl-noise scatter envelope: peaks at mid-flight (p = 0.45) and smoothly returns to 0
    float scatterEnv = sin(smoothP * 3.14159265);
    scatterEnv = pow(max(0.0, scatterEnv), 0.78);

    // Radial outward push from screen center + organic fluid curl ribbons
    vec2 center = uResolution * 0.5;
    vec2 radial = aStart - center;
    float rLen = max(length(radial), 1.0);
    vec2 radialDir = radial / rLen;

    vec2 cFlow = curl2d(pos * 0.0028 + vec2(uTime * 0.14, aSeed.z * 6.28));
    vec2 swirl = vec2(-radialDir.y, radialDir.x) * (aSeed.z - 0.5) * 1.4;

    pos += (radialDir * 0.45 + swirl + cFlow * 0.9) * uSpread * scatterEnv;

    // Gentle living micro-drift once settled on the tabs
    float settleWeight = smoothstep(0.85, 1.0, smoothP);
    pos += vec2(
      sin(uTime * 1.4 + aSeed.z * 40.0),
      cos(uTime * 1.3 + aSeed.x * 40.0)
    ) * 1.8 * settleWeight;

    // Convert pixel coordinates -> NDC (-1..1, flip Y)
    vec2 ndc = (pos / uResolution) * 2.0 - 1.0;
    gl_Position = vec4(ndc.x, -ndc.y, 0.0, 1.0);

    // Particle expands mildly as it floats outward across viewport, then settles fine onto bubble rims
    float sizePx = aSeed.y * (1.0 + scatterEnv * 1.45 - settleWeight * 0.18);
    gl_PointSize = max(1.5, sizePx * uDpr);

    vColor = aColor;
    // Smooth fade-in at start, bright monochrome shimmer during flight, subtle rim contour on bubbles
    float entryAlpha = smoothstep(0.0, 0.08, uProgress);
    float settleAlpha = mix(0.84, 0.28, smoothstep(0.84, 1.0, uProgress));
    vAlpha = entryAlpha * settleAlpha;
  }
`;

const FRAGMENT_SHADER = `
  precision mediump float;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float dist = length(gl_PointCoord - vec2(0.5));
    if (dist > 0.5) discard;

    // Ultra-smooth Gaussian-like bokeh falloff (zero hard pixel edges!)
    float core = smoothstep(0.5, 0.02, dist);
    float alpha = pow(core, 2.0) * vAlpha;

    gl_FragColor = vec4(vColor, alpha);
  }
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string) {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

export default function ModuleLauncherModal({
  open,
  onClose,
  onSelectPortalMedia
}: ModuleLauncherModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tabRefs = useRef<Array<HTMLElement | null>>([null, null, null]);

  const [rendered, setRendered] = useState(open);
  const [backdropVisible, setBackdropVisible] = useState(false);
  const [tabsVisible, setTabsVisible] = useState(false);
  const [closing, setClosing] = useState(false);
  const targetProgressRef = useRef(0);

  useEffect(() => {
    if (open) {
      targetProgressRef.current = 1;
      playSmoothOpenAudio();

      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        setClosing(false);
        setTabsVisible(false);
        setBackdropVisible(false);
        setRendered(true);
        raf2 = requestAnimationFrame(() => setBackdropVisible(true));
      });
      // Materialize tabs swiftly right as GPU curl-noise particles condense onto the rectangles
      const t = setTimeout(() => setTabsVisible(true), 760);

      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
        clearTimeout(t);
      };
    } else if (rendered) {
      targetProgressRef.current = 0;
      playSmoothCloseAudio();

      const raf1 = requestAnimationFrame(() => {
        setTabsVisible(false);
        setClosing(true);
      });

      const t1 = setTimeout(() => setBackdropVisible(false), 300);
      const t2 = setTimeout(() => {
        setRendered(false);
        setClosing(false);
      }, 860);
      return () => {
        cancelAnimationFrame(raf1);
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }
  }, [open, rendered]);

  useEffect(() => {
    if (!rendered) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rendered, onClose]);

  useEffect(() => {
    if (!rendered) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: false });
    if (!gl) return;

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.useProgram(program);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();

    const w0 = window.innerWidth;
    const h0 = window.innerHeight;
    const cx = w0 / 2;
    const cy = h0 / 2;

    const rects = tabRefs.current
      .map((el) => el?.getBoundingClientRect())
      .filter((r): r is DOMRect => Boolean(r && r.width > 0 && r.height > 0));

    // Pure monochrome white & silver stardust matching hero emblem particles (zero rainbow clutter)
    const monochromePalette = [
      [0.98, 0.98, 0.99], // pure white
      [0.93, 0.94, 0.96], // pearl mist
      [0.84, 0.85, 0.88], // soft platinum
      [0.74, 0.76, 0.80]  // sterling silver
    ];

    // 1,200 GPU particles per bubble = 3,600 fine monochrome particles
    const perTab = 1200;
    const total = Math.max(1, rects.length * perTab);
    const starts = new Float32Array(total * 2);
    const targets = new Float32Array(total * 2);
    const seeds = new Float32Array(total * 3);
    const colors = new Float32Array(total * 3);

    // Parametric stadium / rounded-pill perimeter sampler so particles outline floating bubbles organically
    const samplePillPerimeter = (r: DOMRect) => {
      const w = r.width;
      const h = r.height;
      const rad = Math.min(w, h) * 0.5;
      const straightW = Math.max(0, w - 2 * rad);
      const straightH = Math.max(0, h - 2 * rad);
      const arcLen = Math.PI * rad * 0.5;
      const totalPerim = 2 * straightW + 2 * straightH + 4 * arcLen;
      let d = Math.random() * totalPerim;
      const jitter = (Math.random() - 0.5) * 6;

      if (d < straightW) {
        return { x: r.left + rad + d, y: r.top + jitter };
      }
      d -= straightW;
      if (d < arcLen) {
        const a = -Math.PI / 2 + (d / arcLen) * (Math.PI / 2);
        return { x: r.right - rad + Math.cos(a) * (rad + jitter), y: r.top + rad + Math.sin(a) * (rad + jitter) };
      }
      d -= arcLen;
      if (d < straightH) {
        return { x: r.right + jitter, y: r.top + rad + d };
      }
      d -= straightH;
      if (d < arcLen) {
        const a = (d / arcLen) * (Math.PI / 2);
        return { x: r.right - rad + Math.cos(a) * (rad + jitter), y: r.bottom - rad + Math.sin(a) * (rad + jitter) };
      }
      d -= arcLen;
      if (d < straightW) {
        return { x: r.right - rad - d, y: r.bottom + jitter };
      }
      d -= straightW;
      if (d < arcLen) {
        const a = Math.PI / 2 + (d / arcLen) * (Math.PI / 2);
        return { x: r.left + rad + Math.cos(a) * (rad + jitter), y: r.bottom - rad + Math.sin(a) * (rad + jitter) };
      }
      d -= arcLen;
      if (d < straightH) {
        return { x: r.left + jitter, y: r.bottom - rad - d };
      }
      d -= straightH;
      const a = Math.PI + (d / Math.max(1, arcLen)) * (Math.PI / 2);
      return { x: r.left + rad + Math.cos(a) * (rad + jitter), y: r.top + rad + Math.sin(a) * (rad + jitter) };
    };

    let idx = 0;
    rects.forEach((rect) => {
      for (let i = 0; i < perTab; i++) {
        const angle = Math.random() * Math.PI * 2;
        const r = 18 + Math.random() * 115;
        starts[idx * 2] = cx + Math.cos(angle) * r;
        starts[idx * 2 + 1] = cy + Math.sin(angle) * r;

        if (i < perTab * 0.82) {
          const pt = samplePillPerimeter(rect);
          targets[idx * 2] = pt.x;
          targets[idx * 2 + 1] = pt.y;
        } else {
          // Subtle interior stardust mist within capsule bounds
          const rx = rect.width * 0.45;
          const ry = rect.height * 0.42;
          const th = Math.random() * Math.PI * 2;
          const rad = Math.sqrt(Math.random());
          targets[idx * 2] = rect.left + rect.width * 0.5 + Math.cos(th) * rx * rad;
          targets[idx * 2 + 1] = rect.top + rect.height * 0.5 + Math.sin(th) * ry * rad;
        }

        seeds[idx * 3] = Math.random();                 // stagger delay
        seeds[idx * 3 + 1] = 1.5 + Math.random() * 1.9; // fine white stardust grain (px)
        seeds[idx * 3 + 2] = Math.random();             // curl phase

        const c = monochromePalette[i % monochromePalette.length];
        colors[idx * 3] = c[0];
        colors[idx * 3 + 1] = c[1];
        colors[idx * 3 + 2] = c[2];

        idx++;
      }
    });

    const bindAttr = (name: string, data: Float32Array, size: number) => {
      const loc = gl.getAttribLocation(program, name);
      if (loc === -1) return;
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    };

    bindAttr("aStart", starts, 2);
    bindAttr("aTarget", targets, 2);
    bindAttr("aSeed", seeds, 3);
    bindAttr("aColor", colors, 3);

    const uRes = gl.getUniformLocation(program, "uResolution");
    const uProg = gl.getUniformLocation(program, "uProgress");
    const uTime = gl.getUniformLocation(program, "uTime");
    const uDpr = gl.getUniformLocation(program, "uDpr");
    const uSpread = gl.getUniformLocation(program, "uSpread");

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    let animId = 0;
    let progress = 0;
    let lastTime = performance.now();
    const tStart = lastTime;

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const target = targetProgressRef.current;
      // Smooth continuous rate-limited interpolation (open ~1.35s, close ~0.75s)
      if (target > progress) {
        progress = Math.min(1, progress + dt / 1.35);
      } else if (target < progress) {
        progress = Math.max(0, progress - dt / 0.72);
      }

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.uniform2f(uRes, window.innerWidth, window.innerHeight);
      gl.uniform1f(uProg, progress);
      gl.uniform1f(uTime, (now - tStart) / 1000);
      gl.uniform1f(uDpr, dpr);
      gl.uniform2f(uSpread, window.innerWidth * 0.44, window.innerHeight * 0.44);

      gl.drawArrays(gl.POINTS, 0, idx);
      animId = requestAnimationFrame(renderFrame);
    };

    window.addEventListener("resize", resize);
    animId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [rendered]);

  if (!rendered) return null;

  return (
    <div
      onClick={onClose}
      style={{ transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)" }}
      className={`fixed inset-0 z-50 flex items-center justify-center px-4 sm:px-6 transition-all duration-700 ${
        backdropVisible && !closing
          ? "bg-[#222124]/82 backdrop-blur-xl opacity-100"
          : "bg-[#222124]/0 backdrop-blur-none opacity-0"
      }`}
    >
      {/* 3,600-Particle GPU WebGL Curl-Noise Morph Canvas */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none"
      />

      {/* Minimal Top Escape Hint */}
      <div
        className={`fixed top-7 left-1/2 -translate-x-1/2 z-20 transition-all duration-500 ${
          tabsVisible && !closing ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-2"
        }`}
      >
        <span className="text-[10px] font-mono tracking-[0.25em] uppercase text-[#9898a2]">
          PILIH MODUL COMMAND CENTER • ESC UNTUK TUTUP
        </span>
      </div>

      {/* 3 Orbital Floating Glass Bubble Tabs (Spring Bloom + Zero-Gravity Float) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="group/deck relative z-10 w-full max-w-4xl flex flex-col md:flex-row items-center justify-center gap-5 md:gap-7"
      >
        {/* Bubble 1: Portal Berita */}
        <div
          className={`w-full max-w-[300px] md:w-auto transition-opacity duration-500 ${
            tabsVisible && !closing ? "animate-[bubbleFloatA_5.8s_ease-in-out_infinite]" : ""
          }`}
        >
          <button
            ref={(el) => {
              tabRefs.current[0] = el;
            }}
            type="button"
            onClick={onSelectPortalMedia}
            style={{ transitionTimingFunction: "cubic-bezier(0.22, 1.32, 0.36, 1)" }}
            className={`group w-full md:min-w-[248px] rounded-full px-7 py-5 bg-[#29282d]/[0.94] backdrop-blur-xl border border-white/18 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_26px_65px_-16px_rgba(0,0,0,0.8)] hover:border-white/65 hover:bg-[#323137] hover:scale-[1.06] group-hover/deck:[&:not(:hover)]:opacity-55 transition-all duration-700 text-left cursor-pointer flex items-center justify-between gap-5 ${
              tabsVisible && !closing
                ? "opacity-100 scale-100 translate-y-0 blur-0"
                : "opacity-0 scale-[0.68] translate-y-6 blur-[12px] pointer-events-none"
            }`}
          >
            <div className="flex items-center gap-4 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-[#f0f2f0] shadow-[0_0_12px_rgba(255,255,255,0.75)] shrink-0 group-hover:scale-125 transition-transform" />
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-medium tracking-tight text-[#f4f4f6] whitespace-nowrap">
                  Portal Berita
                </h3>
                <p className="text-[11px] font-mono text-[#9c9ca6] mt-0.5 truncate">
                  Radar Nasional &amp; Tangsel
                </p>
              </div>
            </div>
            <span className="w-8 h-8 rounded-full border border-white/15 bg-white/5 flex items-center justify-center shrink-0 group-hover:bg-[#f0f2f0] group-hover:text-[#222124] transition-colors">
              <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </span>
          </button>
        </div>

        {/* Bubble 2: Social Media (Center staggered orbital offset) */}
        <div
          className={`w-full max-w-[300px] md:w-auto md:translate-y-7 transition-opacity duration-500 ${
            tabsVisible && !closing ? "animate-[bubbleFloatB_6.4s_ease-in-out_infinite]" : ""
          }`}
        >
          <Link
            ref={(el) => {
              tabRefs.current[1] = el;
            }}
            href="/socmed"
            onClick={onClose}
            style={{ transitionTimingFunction: "cubic-bezier(0.22, 1.32, 0.36, 1)" }}
            className={`group w-full md:min-w-[248px] rounded-full px-7 py-5 bg-[#29282d]/[0.94] backdrop-blur-xl border border-white/18 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_26px_65px_-16px_rgba(0,0,0,0.8)] hover:border-white/65 hover:bg-[#323137] hover:scale-[1.06] group-hover/deck:[&:not(:hover)]:opacity-55 transition-all duration-700 delay-75 text-left flex items-center justify-between gap-5 ${
              tabsVisible && !closing
                ? "opacity-100 scale-100 translate-y-0 blur-0"
                : "opacity-0 scale-[0.68] translate-y-6 blur-[12px] pointer-events-none"
            }`}
          >
            <div className="flex items-center gap-4 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-white/80 shadow-[0_0_12px_rgba(255,255,255,0.6)] shrink-0 group-hover:scale-125 transition-transform" />
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-medium tracking-tight text-[#f4f4f6] whitespace-nowrap">
                  Social Media
                </h3>
                <p className="text-[11px] font-mono text-[#9c9ca6] mt-0.5 truncate">
                  @kantahtangsel • IG &amp; YT
                </p>
              </div>
            </div>
            <span className="w-8 h-8 rounded-full border border-white/15 bg-white/5 flex items-center justify-center shrink-0 group-hover:bg-[#f0f2f0] group-hover:text-[#222124] transition-colors">
              <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </span>
          </Link>
        </div>

        {/* Bubble 3: Google Review */}
        <div
          className={`w-full max-w-[300px] md:w-auto md:-translate-y-3 transition-opacity duration-500 ${
            tabsVisible && !closing ? "animate-[bubbleFloatC_5.4s_ease-in-out_infinite]" : ""
          }`}
        >
          <Link
            ref={(el) => {
              tabRefs.current[2] = el;
            }}
            href="/google-review"
            onClick={onClose}
            style={{ transitionTimingFunction: "cubic-bezier(0.22, 1.32, 0.36, 1)" }}
            className={`group w-full md:min-w-[248px] rounded-full px-7 py-5 bg-[#29282d]/[0.94] backdrop-blur-xl border border-white/18 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_26px_65px_-16px_rgba(0,0,0,0.8)] hover:border-white/65 hover:bg-[#323137] hover:scale-[1.06] group-hover/deck:[&:not(:hover)]:opacity-55 transition-all duration-700 delay-150 text-left flex items-center justify-between gap-5 ${
              tabsVisible && !closing
                ? "opacity-100 scale-100 translate-y-0 blur-0"
                : "opacity-0 scale-[0.68] translate-y-6 blur-[12px] pointer-events-none"
            }`}
          >
            <div className="flex items-center gap-4 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-white/70 shadow-[0_0_12px_rgba(255,255,255,0.55)] shrink-0 group-hover:scale-125 transition-transform" />
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-medium tracking-tight text-[#f4f4f6] whitespace-nowrap">
                  Google Review
                </h3>
                <p className="text-[11px] font-mono text-[#9c9ca6] mt-0.5 truncate">
                  Audit ★ 1.0 • Draf Resmi
                </p>
              </div>
            </div>
            <span className="w-8 h-8 rounded-full border border-white/15 bg-white/5 flex items-center justify-center shrink-0 group-hover:bg-[#f0f2f0] group-hover:text-[#222124] transition-colors">
              <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </span>
          </Link>
        </div>
      </div>
    </div>
  );
}
