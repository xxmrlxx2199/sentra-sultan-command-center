"use client";

import React, { useMemo, useState } from "react";
import { Network, Search, Share2 } from "lucide-react";
import type {
  IntelSnaGraph,
  IntelSnaMode,
  IntelSnaNodeKind,
} from "@/lib/intel-analytics";
import { computeSnaLayout, type PositionedSnaNode } from "@/lib/sna-layout";

interface IntelNetworkGraphProps {
  days: number;
  socialGraph: IntelSnaGraph;
  ecosystemGraph: IntelSnaGraph;
  onInspectQuery: (term: string, scope: "all" | "news" | "social") => void;
}

type SentimentFilter = "all" | "negatif" | "positif" | "netral";

const SENTIMENT_COLORS: Record<
  "positif" | "netral" | "negatif",
  { fill: string; edge: string; label: string; badgeClass: string }
> = {
  negatif: {
    fill: "#f43f5e",
    edge: "#fb7185",
    label: "Negatif",
    badgeClass: "bg-rose-500/15 border-rose-400/40 text-rose-200",
  },
  positif: {
    fill: "#10b981",
    edge: "#34d399",
    label: "Positif",
    badgeClass: "bg-emerald-500/15 border-emerald-400/40 text-emerald-200",
  },
  netral: {
    fill: "#64748b",
    edge: "#94a3b8",
    label: "Netral",
    badgeClass: "bg-white/10 border-white/25 text-[#d4d4de]",
  },
};

const CLUSTER_RINGS = ["#f4ce15", "#38bdf8", "#c084fc", "#fb923c", "#2dd4bf", "#f472b6"];

const KIND_LABELS: Record<IntelSnaNodeKind, string> = {
  target: "Hub Utama",
  actor: "Akun / Kanal",
  portal: "Portal Berita",
  kaswil: "Wilayah Kaswil",
  topic: "Topik Isu",
};

function truncateLabel(text: string, maxLen = 20): string {
  return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
}

