"use client";

import React, {
  Component,
  ErrorInfo,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  Brain,
  CheckCircle2,
  Cpu,
  Database,
  FlaskConical,
  Layers,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import type {
  AiTestingLabReport,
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
import IndependentValidationPanel from "@/components/IndependentValidationPanel";
import PermanentKnowledgeBankPanel from "@/components/PermanentKnowledgeBankPanel";
import AiTestingLabPanel from "@/components/AiTestingLabPanel";

interface MkMasterAiBrainProps {
  lessons: MkMentalityLesson[];
  openTestingLabTrigger?: number;
}

class TestingLabModalErrorBoundary extends Component<
  { children: ReactNode; onRetry: () => void },
  { error: Error | null }
> {
  constructor(props: { children: ReactNode; onRetry: () => void }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Phase 13 Testing Lab modal render error:", error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-5 space-y-3 text-xs text-rose-100">
          <div className="font-bold text-rose-300">
            Testing Lab Recovery Mode
          </div>
          <p className="text-slate-300">
            {this.state.error.message || "Unexpected Testing Lab render error."}
          </p>
          <button
            type="button"
            onClick={() => {
              this.setState({ error: null });
              this.props.onRetry();
            }}
            className="px-3 py-1.5 rounded-lg bg-cyan-500/20 text-cyan-200 border border-cyan-400/50 font-bold"
          >
            Reload Testing Lab
          </button>
        </div>
      );
    }
    return this.props.children;
  }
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
  // Independent Validation AI (Phase 11) glowing animated conduits connecting ALL existing AI modules
  {
    id: "p39",
    d: "M 416 165 Q 308 164 200 165",
    stroke: "#34d399",
    particleColor: "#34d399",
    dur: "2.6s",
    delay: "0.15s",
  },
  {
    id: "p40",
    d: "M 416 165 Q 392 125 352 92",
    stroke: "#fbbf24",
    particleColor: "#34d399",
    dur: "2.5s",
    delay: "0.35s",
  },
  {
    id: "p41",
    d: "M 416 165 Q 385 202 336 230",
    stroke: "#22d3ee",
    particleColor: "#34d399",
    dur: "2.6s",
    delay: "0.55s",
  },
  {
    id: "p42",
    d: "M 416 165 Q 362 238 276 274",
    stroke: "#fbbf24",
    particleColor: "#34d399",
    dur: "2.9s",
    delay: "0.3s",
  },
  {
    id: "p43",
    d: "M 416 165 C 380 262, 304 302, 200 302",
    stroke: "#34d399",
    particleColor: "#22d3ee",
    dur: "3.4s",
    delay: "0.45s",
  },
  {
    id: "p44",
    d: "M 416 165 C 370 74, 290 44, 200 42",
    stroke: "#34d399",
    particleColor: "#fbbf24",
    dur: "3.5s",
    delay: "0.75s",
  },
  {
    id: "p45",
    d: "M 416 165 C 345 288, 225 310, 124 274",
    stroke: "#34d399",
    particleColor: "#34d399",
    dur: "3.8s",
    delay: "0.6s",
  },
  {
    id: "p46",
    d: "M 416 165 C 325 34, 155 42, 48 92",
    stroke: "#22d3ee",
    particleColor: "#34d399",
    dur: "4.1s",
    delay: "0.9s",
  },
  {
    id: "p47",
    d: "M 416 165 C 315 278, 165 275, 52 232",
    stroke: "#22d3ee",
    particleColor: "#fbbf24",
    dur: "4.2s",
    delay: "1.1s",
  },
  // Permanent Knowledge Bank (Phase 12) glowing animated conduits connecting integrated modules
  {
    id: "p48",
    d: "M 200 356 C 170 280, 175 215, 200 165",
    stroke: "#fbbf24",
    particleColor: "#34d399",
    dur: "3.1s",
    delay: "0.2s",
  },
  {
    id: "p49",
    d: "M 200 356 L 200 302",
    stroke: "#22d3ee",
    particleColor: "#fbbf24",
    dur: "2.2s",
    delay: "0.4s",
  },
  {
    id: "p50",
    d: "M 200 356 C 325 348, 395 278, 416 165",
    stroke: "#34d399",
    particleColor: "#fbbf24",
    dur: "3.3s",
    delay: "0.3s",
  },
  {
    id: "p51",
    d: "M 200 356 Q 248 332 276 274",
    stroke: "#fbbf24",
    particleColor: "#22d3ee",
    dur: "2.7s",
    delay: "0.6s",
  },
  {
    id: "p52",
    d: "M 200 356 C 65 342, 22 225, 48 92",
    stroke: "#34d399",
    particleColor: "#34d399",
    dur: "4.0s",
    delay: "0.5s",
  },
  {
    id: "p53",
    d: "M 200 356 C 28 285, 28 92, 200 42",
    stroke: "#34d399",
    particleColor: "#fbbf24",
    dur: "4.5s",
    delay: "0.85s",
  },
  // Phase 13: AI Testing Laboratory (-14, 165) neural conduits
  {
    id: "p54",
    d: "M -14 165 L 200 165",
    stroke: "#22d3ee",
    particleColor: "#34d399",
    dur: "2.8s",
    delay: "0.1s",
  },
  {
    id: "p55",
    d: "M -14 165 Q 10 115 48 92",
    stroke: "#34d399",
    particleColor: "#22d3ee",
    dur: "2.6s",
    delay: "0.4s",
  },
  {
    id: "p56",
    d: "M -14 165 Q 10 212 52 232",
    stroke: "#22d3ee",
    particleColor: "#fbbf24",
    dur: "2.7s",
    delay: "0.6s",
  },
  {
    id: "p57",
    d: "M -14 165 C 8 62, 105 32, 200 42",
    stroke: "#fbbf24",
    particleColor: "#34d399",
    dur: "3.9s",
    delay: "0.25s",
  },
  {
    id: "p58",
    d: "M -14 165 C 12 285, 95 348, 200 356",
    stroke: "#34d399",
    particleColor: "#22d3ee",
    dur: "3.5s",
    delay: "0.5s",
  },
  {
    id: "p59",
    d: "M -14 165 Q 200 330 416 165",
    stroke: "#22d3ee",
    particleColor: "#fbbf24",
    dur: "4.4s",
    delay: "0.8s",
  },
];

