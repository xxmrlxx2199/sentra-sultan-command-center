"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";

interface IngrassiaParticleUniverseProps {
  /** Normalized smooth scroll progress 0.0 -> 1.0 */
  scrollProgressRef: React.MutableRefObject<number>;
  /** Preloader progress 0.0 -> 1.0 */
  introProgressRef: React.MutableRefObject<number>;
  /** Scatter outward when interactive module launcher modal is open */
  isLauncherOpen: boolean;
}

const VERTEX_SHADER = `
  attribute vec3 aShape1;
  attribute vec3 aShape2;
  attribute vec3 aShape3;
  attribute vec3 aShape4;
  attribute vec3 aShape5;
  attribute vec4 aSeed; // x = size factor, y = random phase, z = curl offset, w = luminance/edge boost

  uniform float uScroll;
  uniform float uIntro;
  uniform float uExplode;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform vec2 uMouseNdc;
  uniform float uHoverActive;

  varying float vAlpha;
  varying float vGlow;
  varying float vSeedTint;

  mat2 rot2(float a) {
    float c = cos(a);
    float s = sin(a);
    return mat2(c, -s, s, c);
  }

  vec3 trigCurl(vec3 p, float t, float seed) {
    return vec3(
      sin(p.y * 1.9 + t + seed * 6.2831) * cos(p.z * 1.5 - t * 0.7),
      cos(p.z * 1.7 - t * 0.9 + seed * 4.7123) * sin(p.x * 1.6 + t * 0.6),
      sin(p.x * 2.1 + t * 0.8 + seed * 3.1415) * cos(p.y * 1.4 + t)
    );
  }

  void main() {
    float s = clamp(uScroll, 0.0, 1.0);

    // Stage interpolation weights across the 6 distinct WebGL silhouettes
    float w01 = smoothstep(0.14, 0.28, s); // 0: Emblem Relief -> 1: 3D Globe
    float w12 = smoothstep(0.36, 0.50, s); // 1: 3D Globe -> 2: DNA Double Helix
    float w23 = smoothstep(0.57, 0.70, s); // 2: DNA -> 3: Diagonal Wave Stream
    float w34 = smoothstep(0.75, 0.85, s); // 3: Wave -> 4: Spiral Galaxy Vortex
    float w45 = smoothstep(0.89, 0.96, s); // 4: Galaxy -> 5: Rectangular Portal Frame

    // Individual ambient per-shape rotation
    vec3 p0 = position;
    // Gentle 3D sculptural tilt in hero stage
    p0.xz = rot2(sin(uTime * 0.35) * 0.24 + uMouseNdc.x * 0.32) * p0.xz;
    p0.yz = rot2(cos(uTime * 0.25) * 0.09 - uMouseNdc.y * 0.18) * p0.yz;

    vec3 p1 = aShape1;
    p1.xz = rot2(uTime * 0.15 + uMouseNdc.x * 0.35) * p1.xz;
    p1.yz = rot2(0.18 - uMouseNdc.y * 0.2) * p1.yz;

    vec3 p2 = aShape2;
    p2.xz = rot2(sin(uTime * 0.25) * 0.12) * p2.xz;

    vec3 p3 = aShape3;
    p3.y += sin(p3.x * 0.85 - uTime * 1.1) * 0.22;
    p3.z += cos(p3.x * 0.75 + uTime * 0.9) * 0.22;

    vec3 p4 = aShape4;
    p4.xy = rot2(-uTime * 0.18) * p4.xy;
    p4.yz = rot2(0.42 + uMouseNdc.y * 0.15) * p4.yz;

    vec3 p5 = aShape5;
    p5.z += sin(p5.x * 1.2 + uTime * 0.9) * 0.04;

    // Sequential GPU morph blending
    vec3 pos = mix(p0, p1, w01);
    pos = mix(pos, p2, w12);
    pos = mix(pos, p3, w23);
    pos = mix(pos, p4, w34);
    pos = mix(pos, p5, w45);

    // Subtle right shift during Manifesto phase (s ~ 0.08..0.24) like Ingrassia intro
    float manifestoShift = sin(smoothstep(0.06, 0.25, s) * 3.14159265);
    pos.x += manifestoShift * 1.48 * (1.0 - w01);

    // Mid-morph organic cosmic swirl burst between shapes
    float morphBurst =
      sin(w01 * 3.14159265) +
      sin(w12 * 3.14159265) +
      sin(w23 * 3.14159265) +
      sin(w34 * 3.14159265) +
      sin(w45 * 3.14159265);

    vec3 swirl = trigCurl(pos, uTime * 0.72, aSeed.z);
    pos += swirl * morphBurst * 0.58;

    // Subtle living micro-breathing across all resting shapes (keep crisp infinity lines tighter)
    pos += swirl * mix(0.022, 0.008, step(0.7, aSeed.w));

    // Preloader convergence animation (uIntro 0 -> 1)
    float introDisp = (1.0 - smoothstep(0.0, 1.0, uIntro));
    vec3 scatterOrigin = normalize(pos + vec3(0.001, 0.002, 0.003) + swirl) * (3.0 + aSeed.z * 4.0);
    pos = mix(scatterOrigin, pos, smoothstep(0.0, 1.0, uIntro));

    // Explode gently when central Module Launcher opens
    if (uExplode > 0.001) {
      pos += normalize(pos + swirl * 0.5 + vec3(0.001)) * uExplode * (2.6 + aSeed.z * 2.2);
    }

    // Cursor "Hover, Dissolve & Rebuild" interactive physics in world XY space
    vec2 mouseWorld = vec2(uMouseNdc.x * 4.2, -uMouseNdc.y * 2.6);
    vec2 delta = pos.xy - mouseWorld;
    float mDist = length(delta);
    float interactRadius = 1.35;
    float influence = smoothstep(interactRadius, 0.0, mDist) * uHoverActive * (1.0 - w45 * 0.45);
    if (influence > 0.001) {
      vec2 pushDir = delta / max(mDist, 0.001);
      vec2 tangent = vec2(-pushDir.y, pushDir.x);
      pos.xy += (pushDir * 0.34 + tangent * 0.24 * (aSeed.z - 0.5)) * influence;
      pos.z += (aSeed.y - 0.5) * 0.55 * influence;
    }

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    // Ultra-fine stippled pin-point grains with heightened contrast on core infinity strokes
    float distScale = 6.2 / max(1.6, -mvPos.z);
    float basePx = (0.68 + aSeed.x * 0.80 + aSeed.w * 0.68) * distScale;
    basePx *= (1.0 + morphBurst * 0.18 + influence * 0.65 + introDisp * 0.55);
    gl_PointSize = clamp(basePx * uPixelRatio, 1.0, 4.1);

    vGlow = clamp(influence + morphBurst * 0.25 + aSeed.w * 0.58, 0.0, 1.0);
    vSeedTint = aSeed.y;
    float fadeOut = 1.0 - uExplode * 0.85;
    vAlpha = clamp((0.10 + aSeed.w * 0.74 + influence * 0.26) * fadeOut, 0.04, 0.92);
  }
`;

