"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { ArrowRight, ShieldCheck, Sparkles, Volume2 } from "lucide-react";

interface WelcomeHologramOverlayProps {
  nickname: string;
  roleLabel: string;
  onComplete: () => void;
}

const PARTICLE_COUNT = 24000;
const WELCOME_DURATION_MS = 3500;
const ASSEMBLE_MS = 1050;
const WARP_START_MS = 2900;

// ---------- Synthesized Futuristic Welcome Chime & J.A.R.V.I.S. Voice ----------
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

function selectPreferredAiVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const preferredPatterns = [
    /microsoft ryan/i,
    /microsoft guy/i,
    /microsoft george/i,
    /google uk english male/i,
    /daniel/i,
    /alex/i,
    /microsoft mark/i,
    /microsoft david/i,
    /google us english/i,
  ];
  for (const pattern of preferredPatterns) {
    const match = voices.find((v) => pattern.test(v.name));
    if (match) return match;
  }
  return voices.find((v) => /^en[-_]/i.test(v.lang)) || voices[0] || null;
}

function speakJarvisWelcome(
  nickname: string,
  onSpeakingChange: (speaking: boolean) => void
): () => void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return () => {};
  }

  let spoken = false;
  let cancelled = false;
  const synth = window.speechSynthesis;

  const attemptSpeak = () => {
    if (spoken || cancelled) return;
    const voices = synth.getVoices();
    if (!voices.length) return;

    spoken = true;
    try {
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(`Welcome, ${nickname}.`);
      const voice = selectPreferredAiVoice(voices);
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang || "en-US";
      } else {
        utterance.lang = "en-US";
      }
      utterance.rate = 0.94;
      utterance.pitch = 0.86;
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
    } catch {
      onSpeakingChange(false);
    }
  };

  const delayTimer = window.setTimeout(() => {
    attemptSpeak();
    // Fallback if voices hadn't populated yet on first check
    if (!spoken && !cancelled) {
      try {
        synth.onvoiceschanged = () => {
          attemptSpeak();
        };
      } catch {
        // Ignore if read-only
      }
      // Last-chance direct speak even if browser returns empty voice list initially
      window.setTimeout(() => {
        if (!spoken && !cancelled) {
          spoken = true;
          try {
            const fallbackUtterance = new SpeechSynthesisUtterance(`Welcome, ${nickname}.`);
            fallbackUtterance.lang = "en-US";
            fallbackUtterance.rate = 0.94;
            fallbackUtterance.pitch = 0.86;
            fallbackUtterance.onstart = () => {
              if (!cancelled) onSpeakingChange(true);
            };
            fallbackUtterance.onend = () => {
              if (!cancelled) onSpeakingChange(false);
              if (activeUtterance === fallbackUtterance) activeUtterance = null;
            };
            fallbackUtterance.onerror = () => {
              if (!cancelled) onSpeakingChange(false);
              if (activeUtterance === fallbackUtterance) activeUtterance = null;
            };
            activeUtterance = fallbackUtterance;
            synth.speak(fallbackUtterance);
          } catch {
            // Ignore speech failure in headless/restricted browsers
          }
        }
      }, 240);
    }
  }, 420);

  return () => {
    cancelled = true;
    window.clearTimeout(delayTimer);
    try {
      synth.onvoiceschanged = null;
    } catch {
      // Ignore cleanup errors
    }
  };
}

function playFuturisticWelcomeAudio(): void {
  prepareWelcomeAudioContext();
  const ctx = sharedAudioCtx;
  if (!ctx) return;

  const now = ctx.currentTime;

  // 1. Deep resonant hologram power-up swell
  const sub = ctx.createOscillator();
  const subGain = ctx.createGain();
  sub.type = "sine";
  sub.frequency.setValueAtTime(58, now);
  sub.frequency.exponentialRampToValueAtTime(116, now + 0.9);
  sub.frequency.exponentialRampToValueAtTime(64, now + 2.4);
  subGain.gain.setValueAtTime(0.0001, now);
  subGain.gain.linearRampToValueAtTime(0.11, now + 0.14);
  subGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.45);
  sub.connect(subGain).connect(ctx.destination);
  sub.start(now);
  sub.stop(now + 2.5);

  // 2. Silky stardust materialization sweep
  const noiseLen = Math.floor(ctx.sampleRate * 1.4);
  const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
  const ch = noiseBuf.getChannelData(0);
  for (let i = 0; i < noiseLen; i++) ch[i] = Math.random() * 2 - 1;

  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuf;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 3.2;
  filter.frequency.setValueAtTime(320, now);
  filter.frequency.exponentialRampToValueAtTime(2600, now + 1.15);

  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(0.0001, now);
  nGain.gain.linearRampToValueAtTime(0.05, now + 0.35);
  nGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.38);
  noise.connect(filter).connect(nGain).connect(ctx.destination);
  noise.start(now);
  noise.stop(now + 1.4);

  // 3. Executive ascending Dmaj9 hologram greeting arpeggio
  const notes = [587.33, 739.99, 880.0, 1318.51];
  notes.forEach((freq, idx) => {
    const t0 = now + 0.62 + idx * 0.11;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.048, t0 + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.95);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 1.0);
  });
}

