import type { IntelSnaEdge, IntelSnaNode } from "@/lib/intel-analytics";

export interface PositionedSnaNode extends IntelSnaNode {
  x: number;
  y: number;
  radius: number;
}

/** Menghitung posisi simpul graf SNA secara deterministik tanpa Math.random agar stabil di SSR dan browser. */
export function computeSnaLayout(
  nodes: IntelSnaNode[],
  edges: IntelSnaEdge[],
  width = 840,
  height = 430
): PositionedSnaNode[] {
  if (nodes.length === 0) return [];

  const padX = 76;
  const padY = 52;
  const cx = width / 2;
  const cy = height / 2;

  const maxWeight = Math.max(1, ...nodes.map((n) => n.weight));
  const degreeMap = new Map<string, number>();
  for (const e of edges) {
    degreeMap.set(e.source, (degreeMap.get(e.source) || 0) + 1);
    degreeMap.set(e.target, (degreeMap.get(e.target) || 0) + 1);
  }

  // Place clusters around clean deterministic orbital centers before force relaxation.
  const uniqueClusters = Array.from(new Set(nodes.map((n) => n.clusterId))).sort((a, b) => a - b);
  const clusterAnchor = new Map<number, { x: number; y: number }>();
  uniqueClusters.forEach((cid, idx) => {
    if (uniqueClusters.length === 1) {
      clusterAnchor.set(cid, { x: cx, y: cy });
      return;
    }
    const angle = (idx / uniqueClusters.length) * Math.PI * 2 - Math.PI / 2;
    const rx = width * 0.24;
    const ry = height * 0.22;
    clusterAnchor.set(cid, {
      x: cx + Math.cos(angle) * rx,
      y: cy + Math.sin(angle) * ry,
    });
  });

  const ordered = [...nodes].sort(
    (a, b) =>
      (b.kind === "target" ? 1 : 0) - (a.kind === "target" ? 1 : 0) ||
      (degreeMap.get(b.id) || 0) - (degreeMap.get(a.id) || 0) ||
      b.weight - a.weight ||
      a.id.localeCompare(b.id)
  );

  const pos = ordered.map((n, idx) => {
    const anchor = clusterAnchor.get(n.clusterId) || { x: cx, y: cy };
    const isHub = idx === 0 && n.kind === "target";
    const angle = (idx * 2.399963) % (Math.PI * 2); // golden angle spread
    const orbit = isHub ? 0 : 48 + ((idx % 4) * 26);
    const radius = Math.round(9 + Math.sqrt(n.weight / maxWeight) * 14);
    return {
      ...n,
      x: anchor.x + Math.cos(angle) * orbit,
      y: anchor.y + Math.sin(angle) * orbit,
      radius,
    };
  });

  const indexById = new Map<string, number>();
  pos.forEach((n, idx) => indexById.set(n.id, idx));

  const edgeIdx = edges
    .map((e) => ({
      a: indexById.get(e.source),
      b: indexById.get(e.target),
      weight: e.weight,
    }))
    .filter((e): e is { a: number; b: number; weight: number } => e.a !== undefined && e.b !== undefined);

  const repulsionStrength = 2600;
  const springIdeal = 128;

  for (let iter = 0; iter < 75; iter += 1) {
    const dx = new Float64Array(pos.length);
    const dy = new Float64Array(pos.length);

    for (let i = 0; i < pos.length; i += 1) {
      for (let j = i + 1; j < pos.length; j += 1) {
        let vx = pos[i].x - pos[j].x;
        let vy = pos[i].y - pos[j].y;
        let distSq = vx * vx + vy * vy;
        if (distSq < 16) {
          vx = ((i + 1) % 3) - 1 || 0.7;
          vy = ((j + 2) % 3) - 1 || -0.7;
          distSq = vx * vx + vy * vy;
        }
        const dist = Math.sqrt(distSq);
        const minGap = pos[i].radius + pos[j].radius + 24;
        const force = repulsionStrength / distSq + (dist < minGap ? (minGap - dist) * 0.45 : 0);
        const fx = (vx / dist) * force;
        const fy = (vy / dist) * force;
        dx[i] += fx;
        dy[i] += fy;
        dx[j] -= fx;
        dy[j] -= fy;
      }
    }

    for (const e of edgeIdx) {
      const a = pos[e.a];
      const b = pos[e.b];
      const vx = b.x - a.x;
      const vy = b.y - a.y;
      const dist = Math.max(1, Math.sqrt(vx * vx + vy * vy));
      const spring = (dist - springIdeal) * 0.045 * Math.min(2.2, 1 + e.weight * 0.12);
      const fx = (vx / dist) * spring;
      const fy = (vy / dist) * spring;
      dx[e.a] += fx;
      dy[e.a] += fy;
      dx[e.b] -= fx;
      dy[e.b] -= fy;
    }

    for (let i = 0; i < pos.length; i += 1) {
      dx[i] += (cx - pos[i].x) * 0.025;
      dy[i] += (cy - pos[i].y) * 0.032;
      const step = Math.max(0.25, 1 - iter / 90);
      pos[i].x = Math.min(width - padX, Math.max(padX, pos[i].x + Math.max(-18, Math.min(18, dx[i] * step))));
      pos[i].y = Math.min(height - padY, Math.max(padY, pos[i].y + Math.max(-18, Math.min(18, dy[i] * step))));
    }
  }

  return pos.map((n) => ({
    ...n,
    x: Number(n.x.toFixed(1)),
    y: Number(n.y.toFixed(1)),
  }));
}
