"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { ArrowRight, ShieldCheck, Sparkles, Volume2 } from "lucide-react";

interface WelcomeHologramOverlayProps {
  nickname: string;
  roleLabel: string;
  onComplete: () => void;
}

const PARTICLE_COUNT = 22000;
const WELCOME_DURATION_MS = 3500;
const ASSEMBLE_MS = 1050;
const WARP_START_MS = 2900;

// ---------- Synthesized Executive Welcome Chime & Deep Male Voice ----------
let sharedAudioCtx: AudioContext | null = null;
let activeUtterance: SpeechSynthesisUtterance | null = null;

export function prepareWelcomeAudioContext(): void {
  if (typeof window === "undefined") return;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (Ctx) {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new Ctx();
    }
    if (sharedAudioCtx.state === "suspended") {
      sharedAudioCtx.resume().catch(() => {});
    }
  }

  // Prime speech synthesis voice list synchronously during user gesture
  if ("speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.getVoices();
    } catch {
      // Ignore speech synthesis restrictions
    }
  }
}

function selectPreferredMaleVoice(
  voices: SpeechSynthesisVoice[]
): { voice: SpeechSynthesisVoice | null; isIndonesian: boolean } {
  if (!voices.length) return { voice: null, isIndonesian: false };

  // 1. Prefer Indonesian male voice if installed (e.g. Microsoft Ardi Online)
  const idMalePatterns = [/microsoft ardi/i, /ardi/i, /andika/i, /id[-_]?id.*male/i];
  for (const pattern of idMalePatterns) {
    const match = voices.find((v) => pattern.test(v.name) || (/^id[-_]/i.test(v.lang) && /male|ardi|andika/i.test(v.name)));
    if (match) return { voice: match, isIndonesian: true };
  }

  // 2. Otherwise pick a natural deep/baritone male English voice
  const enMalePatterns = [
    /microsoft guy/i,
    /microsoft christopher/i,
    /microsoft davis/i,
    /microsoft ryan/i,
    /microsoft george/i,
    /microsoft mark/i,
    /microsoft david/i,
    /google uk english male/i,
    /daniel/i,
    /arthur/i,
    /oliver/i,
    /alex/i,
  ];
  for (const pattern of enMalePatterns) {
    const match = voices.find((v) => pattern.test(v.name));
    if (match) return { voice: match, isIndonesian: false };
  }

  // 3. Fallback: any voice explicitly marked Male, or English default
  const genericMale = voices.find((v) => /\bmale\b/i.test(v.name));
  if (genericMale) {
    return { voice: genericMale, isIndonesian: /^id[-_]/i.test(genericMale.lang) };
  }

  const enFallback = voices.find((v) => /^en[-_]/i.test(v.lang)) || voices[0] || null;
  return { voice: enFallback, isIndonesian: Boolean(enFallback && /^id[-_]/i.test(enFallback.lang)) };
}