type ModuleSlotId =
  | "MASTER_AI_BRAIN"
  | "MEMORY_AI"
  | "MARKET_RESEARCH_AI"
  | "CRITIC_AI"
  | "STRATEGY_RESEARCH_AI"
  | "SIMULATION_AI"
  | "LEARNING_AI"
  | "AI_COUNCIL"
  | "META_LEARNING_AI"
  | "INDEPENDENT_VALIDATION_AI"
  | "PERMANENT_KNOWLEDGE_BANK"
  | "AI_TESTING_LAB";

interface CorticalNodeDef {
  cx: number;
  cy: number;
  r: number;
  defaultColor: string;
  label?: string;
  subLabel?: string;
  slotId?: ModuleSlotId;
  labelPlacement?: "top" | "split-right" | "bottom";
}

const CORTICAL_NODES: CorticalNodeDef[] = [
  { cx: 160, cy: 120, r: 5.5, defaultColor: "#22d3ee" },
  { cx: 200, cy: 115, r: 5.5, defaultColor: "#fbbf24" },
  { cx: 245, cy: 125, r: 5.5, defaultColor: "#34d399" },
  { cx: 125, cy: 180, r: 5, defaultColor: "#34d399" },
  { cx: 275, cy: 185, r: 5, defaultColor: "#22d3ee" },
  { cx: 150, cy: 150, r: 4, defaultColor: "#fbbf24" },
  { cx: 250, cy: 155, r: 4, defaultColor: "#34d399" },
  // Outer satellite module anchors (status driven by live backend verification, never hardcoded ACTIVE)
  { cx: 200, cy: 42, r: 5.5, defaultColor: "#34d399", label: "Learning AI", slotId: "LEARNING_AI" },
  { cx: 48, cy: 92, r: 5.5, defaultColor: "#34d399", label: "Memory AI", slotId: "MEMORY_AI" },
  { cx: 52, cy: 232, r: 5.5, defaultColor: "#22d3ee", label: "Research AI", slotId: "MARKET_RESEARCH_AI" },
  { cx: 352, cy: 92, r: 5.5, defaultColor: "#fbbf24", label: "Critic AI", slotId: "CRITIC_AI" },
  { cx: 336, cy: 230, r: 5.5, defaultColor: "#22d3ee", label: "Strategy AI", slotId: "STRATEGY_RESEARCH_AI" },
  { cx: 124, cy: 274, r: 5.5, defaultColor: "#34d399", label: "Simulation AI", slotId: "SIMULATION_AI" },
  { cx: 276, cy: 274, r: 5.8, defaultColor: "#fbbf24", label: "AI Council", slotId: "AI_COUNCIL" },
  { cx: 200, cy: 302, r: 5.8, defaultColor: "#22d3ee", label: "Meta-Learning AI", slotId: "META_LEARNING_AI" },
  {
    cx: 416,
    cy: 165,
    r: 7.2,
    defaultColor: "#34d399",
    label: "Independent",
    subLabel: "Validation AI",
    slotId: "INDEPENDENT_VALIDATION_AI",
    labelPlacement: "split-right",
  },
  {
    cx: 200,
    cy: 356,
    r: 7.2,
    defaultColor: "#fbbf24",
    label: "Permanent Knowledge Bank",
    slotId: "PERMANENT_KNOWLEDGE_BANK",
    labelPlacement: "bottom",
  },
  {
    cx: -14,
    cy: 165,
    r: 7.2,
    defaultColor: "#22d3ee",
    label: "AI Testing",
    subLabel: "Laboratory",
    slotId: "AI_TESTING_LAB",
    labelPlacement: "split-right",
  },
];

const PHASE_BY_SLOT: Record<ModuleSlotId, string> = {
  MASTER_AI_BRAIN: "PHASE 2",
  MEMORY_AI: "PHASE 3",
  MARKET_RESEARCH_AI: "PHASE 4",
  CRITIC_AI: "PHASE 5",
  STRATEGY_RESEARCH_AI: "PHASE 6",
  SIMULATION_AI: "PHASE 7",
  LEARNING_AI: "PHASE 8",
  AI_COUNCIL: "PHASE 9",
  META_LEARNING_AI: "PHASE 10",
  INDEPENDENT_VALIDATION_AI: "PHASE 11",
  PERMANENT_KNOWLEDGE_BANK: "PHASE 12",
  AI_TESTING_LAB: "PHASE 13",
};