const FRAGMENT_SHADER = `
  precision mediump float;
  uniform float uIsLight;
  varying float vAlpha;
  varying float vGlow;
  varying float vSeedTint;

  void main() {
    float dist = length(gl_PointCoord - vec2(0.5));
    if (dist > 0.5) discard;

    // Razor-crisp optical stipple core with soft anti-aliased edge
    float core = smoothstep(0.5, 0.08, dist);
    float alpha = pow(core, 2.05) * vAlpha;

    // Pure monochrome silver-to-pearl white palette in dark mode, slate-to-ink in light mode
    vec3 dimSilver = vec3(0.76, 0.77, 0.80);
    vec3 purePearl = vec3(0.97, 0.97, 0.99);
    vec3 darkCol = mix(dimSilver, purePearl, clamp(vGlow + vSeedTint * 0.28, 0.0, 1.0));

    vec3 softSlate = vec3(0.32, 0.36, 0.44);
    vec3 deepInk = vec3(0.08, 0.10, 0.14);
    vec3 lightCol = mix(softSlate, deepInk, clamp(vGlow + vSeedTint * 0.25, 0.0, 1.0));

    vec3 baseCol = mix(darkCol, lightCol, uIsLight);
    float outAlpha = mix(alpha, min(0.95, alpha * 1.45), uIsLight);

    gl_FragColor = vec4(baseCol, outAlpha);
  }
`;