function speakExecutiveMaleWelcome(
  nickname: string,
  onSpeakingChange: (speaking: boolean) => void
): () => void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return () => {};
  }

  let spoken = false;
  let cancelled = false;
  const synth = window.speechSynthesis;

  const triggerUtterance = (voice: SpeechSynthesisVoice | null, isIndonesian: boolean) => {
    const phrase = isIndonesian ? `Selamat datang, ${nickname}.` : `Welcome, ${nickname}.`;
    const utterance = new SpeechSynthesisUtterance(phrase);
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang || (isIndonesian ? "id-ID" : "en-US");
    } else {
      utterance.lang = "en-US";
    }
    // Deep, calm, masculine executive cadence
    utterance.rate = 0.92;
    utterance.pitch = 0.84;
    utterance.volume = 1.0;

    utterance.onstart = () => {
      if (!cancelled) onSpeakingChange(true);
    };
    utterance.onend = () => {
      if (!cancelled) onSpeakingChange(false);
      if (activeUtterance === utterance) activeUtterance = null;
    };
    utterance.onerror = () => {
      if (!cancelled) onSpeakingChange(false);
      if (activeUtterance === utterance) activeUtterance = null;
    };

    activeUtterance = utterance;
    synth.speak(utterance);
  };

  const attemptSpeak = () => {
    if (spoken || cancelled) return;
    const voices = synth.getVoices();
    if (!voices.length) return;
    spoken = true;
    try {
      synth.cancel();
      const { voice, isIndonesian } = selectPreferredMaleVoice(voices);
      triggerUtterance(voice, isIndonesian);
    } catch {
      onSpeakingChange(false);
    }
  };

  const delayTimer = window.setTimeout(() => {
    attemptSpeak();
    if (!spoken && !cancelled) {
      try {
        synth.onvoiceschanged = () => {
          attemptSpeak();
        };
      } catch {
        // Ignore if read-only
      }
      window.setTimeout(() => {
        if (!spoken && !cancelled) {
          spoken = true;
          try {
            triggerUtterance(null, false);
          } catch {
            onSpeakingChange(false);
          }
        }
      }, 360);
    }
  }, 240);

  return () => {
    cancelled = true;
    window.clearTimeout(delayTimer);
    try {
      synth.onvoiceschanged = null;
      synth.cancel();
    } catch {
      // Ignore cleanup errors
    }
    activeUtterance = null;
    onSpeakingChange(false);
  };
}

function playExecutiveWelcomeAudio(): void {
  if (typeof window === "undefined") return;
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;

    const ctx = sharedAudioCtx || new Ctx();
    sharedAudioCtx = ctx;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;

    // Subtle warm sub-bass anchor
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(62, now);
    sub.frequency.exponentialRampToValueAtTime(110, now + 0.9);
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.09, now + 0.16);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);
    sub.connect(subGain).connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 1.55);

    // Clean warm harmonic chord (D5 -> F#5 -> A5 -> D6)
    const chimeNotes = [
      { freq: 587.33, t: 0.12, dur: 0.55 },
      { freq: 739.99, t: 0.24, dur: 0.6 },
      { freq: 880.0, t: 0.36, dur: 0.7 },
      { freq: 1174.66, t: 0.5, dur: 1.1 },
    ];
    chimeNotes.forEach(({ freq, t, dur }) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + t);
      g.gain.setValueAtTime(0.0001, now + t);
      g.gain.linearRampToValueAtTime(0.04, now + t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + t + dur);
      osc.connect(g).connect(ctx.destination);
      osc.start(now + t);
      osc.stop(now + t + dur + 0.04);
    });
  } catch {
    // Ignore browser audio-policy restrictions gracefully
  }
}