// ---------- Vertex & Fragment Shaders ----------
const VERTEX_SHADER = `
  attribute vec4 aMeta; // x = size factor, y = phase seed, z = lum boost, w = partTag (0 body, 1 waving arm, 2 orbital rings, 3 cosmic warp)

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

    // 1. Dynamic waving greeting gesture for the raised right forearm & open fanned hand
    if (part > 0.5 && part < 1.5) {
      vec3 elbowPivot = vec3(0.75, 0.56, 0.14);
      vec3 local = pos - elbowPivot;
      float wave = sin(uTime * 3.5) * 0.16 * smoothstep(0.45, 1.0, uAssemble);
      local.xy = rot2(wave) * local.xy;
      local.xz = rot2(sin(uTime * 2.1) * 0.06) * local.xz;
      pos = elbowPivot + local;
    }

    // 2. Counter-rotating holographic telemetry & floor projection rings
    if (part > 1.5 && part < 2.5) {
      if (pos.y > -0.45) {
        pos.xz = rot2(uTime * 0.42) * pos.xz;
        pos.yz = rot2(0.28 + sin(uTime * 0.3) * 0.05) * pos.yz;
      } else {
        vec2 ringCenter = vec2(0.0, 0.04);
        vec2 rel = pos.xz - ringCenter;
        rel = rot2(-uTime * 0.28) * rel;
        pos.xz = ringCenter + rel;
      }
    }

    // 3. Gentle whole-hologram poise rotation & mouse parallax
    if (part < 2.5) {
      float bodyYaw = -0.14 + sin(uTime * 0.55) * 0.14 + uMouseNdc.x * 0.24;
      float bodyPitch = -uMouseNdc.y * 0.09;
      pos.xz = rot2(bodyYaw) * pos.xz;
      pos.yz = rot2(bodyPitch) * pos.yz;
    } else {
      // Cosmic warp field drift
      pos.xz = rot2(uTime * 0.09) * pos.xz;
    }

    // Organic stardust micro-breathing
    vec3 swirl = trigCurl(pos, uTime * 0.85, aMeta.y);
    pos += swirl * (part > 2.5 ? 0.065 : 0.012);

    // 4. Spiral vortex assembly (uAssemble 0 -> 1)
    float easeIn = smoothstep(0.0, 1.0, uAssemble);
    float invIn = 1.0 - easeIn;
    vec3 vortexOrigin = pos;
    float spinAngle = invIn * (3.2 + aMeta.y * 2.8);
    vortexOrigin.xz = rot2(spinAngle) * vortexOrigin.xz;
    vortexOrigin *= 1.0 + invIn * (2.8 + aMeta.y * 2.2);
    vortexOrigin.y += (aMeta.y - 0.5) * invIn * 2.4;
    pos = mix(vortexOrigin, pos, easeIn);

    // 5. Warp-out into Command Center (uWarpOut 0 -> 1)
    if (uWarpOut > 0.001) {
      vec3 outward = normalize(vec3(pos.x, pos.y - 0.25, pos.z + 0.35) + swirl * 0.3);
      pos += outward * uWarpOut * (3.8 + aMeta.y * 2.4);
      pos.z += uWarpOut * (4.6 + aMeta.y * 2.0);
    }

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float distScale = 6.2 / max(1.3, -mvPos.z);
    float scanBand = 0.5 + 0.5 * sin(pos.y * 9.0 - uTime * 3.4);
    float holoPulse = (part < 1.5 ? scanBand * 0.28 : 0.12);

    float basePx = (0.78 + aMeta.x * 0.92 + aMeta.z * 0.45) * distScale;
    basePx *= 1.0 + invIn * 0.45 + uWarpOut * 0.65;
    gl_PointSize = clamp(basePx * uPixelRatio, 1.05, 3.8);

    vGlow = clamp(aMeta.z * 0.62 + holoPulse + (part > 0.5 && part < 1.5 ? 0.22 : 0.0), 0.0, 1.0);
    vPhase = aMeta.y;

    float fadeIn = smoothstep(0.02, 0.45, uAssemble);
    float fadeOut = 1.0 - smoothstep(0.15, 1.0, uWarpOut);
    vAlpha = clamp((0.18 + aMeta.z * 0.66 + holoPulse * 0.18) * fadeIn * fadeOut, 0.02, 0.88);
  }
`;