const PARTICLE_COUNT = 22000;

function generateProceduralEmblemFallback(arr: Float32Array, lumArr: Float32Array) {
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const t = i / (PARTICLE_COUNT - 1);
    const y = 1 - t * 2;
    const rY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;

    if (i < PARTICLE_COUNT * 0.72) {
      // Sculpted volumetric medallion + silhouette relief
      const r = 1.18 + (Math.random() - 0.5) * 0.06;
      arr[i * 3] = r * rY * Math.cos(theta);
      arr[i * 3 + 1] = r * y * 1.06;
      arr[i * 3 + 2] = r * rY * Math.sin(theta) * 0.42;
      lumArr[i] = 0.55 + Math.random() * 0.45;
    } else {
      // Delicate outer aura ring
      const a = Math.random() * Math.PI * 2;
      const rad = 1.24 + Math.random() * 0.28;
      arr[i * 3] = Math.cos(a) * rad;
      arr[i * 3 + 1] = Math.sin(a) * rad;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 0.28;
      lumArr[i] = 0.2 + Math.random() * 0.35;
    }
  }
}

function generateGlobeTarget(arr: Float32Array) {
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const y = 1 - (i / (PARTICLE_COUNT - 1)) * 2;
    const rAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i + (Math.random() - 0.5) * 0.06;
    const radius = 1.48 + (Math.random() - 0.5) * 0.04;

    arr[i * 3] = radius * rAtY * Math.cos(theta);
    arr[i * 3 + 1] = radius * y;
    arr[i * 3 + 2] = radius * rAtY * Math.sin(theta);
  }
}

function generateHelixTarget(arr: Float32Array) {
  // Diagonal 3D DNA double helix sweeping bottom-left to top-right
  const cosTilt = Math.cos(0.46);
  const sinTilt = Math.sin(0.46);

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    let lx = 0;
    let ly = 0;
    let lz = 0;

    if (i < PARTICLE_COUNT * 0.8) {
      // Two helical strands with organic tube scatter
      const u = Math.random();
      const axisPos = (u - 0.5) * 9.8;
      const strand = i % 2 === 0 ? 0 : Math.PI;
      const twist = axisPos * 1.15 + strand;
      const rMain = 0.88 + (Math.random() - 0.5) * 0.14;
      const ribbonJitter = (Math.random() - 0.5) * 0.24;

      lx = axisPos;
      ly = Math.cos(twist) * rMain + ribbonJitter;
      lz = Math.sin(twist) * rMain + (Math.random() - 0.5) * 0.24;
    } else {
      // Base-pair ladder rungs between strand A & strand B
      const rungIdx = Math.floor(Math.random() * 14);
      const axisPos = -4.2 + (rungIdx / 13) * 8.4 + (Math.random() - 0.5) * 0.05;
      const twist = axisPos * 1.15;
      const interp = Math.random() * 2 - 1;
      const rMain = 0.85 * interp;
      lx = axisPos;
      ly = Math.cos(twist) * rMain + (Math.random() - 0.5) * 0.07;
      lz = Math.sin(twist) * rMain + (Math.random() - 0.5) * 0.07;
    }

    // Rotate diagonally in XY so it sweeps gracefully across viewport
    arr[i * 3] = lx * cosTilt - ly * sinTilt;
    arr[i * 3 + 1] = lx * sinTilt + ly * cosTilt;
    arr[i * 3 + 2] = lz;
  }
}