// ---------- Vertex & Fragment Shaders ----------
const VERTEX_SHADER = `
  attribute vec4 aMeta; // x = size factor, y = phase seed, z = lum boost, w = partTag (0 portrait, 2 orbital rings, 3 cosmic field)

  uniform float uAssemble;
  uniform float uWarpOut;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform vec2 uMouseNdc;

  varying float vAlpha;
  varying float vGlow;
  varying float vPhase;

  mat2 rot2(float a) {
    float c = cos(a);
    float s = sin(a);
    return mat2(c, -s, s, c);
  }

  vec3 trigCurl(vec3 p, float t, float seed) {
    return vec3(
      sin(p.y * 2.1 + t + seed * 6.2831) * cos(p.z * 1.7 - t * 0.6),
      cos(p.z * 1.9 - t * 0.8 + seed * 4.7123) * sin(p.x * 1.8 + t * 0.5),
      sin(p.x * 2.2 + t * 0.7 + seed * 3.1415) * cos(p.y * 1.5 + t)
    );
  }

  void main() {
    vec3 pos = position;
    float part = aMeta.w;

    // 1. Gentle, dignified waving gesture for Pak Seto's raised hand
    if (part > 0.5 && part < 1.5) {
      vec3 wristPivot = vec3(-0.84, -0.04, 0.06);
      vec3 local = pos - wristPivot;
      float flexWeight = smoothstep(-0.08, 0.22, local.y);
      float wave = sin(uTime * 3.2) * 0.11 * flexWeight * smoothstep(0.45, 1.0, uAssemble);
      local.xy = rot2(wave) * local.xy;
      local.xz = rot2(sin(uTime * 2.0) * 0.04 * flexWeight) * local.xz;
      pos = wristPivot + local;
    }

    // 2. Subtle holographic orbital base ring
    if (part > 1.5 && part < 2.5) {
      vec2 ringCenter = vec2(0.0, 0.0);
      vec2 rel = pos.xz - ringCenter;
      rel = rot2(-uTime * 0.24) * rel;
      pos.xz = ringCenter + rel;
    }

    // 2. Gentle executive mouse parallax (no goofy spinning)
    if (part < 2.5) {
      float bodyYaw = uMouseNdc.x * 0.14;
      float bodyPitch = -uMouseNdc.y * 0.07;
      pos.xz = rot2(bodyYaw) * pos.xz;
      pos.yz = rot2(bodyPitch) * pos.yz;
    } else {
      pos.xz = rot2(uTime * 0.06) * pos.xz;
    }

    // Organic stardust breathing & smooth floating motion
    vec3 swirl = trigCurl(pos, uTime * 0.85, aMeta.y);
    pos += swirl * (part > 2.5 ? 0.065 : 0.011);

    // 3. Smooth spiral assembly (uAssemble 0 -> 1)
    float easeIn = smoothstep(0.0, 1.0, uAssemble);
    float invIn = 1.0 - easeIn;
    vec3 vortexOrigin = pos;
    float spinAngle = invIn * (2.2 + aMeta.y * 2.0);
    vortexOrigin.xz = rot2(spinAngle) * vortexOrigin.xz;
    vortexOrigin *= 1.0 + invIn * (2.2 + aMeta.y * 1.8);
    vortexOrigin.y += (aMeta.y - 0.5) * invIn * 1.8;
    pos = mix(vortexOrigin, pos, easeIn);

    // 4. Warp-out into Command Center (uWarpOut 0 -> 1)
    if (uWarpOut > 0.001) {
      vec3 outward = normalize(vec3(pos.x, pos.y - 0.15, pos.z + 0.4) + swirl * 0.25);
      pos += outward * uWarpOut * (3.6 + aMeta.y * 2.2);
      pos.z += uWarpOut * (4.4 + aMeta.y * 1.8);
    }

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float distScale = 6.2 / max(1.3, -mvPos.z);
    float scanBand = 0.5 + 0.5 * sin(pos.y * 8.5 - uTime * 2.6);
    float holoPulse = (part < 1.5 ? scanBand * 0.18 : 0.08);

    float basePx = (0.76 + aMeta.x * 0.90 + aMeta.z * 0.44) * distScale;
    basePx *= 1.0 + invIn * 0.45 + uWarpOut * 0.65;
    gl_PointSize = clamp(basePx * uPixelRatio, 1.15, 3.6);

    vGlow = clamp(aMeta.z * 0.64 + holoPulse, 0.0, 1.0);
    vPhase = aMeta.y;

    float fadeIn = smoothstep(0.02, 0.44, uAssemble);
    float fadeOut = 1.0 - smoothstep(0.15, 1.0, uWarpOut);
    vAlpha = clamp((0.16 + aMeta.z * 0.68 + holoPulse * 0.16) * fadeIn * fadeOut, 0.02, 0.88);
  }
`;