const FRAGMENT_SHADER = `
  precision mediump float;
  varying float vAlpha;
  varying float vGlow;
  varying float vPhase;

  void main() {
    float dist = length(gl_PointCoord - vec2(0.5));
    if (dist > 0.5) discard;

    float core = smoothstep(0.5, 0.06, dist);
    float alpha = pow(core, 1.95) * vAlpha;

    // Pure monochrome silver-to-luminous pearl white matching Ingrassia stardust aesthetic
    vec3 silver = vec3(0.75, 0.77, 0.81);
    vec3 pearl = vec3(0.98, 0.99, 1.0);
    vec3 col = mix(silver, pearl, clamp(vGlow + vPhase * 0.18, 0.0, 1.0));

    gl_FragColor = vec4(col, alpha);
  }
`;

// ---------- 3D Anatomical Point-Cloud Sculptor ----------
function generateWelcomingPersonCloud(): {
  positions: Float32Array;
  meta: Float32Array;
} {
  const positions = new Float32Array(PARTICLE_COUNT * 3);
  const meta = new Float32Array(PARTICLE_COUNT * 4);
  let cursor = 0;

  const pushPt = (
    x: number,
    y: number,
    z: number,
    lum: number,
    partTag: number,
    sizeFactor = Math.random()
  ) => {
    if (cursor >= PARTICLE_COUNT) return;
    const idx3 = cursor * 3;
    const idx4 = cursor * 4;
    positions[idx3] = x;
    positions[idx3 + 1] = y;
    positions[idx3 + 2] = z;
    meta[idx4] = sizeFactor;
    meta[idx4 + 1] = Math.random();
    meta[idx4 + 2] = lum;
    meta[idx4 + 3] = partTag;
    cursor++;
  };

  const sampleEllipsoid = (
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
    count: number,
    partTag: number,
    lumMin: number,
    lumMax: number,
    shellBias = 0.35
  ) => {
    for (let i = 0; i < count && cursor < PARTICLE_COUNT; i++) {
      const u = Math.random() * 2 - 1;
      const theta = Math.random() * Math.PI * 2;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      const radial = 0.76 + 0.24 * Math.pow(Math.random(), shellBias);
      const x = cx + rx * radial * s * Math.cos(theta);
      const y = cy + ry * radial * u;
      const z = cz + rz * radial * s * Math.sin(theta);
      const rim = Math.abs(Math.cos(theta)) * 0.2 + (radial - 0.76) * 1.1;
      const lum = Math.min(1, lumMin + (lumMax - lumMin) * Math.random() + rim * 0.22);
      pushPt(x, y, z, lum, partTag);
    }
  };

  const sampleLimbCapsule = (
    p0: [number, number, number],
    p1: [number, number, number],
    r0: number,
    r1: number,
    count: number,
    partTag: number,
    lumMin: number,
    lumMax: number
  ) => {
    const dx = p1[0] - p0[0];
    const dy = p1[1] - p0[1];
    const dz = p1[2] - p0[2];
    const len = Math.hypot(dx, dy, dz) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const uz = dz / len;

    // Build orthonormal basis perpendicular to bone axis
    const ref: [number, number, number] = Math.abs(uy) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let bx = uy * ref[2] - uz * ref[1];
    let by = uz * ref[0] - ux * ref[2];
    let bz = ux * ref[1] - uy * ref[0];
    const bLen = Math.hypot(bx, by, bz) || 1;
    bx /= bLen;
    by /= bLen;
    bz /= bLen;

    const nx = uy * bz - uz * by;
    const ny = uz * bx - ux * bz;
    const nz = ux * by - uy * bx;

    for (let i = 0; i < count && cursor < PARTICLE_COUNT; i++) {
      const t = Math.random();
      const angle = Math.random() * Math.PI * 2;
      const rBase = r0 + (r1 - r0) * t;
      const radial = rBase * (0.72 + 0.28 * Math.pow(Math.random(), 0.35));
      const ca = Math.cos(angle) * radial;
      const sa = Math.sin(angle) * radial;

      const x = p0[0] + dx * t + bx * ca + nx * sa;
      const y = p0[1] + dy * t + by * ca + ny * sa;
      const z = p0[2] + dz * t + bz * ca + nz * sa;

      const lum = lumMin + (lumMax - lumMin) * Math.random();
      pushPt(x, y, z, lum, partTag);
    }
  };

  // Shift whole humanoid bust smoothly upward for HUD balance (+0.14 Y)
  const Y0 = 0.14;

  // 1. Cranium / Head (gentle polite forward incline)
  sampleEllipsoid(0.0, 1.07 + Y0, 0.04, 0.185, 0.235, 0.205, 2900, 0.0, 0.68, 1.0, 0.25);
  // Subtle chin / jaw taper
  sampleEllipsoid(0.0, 0.91 + Y0, 0.075, 0.125, 0.09, 0.13, 550, 0.0, 0.55, 0.92, 0.3);

  // 2. Neck & Executive Blazer Collar
  sampleLimbCapsule([0, 0.78 + Y0, 0], [0, 0.91 + Y0, 0.03], 0.085, 0.074, 520, 0.0, 0.5, 0.85);
  // Left & Right V-lapel crisp holographic ridges
  sampleLimbCapsule([-0.14, 0.77 + Y0, 0.12], [-0.01, 0.44 + Y0, 0.21], 0.025, 0.016, 260, 0.0, 0.82, 1.0);
  sampleLimbCapsule([0.14, 0.77 + Y0, 0.12], [0.01, 0.44 + Y0, 0.21], 0.025, 0.016, 260, 0.0, 0.82, 1.0);

  // 3. Sculpted Torso & Broad Shoulders (tapered architectural silhouette + scanline contour bands)
  const torsoPts = 5900;
  for (let i = 0; i < torsoPts && cursor < PARTICLE_COUNT; i++) {
    const vRaw = Math.random(); // 0 waist (-0.04), 1 top of shoulders (+0.78)
    const v = i % 4 === 0 ? Math.round(vRaw * 16) / 16 : vRaw; // Subtle cyber scanlines on 25% of points
    const y = -0.04 + v * 0.82 + Y0;

    // Anatomical shoulder width curve: widens up smoothly toward v=0.82, rounds cleanly at neckline
    let halfW = 0.28 + Math.sin(Math.min(1, v * 1.15) * Math.PI * 0.65) * 0.24;
    if (v > 0.84) {
      halfW *= Math.max(0.24, 1 - (v - 0.84) * 3.8);
    }
    const halfD = 0.15 + Math.sin(v * Math.PI * 0.78) * 0.075;

    const theta = Math.random() * Math.PI * 2;
    const shell = i % 4 === 0 ? 0.94 + Math.random() * 0.06 : 0.8 + 0.2 * Math.pow(Math.random(), 0.35);

    const x = Math.cos(theta) * halfW * shell;
    const z = Math.sin(theta) * halfD * shell;
    const edgeRim = Math.abs(Math.cos(theta)) * 0.26;
    const lum = Math.min(1, 0.52 + 0.44 * Math.random() + edgeRim + (i % 4 === 0 ? 0.14 : 0));
    pushPt(x, y, z, lum, 0.0);
  }

  // 4. Lower Coat / Holographic Stardust Dissolve (-0.64 .. -0.04)
  const skirtPts = 2100;
  for (let i = 0; i < skirtPts && cursor < PARTICLE_COUNT; i++) {
    const t = Math.random(); // 0 top waist -> 1 bottom fade
    const y = -0.04 - t * 0.6 + Y0;
    const halfW = 0.29 + t * 0.11;
    const halfD = 0.16 + t * 0.05;
    const theta = Math.random() * Math.PI * 2;
    const shell = 0.82 + 0.18 * Math.random();
    const x = Math.cos(theta) * halfW * shell;
    const z = Math.sin(theta) * halfD * shell;
    const lum = Math.max(0.08, (1 - t * 0.82) * (0.45 + Math.random() * 0.45));
    pushPt(x, y, z, lum, 0.0);
  }

  // 5. Left Arm (poised natural calm stance)
  sampleLimbCapsule([-0.46, 0.65 + Y0, 0.0], [-0.59, 0.28 + Y0, 0.06], 0.085, 0.066, 780, 0.0, 0.55, 0.9);
  sampleLimbCapsule([-0.59, 0.28 + Y0, 0.06], [-0.53, -0.08 + Y0, 0.21], 0.064, 0.048, 720, 0.0, 0.55, 0.92);
  sampleEllipsoid(-0.51, -0.17 + Y0, 0.24, 0.048, 0.075, 0.032, 320, 0.0, 0.6, 0.95, 0.3);

  // 6. Right Arm — Raised Welcoming Greeting Hand!
  // Upper arm stays connected smoothly to torso shoulder (partTag = 0.0)
  sampleLimbCapsule([0.46, 0.65 + Y0, 0.0], [0.75, 0.42 + Y0, 0.14], 0.086, 0.068, 860, 0.0, 0.62, 0.96);

  // Forearm + Open Palm + 5 Fanned Fingers wave gracefully around elbow pivot (0.75, 0.56, 0.14) -> partTag = 1.0!
  sampleLimbCapsule([0.75, 0.42 + Y0, 0.14], [0.95, 0.86 + Y0, 0.29], 0.065, 0.046, 980, 1.0, 0.72, 1.0);
  // Open Palm
  sampleEllipsoid(0.98, 0.95 + Y0, 0.31, 0.065, 0.08, 0.028, 520, 1.0, 0.78, 1.0, 0.25);

  // 5 Distinct Fanned Fingers for clear waving silhouette
  const fingers: Array<[[number, number, number], [number, number, number]]> = [
    [[0.92, 0.93 + Y0, 0.31], [0.83, 1.03 + Y0, 0.33]], // Thumb
    [[0.94, 1.01 + Y0, 0.31], [0.90, 1.15 + Y0, 0.33]], // Index
    [[0.98, 1.02 + Y0, 0.31], [0.98, 1.18 + Y0, 0.33]], // Middle
    [[1.02, 1.01 + Y0, 0.31], [1.06, 1.15 + Y0, 0.32]], // Ring
    [[1.04, 0.98 + Y0, 0.30], [1.12, 1.09 + Y0, 0.31]], // Pinky
  ];
  for (const [fStart, fEnd] of fingers) {
    sampleLimbCapsule(fStart, fEnd, 0.015, 0.011, 145, 1.0, 0.84, 1.0);
  }

  // 7. Holographic Orbital Ring & Concentric Pedestal Projection Rings (partTag = 2.0)
  for (let i = 0; i < 1600 && cursor < PARTICLE_COUNT; i++) {
    const a = Math.random() * Math.PI * 2;
    const rad = 1.38 + (Math.random() - 0.5) * 0.045;
    pushPt(
      Math.cos(a) * rad,
      0.32 + Y0 + (Math.random() - 0.5) * 0.03,
      Math.sin(a) * rad,
      0.55 + Math.random() * 0.45,
      2.0
    );
  }

  const floorRadii = [0.62, 1.02, 1.44];
  for (let i = 0; i < 2300 && cursor < PARTICLE_COUNT; i++) {
    const baseR = floorRadii[i % floorRadii.length];
    const a = Math.random() * Math.PI * 2;
    const rad = baseR + (Math.random() - 0.5) * 0.04;
    const rise = Math.random() < 0.25 ? Math.random() * 0.38 : 0;
    pushPt(
      Math.cos(a) * rad,
      -0.78 + rise,
      Math.sin(a) * rad + 0.04,
      rise > 0 ? 0.22 + Math.random() * 0.3 : 0.48 + Math.random() * 0.45,
      2.0
    );
  }

  // 8. Remaining slots filled with deep cosmic stardust halo (partTag = 3.0)
  while (cursor < PARTICLE_COUNT) {
    const r = 1.6 + Math.random() * 3.8;
    const th = Math.random() * Math.PI * 2;
    const y = (Math.random() - 0.5) * 4.2;
    pushPt(
      Math.cos(th) * r,
      y,
      Math.sin(th) * r - 0.8,
      0.2 + Math.random() * 0.45,
      3.0
    );
  }

  return { positions, meta };
}