function generateWaveStreamTarget(arr: Float32Array) {
  // Undulating diagonal stardust stream slicing behind the Selected Modules cards
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const u = Math.random();
    const x = (u - 0.5) * 11.4;
    const widthSpread = (Math.random() - 0.5) * 0.92;
    const yBase = x * 0.34 + Math.sin(u * Math.PI * 2.2) * 0.65;
    arr[i * 3] = x;
    arr[i * 3 + 1] = yBase + widthSpread * 0.52;
    arr[i * 3 + 2] = Math.cos(u * Math.PI * 3.0) * 0.55 + (Math.random() - 0.5) * 0.45;
  }
}

function generateGalaxyTarget(arr: Float32Array) {
  // 2-arm swirling cosmic vortex around a luminous nucleus
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    if (i < PARTICLE_COUNT * 0.1) {
      // Dense nucleus
      const r = Math.pow(Math.random(), 2.0) * 0.55;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      arr[i * 3] = r * Math.sin(ph) * Math.cos(th);
      arr[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th);
      arr[i * 3 + 2] = r * Math.cos(ph) * 0.5;
    } else {
      const arm = i % 2;
      const t = Math.pow(Math.random(), 0.72);
      const radius = 0.25 + t * 2.75;
      const spinAngle = radius * 1.55 + arm * Math.PI;
      const spread = (Math.random() - 0.5) * (0.28 + t * 0.75);
      const angle = spinAngle + spread;

      arr[i * 3] = Math.cos(angle) * radius;
      arr[i * 3 + 1] = Math.sin(angle) * radius;
      arr[i * 3 + 2] = (Math.random() - 0.5) * (0.45 - t * 0.25);
    }
  }
}

function generateRectPortalTarget(arr: Float32Array) {
  // Iconic Ingrassia bottom stippled rectangular frame enclosing CTA cleanly
  const halfW = 2.52;
  const halfH = 1.08;
  const borderBand = 0.24;

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const perimeterChoice = Math.random();
    const hWeight = halfW / (halfW + halfH);
    const thick = (Math.pow(Math.random(), 1.5) - 0.2) * borderBand;
    let x = 0;
    let y = 0;

    if (perimeterChoice < hWeight * 0.5) {
      x = (Math.random() * 2 - 1) * (halfW + thick * 0.7);
      y = halfH + thick;
    } else if (perimeterChoice < hWeight) {
      x = (Math.random() * 2 - 1) * (halfW + thick * 0.7);
      y = -halfH - thick;
    } else if (perimeterChoice < hWeight + (1 - hWeight) * 0.5) {
      x = -halfW - thick;
      y = (Math.random() * 2 - 1) * (halfH + thick * 0.7);
    } else {
      x = halfW + thick;
      y = (Math.random() * 2 - 1) * (halfH + thick * 0.7);
    }

    arr[i * 3] = x;
    arr[i * 3 + 1] = y;
    arr[i * 3 + 2] = (Math.random() - 0.5) * 0.14;
  }
}