const FRAGMENT_SHADER = `
  precision mediump float;
  uniform float uIsLight;
  varying float vAlpha;
  varying float vGlow;
  varying float vPhase;

  void main() {
    float dist = length(gl_PointCoord - vec2(0.5));
    if (dist > 0.5) discard;

    float core = smoothstep(0.5, 0.06, dist);
    float alpha = pow(core, 1.95) * vAlpha;

    // Warm silver-to-pearl white in dark mode, crisp slate-to-ink in light mode
    vec3 silver = vec3(0.76, 0.77, 0.80);
    vec3 pearl = vec3(0.99, 0.98, 0.95);
    vec3 darkCol = mix(silver, pearl, clamp(vGlow + vPhase * 0.16, 0.0, 1.0));

    vec3 slate = vec3(0.32, 0.36, 0.44);
    vec3 ink = vec3(0.08, 0.10, 0.14);
    vec3 lightCol = mix(slate, ink, clamp(vGlow + vPhase * 0.16, 0.0, 1.0));

    vec3 col = mix(darkCol, lightCol, uIsLight);
    float outAlpha = mix(alpha, min(0.95, alpha * 1.45), uIsLight);

    gl_FragColor = vec4(col, outAlpha);
  }
`;

// ---------- Ambient + Portrait Particle Cloud Builders ----------
function buildAmbientSeedCloud(): { positions: Float32Array; meta: Float32Array } {
  const positions = new Float32Array(PARTICLE_COUNT * 3);
  const meta = new Float32Array(PARTICLE_COUNT * 4);

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const i3 = i * 3;
    const i4 = i * 4;
    if (i < 1800) {
      // Floor projection rings
      const radius = i < 950 ? 0.92 + (Math.random() - 0.5) * 0.05 : 1.28 + (Math.random() - 0.5) * 0.05;
      const angle = Math.random() * Math.PI * 2;
      positions[i3] = Math.cos(angle) * radius;
      positions[i3 + 1] = -1.06 + (Math.random() - 0.5) * 0.015;
      positions[i3 + 2] = Math.sin(angle) * radius;
      meta[i4] = 0.55;
      meta[i4 + 1] = Math.random();
      meta[i4 + 2] = i < 950 ? 0.65 : 0.45;
      meta[i4 + 3] = 2.0;
    } else {
      // Cosmic stardust field
      const radius = 1.6 + Math.random() * 4.4;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i3 + 1] = radius * Math.cos(phi) * 0.72;
      positions[i3 + 2] = radius * Math.sin(phi) * Math.sin(theta) - 0.8;
      meta[i4] = 0.4 + Math.random() * 0.65;
      meta[i4 + 1] = Math.random();
      meta[i4 + 2] = 0.25 + Math.random() * 0.45;
      meta[i4 + 3] = 3.0;
    }
  }

  return { positions, meta };
}