export default function WelcomeHologramOverlay({
  nickname,
  roleLabel,
  onComplete,
}: WelcomeHologramOverlayProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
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
    playFuturisticWelcomeAudio();
    const cancelSpeech = speakJarvisWelcome(nickname, setIsSpeaking);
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
      camera.position.set(0, 0.04, aspect < 0.82 ? Math.min(7.2, 5.0 / Math.max(aspect, 0.42)) : 5.15);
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

    const { positions, meta } = generateWelcomingPersonCloud();
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aMeta", new THREE.BufferAttribute(meta, 4));

    const uniforms = {
      uAssemble: { value: 0.0 },
      uWarpOut: { value: 0.0 },
      uTime: { value: 0.0 },
      uPixelRatio: { value: dpr },
      uMouseNdc: { value: new THREE.Vector2(0, 0) },
    };

    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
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

      // Compute warp-out cleanly (either timeline climax or early user skip)
      let warp = 0;
      if (skipRequestedRef.current && skipStartMsRef.current !== null) {
        const skipElapsed = now - skipStartMsRef.current;
        warp = Math.min(1, skipElapsed / 460);
      } else if (elapsed >= WARP_START_MS) {
        warp = Math.min(1, (elapsed - WARP_START_MS) / (WELCOME_DURATION_MS - WARP_START_MS));
      }
      uniforms.uWarpOut.value = warp * warp * (3 - 2 * warp);

      // Smooth pointer parallax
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
    progressPct < 42
      ? "MENYUSUN HOLOGRAM IDENTITAS & VERIFIKASI SESI..."
      : progressPct < 84
      ? "MENYINKRONKAN RADAR MEDIA & WORKSPACE HUMAS..."
      : "SISTEM SIAP • MEMASUKI COMMAND CENTER...";

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[100] bg-[#222124] text-[#f0f2f0] overflow-hidden select-none"
    >
      {/* Full-Viewport Three.js Monochrome Welcoming Humanoid Particle Canvas */}
      <div ref={mountRef} className="fixed inset-0 z-10 pointer-events-none" />

      {/* Top Architectural Telemetry Strip */}
      <div
        className={`relative z-20 px-5 sm:px-10 md:px-14 pt-5 sm:pt-7 flex items-center justify-between transition-all duration-700 ${
          phaseVisible ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-2"
        }`}
      >
        <div className="flex items-center gap-2.5 text-[10px] font-mono tracking-[0.2em] uppercase text-[#a4a8a5]">
          <span className="w-2 h-2 rounded-full bg-[#f0f2f0] animate-pulse shadow-[0_0_10px_rgba(255,255,255,0.8)]" />
          <span>KANTAH TANGSEL • COMMAND CENTER</span>
        </div>

        <div className="inline-flex items-center gap-2 text-[10px] font-mono tracking-[0.18em] uppercase px-3 py-1 rounded-full border border-emerald-400/35 bg-emerald-500/10 text-emerald-200 backdrop-blur-md">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>OTORISASI DITERIMA</span>
        </div>
      </div>

      {/* Lower Futuristic Holographic Greeting HUD */}
      <div
        className={`fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[#222124] via-[#222124]/88 to-transparent px-6 sm:px-12 pb-8 sm:pb-11 pt-16 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          phaseVisible
            ? "opacity-100 translate-y-0 blur-0"
            : "opacity-0 translate-y-5 blur-[8px]"
        }`}
      >
        <div className="max-w-2xl mx-auto text-center space-y-3.5">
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

          <h2 className="text-3xl sm:text-5xl font-medium tracking-tight text-transparent bg-clip-text bg-gradient-to-b from-white via-[#f0f2f0] to-[#a4a8a5] drop-shadow-[0_6px_28px_rgba(255,255,255,0.18)]">
            Welcome, {nickname}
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
                className="h-full bg-gradient-to-r from-[#8b8f8c] via-[#f0f2f0] to-white transition-all duration-100 shadow-[0_0_12px_rgba(255,255,255,0.75)]"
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
