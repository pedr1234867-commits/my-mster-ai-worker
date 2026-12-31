"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Brain,
  CheckCircle2,
  Cpu,
  Database,
  Layers,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type {
  MasterBrainOverview,
  MkMentalityLesson,
} from "@/types/system";
import { MASTER_BRAIN_MODULE_SLOTS } from "@/lib/masterBrainModules";
import MemoryAiResearchPanel from "@/components/MemoryAiResearchPanel";
import MarketResearchAiPanel from "@/components/MarketResearchAiPanel";
import CriticAiPanel from "@/components/CriticAiPanel";
import StrategyResearchAiPanel from "@/components/StrategyResearchAiPanel";
import SimulationAiPanel from "@/components/SimulationAiPanel";
import LearningAiPanel from "@/components/LearningAiPanel";
import AiCouncilPanel from "@/components/AiCouncilPanel";
import MetaLearningAiPanel from "@/components/MetaLearningAiPanel";

interface MkMasterAiBrainProps {
  lessons: MkMentalityLesson[];
}

const SYMBOLS = ["ALL", "XAUUSD", "EURUSD", "GBPUSD", "BTCUSD"] as const;

const NEURAL_PATHS: Array<{
  id: string;
  d: string;
  stroke: string;
  particleColor: string;
  dur: string;
  delay: string;
}> = [
  {
    id: "p1",
    d: "M 160 120 C 115 95, 95 140, 125 180",
    stroke: "#22d3ee",
    particleColor: "#22d3ee",
    dur: "3.4s",
    delay: "0s",
  },
  {
    id: "p2",
    d: "M 160 120 C 155 70, 195 65, 200 115",
    stroke: "#fbbf24",
    particleColor: "#fbbf24",
    dur: "2.9s",
    delay: "0.4s",
  },
  {
    id: "p3",
    d: "M 200 115 C 215 65, 255 70, 245 125",
    stroke: "#34d399",
    particleColor: "#34d399",
    dur: "3.1s",
    delay: "0.8s",
  },
  {
    id: "p4",
    d: "M 245 125 C 290 105, 305 150, 275 185",
    stroke: "#22d3ee",
    particleColor: "#22d3ee",
    dur: "3.6s",
    delay: "0.2s",
  },
  {
    id: "p5",
    d: "M 125 180 C 145 215, 185 210, 200 165",
    stroke: "#34d399",
    particleColor: "#34d399",
    dur: "2.8s",
    delay: "0.6s",
  },
  {
    id: "p6",
    d: "M 275 185 C 255 215, 215 210, 200 165",
    stroke: "#fbbf24",
    particleColor: "#fbbf24",
    dur: "3.0s",
    delay: "1.1s",
  },
  {
    id: "p7",
    d: "M 160 120 C 175 145, 185 155, 200 165",
    stroke: "#fbbf24",
    particleColor: "#fbbf24",
    dur: "2.5s",
    delay: "0.3s",
  },
  {
    id: "p8",
    d: "M 245 125 C 228 148, 215 155, 200 165",
    stroke: "#34d399",
    particleColor: "#34d399",
    dur: "2.6s",
    delay: "0.9s",
  },
  // Outer cognitive module conduits
  {
    id: "p9",
    d: "M 200 165 Q 110 155 48 92",
    stroke: "#34d399",
    particleColor: "#34d399",
    dur: "4.0s",
    delay: "0.2s",
  },
  {
    id: "p10",
    d: "M 200 165 Q 115 205 52 232",
    stroke: "#22d3ee",
    particleColor: "#22d3ee",
    dur: "4.3s",
    delay: "0.7s",
  },
  // Direct Memory AI <-> Market Research AI neural bridge
  {
    id: "p13",
    d: "M 48 92 C 24 145, 26 185, 52 232",
    stroke: "#22d3ee",
    particleColor: "#34d399",
    dur: "3.2s",
    delay: "0.4s",
  },
  {
    id: "p11",
    d: "M 200 165 Q 290 150 352 92",
    stroke: "#fbbf24",
    particleColor: "#fbbf24",
    dur: "3.9s",
    delay: "0.5s",
  },
  // Direct Critic AI <-> Memory AI neural bridge
  {
    id: "p14",
    d: "M 352 92 Q 200 22 48 92",
    stroke: "#fbbf24",
    particleColor: "#34d399",
    dur: "3.6s",
    delay: "0.3s",
  },
  // Direct Critic AI <-> Market Research AI neural bridge
  {
    id: "p15",
    d: "M 352 92 C 265 180, 155 215, 52 232",
    stroke: "#fbbf24",
    particleColor: "#22d3ee",
    dur: "4.1s",
    delay: "0.8s",
  },
  {
    id: "p12",
    d: "M 200 165 Q 285 205 336 230",
    stroke: "#22d3ee",
    particleColor: "#22d3ee",
    dur: "3.7s",
    delay: "0.4s",
  },
  // Direct Strategy Research AI <-> Critic AI neural bridge
  {
    id: "p16",
    d: "M 336 230 C 372 185, 374 135, 352 92",
    stroke: "#22d3ee",
    particleColor: "#fbbf24",
    dur: "3.3s",
    delay: "0.5s",
  },
  // Direct Strategy Research AI <-> Market Research AI neural bridge
  {
    id: "p17",
    d: "M 336 230 Q 194 265 52 232",
    stroke: "#34d399",
    particleColor: "#22d3ee",
    dur: "3.8s",
    delay: "0.9s",
  },
  // Direct Strategy Research AI <-> Memory AI diagonal neural bridge
  {
    id: "p18",
    d: "M 336 230 C 235 190, 145 140, 48 92",
    stroke: "#22d3ee",
    particleColor: "#34d399",
    dur: "4.4s",
    delay: "1.1s",
  },
  // Simulation AI (LIVE) neural conduits
  {
    id: "p20",
    d: "M 200 165 Q 155 225 124 274",
    stroke: "#34d399",
    particleColor: "#34d399",
    dur: "3.1s",
    delay: "0.2s",
  },
  {
    id: "p21",
    d: "M 124 274 Q 230 278 336 230",
    stroke: "#34d399",
    particleColor: "#22d3ee",
    dur: "3.5s",
    delay: "0.6s",
  },
  {
    id: "p22",
    d: "M 124 274 Q 76 262 52 232",
    stroke: "#22d3ee",
    particleColor: "#34d399",
    dur: "2.9s",
    delay: "0.8s",
  },
  {
    id: "p23",
    d: "M 124 274 C 190 215, 285 160, 352 92",
    stroke: "#fbbf24",
    particleColor: "#34d399",
    dur: "4.0s",
    delay: "1.0s",
  },
  // Learning AI (LIVE) neural conduits
  {
    id: "p24",
    d: "M 200 165 Q 200 100 200 42",
    stroke: "#34d399",
    particleColor: "#34d399",
    dur: "2.8s",
    delay: "0.1s",
  },
  {
    id: "p25",
    d: "M 200 42 Q 115 48 48 92",
    stroke: "#34d399",
    particleColor: "#22d3ee",
    dur: "3.4s",
    delay: "0.5s",
  },
  {
    id: "p26",
    d: "M 200 42 Q 285 48 352 92",
    stroke: "#fbbf24",
    particleColor: "#34d399",
    dur: "3.3s",
    delay: "0.7s",
  },
  {
    id: "p27",
    d: "M 200 42 C 265 110, 315 165, 336 230",
    stroke: "#22d3ee",
    particleColor: "#34d399",
    dur: "3.9s",
    delay: "0.9s",
  },
  // Active AI Council (LIVE) neural conduits connecting all 7 cognitive modules
  {
    id: "p19",
    d: "M 200 165 Q 245 225 276 274",
    stroke: "#fbbf24",
    particleColor: "#fbbf24",
    dur: "3.0s",
    delay: "0.2s",
  },
  {
    id: "p28",
    d: "M 276 274 Q 200 288 124 274",
    stroke: "#34d399",
    particleColor: "#fbbf24",
    dur: "2.9s",
    delay: "0.4s",
  },
  {
    id: "p29",
    d: "M 276 274 Q 318 258 336 230",
    stroke: "#22d3ee",
    particleColor: "#fbbf24",
    dur: "2.7s",
    delay: "0.6s",
  },
  {
    id: "p30",
    d: "M 276 274 C 335 205, 365 145, 352 92",
    stroke: "#fbbf24",
    particleColor: "#34d399",
    dur: "3.6s",
    delay: "0.8s",
  },
  {
    id: "p31",
    d: "M 276 274 Q 160 278 52 232",
    stroke: "#22d3ee",
    particleColor: "#fbbf24",
    dur: "3.8s",
    delay: "1.0s",
  },
  {
    id: "p32",
    d: "M 276 274 C 185 215, 105 155, 48 92",
    stroke: "#34d399",
    particleColor: "#fbbf24",
    dur: "4.1s",
    delay: "0.5s",
  },
  {
    id: "p33",
    d: "M 276 274 C 265 180, 235 100, 200 42",
    stroke: "#fbbf24",
    particleColor: "#34d399",
    dur: "3.9s",
    delay: "0.9s",
  },
  // Active Meta-Learning AI (LIVE) neural conduits connecting core, critic, simulation, learning & council
  {
    id: "p34",
    d: "M 200 165 Q 200 232 200 302",
    stroke: "#22d3ee",
    particleColor: "#22d3ee",
    dur: "3.0s",
    delay: "0.1s",
  },
  {
    id: "p35",
    d: "M 200 302 Q 160 294 124 274",
    stroke: "#34d399",
    particleColor: "#22d3ee",
    dur: "2.8s",
    delay: "0.4s",
  },
  {
    id: "p36",
    d: "M 200 302 Q 240 294 276 274",
    stroke: "#fbbf24",
    particleColor: "#22d3ee",
    dur: "2.7s",
    delay: "0.6s",
  },
  {
    id: "p37",
    d: "M 200 302 C 305 268, 365 190, 352 92",
    stroke: "#22d3ee",
    particleColor: "#fbbf24",
    dur: "4.0s",
    delay: "0.8s",
  },
  {
    id: "p38",
    d: "M 200 302 C 95 235, 95 110, 200 42",
    stroke: "#34d399",
    particleColor: "#22d3ee",
    dur: "4.3s",
    delay: "0.5s",
  },
];