function samplePortraitIntoCloud(
  img: HTMLImageElement,
  positions: Float32Array,
  meta: Float32Array
): void {
  const sampleW = 220;
  const sampleH = 293;
  const canvas = document.createElement("canvas");
  canvas.width = sampleW;
  canvas.height = sampleH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.drawImage(img, 0, 0, sampleW, sampleH);
  const { data } = ctx.getImageData(0, 0, sampleW, sampleH);

  // Collect weighted candidate pixels (sharp Sobel contours + tonal highlights)
  const candidates: Array<{ x: number; y: number; lum: number; weight: number; partTag: number }> = [];

  for (let py = 2; py < sampleH - 2; py++) {
    for (let px = 2; px < sampleW - 2; px++) {
      const idx = (py * sampleW + px) * 4;
      const lum = (0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]) / 255;

      const idxR = (py * sampleW + (px + 1)) * 4;
      const idxL = (py * sampleW + (px - 1)) * 4;
      const idxD = ((py + 1) * sampleW + px) * 4;
      const idxU = ((py - 1) * sampleW + px) * 4;

      const lumR = (0.299 * data[idxR] + 0.587 * data[idxR + 1] + 0.114 * data[idxR + 2]) / 255;
      const lumL = (0.299 * data[idxL] + 0.587 * data[idxL + 1] + 0.114 * data[idxL + 2]) / 255;
      const lumD = (0.299 * data[idxD] + 0.587 * data[idxD + 1] + 0.114 * data[idxD + 2]) / 255;
      const lumU = (0.299 * data[idxU] + 0.587 * data[idxU + 1] + 0.114 * data[idxU + 2]) / 255;

      const edge = Math.min(1, Math.hypot(lumR - lumL, lumD - lumU) * 3.0);
      // Prioritize sharp edges (face features, hair, lapels) while preserving facial/shirt highlights
      const signal = Math.max(lum * 0.92, edge * 1.15);
      if (signal < 0.065) continue;

      // Normalize into 3D stage coordinates — larger, airy, full-presence framing
      const u = px / sampleW;
      const v = py / sampleH;
      const nx = (u - 0.5) * 2.55;
      const ny = (0.5 - v) * 3.35 + 0.12;
      const isWavingHand = u >= 0.06 && u <= 0.315 && v >= 0.27 && v <= 0.55;
      candidates.push({
        x: nx,
        y: ny,
        lum: Math.min(1, lum * 0.72 + edge * 0.62),
        weight: signal,
        partTag: isWavingHand ? 1.0 : 0.0,
      });
    }
  }

  if (!candidates.length) return;

  const portraitBudget = 15500;
  for (let i = 0; i < portraitBudget; i++) {
    // Pick weighted random candidate (2-sample max for natural breathing density)
    const a = candidates[Math.floor(Math.random() * candidates.length)];
    const b = candidates[Math.floor(Math.random() * candidates.length)];
    const chosen = a.weight >= b.weight ? a : b;

    const i3 = i * 3;
    const i4 = i * 4;
    positions[i3] = chosen.x + (Math.random() - 0.5) * 0.015;
    positions[i3 + 1] = chosen.y + (Math.random() - 0.5) * 0.015;
    positions[i3 + 2] = (chosen.lum - 0.35) * 0.28 + (Math.random() - 0.5) * 0.032;

    meta[i4] = 0.44 + chosen.lum * 0.62;
    meta[i4 + 1] = Math.random();
    meta[i4 + 2] = 0.36 + chosen.lum * 0.64;
    meta[i4 + 3] = chosen.partTag;
  }
}