export default function IntelNetworkGraph({
  days,
  socialGraph,
  ecosystemGraph,
  onInspectQuery,
}: IntelNetworkGraphProps) {
  const defaultMode: IntelSnaMode =
    socialGraph.nodes.length >= 4 ? "social" : "ecosystem";
  const [mode, setMode] = useState<IntelSnaMode>(defaultMode);
  const [sentimentFilter, setSentimentFilter] = useState<SentimentFilter>("all");
  const [selectedNodeId, setSelectedNodeId] = useState<string>("");

  const activeGraph = mode === "social" ? socialGraph : ecosystemGraph;

  const positionedNodes = useMemo(
    () => computeSnaLayout(activeGraph.nodes, activeGraph.edges, 840, 430),
    [activeGraph]
  );

  const nodeById = useMemo(() => {
    const map = new Map<string, PositionedSnaNode>();
    for (const node of positionedNodes) map.set(node.id, node);
    return map;
  }, [positionedNodes]);

  const effectiveSelectedId =
    selectedNodeId && nodeById.has(selectedNodeId)
      ? selectedNodeId
      : positionedNodes[0]?.id || "";

  const selectedNode = effectiveSelectedId ? nodeById.get(effectiveSelectedId) || null : null;

  const neighborMap = useMemo(() => {
    const map = new Map<string, Array<{ neighbor: PositionedSnaNode; weight: number; sentiment: "positif" | "netral" | "negatif" }>>();
    for (const e of activeGraph.edges) {
      const a = nodeById.get(e.source);
      const b = nodeById.get(e.target);
      if (!a || !b) continue;
      const listA = map.get(a.id) || [];
      listA.push({ neighbor: b, weight: e.weight, sentiment: e.dominantSentiment });
      map.set(a.id, listA);

      const listB = map.get(b.id) || [];
      listB.push({ neighbor: a, weight: e.weight, sentiment: e.dominantSentiment });
      map.set(b.id, listB);
    }
    for (const list of map.values()) {
      list.sort((x, y) => y.weight - x.weight || x.neighbor.label.localeCompare(y.neighbor.label));
    }
    return map;
  }, [activeGraph.edges, nodeById]);

  const selectedNeighbors = useMemo(
    () => (selectedNode ? neighborMap.get(selectedNode.id) || [] : []),
    [selectedNode, neighborMap]
  );
  const highlightedIds = useMemo(() => {
    const set = new Set<string>();
    if (!selectedNode) return set;
    set.add(selectedNode.id);
    for (const item of selectedNeighbors) set.add(item.neighbor.id);
    return set;
  }, [selectedNode, selectedNeighbors]);

  const maxEdgeWeight = Math.max(1, ...activeGraph.edges.map((e) => e.weight));

  return (
    <section className="bg-[#29282c]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <Share2 className="w-4 h-4 text-[#f4ce15]" aria-hidden="true" />
          <h2 className="text-sm font-medium tracking-tight text-[#f4f4f6]">
            Visualisasi Social Network Analysis (SNA · {days} Hari)
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Mode graf SNA"
            className="inline-flex items-center rounded-full border border-white/15 bg-white/5 p-0.5"
          >
            <button
              type="button"
              aria-pressed={mode === "social"}
              onClick={() => {
                setMode("social");
                setSelectedNodeId("");
              }}
              className={`px-3 py-1 rounded-full text-xs font-mono transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                mode === "social"
                  ? "bg-[#f4f4f6] text-[#222124] font-semibold"
                  : "text-[#d4d4de] hover:text-white hover:bg-white/10"
              }`}
            >
              Jaringan Sosmed ({socialGraph.nodes.length})
            </button>
            <button
              type="button"
              aria-pressed={mode === "ecosystem"}
              onClick={() => {
                setMode("ecosystem");
                setSelectedNodeId("");
              }}
              className={`px-3 py-1 rounded-full text-xs font-mono transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                mode === "ecosystem"
                  ? "bg-[#f4f4f6] text-[#222124] font-semibold"
                  : "text-[#d4d4de] hover:text-white hover:bg-white/10"
              }`}
            >
              Media, Kaswil &amp; Isu ({ecosystemGraph.nodes.length})
            </button>
          </div>
        </div>
      </div>

      {/* SENTIMENT FILTER + LEGEND */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter sentimen graf">
          {(["all", "negatif", "positif", "netral"] as const).map((opt) => {
            const active = sentimentFilter === opt;
            return (
              <button
                key={opt}
                type="button"
                aria-pressed={active}
                onClick={() => setSentimentFilter(opt)}
                className={`px-2.5 py-1 rounded-full font-mono text-[11px] border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                  active
                    ? "border-white bg-white/15 text-white font-semibold"
                    : "border-white/15 bg-white/5 text-[#b8b8c0] hover:text-white"
                }`}
              >
                {opt === "all" ? "Semua Sentimen" : SENTIMENT_COLORS[opt].label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[#a2a2ad]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" aria-hidden="true" /> Negatif
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" aria-hidden="true" /> Positif
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-500" aria-hidden="true" /> Netral
          </span>
          <span>
            · {activeGraph.clusterCount} klaster · {activeGraph.edges.length} relasi
          </span>
        </div>
      </div>

      {positionedNodes.length === 0 ? (
        <div className="rounded-xl p-8 text-center border border-white/10 bg-[#222124]/60 text-xs text-[#a2a2ad]">
          <Network className="w-7 h-7 mx-auto mb-2 opacity-60" aria-hidden="true" />
          <p>Belum ada cukup relasi pada mode ini dalam rentang {days} hari terakhir.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* INTERACTIVE SVG SPIDERWEB */}
          <div className="lg:col-span-8 rounded-xl border border-white/12 bg-[#1a191d] overflow-hidden">
            <svg
              viewBox="0 0 840 430"
              role="img"
              aria-label={`Graf jaringan interaksi ${mode === "social" ? "media sosial" : "media, Kaswil, dan isu"}`}
              className="w-full h-auto block select-none"
            >
              <g>
                {activeGraph.edges.map((edge) => {
                  const a = nodeById.get(edge.source);
                  const b = nodeById.get(edge.target);
                  if (!a || !b) return null;
                  const touchesSelected =
                    selectedNode &&
                    (edge.source === selectedNode.id || edge.target === selectedNode.id);
                  const matchesSentiment =
                    sentimentFilter === "all" || edge.dominantSentiment === sentimentFilter;
                  const baseWidth = 1 + (edge.weight / maxEdgeWeight) * 3.5;
                  const opacity = !matchesSentiment
                    ? 0.08
                    : selectedNode
                      ? touchesSelected
                        ? 0.9
                        : 0.14
                      : 0.48;

                  return (
                    <line
                      key={`${edge.source}-${edge.target}`}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={SENTIMENT_COLORS[edge.dominantSentiment].edge}
                      strokeWidth={touchesSelected ? baseWidth + 1.2 : baseWidth}
                      strokeOpacity={opacity}
                      strokeLinecap="round"
                    />
                  );
                })}
              </g>

              <g>
                {positionedNodes.map((node) => {
                  const isSelected = selectedNode?.id === node.id;
                  const isNeighbor = highlightedIds.has(node.id);
                  const matchesSentiment =
                    sentimentFilter === "all" || node.dominantSentiment === sentimentFilter;
                  const ringColor = CLUSTER_RINGS[(node.clusterId - 1) % CLUSTER_RINGS.length];
                  const fill = SENTIMENT_COLORS[node.dominantSentiment].fill;
                  const dimmed = !matchesSentiment || (Boolean(selectedNode) && !isNeighbor);
                  const showLabel = isSelected || isNeighbor || node.weight >= 2 || positionedNodes.length <= 16;

                  return (
                    <g
                      key={node.id}
                      transform={`translate(${node.x}, ${node.y})`}
                      opacity={dimmed ? 0.25 : 1}
                      tabIndex={0}
                      role="button"
                      aria-label={`${node.label} (${KIND_LABELS[node.kind]}), ${node.weight} interaksi, klaster ${node.clusterId}`}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedNodeId(node.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedNodeId(node.id);
                        }
                      }}
                      className="cursor-pointer focus:outline-none"
                    >
                      <circle
                        r={node.radius + (isSelected ? 5 : 3)}
                        fill="none"
                        stroke={isSelected ? "#ffffff" : ringColor}
                        strokeWidth={isSelected ? 2.5 : 1.5}
                        strokeOpacity={isSelected ? 1 : 0.7}
                        strokeDasharray={node.kind === "kaswil" ? "3 2" : undefined}
                      />
                      <circle
                        r={node.radius}
                        fill={fill}
                        stroke="#1a191d"
                        strokeWidth={1.5}
                      />
                      {showLabel && (
                        <text
                          y={node.radius + 14}
                          textAnchor="middle"
                          fontSize={isSelected || node.kind === "target" ? 11.5 : 10}
                          fontWeight={isSelected || node.kind === "target" ? 700 : 500}
                          fill="#f4f4f6"
                          stroke="#1a191d"
                          strokeWidth={4}
                          paintOrder="stroke"
                          className="font-mono pointer-events-none"
                        >
                          {truncateLabel(node.label)}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>

          {/* NODE INSPECTOR PANEL */}
          <aside className="lg:col-span-4 rounded-xl p-4 bg-[#222124]/85 border border-white/10 space-y-4 text-xs">
            {selectedNode ? (
              <>
                <div className="space-y-1.5 pb-3 border-b border-white/10">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-white/10 border border-white/15 text-[#d4d4de]">
                      {KIND_LABELS[selectedNode.kind]} · Klaster #{selectedNode.clusterId}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono border ${
                        SENTIMENT_COLORS[selectedNode.dominantSentiment].badgeClass
                      }`}
                    >
                      {SENTIMENT_COLORS[selectedNode.dominantSentiment].label}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-white break-words pt-1">
                    {selectedNode.label}
                  </h3>
                  <p className="text-[11px] font-mono text-[#a2a2ad]">
                    Total bobot: <strong className="text-[#f4ce15]">{selectedNode.weight}</strong>
                    {" · "}+{selectedNode.positive} pos / {selectedNode.neutral} net / -{selectedNode.negative} neg
                  </p>
                  {selectedNode.platforms.length > 0 && (
                    <p className="text-[11px] font-mono text-[#8f8f99]">
                      Kanal: {selectedNode.platforms.join(", ")}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-[#b8b8c0]">
                    Koneksi Terkuat ({selectedNeighbors.length})
                  </p>
                  <ul className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {selectedNeighbors.slice(0, 6).map(({ neighbor, weight, sentiment }) => (
                      <li key={`${selectedNode.id}-${neighbor.id}`}>
                        <button
                          type="button"
                          onClick={() => setSelectedNodeId(neighbor.id)}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/8 text-left cursor-pointer"
                        >
                          <span className="truncate text-[#e4e4ec]">{neighbor.label}</span>
                          <span className="shrink-0 font-mono text-[10px] text-[#b8b8c0]">
                            {weight}x · {SENTIMENT_COLORS[sentiment].label}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                {selectedNode.queryTerm && (
                  <button
                    type="button"
                    onClick={() => onInspectQuery(selectedNode.queryTerm, selectedNode.queryScope)}
                    className="w-full inline-flex items-center justify-center gap-2 min-h-10 px-3.5 py-2 rounded-xl font-mono text-xs font-semibold bg-[#f4f4f6] hover:bg-white text-[#222124] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    <Search className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Tampilkan di Arsip Bawah</span>
                  </button>
                )}
              </>
            ) : (
              <p className="text-[#a2a2ad]">Klik simpul di graf untuk melihat detail koneksi.</p>
            )}
          </aside>
        </div>
      )}
    </section>
  );
}