interface ResolvedModuleVerification {
  svgStatus: string;
  cardBadge: string;
  color: string;
  badgeClass: string;
  tone: "emerald" | "amber" | "rose" | "cyan";
}

function resolveModuleVerificationStatus(
  slotId: string,
  overview: MasterBrainOverview | null,
  loading: boolean,
  errorText: string | null
): ResolvedModuleVerification {
  const phaseLabel = PHASE_BY_SLOT[slotId as ModuleSlotId] || "MODULE";
  const isDegraded = overview?.degradedModules?.some((d) => d.module === slotId) ?? false;

  if (loading && !overview) {
    return {
      svgStatus: "VERIFYING",
      cardBadge: `VERIFYING · ${phaseLabel}`,
      color: "#22d3ee",
      badgeClass: "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40",
      tone: "cyan",
    };
  }

  if (isDegraded) {
    return {
      svgStatus: "DEGRADED",
      cardBadge: `DEGRADED · ${phaseLabel}`,
      color: "#fb7185",
      badgeClass: "bg-rose-500/20 text-rose-300 border border-rose-500/45",
      tone: "rose",
    };
  }

  if (!overview && errorText) {
    return {
      svgStatus: "OFFLINE",
      cardBadge: `OFFLINE · ${phaseLabel}`,
      color: "#fb7185",
      badgeClass: "bg-rose-500/20 text-rose-300 border border-rose-500/45",
      tone: "rose",
    };
  }

  if (slotId === "PERMANENT_KNOWLEDGE_BANK") {
    const kb = overview?.knowledgeBankSummary;
    if (!kb) {
      return {
        svgStatus: overview?.databaseConnected ? "UNSYNCED" : "DISK/LKG",
        cardBadge: `${overview?.databaseConnected ? "UNSYNCED" : "OFFLINE"} · PHASE 12`,
        color: "#fbbf24",
        badgeClass: "bg-amber-400/20 text-amber-300 border border-amber-400/45",
        tone: "amber",
      };
    }
    if (!kb.integrityPassed) {
      return {
        svgStatus: "CORRUPTION WARN",
        cardBadge: "INTEGRITY WARN · PHASE 12",
        color: "#fb7185",
        badgeClass: "bg-rose-500/20 text-rose-300 border border-rose-500/45",
        tone: "rose",
      };
    }
    if (kb.persistenceBackend === "SUPABASE_AND_DISK") {
      return {
        svgStatus: `VERIFIED (${kb.verifiedCount}/${kb.totalEntries})`,
        cardBadge: `VERIFIED · PERSISTED ${kb.verifiedCount}/${kb.totalEntries} · v${kb.totalVersionsCount}`,
        color: "#34d399",
        badgeClass: "bg-emerald-500/20 text-emerald-300 border border-emerald-500/45",
        tone: "emerald",
      };
    }
    return {
      svgStatus: `DISK LKG (${kb.verifiedCount}/${kb.totalEntries})`,
      cardBadge: `DISK FALLBACK ${kb.verifiedCount}/${kb.totalEntries}`,
      color: "#fbbf24",
      badgeClass: "bg-amber-400/20 text-amber-300 border border-amber-400/45",
      tone: "amber",
    };
  }

  if (slotId === "AI_TESTING_LAB") {
    const lab = overview?.testingLabSummary;
    if (!lab) {
      return {
        svgStatus: overview?.databaseConnected ? "STANDBY" : "OFFLINE LAB",
        cardBadge: `${overview?.databaseConnected ? "STANDBY" : "OFFLINE"} · PHASE 13`,
        color: "#22d3ee",
        badgeClass: "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40",
        tone: "cyan",
      };
    }
    if (lab.systemAuditStatus === "PASS") {
      return {
        svgStatus: `PASS (${lab.overallLabScorePct}%)`,
        cardBadge: `PASS ${lab.overallLabScorePct}% · ${lab.modulesPassedCount}/${lab.modulesTestedCount} MOD · ${lab.offlineSuitesPassedCount}/${lab.offlineSuitesTotalCount} OFF`,
        color: "#34d399",
        badgeClass: "bg-emerald-500/20 text-emerald-300 border border-emerald-500/45",
        tone: "emerald",
      };
    }
    if (lab.systemAuditStatus === "FAIL") {
      return {
        svgStatus: `FAIL (${lab.overallLabScorePct}%)`,
        cardBadge: `FAIL ${lab.overallLabScorePct}% · ${lab.modulesFailedCount} FAILED`,
        color: "#fb7185",
        badgeClass: "bg-rose-500/20 text-rose-300 border border-rose-500/45",
        tone: "rose",
      };
    }
    return {
      svgStatus: `${lab.systemAuditStatus} (${lab.overallLabScorePct}%)`,
      cardBadge: `${lab.systemAuditStatus} ${lab.overallLabScorePct}% · PHASE 13`,
      color: "#fbbf24",
      badgeClass: "bg-amber-400/20 text-amber-300 border border-amber-400/45",
      tone: "amber",
    };
  }

  if (slotId === "INDEPENDENT_VALIDATION_AI") {
    const summary = overview?.validationSummary;
    if (!summary) {
      return {
        svgStatus: overview?.databaseConnected ? "UNVERIFIED" : "OFFLINE",
        cardBadge: `${overview?.databaseConnected ? "UNVERIFIED" : "OFFLINE"} · PHASE 11`,
        color: "#fbbf24",
        badgeClass: "bg-amber-400/20 text-amber-300 border border-amber-400/45",
        tone: "amber",
      };
    }

    if (summary.overallClassification === "VERIFIED") {
      return {
        svgStatus: `VERIFIED (${summary.blindTestsPassed}/${summary.blindTestsTotal})`,
        cardBadge: `VERIFIED ${summary.overallConfidenceScore}% · ${summary.blindTestsPassed}/${summary.blindTestsTotal} BLIND`,
        color: "#34d399",
        badgeClass: "bg-emerald-500/20 text-emerald-300 border border-emerald-500/45",
        tone: "emerald",
      };
    }

    if (summary.overallClassification === "REJECTED") {
      return {
        svgStatus: `REJECTED (${summary.overallConfidenceScore}%)`,
        cardBadge: `REJECTED ${summary.overallConfidenceScore}% · ${summary.anomaliesCount} FLAGS`,
        color: "#fb7185",
        badgeClass: "bg-rose-500/20 text-rose-300 border border-rose-500/45",
        tone: "rose",
      };
    }

    return {
      svgStatus: `INSUFF. EVID. (${summary.overallConfidenceScore}%)`,
      cardBadge: `INSUFF. EVID. ${summary.overallConfidenceScore}% · ${summary.blindTestsPassed}/${summary.blindTestsTotal}`,
      color: "#fbbf24",
      badgeClass: "bg-amber-400/20 text-amber-300 border border-amber-400/45",
      tone: "amber",
    };
  }

  const moduleAudit = overview?.validationReport?.moduleValidations?.find(
    (m) => m.moduleId === slotId
  );

  if (moduleAudit) {
    if (moduleAudit.classification === "VERIFIED") {
      return {
        svgStatus: `VERIFIED (${moduleAudit.confidenceScore}%)`,
        cardBadge: `VERIFIED · ${phaseLabel}`,
        color: "#34d399",
        badgeClass: "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40",
        tone: "emerald",
      };
    }
    if (moduleAudit.classification === "REJECTED") {
      return {
        svgStatus: `REJECTED (${moduleAudit.confidenceScore}%)`,
        cardBadge: `REJECTED · ${phaseLabel}`,
        color: "#fb7185",
        badgeClass: "bg-rose-500/20 text-rose-300 border border-rose-500/45",
        tone: "rose",
      };
    }
    return {
      svgStatus: `INSUFF. EVID.`,
      cardBadge: `INSUFF. EVID. · ${phaseLabel}`,
      color: "#fbbf24",
      badgeClass: "bg-amber-400/20 text-amber-300 border border-amber-400/45",
      tone: "amber",
    };
  }

  if (overview && !overview.databaseConnected) {
    return {
      svgStatus: "OFFLINE/LKG",
      cardBadge: `OFFLINE · ${phaseLabel}`,
      color: "#fbbf24",
      badgeClass: "bg-amber-400/20 text-amber-300 border border-amber-400/45",
      tone: "amber",
    };
  }

  return {
    svgStatus: "ONLINE",
    cardBadge: `ONLINE · ${phaseLabel}`,
    color: "#22d3ee",
    badgeClass: "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40",
    tone: "cyan",
  };
}