export default function IngrassiaParticleUniverse({
  scrollProgressRef,
  introProgressRef,
  isLauncherOpen,
}: IngrassiaParticleUniverseProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const launcherOpenRef = useRef(isLauncherOpen);

  useEffect(() => {
    launcherOpenRef.current = isLauncherOpen;
  }, [isLauncherOpen]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      45,
      window.innerWidth / window.innerHeight,
      0.1,
      100
    );
    camera.position.z = 6.2;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    container.appendChild(renderer.domElement);

    const shape0 = new Float32Array(PARTICLE_COUNT * 3);
    const shape1 = new Float32Array(PARTICLE_COUNT * 3);
    const shape2 = new Float32Array(PARTICLE_COUNT * 3);
    const shape3 = new Float32Array(PARTICLE_COUNT * 3);
    const shape4 = new Float32Array(PARTICLE_COUNT * 3);
    const shape5 = new Float32Array(PARTICLE_COUNT * 3);
    const seeds = new Float32Array(PARTICLE_COUNT * 4);
    const lumTemp = new Float32Array(PARTICLE_COUNT);

    generateProceduralEmblemFallback(shape0, lumTemp);
    generateGlobeTarget(shape1);
    generateHelixTarget(shape2);
    generateWaveStreamTarget(shape3);
    generateGalaxyTarget(shape4);
    generateRectPortalTarget(shape5);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      seeds[i * 4] = Math.random();
      seeds[i * 4 + 1] = Math.random();
      seeds[i * 4 + 2] = Math.random();
      seeds[i * 4 + 3] = lumTemp[i];
    }

    const geometry = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(shape0, 3);
    const seedAttr = new THREE.BufferAttribute(seeds, 4);
    geometry.setAttribute("position", posAttr);
    geometry.setAttribute("aShape1", new THREE.BufferAttribute(shape1, 3));
    geometry.setAttribute("aShape2", new THREE.BufferAttribute(shape2, 3));
    geometry.setAttribute("aShape3", new THREE.BufferAttribute(shape3, 3));
    geometry.setAttribute("aShape4", new THREE.BufferAttribute(shape4, 3));
    geometry.setAttribute("aShape5", new THREE.BufferAttribute(shape5, 3));
    geometry.setAttribute("aSeed", seedAttr);

    // Sample the Command Center emblem image into crisp 3D stippled relief particles
    let cancelled = false;
    const emblemImg = new window.Image();
    emblemImg.crossOrigin = "anonymous";
    emblemImg.src = "/logo-badge-only.png";
    emblemImg.onload = () => {
      if (cancelled) return;
      const sampleSize = 220;
      const off = document.createElement("canvas");
      off.width = sampleSize;
      off.height = sampleSize;
      const ctx = off.getContext("2d");
      if (!ctx) return;

      ctx.clearRect(0, 0, sampleSize, sampleSize);
      ctx.drawImage(emblemImg, 0, 0, sampleSize, sampleSize);
      const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);

      type ParticleCandidate = { nx: number; ny: number; lum: number; weight: number; zone: "inf" | "outer" | "grad" };
      const infinityCandidates: ParticleCandidate[] = [];
      const outerCandidates: ParticleCandidate[] = [];
      const gradCandidates: ParticleCandidate[] = [];

      const lumAt = (x: number, y: number) => {
        const cx = Math.max(0, Math.min(sampleSize - 1, x));
        const cy = Math.max(0, Math.min(sampleSize - 1, y));
        const idx = (cy * sampleSize + cx) * 4;
        if (data[idx + 3] < 40) return 0;
        return (0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]) / 255;
      };

      for (let py = 1; py < sampleSize - 1; py++) {
        for (let px = 1; px < sampleSize - 1; px++) {
          const offset = (py * sampleSize + px) * 4;
          const alpha = data[offset + 3];
          if (alpha <= 45) continue;

          const lum = lumAt(px, py);
          const gx = Math.abs(lumAt(px + 1, py) - lumAt(px - 1, py));
          const gy = Math.abs(lumAt(px, py + 1) - lumAt(px, py - 1));
          const edge = Math.min(1, (gx + gy) * 2.8);

          const nx = (px / sampleSize) * 2 - 1;
          const ny = -((py / sampleSize) * 2 - 1);
          const r = Math.hypot(nx, ny);
          const inInfinityZone = (nx * nx) / 0.42 + (ny * ny) / 0.15 <= 1.0;

          if (inInfinityZone) {
            if (lum >= 0.36 || edge >= 0.28) {
              // Crisp bright infinity strokes directly from the logo
              const reliefLum = Math.min(1, 0.84 + lum * 0.16);
              infinityCandidates.push({
                nx,
                ny,
                lum: reliefLum,
                weight: lum >= 0.54 ? 6 : 3,
                zone: "inf",
              });
            } else {
              // Very subtle dark interior inside infinity loops
              gradCandidates.push({
                nx,
                ny,
                lum: 0.08 + lum * 0.14,
                weight: 1,
                zone: "grad",
              });
            }
          } else if (r >= 0.70) {
            // Bold outer ring, border, and COMMAND CENTER / KANTAH TANGSEL typography
            const isStroke = lum >= 0.28 || edge >= 0.22;
            const reliefLum = isStroke
              ? Math.min(0.92, 0.52 + lum * 0.34 + edge * 0.22)
              : 0.18 + lum * 0.22;
            outerCandidates.push({
              nx,
              ny,
              lum: reliefLum,
              weight: isStroke ? (edge > 0.28 || lum > 0.5 ? 4 : 2) : 1,
              zone: "outer",
            });
          } else {
            // Smooth radial gradient zone between outer ring (r=0.70) and infinity center
            const gradT = Math.max(0, Math.min(1, (r - 0.34) / 0.36));
            const base = 0.08 + gradT * 0.34;
            const reliefLum = Math.min(0.54, base + (lum * 0.22 + edge * 0.14) * gradT);
            gradCandidates.push({
              nx,
              ny,
              lum: reliefLum,
              weight: edge > 0.28 && gradT > 0.5 ? 2 : 1,
              zone: "grad",
            });
          }
        }
      }

      if (infinityCandidates.length > 40 || outerCandidates.length > 80) {
        const buildPool = (items: ParticleCandidate[]) => {
          const pool: ParticleCandidate[] = [];
          for (const c of items) {
            for (let k = 0; k < c.weight; k++) pool.push(c);
          }
          return pool;
        };

        const infPool = buildPool(infinityCandidates);
        const outerPool = buildPool(outerCandidates.length > 0 ? outerCandidates : infinityCandidates);
        const gradPool = buildPool(gradCandidates.length > 0 ? gradCandidates : outerCandidates);

        // 1. Bright crisp Infinity center (40% of particles)
        const infEnd = infPool.length > 0 ? Math.floor(PARTICLE_COUNT * 0.40) : 0;
        for (let i = 0; i < infEnd; i++) {
          const c = infPool[Math.floor(Math.random() * infPool.length)];
          const jx = c.nx + (Math.random() - 0.5) * 0.0045;
          const jy = c.ny + (Math.random() - 0.5) * 0.0045;
          const r2 = Math.min(0.98, jx * jx + jy * jy);
          const depth =
            Math.sqrt(Math.max(0, 1 - r2)) * 0.40 +
            c.lum * 0.32 +
            (Math.random() - 0.5) * 0.03;

          shape0[i * 3] = jx * 1.30;
          shape0[i * 3 + 1] = jy * 1.30;
          shape0[i * 3 + 2] = depth;
          seeds[i * 4 + 3] = c.lum;
        }

        // 2. Bold outer circle & ring (34% of particles)
        const outerEnd = Math.floor(PARTICLE_COUNT * 0.74);
        for (let i = infEnd; i < outerEnd; i++) {
          const c = outerPool[Math.floor(Math.random() * outerPool.length)];
          const jx = c.nx + (Math.random() - 0.5) * 0.0075;
          const jy = c.ny + (Math.random() - 0.5) * 0.0075;
          const r2 = Math.min(0.98, jx * jx + jy * jy);
          const depth =
            Math.sqrt(Math.max(0, 1 - r2)) * 0.30 +
            c.lum * 0.22 +
            (Math.random() - 0.5) * 0.05;

          shape0[i * 3] = jx * 1.30;
          shape0[i * 3 + 1] = jy * 1.30;
          shape0[i * 3 + 2] = depth;
          seeds[i * 4 + 3] = c.lum;
        }

        // 3. Soft gradient disc transition toward infinity (16% of particles)
        const gradEnd = Math.floor(PARTICLE_COUNT * 0.90);
        for (let i = outerEnd; i < gradEnd; i++) {
          const c = gradPool[Math.floor(Math.random() * gradPool.length)];
          const jx = c.nx + (Math.random() - 0.5) * 0.011;
          const jy = c.ny + (Math.random() - 0.5) * 0.011;
          const r2 = Math.min(0.98, jx * jx + jy * jy);
          const depth =
            Math.sqrt(Math.max(0, 1 - r2)) * 0.24 +
            c.lum * 0.16 +
            (Math.random() - 0.5) * 0.06;

          shape0[i * 3] = jx * 1.30;
          shape0[i * 3 + 1] = jy * 1.30;
          shape0[i * 3 + 2] = depth;
          seeds[i * 4 + 3] = c.lum;
        }

        // 4. Outer stardust halo encircling the badge (10% of particles)
        for (let i = gradEnd; i < PARTICLE_COUNT; i++) {
          const ang = Math.random() * Math.PI * 2;
          const rad = 1.30 + Math.random() * 0.36;
          shape0[i * 3] = Math.cos(ang) * rad;
          shape0[i * 3 + 1] = Math.sin(ang) * rad;
          shape0[i * 3 + 2] = (Math.random() - 0.5) * 0.28;
          seeds[i * 4 + 3] = 0.16 + Math.random() * 0.24;
        }
        posAttr.needsUpdate = true;
        seedAttr.needsUpdate = true;
      }
    };

    const uniforms = {
      uScroll: { value: 0 },
      uIntro: { value: introProgressRef.current },
      uExplode: { value: 0 },
      uTime: { value: 0 },
      uPixelRatio: { value: dpr },
      uMouseNdc: { value: new THREE.Vector2(0, 0) },
      uHoverActive: { value: 0 },
      uIsLight: { value: document.documentElement.classList.contains("light") ? 1 : 0 },
    };

    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: document.documentElement.classList.contains("light")
        ? THREE.NormalBlending
        : THREE.AdditiveBlending,
    });

    const applyTheme = () => {
      const isLight = document.documentElement.classList.contains("light");
      uniforms.uIsLight.value = isLight ? 1 : 0;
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

    const mesh = new THREE.Points(geometry, material);
    scene.add(mesh);

    let targetMx = 0;
    let targetMy = 0;
    let targetHover = 0;

    const onMove = (e: MouseEvent) => {
      targetMx = (e.clientX / window.innerWidth - 0.5) * 2;
      targetMy = (e.clientY / window.innerHeight - 0.5) * 2;
      targetHover = 1;
    };

    const onLeave = () => {
      targetHover = 0;
    };

    const onResize = () => {
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(nextDpr);
      renderer.setSize(window.innerWidth, window.innerHeight);
      uniforms.uPixelRatio.value = nextDpr;
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    document.addEventListener("mouseleave", onLeave);
    window.addEventListener("resize", onResize);

    const startTime = performance.now();
    let rafId = 0;
    let smoothScroll = scrollProgressRef.current;

    const animate = () => {
      rafId = requestAnimationFrame(animate);

      const targetScroll = scrollProgressRef.current;
      smoothScroll += (targetScroll - smoothScroll) * 0.08;
      uniforms.uScroll.value = smoothScroll;
      uniforms.uIntro.value = introProgressRef.current;

      const targetExplode = launcherOpenRef.current ? 1 : 0;
      uniforms.uExplode.value += (targetExplode - uniforms.uExplode.value) * 0.08;

      uniforms.uMouseNdc.value.x += (targetMx - uniforms.uMouseNdc.value.x) * 0.07;
      uniforms.uMouseNdc.value.y += (targetMy - uniforms.uMouseNdc.value.y) * 0.07;
      uniforms.uHoverActive.value += (targetHover - uniforms.uHoverActive.value) * 0.06;

      uniforms.uTime.value = (performance.now() - startTime) / 1000;
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelled = true;
      themeObserver.disconnect();
      cancelAnimationFrame(rafId);
      window.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseleave", onLeave);
      window.removeEventListener("resize", onResize);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [introProgressRef, scrollProgressRef]);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 pointer-events-none z-10"
      aria-hidden="true"
    />
  );
}