const CORTICAL_NODES: Array<{
  cx: number;
  cy: number;
  r: number;
  color: string;
  label?: string;
}> = [
  { cx: 160, cy: 120, r: 5.5, color: "#22d3ee" },
  { cx: 200, cy: 115, r: 5.5, color: "#fbbf24" },
  { cx: 245, cy: 125, r: 5.5, color: "#34d399" },
  { cx: 125, cy: 180, r: 5, color: "#34d399" },
  { cx: 275, cy: 185, r: 5, color: "#22d3ee" },
  { cx: 150, cy: 150, r: 4, color: "#fbbf24" },
  { cx: 250, cy: 155, r: 4, color: "#34d399" },
  // Outer satellite module anchors
  { cx: 200, cy: 42, r: 5.5, color: "#34d399", label: "Learning AI (LIVE)" },
  { cx: 48, cy: 92, r: 5.5, color: "#34d399", label: "Memory AI (LIVE)" },
  { cx: 52, cy: 232, r: 5.5, color: "#22d3ee", label: "Research AI (LIVE)" },
  { cx: 352, cy: 92, r: 5.5, color: "#fbbf24", label: "Critic AI (LIVE)" },
  { cx: 336, cy: 230, r: 5.5, color: "#22d3ee", label: "Strategy AI (LIVE)" },
  { cx: 124, cy: 274, r: 5.5, color: "#34d399", label: "Simulation AI (LIVE)" },
  { cx: 276, cy: 274, r: 5.8, color: "#fbbf24", label: "AI Council (LIVE)" },
  { cx: 200, cy: 302, r: 5.8, color: "#22d3ee", label: "Meta-Learning AI (LIVE)" },
];