export default function MkMasterAiBrain({
  lessons = [],
  openTestingLabTrigger = 0,
}: MkMasterAiBrainProps) {
  const [overview, setOverview] = useState<MasterBrainOverview | null>(null);
  const [selectedSymbol, setSelectedSymbol] = useState<string>("ALL");
  const [loading, setLoading] = useState<boolean>(true);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [testingLabOpen, setTestingLabOpen] = useState<boolean>(false);
  const [portalReady, setPortalReady] = useState<boolean>(false);
  const [liveLabReport, setLiveLabReport] = useState<AiTestingLabReport | null>(null);
  const inFlightRef = useRef<boolean>(false);
  const testingLabInlineRef = useRef<HTMLDivElement | null>(null);

  const LKG_BRAIN_KEY = "exness_lkg_master_brain_v1";

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    if (openTestingLabTrigger > 0) {
      setTestingLabOpen(true);
    }
  }, [openTestingLabTrigger]);

  useEffect(() => {
    if (overview?.testingLabReport) {
      setLiveLabReport(overview.testingLabReport);
    }
  }, [overview?.testingLabReport]);

  useEffect(() => {
    if (!testingLabOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTestingLabOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [testingLabOpen]);

  const handleTestingLabReportChange = useCallback((next: AiTestingLabReport) => {
    setLiveLabReport(next);
    setOverview((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        testingLabReport: next,
        testingLabSummary: {
          status: "ACTIVE_READ_ONLY",
          modulesTestedCount: next.moduleTests.length,
          modulesPassedCount: next.moduleTests.filter((m) => m.verdict === "PASS").length,
          modulesFailedCount: next.moduleTests.filter((m) => m.verdict === "FAIL").length,
          modulesDegradedCount: next.moduleTests.filter((m) => m.verdict === "DEGRADED").length,
          modulesInsufficientCount: next.moduleTests.filter(
            (m) => m.verdict === "INSUFFICIENT_EVIDENCE"
          ).length,
          offlineSuitesPassedCount: next.offlineTests.filter((o) => o.verdict === "PASS").length,
          offlineSuitesTotalCount: next.offlineTests.length,
          overallLabScorePct: next.performanceMetrics.overallLabScorePct,
          systemAuditStatus: next.systemAudit.overallVerdict,
          demoModeLocked: true,
          autoActivationBlocked: true,
          retrievalLatencyMs: next.retrievalLatencyMs,
        },
      };
    });
  }, []);

  const handleSlotCardClick = useCallback((slotId: string) => {
    if (slotId === "AI_TESTING_LAB") {
      setTestingLabOpen(true);
      return;
    }
    const target = document.getElementById(`phase-panel-${slotId}`);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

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
        signal: AbortSignal.timeout(25_000),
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
            if (parsed && parsed.integritySummary && parsed.genuineActivity) {
              setOverview((prev) =>
                prev ?? {
                  ...parsed,
                  isStale: true,
                  staleReason: msg,
                }
              );
            }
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
          const parsed = JSON.parse(cached) as MasterBrainOverview;
          if (parsed && parsed.integritySummary && parsed.genuineActivity) {
            setOverview(parsed);
            setLoading(false);
          }
        }
      } catch {
        // Ignore malformed cache
      }
    }
    void loadMasterBrain(selectedSymbol, false);
  }, [loadMasterBrain, selectedSymbol]);

  const effectiveModuleSlots = useMemo(() => {
    const incoming = Array.isArray(overview?.moduleSlots) ? overview.moduleSlots : [];
    const byId = new Map(incoming.map((slot) => [slot.id, slot]));
    return MASTER_BRAIN_MODULE_SLOTS.map((baseSlot) => byId.get(baseSlot.id) ?? baseSlot);
  }, [overview?.moduleSlots]);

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

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="brain-open-testing-lab-btn"
            onClick={() => setTestingLabOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/50 shadow-lg shadow-cyan-500/10 transition"
          >
            <FlaskConical className="w-3.5 h-3.5 text-cyan-300" />
            Open Testing Lab
          </button>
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
          {(() => {
            const valStatus = resolveModuleVerificationStatus(
              "INDEPENDENT_VALIDATION_AI",
              overview,
              loading,
              errorText
            );
            const kbStatus = resolveModuleVerificationStatus(
              "PERMANENT_KNOWLEDGE_BANK",
              overview,
              loading,
              errorText
            );
            const labStatus = resolveModuleVerificationStatus(
              "AI_TESTING_LAB",
              overview,
              loading,
              errorText
            );
            return (
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  Neural Architecture Topology
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${labStatus.badgeClass}`}>
                    Testing Lab: {labStatus.svgStatus}
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${valStatus.badgeClass}`}>
                    Validation: {valStatus.svgStatus}
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${kbStatus.badgeClass}`}>
                    Knowledge Bank: {kbStatus.svgStatus}
                  </span>
                </div>
              </div>
            );
          })()}

          <div className="relative flex items-center justify-center py-1">
            <svg
              viewBox="-76 0 582 402"
              className="w-full max-w-[560px] h-auto select-none"
              role="img"
              aria-label="Animated digital neural brain network with AI Testing Laboratory, Independent Validation AI, and Permanent Knowledge Bank nodes"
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
                const isKnowledgeBankConduit =
                  np.id === "p48" ||
                  np.id === "p49" ||
                  np.id === "p50" ||
                  np.id === "p51" ||
                  np.id === "p52" ||
                  np.id === "p53";
                const isValidationConduit =
                  np.id === "p39" ||
                  np.id === "p40" ||
                  np.id === "p41" ||
                  np.id === "p42" ||
                  np.id === "p43" ||
                  np.id === "p44" ||
                  np.id === "p45" ||
                  np.id === "p46" ||
                  np.id === "p47";
                const isActiveConduit =
                  isKnowledgeBankConduit ||
                  isValidationConduit ||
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
                const isLabConduit =
                  np.id === "p54" ||
                  np.id === "p55" ||
                  np.id === "p56" ||
                  np.id === "p57" ||
                  np.id === "p58" ||
                  np.id === "p59";
                const valColor = resolveModuleVerificationStatus(
                  "INDEPENDENT_VALIDATION_AI",
                  overview,
                  loading,
                  errorText
                ).color;
                const kbColor = resolveModuleVerificationStatus(
                  "PERMANENT_KNOWLEDGE_BANK",
                  overview,
                  loading,
                  errorText
                ).color;
                const labColor = resolveModuleVerificationStatus(
                  "AI_TESTING_LAB",
                  overview,
                  loading,
                  errorText
                ).color;
                const conduitStroke = isLabConduit
                  ? labColor
                  : isKnowledgeBankConduit
                  ? kbColor
                  : isValidationConduit
                  ? valColor
                  : np.stroke;
                const conduitParticle = isLabConduit
                  ? labColor
                  : isKnowledgeBankConduit
                  ? kbColor
                  : isValidationConduit
                  ? valColor
                  : np.particleColor;
                const isHighlighted =
                  isKnowledgeBankConduit || isValidationConduit || isLabConduit;
                return (
                  <g key={np.id}>
                    <path
                      id={np.id}
                      d={np.d}
                      fill="none"
                      stroke={conduitStroke}
                      strokeWidth={isHighlighted ? "2.4" : isActiveConduit ? "2.1" : "1.35"}
                      strokeOpacity={isHighlighted ? "0.9" : isActiveConduit ? "0.8" : "0.42"}
                      strokeDasharray={isHighlighted ? "5 3" : undefined}
                      strokeLinecap="round"
                      filter={isActiveConduit ? "url(#neonGlow)" : undefined}
                    />
                    <circle
                      r={isHighlighted ? "3.4" : isActiveConduit ? "3.1" : "2.6"}
                      fill={conduitParticle}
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
                      <circle
                        r={isHighlighted ? "2.8" : "2.4"}
                        fill="#fbbf24"
                        filter="url(#neonGlow)"
                      >
                        <animateMotion dur="2.3s" begin="1.0s" repeatCount="indefinite">
                          <mpath href={`#${np.id}`} />
                        </animateMotion>
                      </circle>
                    )}
                  </g>
                );
              })}

              {/* Illuminated Cortical & Satellite Nodes (Actual Verified Status) */}
              {CORTICAL_NODES.map((node, idx) => {
                const resolved = node.slotId
                  ? resolveModuleVerificationStatus(node.slotId, overview, loading, errorText)
                  : null;
                const nodeColor = resolved ? resolved.color : node.defaultColor;
                const isValNode = node.slotId === "INDEPENDENT_VALIDATION_AI";
                const isKbNode = node.slotId === "PERMANENT_KNOWLEDGE_BANK";
                const isLabNode = node.slotId === "AI_TESTING_LAB";
                const isRingNode = isValNode || isKbNode || isLabNode;
                return (
                  <g
                    key={`${node.cx}-${node.cy}-${idx}`}
                    className={node.slotId ? "cursor-pointer" : undefined}
                    role={node.slotId ? "button" : undefined}
                    tabIndex={node.slotId ? 0 : undefined}
                    onClick={
                      node.slotId
                        ? () => handleSlotCardClick(node.slotId!)
                        : undefined
                    }
                    onKeyDown={
                      node.slotId
                        ? (e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleSlotCardClick(node.slotId!);
                            }
                          }
                        : undefined
                    }
                  >
                    {node.slotId && (
                      <>
                        <title>
                          {isLabNode
                            ? "Click to open AI Intelligence Testing Laboratory"
                            : `Click to jump to ${node.label || node.slotId}`}
                        </title>
                        <circle
                          cx={node.cx}
                          cy={node.cy}
                          r={34}
                          fill="transparent"
                        />
                      </>
                    )}
                    {isRingNode && (
                      <circle
                        cx={node.cx}
                        cy={node.cy}
                        r={15}
                        fill="none"
                        stroke={nodeColor}
                        strokeWidth="1.4"
                        strokeOpacity="0.65"
                        strokeDasharray="3 3"
                      >
                        <animateTransform
                          attributeName="transform"
                          type="rotate"
                          from={`0 ${node.cx} ${node.cy}`}
                          to={`360 ${node.cx} ${node.cy}`}
                          dur={isKbNode ? "12s" : "10s"}
                          repeatCount="indefinite"
                        />
                      </circle>
                    )}
                    <circle
                      cx={node.cx}
                      cy={node.cy}
                      r={node.r + 4}
                      fill={nodeColor}
                      fillOpacity={isRingNode ? "0.24" : "0.16"}
                    >
                      <animate
                        attributeName="r"
                        values={`${node.r + 2};${node.r + (isRingNode ? 9 : 7)};${node.r + 2}`}
                        dur={`${2.6 + (idx % 4) * 0.5}s`}
                        repeatCount="indefinite"
                      />
                      <animate
                        attributeName="fill-opacity"
                        values="0.28;0.06;0.28"
                        dur={`${2.6 + (idx % 4) * 0.5}s`}
                        repeatCount="indefinite"
                      />
                    </circle>
                    <circle
                      cx={node.cx}
                      cy={node.cy}
                      r={node.r}
                      fill={nodeColor}
                      stroke={isRingNode ? "#ffffff" : undefined}
                      strokeWidth={isRingNode ? "1" : undefined}
                      filter="url(#neonGlow)"
                    />
                    {node.label && node.labelPlacement === "split-right" ? (
                      <g>
                        <text
                          x={node.cx}
                          y={node.cy - 28}
                          textAnchor="middle"
                          fill="#f8fafc"
                          fontSize="9"
                          fontFamily="monospace"
                          fontWeight="800"
                        >
                          {node.label}
                        </text>
                        <text
                          x={node.cx}
                          y={node.cy - 18}
                          textAnchor="middle"
                          fill="#f8fafc"
                          fontSize="9"
                          fontFamily="monospace"
                          fontWeight="800"
                        >
                          {node.subLabel}
                        </text>
                        {resolved && (
                          <text
                            x={node.cx}
                            y={node.cy + 24}
                            textAnchor="middle"
                            fill={nodeColor}
                            fontSize="8.2"
                            fontFamily="monospace"
                            fontWeight="800"
                          >
                            {resolved.svgStatus}
                          </text>
                        )}
                      </g>
                    ) : node.label && node.labelPlacement === "bottom" ? (
                      <g>
                        <text
                          x={node.cx}
                          y={node.cy + 22}
                          textAnchor="middle"
                          fill="#f8fafc"
                          fontSize="9.2"
                          fontFamily="monospace"
                          fontWeight="800"
                        >
                          {node.label}
                        </text>
                        {resolved && (
                          <text
                            x={node.cx}
                            y={node.cy + 34}
                            textAnchor="middle"
                            fill={nodeColor}
                            fontSize="8.2"
                            fontFamily="monospace"
                            fontWeight="800"
                          >
                            {resolved.svgStatus}
                          </text>
                        )}
                      </g>
                    ) : node.label ? (
                      <g>
                        <text
                          x={node.cx}
                          y={node.cy - 12}
                          textAnchor="middle"
                          fill="#cbd5e1"
                          fontSize="8.8"
                          fontFamily="monospace"
                          fontWeight="700"
                        >
                          {node.label}
                        </text>
                        {resolved && (
                          <text
                            x={node.cx}
                            y={node.cy + 15}
                            textAnchor="middle"
                            fill={nodeColor}
                            fontSize="7.5"
                            fontFamily="monospace"
                            fontWeight="800"
                          >
                            {resolved.svgStatus}
                          </text>
                        )}
                      </g>
                    ) : null}
                  </g>
                );
              })}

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
              Validation:{" "}
              <strong
                style={{
                  color: resolveModuleVerificationStatus(
                    "INDEPENDENT_VALIDATION_AI",
                    overview,
                    loading,
                    errorText
                  ).color,
                }}
              >
                {
                  resolveModuleVerificationStatus(
                    "INDEPENDENT_VALIDATION_AI",
                    overview,
                    loading,
                    errorText
                  ).svgStatus
                }
              </strong>
            </span>
            <span>
              Query Latency:{" "}
              <strong className="text-cyan-300">
                {overview?.genuineActivity?.queryDurationMs ?? "—"} ms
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
                {overview?.integritySummary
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
            {overview && Array.isArray(overview.symbolBreakdown) && overview.symbolBreakdown.length > 0 && (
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
                {overview?.genuineActivity?.latestExperienceClosedAt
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
                {overview?.genuineActivity?.healthCheckedAt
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
            12 Active Read-Only Modules (Master Brain + Memory AI + Market Research AI + Critic AI + Strategy Research AI + Simulation AI + Learning AI + AI Council + Meta-Learning AI + Independent Validation AI + Permanent Knowledge Bank + AI Intelligence Testing Laboratory)
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {effectiveModuleSlots.map((slot) => {
            const isActive = slot.status === "ACTIVE_READ_ONLY";
            const isTestingLab = slot.id === "AI_TESTING_LAB";
            const liveStatus = isActive
              ? resolveModuleVerificationStatus(slot.id, overview, loading, errorText)
              : null;
            const cardBorderTone = isTestingLab
              ? "bg-cyan-500/15 border-cyan-400/70 hover:border-cyan-300 hover:bg-cyan-500/20 shadow-lg shadow-cyan-500/15 cursor-pointer"
              : liveStatus?.tone === "rose"
              ? "bg-rose-500/10 border-rose-400/55 hover:border-rose-300 shadow-lg shadow-rose-500/10 cursor-pointer"
              : liveStatus?.tone === "amber"
              ? "bg-amber-400/15 border-amber-400/55 hover:border-amber-300 shadow-lg shadow-amber-400/10 cursor-pointer"
              : liveStatus?.tone === "emerald"
              ? "bg-emerald-500/10 border-emerald-400/50 hover:border-emerald-300 shadow-lg shadow-emerald-500/10 cursor-pointer"
              : liveStatus?.tone === "cyan"
              ? "bg-cyan-500/10 border-cyan-400/50 hover:border-cyan-300 shadow-lg shadow-cyan-500/10 cursor-pointer"
              : "bg-[#070b16]/85 border-slate-800/90";
            return (
              <button
                key={slot.id}
                type="button"
                onClick={() => handleSlotCardClick(slot.id)}
                data-module-card={slot.id}
                className={`text-left w-full rounded-xl p-3 border transition ${cardBorderTone}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                    {isTestingLab && <FlaskConical className="w-3.5 h-3.5 text-cyan-300 shrink-0" />}
                    {slot.name}
                  </span>
                  <span
                    className={`shrink-0 px-1.5 py-0.5 rounded text-[9px] font-mono font-extrabold ${
                      liveStatus
                        ? liveStatus.badgeClass
                        : "bg-slate-800 text-cyan-300 border border-slate-700"
                    }`}
                  >
                    {liveStatus ? liveStatus.cardBadge : "UPCOMING MODULE"}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5 leading-snug">
                  {slot.purpose}
                </p>
                <div className="flex items-center justify-between gap-2 mt-2">
                  <span
                    className="text-[10px] font-mono text-slate-500 truncate"
                    title={slot.integrationContract}
                  >
                    {slot.integrationContract}
                  </span>
                  {isTestingLab ? (
                    <span className="shrink-0 px-2 py-0.5 rounded-md text-[10px] font-mono font-extrabold bg-cyan-500/25 text-cyan-200 border border-cyan-400/50">
                      Open Testing Lab →
                    </span>
                  ) : isActive ? (
                    <span className="shrink-0 text-[10px] font-mono text-slate-400">
                      View Panel →
                    </span>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* PHASE 3: ADVANCED MEMORY AI RESEARCH PANEL (Connected Read-Only to Master Brain) */}
      <div id="phase-panel-MEMORY_AI">
        <MemoryAiResearchPanel
          selectedSymbol={selectedSymbol}
          initialReport={overview?.memoryAiReport ?? null}
        />
      </div>

      {/* PHASE 4: MARKET RESEARCH AI PANEL (Connected Read-Only to Master Brain & Memory AI) */}
      <div id="phase-panel-MARKET_RESEARCH_AI">
        <MarketResearchAiPanel
          selectedSymbol={selectedSymbol}
          initialReport={overview?.marketResearchReport ?? null}
        />
      </div>

      {/* PHASE 5: ADVANCED CRITIC AI PANEL (Independent Audit of Master Brain, Memory AI, Market Research AI & Simulations) */}
      <div id="phase-panel-CRITIC_AI">
        <CriticAiPanel
          selectedSymbol={selectedSymbol}
          initialReport={overview?.criticReport ?? null}
        />
      </div>

      {/* PHASE 6: STRATEGY RESEARCH AI PANEL (Educational Historical Research, Bias & Synthetic Methodology Lab) */}
      <div id="phase-panel-STRATEGY_RESEARCH_AI">
        <StrategyResearchAiPanel
          selectedSymbol={selectedSymbol}
          initialReport={overview?.strategyResearchReport ?? null}
        />
      </div>

      {/* PHASE 7: ADVANCED SIMULATION AI PANEL (Offline Synthetic Monte Carlo & Perturbation Stress Lab) */}
      <div id="phase-panel-SIMULATION_AI">
        <SimulationAiPanel initialReport={overview?.simulationReport ?? null} />
      </div>

      {/* PHASE 8: ADVANCED LEARNING AI PANEL (Read-Only Evidence Evaluator, Contradiction & Decay Auditor) */}
      <div id="phase-panel-LEARNING_AI">
        <LearningAiPanel
          selectedSymbol={selectedSymbol}
          initialReport={overview?.learningReport ?? null}
        />
      </div>

      {/* PHASE 9: ADVANCED AI COUNCIL PANEL (Multi-Agent Evidence-Weighted Deliberation Board) */}
      <div id="phase-panel-AI_COUNCIL">
        <AiCouncilPanel
          selectedSymbol={selectedSymbol}
          initialReport={overview?.councilReport ?? null}
        />
      </div>

      {/* PHASE 10: ADVANCED META-LEARNING AI PANEL (Read-Only Research Quality Auditor) */}
      <div id="phase-panel-META_LEARNING_AI">
        <MetaLearningAiPanel
          selectedSymbol={selectedSymbol}
          initialReport={overview?.metaLearningReport ?? null}
        />
      </div>

      {/* PHASE 11: ADVANCED INDEPENDENT VALIDATION AI PANEL (Blind & Anti-Groupthink Auditor) */}
      <div id="phase-panel-INDEPENDENT_VALIDATION_AI">
        <IndependentValidationPanel
          selectedSymbol={selectedSymbol}
          initialReport={overview?.validationReport ?? null}
        />
      </div>

      {/* PHASE 12: ADVANCED PERMANENT KNOWLEDGE BANK PANEL */}
      <div id="phase-panel-PERMANENT_KNOWLEDGE_BANK">
        <PermanentKnowledgeBankPanel
          selectedSymbol={selectedSymbol}
          initialReport={overview?.knowledgeBankReport ?? null}
        />
      </div>

      {/* PHASE 13: ADVANCED AI INTELLIGENCE TESTING LABORATORY PANEL */}
      <div id="phase-panel-AI_TESTING_LAB" ref={testingLabInlineRef}>
        <AiTestingLabPanel
          selectedSymbol={selectedSymbol}
          initialReport={liveLabReport ?? overview?.testingLabReport ?? null}
          onReportChange={handleTestingLabReportChange}
        />
      </div>

      {/* DEDICATED INTERACTIVE AI INTELLIGENCE TESTING LABORATORY MODAL (Portaled to document.body) */}
      {testingLabOpen &&
        portalReady &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-label="Dedicated AI Intelligence Testing Laboratory"
            onClick={(e) => {
              if (e.target === e.currentTarget) setTestingLabOpen(false);
            }}
          >
            <div className="relative w-full max-w-6xl max-h-[92vh] overflow-y-auto rounded-2xl border border-cyan-500/50 bg-[#040814] shadow-2xl shadow-cyan-500/20 p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <FlaskConical className="w-4 h-4 text-cyan-300" />
                  <span className="text-xs sm:text-sm font-extrabold text-white">
                    Dedicated AI Intelligence Testing Laboratory
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                    OFFLINE &amp; EDUCATIONAL · DEMO LOCKED
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTestingLabOpen(false);
                      testingLabInlineRef.current?.scrollIntoView({
                        behavior: "smooth",
                        block: "start",
                      });
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                    Inline View
                  </button>
                  <button
                    type="button"
                    onClick={() => setTestingLabOpen(false)}
                    aria-label="Close Testing Laboratory"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border border-rose-500/40"
                  >
                    <X className="w-3.5 h-3.5" />
                    Close
                  </button>
                </div>
              </div>

              <TestingLabModalErrorBoundary
                onRetry={() => void loadMasterBrain(selectedSymbol, true)}
              >
                <AiTestingLabPanel
                  isModal
                  selectedSymbol={selectedSymbol}
                  initialReport={liveLabReport ?? overview?.testingLabReport ?? null}
                  onReportChange={handleTestingLabReportChange}
                />
              </TestingLabModalErrorBoundary>
            </div>
          </div>,
          document.body
        )}
    </section>
  );
}