export default function WelcomeHologramOverlay({
  nickname,
  roleLabel,
  onComplete,
}: WelcomeHologramOverlayProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const onCompleteRef = useRef(onComplete);
  const completedRef = useRef(false);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const skipRequestedRef = useRef(false);
  const skipStartMsRef = useRef<number | null>(null);

  const [progressPct, setProgressPct] = useState(0);
  const [phaseVisible, setPhaseVisible] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const triggerSkip = () => {
    if (skipRequestedRef.current || completedRef.current) return;
    skipRequestedRef.current = true;
    skipStartMsRef.current = performance.now();
  };

  useEffect(() => {
    playExecutiveWelcomeAudio();
    const cancelSpeech = speakExecutiveMaleWelcome(nickname, setIsSpeaking);
    return () => {
      cancelSpeech();
    };
  }, [nickname]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      40,
      window.innerWidth / window.innerHeight,
      0.1,
      40
    );

    const updateCameraDistance = () => {
      const aspect = window.innerWidth / window.innerHeight;
      camera.aspect = aspect;
      camera.position.set(
        0,
        0.05,
        aspect < 0.82 ? Math.min(7.0, 4.9 / Math.max(aspect, 0.42)) : 5.0
      );
      camera.updateProjectionMatrix();
    };
    updateCameraDistance();

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: true,
      powerPreference: "high-performance",
    });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const { positions, meta } = buildAmbientSeedCloud();
    const geometry = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(positions, 3);
    const metaAttr = new THREE.BufferAttribute(meta, 4);
    geometry.setAttribute("position", posAttr);
    geometry.setAttribute("aMeta", metaAttr);

    // Load Pak Seto's portrait and project its luminance + silhouette into particles
    let cancelled = false;
    const portraitImg = new window.Image();
    portraitImg.crossOrigin = "anonymous";
    portraitImg.onload = () => {
      if (cancelled) return;
      samplePortraitIntoCloud(portraitImg, positions, meta);
      posAttr.needsUpdate = true;
      metaAttr.needsUpdate = true;
    };
    portraitImg.src = "/kakan-seto-portrait.jpg";

    const initialLight = document.documentElement.classList.contains("light");
    const uniforms = {
      uAssemble: { value: 0.0 },
      uWarpOut: { value: 0.0 },
      uTime: { value: 0.0 },
      uPixelRatio: { value: dpr },
      uMouseNdc: { value: new THREE.Vector2(0, 0) },
      uIsLight: { value: initialLight ? 1.0 : 0.0 },
    };

    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: initialLight ? THREE.NormalBlending : THREE.AdditiveBlending,
    });

    const applyTheme = () => {
      const isLight = document.documentElement.classList.contains("light");
      uniforms.uIsLight.value = isLight ? 1.0 : 0.0;
      const nextBlending = isLight ? THREE.NormalBlending : THREE.AdditiveBlending;
      if (material.blending !== nextBlending) {
        material.blending = nextBlending;
        material.needsUpdate = true;
      }
    };
    const themeObserver = new MutationObserver(applyTheme);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    const points = new THREE.Points(geometry, material);
    scene.add(points);

    const mouseTarget = { x: 0, y: 0 };
    const onPointerMove = (e: PointerEvent) => {
      mouseTarget.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouseTarget.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const onResize = () => {
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      uniforms.uPixelRatio.value = nextDpr;
      renderer.setPixelRatio(nextDpr);
      renderer.setSize(window.innerWidth, window.innerHeight);
      updateCameraDistance();
    };
    window.addEventListener("resize", onResize);

    const t0 = performance.now();
    let lastPct = -1;
    let hudShown = false;
    let rafId = 0;

    const animate = (now: number) => {
      const elapsed = now - t0;
      uniforms.uTime.value = elapsed * 0.001;

      const assembleRaw = Math.min(1, elapsed / ASSEMBLE_MS);
      uniforms.uAssemble.value = 1 - Math.pow(1 - assembleRaw, 3);

      let warp = 0;
      if (skipRequestedRef.current && skipStartMsRef.current !== null) {
        const skipElapsed = now - skipStartMsRef.current;
        warp = Math.min(1, skipElapsed / 460);
      } else if (elapsed >= WARP_START_MS) {
        warp = Math.min(1, (elapsed - WARP_START_MS) / (WELCOME_DURATION_MS - WARP_START_MS));
      }
      uniforms.uWarpOut.value = warp * warp * (3 - 2 * warp);

      uniforms.uMouseNdc.value.x += (mouseTarget.x - uniforms.uMouseNdc.value.x) * 0.08;
      uniforms.uMouseNdc.value.y += (mouseTarget.y - uniforms.uMouseNdc.value.y) * 0.08;

      if (!hudShown && elapsed > 180) {
        hudShown = true;
        setPhaseVisible(true);
      }

      const pct = Math.min(100, Math.round((elapsed / WARP_START_MS) * 100));
      if (pct !== lastPct) {
        lastPct = pct;
        setProgressPct(pct);
      }

      renderer.render(scene, camera);

      const timelineDone = elapsed >= WELCOME_DURATION_MS;
      const skipDone =
        skipRequestedRef.current &&
        skipStartMsRef.current !== null &&
        now - skipStartMsRef.current >= 460;

      if ((timelineDone || skipDone) && !completedRef.current) {
        completedRef.current = true;
        onCompleteRef.current();
        return;
      }

      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelled = true;
      themeObserver.disconnect();
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", onResize);
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    };
  }, []);

  const statusLine =
    progressPct < 45
      ? "MEMVERIFIKASI OTORISASI & IDENTITAS PENGGUNA..."
      : progressPct < 85
      ? "MENYIAPKAN WORKSPACE COMMAND CENTER TANGSEL..."
      : "SISTEM SIAP • MEMASUKI COMMAND CENTER...";

  return (
    <div
      role="status"
      aria-live="polite"
      className="welcome-stage fixed inset-0 z-[100] bg-[#161518] text-[#f0f2f0] overflow-hidden select-none"
    >
      {/* Full-Viewport Three.js Pure-Particle Portrait Hologram Canvas */}
      <div ref={mountRef} className="fixed inset-0 z-10 pointer-events-none" />

      {/* Top Architectural Telemetry Strip */}
      <div
        className={`relative z-20 px-5 sm:px-10 md:px-14 pt-5 sm:pt-7 flex items-center justify-between transition-all duration-700 ${
          phaseVisible ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-2"
        }`}
      >
        <div className="flex items-center gap-2.5 text-[10px] font-mono tracking-[0.2em] uppercase text-[#a4a8a5]">
          <span className="welcome-dot w-2 h-2 rounded-full bg-[#f0f2f0] animate-pulse shadow-[0_0_10px_rgba(255,255,255,0.8)]" />
          <span>KANTAH TANGSEL • COMMAND CENTER</span>
        </div>

        <div className="inline-flex items-center gap-2 text-[10px] font-mono tracking-[0.18em] uppercase px-3 py-1 rounded-full border border-emerald-400/35 bg-emerald-500/10 text-emerald-200 backdrop-blur-md">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>{roleLabel} • OTORISASI DITERIMA</span>
        </div>
      </div>

      {/* Lower Executive Greeting HUD */}
      <div
        className={`welcome-fade fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[#161518] via-[#161518]/92 to-transparent px-6 sm:px-12 pb-8 sm:pb-11 pt-16 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          phaseVisible
            ? "opacity-100 translate-y-0 blur-0"
            : "opacity-0 translate-y-5 blur-[8px]"
        }`}
      >
        <div className="max-w-2xl mx-auto text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full border border-white/15 bg-white/[0.05] backdrop-blur-md text-[10px] font-mono tracking-[0.22em] uppercase text-[#c8cac8]">
            {isSpeaking ? (
              <Volume2 className="w-3 h-3 text-emerald-300 animate-pulse" />
            ) : (
              <Sparkles className="w-3 h-3 text-[#f0f2f0]" />
            )}
            <span>SYSTEM GREETING • {roleLabel}</span>
            {isSpeaking && (
              <span className="inline-flex items-center gap-0.5 ml-1" aria-hidden="true">
                <span className="w-0.5 h-2.5 bg-emerald-300 rounded-full animate-pulse" />
                <span className="w-0.5 h-3.5 bg-emerald-300 rounded-full animate-pulse delay-75" />
                <span className="w-0.5 h-2 bg-emerald-300 rounded-full animate-pulse delay-150" />
              </span>
            )}
          </div>

          <h2 className="welcome-title text-3xl sm:text-5xl font-medium tracking-tight text-transparent bg-clip-text bg-gradient-to-b from-white via-[#f0f2f0] to-[#a4a8a5] drop-shadow-[0_6px_28px_rgba(255,255,255,0.16)]">
            Selamat Datang, {nickname}
          </h2>

          <div className="max-w-md mx-auto space-y-2 pt-1">
            <div className="flex items-center justify-between text-[10px] font-mono tracking-[0.16em] uppercase text-[#a4a8a5]">
              <span className="truncate pr-3">{statusLine}</span>
              <span className="text-[#f0f2f0] shrink-0">
                {String(progressPct).padStart(3, "0")}%
              </span>
            </div>
            <div className="w-full h-[2px] rounded-full bg-white/10 overflow-hidden">
              <div
                className="welcome-progress h-full bg-gradient-to-r from-[#8b8f8c] via-[#f0f2f0] to-white transition-all duration-100 shadow-[0_0_12px_rgba(255,255,255,0.75)]"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="pt-1">
            <button
              type="button"
              onClick={triggerSkip}
              className="inline-flex items-center gap-1.5 text-[10px] font-mono tracking-[0.2em] uppercase text-[#8b8f8c] hover:text-[#f0f2f0] transition-colors cursor-pointer"
            >
              <span>Masuk Langsung</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