export default function MkMasterAiBrain({ lessons = [] }: MkMasterAiBrainProps) {
  const [overview, setOverview] = useState<MasterBrainOverview | null>(null);
  const [selectedSymbol, setSelectedSymbol] = useState<string>("ALL");
  const [loading, setLoading] = useState<boolean>(true);
  const [errorText, setErrorText] = useState<string | null>(null);
  const inFlightRef = useRef<boolean>(false);

  const LKG_BRAIN_KEY = "exness_lkg_master_brain_v1";

  const loadMasterBrain = useCallback(async (symbol: string, forceRefresh = false) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setLoading(true);
    setErrorText(null);
    try {
      const params = new URLSearchParams();
      if (symbol && symbol !== "ALL") params.set("symbol", symbol);
      if (forceRefresh) params.set("force", "1");
      const qs = params.toString() ? `?${params.toString()}` : "";
      const res = await fetch(`/api/brain/master${qs}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody?.error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as MasterBrainOverview;
      setOverview(data);
      if (typeof window !== "undefined" && data.databaseConnected && !data.isStale) {
        try {
          window.localStorage.setItem(
            `${LKG_BRAIN_KEY}_${symbol || "ALL"}`,
            JSON.stringify(data)
          );
        } catch {
          // Ignore quota errors
        }
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Read-only Master Brain query failed.";
      setErrorText(msg);
      if (typeof window !== "undefined") {
        try {
          const cached = window.localStorage.getItem(
            `${LKG_BRAIN_KEY}_${symbol || "ALL"}`
          );
          if (cached) {
            const parsed = JSON.parse(cached) as MasterBrainOverview;
            setOverview((prev) =>
              prev ?? {
                ...parsed,
                isStale: true,
                staleReason: msg,
              }
            );
          }
        } catch {
          // Ignore malformed cache
        }
      }
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const cached = window.localStorage.getItem(
          `${LKG_BRAIN_KEY}_${selectedSymbol || "ALL"}`
        );
        if (cached) {
          setOverview(JSON.parse(cached) as MasterBrainOverview);
          setLoading(false);
        }
      } catch {
        // Ignore malformed cache
      }
    }
    void loadMasterBrain(selectedSymbol, false);
  }, [loadMasterBrain, selectedSymbol]);

  const fallbackCounts = useMemo(() => {
    const safe = Array.isArray(lessons) ? lessons : [];
    const wins = safe.filter((l) => l?.result === "WIN").length;
    const losses = safe.filter((l) => l?.result === "LOSS").length;
    const activeLossRules = safe.filter(
      (l) => l?.result === "LOSS" && l?.is_active_rule
    ).length;
    return {
      totalLessons: safe.length,
      wins,
      losses,
      activeLossRules,
    };
  }, [lessons]);

  const counters = overview?.counters ?? {
    tradeHistoryTotal: fallbackCounts.totalLessons,
    tradeWins: fallbackCounts.wins,
    tradeLosses: fallbackCounts.losses,
    experiencesTotal: 0,
    signalMatchedExperiences: 0,
    longTermMemoriesTotal: 0,
    shortTermMemoriesTotal: 0,
    mkLessonsTotal: fallbackCounts.totalLessons,
    mkActiveLossRules: fallbackCounts.activeLossRules,
    backupsTotal: 0,
  };

  return (
    <section
      aria-label="MK Master AI Brain Coordinator"
      className="relative overflow-hidden rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-[#04070f] via-[#080e1d] to-[#050913] p-5 sm:p-6 shadow-2xl shadow-black/60"
    >
      {/* Subtle Ambient Aura (Decorative) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-amber-400/10 blur-3xl"
      />

      {/* Top Coordinator Header & Honest Telemetry Boundary */}
      <div className="relative z-10 flex flex-wrap items-start justify-between gap-4 border-b border-slate-800/80 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold tracking-wider bg-amber-400/15 text-amber-300 border border-amber-400/35">
              <Brain className="w-3.5 h-3.5" />
              PHASE 2 · MK MASTER AI BRAIN
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider bg-cyan-500/15 text-cyan-300 border border-cyan-500/35">
              <Lock className="w-3 h-3" />
              READ-ONLY HISTORICAL RESEARCH
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
              <ShieldCheck className="w-3 h-3" />
              DEMO LOCKED · NO EXECUTION CHANGES
            </span>
          </div>
          <h2 className="text-lg sm:text-2xl font-extrabold tracking-tight text-white">
            Central Cognitive AI Research Brain
          </h2>
          <p className="text-xs text-slate-400 mt-1 max-w-3xl leading-relaxed">
            Read-only research coordinator connected to Phase 1 Permanent Memory (
            <code className="text-cyan-300">ai_memory_experiences</code>,{" "}
            <code className="text-emerald-300">ai_memory_long_term</code>,{" "}
            <code className="text-amber-300">ai_memory_short_term</code>) and your{" "}
            <strong className="text-slate-200">{counters.mkActiveLossRules} active MK Mentality rules</strong>.
            All existing rules, lessons, and post-mortem controls remain preserved directly below.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadMasterBrain(selectedSymbol, true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900/90 hover:bg-slate-800 text-cyan-200 border border-cyan-500/35 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-amber-300" : ""}`} />
            {loading ? "Querying Memory..." : "Refresh Brain Telemetry"}
          </button>
        </div>
      </div>

      {(errorText || overview?.isStale) && (
        <div className="relative z-10 mt-3 px-4 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-100 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
            <span>
              <strong>STALE AI TELEMETRY:</strong>{" "}
              {errorText || overview?.staleReason || "Database connection interrupted"} — preserving last verified research snapshot
              {overview?.lastSyncedAt ? ` (${new Date(overview.lastSyncedAt).toLocaleString()})` : ""}.
            </span>
          </span>
        </div>
      )}

      {overview?.degradedModules && overview.degradedModules.length > 0 && (
        <div className="relative z-10 mt-3 px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-400/35 text-xs text-amber-200">
          Module Fault Isolation Active: {overview.degradedModules.map((d) => d.module).join(", ")} temporarily degraded — all remaining AI modules remain operational.
        </div>
      )}

      {/* Main Split: Animated Neural Brain Canvas (Left) + Genuine Backend Health & Counters (Right) */}
      <div className="relative z-10 grid grid-cols-1 xl:grid-cols-12 gap-5 mt-5">
        {/* LEFT: Premium Animated Neural Brain SVG */}
        <div className="xl:col-span-5 rounded-2xl border border-slate-800/90 bg-[#04060d]/95 p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              Neural Architecture Topology
            </span>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-900 border border-slate-700 text-slate-300">
              Decorative Animation · Live Counters
            </span>
          </div>

          <div className="relative flex items-center justify-center py-1">
            <svg
              viewBox="0 0 400 324"
              className="w-full max-w-[400px] h-auto select-none"
              role="img"
              aria-label="Animated digital neural brain network"
            >
              <defs>
                <radialGradient id="brainCoreGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.45" />
                  <stop offset="45%" stopColor="#22d3ee" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#04070f" stopOpacity="0" />
                </radialGradient>
                <linearGradient id="cortexOutline" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#34d399" />
                  <stop offset="50%" stopColor="#22d3ee" />
                  <stop offset="100%" stopColor="#fbbf24" />
                </linearGradient>
                <filter id="neonGlow" x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="2.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Radial Core Ambient Glow */}
              <circle cx="200" cy="155" r="115" fill="url(#brainCoreGlow)">
                <animate
                  attributeName="r"
                  values="105;120;105"
                  dur="4.5s"
                  repeatCount="indefinite"
                />
              </circle>

              {/* Concentric Neural Pulse Rings */}
              <circle
                cx="200"
                cy="155"
                r="78"
                fill="none"
                stroke="#22d3ee"
                strokeOpacity="0.15"
                strokeDasharray="4 6"
              >
                <animateTransform
                  attributeName="transform"
                  type="rotate"
                  from="0 200 155"
                  to="360 200 155"
                  dur="32s"
                  repeatCount="indefinite"
                />
              </circle>
              <circle
                cx="200"
                cy="155"
                r="98"
                fill="none"
                stroke="#34d399"
                strokeOpacity="0.12"
                strokeDasharray="2 8"
              >
                <animateTransform
                  attributeName="transform"
                  type="rotate"
                  from="360 200 155"
                  to="0 200 155"
                  dur="44s"
                  repeatCount="indefinite"
                />
              </circle>

              {/* Stylized Left & Right Cerebral Hemispheres */}
              <path
                d="M 197 72 C 155 68, 112 96, 108 142 C 104 185, 134 224, 182 222 C 192 222, 197 214, 197 205 Z"
                fill="#0b1326"
                fillOpacity="0.55"
                stroke="url(#cortexOutline)"
                strokeWidth="1.8"
                strokeOpacity="0.8"
                filter="url(#neonGlow)"
              />
              <path
                d="M 203 72 C 245 68, 288 96, 292 142 C 296 185, 266 224, 218 222 C 208 222, 203 214, 203 205 Z"
                fill="#0b1326"
                fillOpacity="0.55"
                stroke="url(#cortexOutline)"
                strokeWidth="1.8"
                strokeOpacity="0.8"
                filter="url(#neonGlow)"
              />

              {/* Animated Interconnected Neural Pathways & Moving Signal Particles */}
              {NEURAL_PATHS.map((np) => {
                const isActiveConduit =
                  np.id === "p9" ||
                  np.id === "p10" ||
                  np.id === "p11" ||
                  np.id === "p12" ||
                  np.id === "p13" ||
                  np.id === "p14" ||
                  np.id === "p15" ||
                  np.id === "p16" ||
                  np.id === "p17" ||
                  np.id === "p18" ||
                  np.id === "p19" ||
                  np.id === "p20" ||
                  np.id === "p21" ||
                  np.id === "p22" ||
                  np.id === "p23" ||
                  np.id === "p24" ||
                  np.id === "p25" ||
                  np.id === "p26" ||
                  np.id === "p27" ||
                  np.id === "p28" ||
                  np.id === "p29" ||
                  np.id === "p30" ||
                  np.id === "p31" ||
                  np.id === "p32" ||
                  np.id === "p33" ||
                  np.id === "p34" ||
                  np.id === "p35" ||
                  np.id === "p36" ||
                  np.id === "p37" ||
                  np.id === "p38";
                return (
                  <g key={np.id}>
                    <path
                      id={np.id}
                      d={np.d}
                      fill="none"
                      stroke={np.stroke}
                      strokeWidth={isActiveConduit ? "2.3" : "1.35"}
                      strokeOpacity={isActiveConduit ? "0.85" : "0.42"}
                      strokeLinecap="round"
                      filter={isActiveConduit ? "url(#neonGlow)" : undefined}
                    />
                    <circle
                      r={isActiveConduit ? "3.2" : "2.6"}
                      fill={np.particleColor}
                      filter="url(#neonGlow)"
                    >
                      <animateMotion
                        dur={np.dur}
                        begin={np.delay}
                        repeatCount="indefinite"
                      >
                        <mpath href={`#${np.id}`} />
                      </animateMotion>
                    </circle>
                    {isActiveConduit && (
                      <circle r="2.6" fill="#fbbf24" filter="url(#neonGlow)">
                        <animateMotion dur="2.3s" begin="1.0s" repeatCount="indefinite">
                          <mpath href={`#${np.id}`} />
                        </animateMotion>
                      </circle>
                    )}
                  </g>
                );
              })}

              {/* Illuminated Cortical & Satellite Nodes */}
              {CORTICAL_NODES.map((node, idx) => (
                <g key={`${node.cx}-${node.cy}-${idx}`}>
                  <circle
                    cx={node.cx}
                    cy={node.cy}
                    r={node.r + 4}
                    fill={node.color}
                    fillOpacity="0.16"
                  >
                    <animate
                      attributeName="r"
                      values={`${node.r + 2};${node.r + 7};${node.r + 2}`}
                      dur={`${2.6 + (idx % 4) * 0.5}s`}
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="fill-opacity"
                      values="0.22;0.05;0.22"
                      dur={`${2.6 + (idx % 4) * 0.5}s`}
                      repeatCount="indefinite"
                    />
                  </circle>
                  <circle
                    cx={node.cx}
                    cy={node.cy}
                    r={node.r}
                    fill={node.color}
                    filter="url(#neonGlow)"
                  />
                  {node.label && (
                    <text
                      x={node.cx}
                      y={node.cy - 11}
                      textAnchor="middle"
                      fill="#94a3b8"
                      fontSize="9"
                      fontFamily="monospace"
                      fontWeight="700"
                    >
                      {node.label}
                    </text>
                  )}
                </g>
              ))}

              {/* Central MK Master AI Brain Hub */}
              <circle
                cx="200"
                cy="165"
                r="22"
                fill="#070d1c"
                stroke="#fbbf24"
                strokeWidth="2"
                filter="url(#neonGlow)"
              />
              <circle
                cx="200"
                cy="165"
                r="28"
                fill="none"
                stroke="#fbbf24"
                strokeOpacity="0.35"
                strokeWidth="1"
              >
                <animate
                  attributeName="r"
                  values="24;33;24"
                  dur="3.2s"
                  repeatCount="indefinite"
                />
                <animate
                  attributeName="stroke-opacity"
                  values="0.45;0.05;0.45"
                  dur="3.2s"
                  repeatCount="indefinite"
                />
              </circle>
              <text
                x="200"
                y="163"
                textAnchor="middle"
                fill="#fbbf24"
                fontSize="8.5"
                fontFamily="monospace"
                fontWeight="800"
              >
                MK
              </text>
              <text
                x="200"
                y="173"
                textAnchor="middle"
                fill="#e2e8f0"
                fontSize="7"
                fontFamily="monospace"
                fontWeight="700"
              >
                MASTER
              </text>
            </svg>
          </div>

          <div className="mt-2 pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  overview?.databaseConnected ? "bg-emerald-400" : "bg-amber-400"
                }`}
              />
              Backend:{" "}
              <strong
                className={
                  overview?.databaseConnected ? "text-emerald-300" : "text-amber-300"
                }
              >
                {overview?.databaseConnected ? "CONNECTED" : "OFFLINE/FALLBACK"}
              </strong>
            </span>
            <span>
              Simulations:{" "}
              <strong className="text-emerald-300">
                {overview?.simulationSummary?.completedSimulationsCount ?? 0} ({overview?.simulationSummary?.totalMonteCarloRuns ?? 0} MC)
              </strong>
            </span>
            <span>
              Query Latency:{" "}
              <strong className="text-cyan-300">
                {overview?.genuineActivity.queryDurationMs ?? "—"} ms
              </strong>
            </span>
          </div>
        </div>

        {/* RIGHT: Verified Historical Counters + Genuine Backend Health + Symbol Research */}
        <div className="xl:col-span-7 flex flex-col justify-between gap-4">
          {/* Genuine Verified Memory & Rule Counters */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-[#070b16]/90 border border-emerald-500/30 p-3.5">
              <div className="text-[10px] uppercase tracking-wider font-bold text-emerald-300 flex items-center justify-between">
                <span>Experiences</span>
                <Database className="w-3.5 h-3.5" />
              </div>
              <div className="text-2xl font-extrabold font-mono text-white mt-1">
                {counters.experiencesTotal}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
                {counters.signalMatchedExperiences}/{counters.tradeHistoryTotal} signal-matched
              </div>
            </div>

            <div className="rounded-xl bg-[#070b16]/90 border border-amber-400/30 p-3.5">
              <div className="text-[10px] uppercase tracking-wider font-bold text-amber-300 flex items-center justify-between">
                <span>Active Rules</span>
                <ShieldCheck className="w-3.5 h-3.5" />
              </div>
              <div className="text-2xl font-extrabold font-mono text-amber-300 mt-1">
                {counters.mkActiveLossRules}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
                {counters.mkLessonsTotal} total lessons
              </div>
            </div>

            <div className="rounded-xl bg-[#070b16]/90 border border-cyan-500/30 p-3.5">
              <div className="text-[10px] uppercase tracking-wider font-bold text-cyan-300 flex items-center justify-between">
                <span>Long-Term Mem</span>
                <Layers className="w-3.5 h-3.5" />
              </div>
              <div className="text-2xl font-extrabold font-mono text-cyan-300 mt-1">
                {counters.longTermMemoriesTotal}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
                {counters.shortTermMemoriesTotal} short-term ctx
              </div>
            </div>

            <div className="rounded-xl bg-[#070b16]/90 border border-slate-700 p-3.5">
              <div className="text-[10px] uppercase tracking-wider font-bold text-slate-300 flex items-center justify-between">
                <span>DB Integrity</span>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <div className="text-2xl font-extrabold font-mono text-emerald-300 mt-1">
                {overview
                  ? `${overview.integritySummary.passedCount}/${overview.integritySummary.totalCount}`
                  : "—"}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
                {overview?.writeAccessMode ?? "READ_ONLY"}
              </div>
            </div>
          </div>

          {/* Real Read-Only Historical Research Query Bar */}
          <div className="rounded-xl bg-[#070b16]/90 border border-slate-800 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 text-cyan-400" />
                <span className="text-xs font-bold text-white">
                  Read-Only Historical Memory Query (Verified Real Outcomes Only)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {SYMBOLS.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => setSelectedSymbol(sym)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold transition ${
                      selectedSymbol === sym
                        ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                        : "bg-slate-900 text-slate-400 border border-slate-800 hover:text-white"
                    }`}
                  >
                    {sym}
                  </button>
                ))}
              </div>
            </div>

            {overview?.briefing ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono">
                <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
                  <div className="text-[10px] text-slate-400">Matched Trades</div>
                  <div className="text-sm font-bold text-white mt-0.5">
                    {overview.briefing.matchedExperiences} ({overview.briefing.wins}W /{" "}
                    {overview.briefing.losses}L)
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
                  <div className="text-[10px] text-slate-400">Historical Win Rate</div>
                  <div className="text-sm font-bold text-cyan-300 mt-0.5">
                    {overview.briefing.winRatePct}%
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
                  <div className="text-[10px] text-slate-400">Realized Net PnL</div>
                  <div
                    className={`text-sm font-bold mt-0.5 ${
                      overview.briefing.netPnlUsd >= 0
                        ? "text-emerald-300"
                        : "text-rose-300"
                    }`}
                  >
                    {overview.briefing.netPnlUsd >= 0 ? "+" : "-"}$
                    {Math.abs(overview.briefing.netPnlUsd).toFixed(2)}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
                  <div className="text-[10px] text-slate-400">Active Rules Loaded</div>
                  <div className="text-sm font-bold text-amber-300 mt-0.5">
                    {overview.briefing.activeLongTermRulesCount}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-400 font-mono">
                Waiting for live Supabase telemetry...
              </div>
            )}

            {/* Real Per-Symbol Historical Distribution */}
            {overview && overview.symbolBreakdown.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                {overview.symbolBreakdown.map((sb) => (
                  <div
                    key={sb.symbol}
                    className="px-2.5 py-2 rounded-lg bg-slate-950/80 border border-slate-800/80 text-[11px] font-mono"
                  >
                    <div className="flex items-center justify-between font-bold text-white">
                      <span>{sb.symbol}</span>
                      <span
                        className={
                          sb.netPnlUsd >= 0 ? "text-emerald-300" : "text-rose-300"
                        }
                      >
                        {sb.netPnlUsd >= 0 ? "+" : "-"}${Math.abs(sb.netPnlUsd).toFixed(2)}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {sb.wins}W / {sb.losses}L ({sb.winRatePct}%)
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Genuine Backend Activity Indicators */}
          <div className="rounded-xl bg-[#070b16]/90 border border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-emerald-400" />
              Latest Recorded Trade:{" "}
              <strong className="text-slate-200">
                {overview?.genuineActivity.latestExperienceClosedAt
                  ? new Date(
                      overview.genuineActivity.latestExperienceClosedAt
                    ).toLocaleString()
                  : "—"}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              Last Verified Health Check:{" "}
              <strong className="text-slate-200">
                {overview?.genuineActivity.healthCheckedAt
                  ? new Date(
                      overview.genuineActivity.healthCheckedAt
                    ).toLocaleTimeString()
                  : "—"}
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* Upcoming Cognitive Modules Integration Matrix */}
      <div className="relative z-10 mt-5 pt-4 border-t border-slate-800/80">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-amber-400" />
            <h3 className="text-xs sm:text-sm font-bold text-white">
              Modular Cognitive Agent Architecture (Phase 2 Integration Ports)
            </h3>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            9 Active Read-Only Modules (Master Brain + Memory AI + Market Research AI + Critic AI + Strategy Research AI + Simulation AI + Learning AI + AI Council + Meta-Learning AI)
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {(overview?.moduleSlots || MASTER_BRAIN_MODULE_SLOTS).map((slot) => {
            const isActive = slot.status === "ACTIVE_READ_ONLY";
            const isMemoryAi = slot.id === "MEMORY_AI";
            const isMarketResearchAi = slot.id === "MARKET_RESEARCH_AI";
            const isCriticAi = slot.id === "CRITIC_AI";
            const isStrategyResearchAi = slot.id === "STRATEGY_RESEARCH_AI";
            const isSimulationAi = slot.id === "SIMULATION_AI";
            const isLearningAi = slot.id === "LEARNING_AI";
            const isAiCouncil = slot.id === "AI_COUNCIL";
            const isMetaLearningAi = slot.id === "META_LEARNING_AI";
            return (
              <div
                key={slot.id}
                className={`rounded-xl p-3 border transition ${
                  isMemoryAi || isSimulationAi || isLearningAi
                    ? "bg-emerald-500/10 border-emerald-400/50 shadow-lg shadow-emerald-500/10"
                    : isMarketResearchAi || isMetaLearningAi
                    ? "bg-cyan-500/10 border-cyan-400/50 shadow-lg shadow-cyan-500/10"
                    : isCriticAi || isAiCouncil
                    ? "bg-amber-400/15 border-amber-400/55 shadow-lg shadow-amber-400/10"
                    : isStrategyResearchAi
                    ? "bg-cyan-500/15 border-cyan-400/55 shadow-lg shadow-cyan-400/10"
                    : isActive
                    ? "bg-amber-400/10 border-amber-400/40"
                    : "bg-[#070b16]/85 border-slate-800/90"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white truncate">
                    {slot.name}
                  </span>
                  <span
                    className={`shrink-0 px-1.5 py-0.5 rounded text-[9px] font-mono font-extrabold ${
                      isCriticAi || isAiCouncil
                        ? "bg-amber-400/20 text-amber-300 border border-amber-400/45"
                        : isMarketResearchAi || isStrategyResearchAi || isMetaLearningAi
                        ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                        : isActive
                        ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                        : "bg-slate-800 text-cyan-300 border border-slate-700"
                    }`}
                  >
                    {isMetaLearningAi
                      ? "ACTIVE · PHASE 10"
                      : isAiCouncil
                      ? "ACTIVE · PHASE 9"
                      : isLearningAi
                      ? "ACTIVE · PHASE 8"
                      : isSimulationAi
                      ? "ACTIVE · PHASE 7"
                      : isStrategyResearchAi
                      ? "ACTIVE · PHASE 6"
                      : isCriticAi
                      ? "ACTIVE · PHASE 5"
                      : isMarketResearchAi
                      ? "ACTIVE · PHASE 4"
                      : isMemoryAi
                      ? "ACTIVE · PHASE 3"
                      : isActive
                      ? "ACTIVE · PHASE 2"
                      : "UPCOMING MODULE"}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5 leading-snug">
                  {slot.purpose}
                </p>
                <div className="text-[10px] font-mono text-slate-500 mt-2 truncate" title={slot.integrationContract}>
                  {slot.integrationContract}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* PHASE 3: ADVANCED MEMORY AI RESEARCH PANEL (Connected Read-Only to Master Brain) */}
      <MemoryAiResearchPanel
        selectedSymbol={selectedSymbol}
        initialReport={overview?.memoryAiReport ?? null}
      />

      {/* PHASE 4: MARKET RESEARCH AI PANEL (Connected Read-Only to Master Brain & Memory AI) */}
      <MarketResearchAiPanel
        selectedSymbol={selectedSymbol}
        initialReport={overview?.marketResearchReport ?? null}
      />

      {/* PHASE 5: ADVANCED CRITIC AI PANEL (Independent Audit of Master Brain, Memory AI, Market Research AI & Simulations) */}
      <CriticAiPanel
        selectedSymbol={selectedSymbol}
        initialReport={overview?.criticReport ?? null}
      />

      {/* PHASE 6: STRATEGY RESEARCH AI PANEL (Educational Historical Research, Bias & Synthetic Methodology Lab) */}
      <StrategyResearchAiPanel
        selectedSymbol={selectedSymbol}
        initialReport={overview?.strategyResearchReport ?? null}
      />

      {/* PHASE 7: ADVANCED SIMULATION AI PANEL (Offline Synthetic Monte Carlo & Perturbation Stress Lab) */}
      <SimulationAiPanel initialReport={overview?.simulationReport ?? null} />

      {/* PHASE 8: ADVANCED LEARNING AI PANEL (Read-Only Evidence Evaluator, Contradiction & Decay Auditor) */}
      <LearningAiPanel
        selectedSymbol={selectedSymbol}
        initialReport={overview?.learningReport ?? null}
      />

      {/* PHASE 9: ADVANCED AI COUNCIL PANEL (Multi-Agent Evidence-Weighted Deliberation Board) */}
      <AiCouncilPanel
        selectedSymbol={selectedSymbol}
        initialReport={overview?.councilReport ?? null}
      />

      {/* PHASE 10: ADVANCED META-LEARNING AI PANEL (Read-Only Research Quality Auditor) */}
      <MetaLearningAiPanel
        selectedSymbol={selectedSymbol}
        initialReport={overview?.metaLearningReport ?? null}
      />
    </section>
  );
}
