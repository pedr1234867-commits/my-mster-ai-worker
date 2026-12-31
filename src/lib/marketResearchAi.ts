import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getServerSupabase } from "@/lib/store";
import {
  noStoreFetch,
  SUPABASE_PUBLIC_ANON_KEY,
  SUPABASE_PUBLIC_URL,
} from "@/lib/supabaseClient";
import { runMemoryAiResearch } from "@/lib/memoryAi";

let cachedAnonSupabase: SupabaseClient | null = null;

function getReadOnlySupabase(): SupabaseClient | null {
  const serviceClient = getServerSupabase();
  if (serviceClient) return serviceClient;
  const url = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    SUPABASE_PUBLIC_URL
  ).trim();
  const key = (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || SUPABASE_PUBLIC_ANON_KEY
  ).trim();
  if (!url || !key || url.includes("your-project-id")) return null;
  if (!cachedAnonSupabase) {
    cachedAnonSupabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: noStoreFetch },
    });
  }
  return cachedAnonSupabase;
}
import type {
  MarketConditionComparisonRow,
  MarketRegimeSummary,
  MarketRegimeType,
  MarketResearchDataQualityIssue,
  MarketResearchExperienceSample,
  MarketResearchQuery,
  MarketResearchReport,
  MarketSessionVolatilityBucket,
  MarketVolatilityTier,
  MemoryAiResearchReport,
  ProfitProtectionOfflineScenario,
  PullbackReversalAnalysis,
} from "@/types/system";

/**
 * PHASE 4 — MARKET RESEARCH AI (Strictly Read-Only Historical Research Engine)
 *
 * Integrated with Master AI Brain and Phase 3 Advanced Memory AI.
 * - Zero actionable trading signals generated.
 * - Zero modifications to Profit Protection, SL/TP settings, execution logic, or strategies.
 * - Zero database writes.
 */

const CONTRACT_MULTIPLIER: Record<string, number> = {
  XAUUSD: 100,
  EURUSD: 100000,
  GBPUSD: 100000,
  BTCUSD: 1,
};

interface RawTradeRow {
  ticket: number;
  symbol: string;
  side: "BUY" | "SELL";
  volume: number;
  entry_price: number;
  close_price: number;
  stop_loss: number | null;
  take_profit: number | null;
  pnl_usd: number;
  result: "WIN" | "LOSS" | "BREAKEVEN";
  close_reason: string | null;
  opened_at: string;
  closed_at: string;
}

interface RawSignalRow {
  id: string;
  symbol: string;
  timeframe: string | null;
  atr_value: number | null;
  rsi_14: number | null;
  ema_20: number | null;
  ema_50: number | null;
  ema_200: number | null;
}

function toNum(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function classifyEmaAlignment(
  ema20: number | null,
  ema50: number | null,
  ema200: number | null
): "BULLISH_STACK" | "BEARISH_STACK" | "MIXED" | "MISSING" {
  if (ema20 === null || ema50 === null || ema200 === null) return "MISSING";
  if (ema20 > ema50 && ema50 > ema200) return "BULLISH_STACK";
  if (ema20 < ema50 && ema50 < ema200) return "BEARISH_STACK";
  return "MIXED";
}

function classifyDirectionVsEma(
  side: "BUY" | "SELL",
  emaAlignment: "BULLISH_STACK" | "BEARISH_STACK" | "MIXED" | "MISSING"
): "ALIGNED" | "COUNTER_TREND" | "NEUTRAL" | "UNVERIFIABLE" {
  if (emaAlignment === "MISSING") return "UNVERIFIABLE";
  if (emaAlignment === "MIXED") return "NEUTRAL";
  if (
    (side === "BUY" && emaAlignment === "BULLISH_STACK") ||
    (side === "SELL" && emaAlignment === "BEARISH_STACK")
  ) {
    return "ALIGNED";
  }
  return "COUNTER_TREND";
}

/**
 * Deterministic seeded PRNG (Mulberry32) so isolated offline sensitivity simulations
 * are 100% reproducible without stochastic drift across requests.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function runOfflineProfitProtectionSensitivity(
  samples: MarketResearchExperienceSample[]
): ProfitProtectionOfflineScenario[] {
  const scenariosConfig = [
    {
      id: "scenario_a_low_reversal",
      title: "Scenario A: Low Reversal Sensitivity",
      assumption: "20% of SL losses reached +1.0R before reversing; 0% of TP wins pulled back mid-run.",
      pSlRev: 0.2,
      slMfeR: 1.0,
      pTpPb: 0.0,
      tpMidR: 1.3,
      tpPbR: 0.5,
      slipR: 0.0,
      slipLabel: "0.00R ideal fill",
    },
    {
      id: "scenario_b_moderate_chop_no_slip",
      title: "Scenario B1: Moderate Chop (Ideal Fill)",
      assumption: "30% of SL losses reached +1.1R before reversing; 20% of TP wins pulled back 0.65R from +1.3R.",
      pSlRev: 0.3,
      slMfeR: 1.1,
      pTpPb: 0.2,
      tpMidR: 1.3,
      tpPbR: 0.65,
      slipR: 0.0,
      slipLabel: "0.00R ideal fill",
    },
    {
      id: "scenario_b_moderate_chop_slip",
      title: "Scenario B2: Moderate Chop + 0.15R Slippage",
      assumption: "Same mid-trade chop as B1 with 0.15R adverse execution/spread slippage on trailed or BE exits.",
      pSlRev: 0.3,
      slMfeR: 1.1,
      pTpPb: 0.2,
      tpMidR: 1.3,
      tpPbR: 0.65,
      slipR: 0.15,
      slipLabel: "0.15R adverse spread/fill slippage",
    },
    {
      id: "scenario_c_high_chop_slip",
      title: "Scenario C: High Chop + 0.15R Slippage",
      assumption: "40% of SL losses reached +1.2R before reversing; 35% of TP wins pulled back 0.75R from +1.35R.",
      pSlRev: 0.4,
      slMfeR: 1.2,
      pTpPb: 0.35,
      tpMidR: 1.35,
      tpPbR: 0.75,
      slipR: 0.15,
      slipLabel: "0.15R adverse spread/fill slippage",
    },
  ];

  const TRIALS = 400;

  return scenariosConfig.map((cfg) => {
    const rng = mulberry32(42);
    let sumBaseline = 0;
    let sumFixed10 = 0;
    let sumBe1R = 0;
    let sumRTrail = 0;

    for (let trial = 0; trial < TRIALS; trial++) {
      for (const s of samples) {
        const r1 = s.risk1RUsd > 0 ? s.risk1RUsd : Math.abs(s.pnlUsd);
        const actual = s.pnlUsd;
        sumBaseline += actual;

        const isCb = s.closeReason.includes("CIRCUIT_BREAKER");
        const isTrailWin =
          s.outcome === "WIN" && s.closeReason.toLowerCase().includes("[sl");
        const isTp =
          s.outcome === "WIN" && s.closeReason.toLowerCase().includes("[tp");

        if (isCb) {
          sumFixed10 += actual;
          sumBe1R += actual;
          sumRTrail += actual;
          continue;
        }

        if (isTrailWin) {
          sumFixed10 += actual;
          sumBe1R += Math.max(0, -cfg.slipR * r1);
          sumRTrail += Math.max(0, 0.5 * 1.43 * r1 - cfg.slipR * r1);
          continue;
        }

        if (s.outcome === "LOSS") {
          const hitMfe = rng() < cfg.pSlRev;
          if (!hitMfe) {
            sumFixed10 += actual;
            sumBe1R += actual;
            sumRTrail += actual;
          } else {
            const peakUsd = cfg.slMfeR * r1;
            sumFixed10 +=
              peakUsd >= 10.0 ? 0.5 * peakUsd - cfg.slipR * r1 : actual;
            sumBe1R += 0 - cfg.slipR * r1;
            sumRTrail += 0.5 * peakUsd - cfg.slipR * r1;
          }
          continue;
        }

        if (isTp) {
          const pulledBack = rng() < cfg.pTpPb;
          if (!pulledBack) {
            sumFixed10 += actual;
            sumBe1R += actual;
            sumRTrail += actual;
          } else {
            const peakUsd = cfg.tpMidR * r1;
            const retraceLow = (cfg.tpMidR - cfg.tpPbR) * r1;
            if (peakUsd >= 10.0 && retraceLow <= 0.5 * peakUsd) {
              sumFixed10 += 0.5 * peakUsd - cfg.slipR * r1;
            } else {
              sumFixed10 += actual;
            }
            sumBe1R += retraceLow <= 0 ? 0 - cfg.slipR * r1 : actual;
            sumRTrail +=
              retraceLow <= 0.5 * peakUsd
                ? 0.5 * peakUsd - cfg.slipR * r1
                : actual;
          }
        } else {
          sumFixed10 += actual;
          sumBe1R += actual;
          sumRTrail += actual;
        }
      }
    }

    return {
      scenarioId: cfg.id,
      title: cfg.title,
      assumption: cfg.assumption,
      slippageAssumption: cfg.slipLabel,
      actualBaselineUsd: Number((sumBaseline / TRIALS).toFixed(2)),
      currentFixed10Usd50PctUsd: Number((sumFixed10 / TRIALS).toFixed(2)),
      breakEvenAt1RUsd: Number((sumBe1R / TRIALS).toFixed(2)),
      rTrail50PctAt1RUsd: Number((sumRTrail / TRIALS).toFixed(2)),
      epistemicTag: "UNCERTAIN_HYPOTHESIS",
    };
  });
}

export async function runMarketResearchAi(
  query: MarketResearchQuery = {},
  injectedMemoryReport?: MemoryAiResearchReport
): Promise<MarketResearchReport> {
  const startedAt = Date.now();
  const normalizedSymbol =
    query.symbol && query.symbol !== "ALL"
      ? query.symbol.trim().toUpperCase()
      : undefined;
  const normalizedSession =
    query.sessionTag && query.sessionTag !== "ALL"
      ? query.sessionTag.trim().toUpperCase()
      : undefined;

  const sb = query.offlineOnly ? null : getReadOnlySupabase();

  const resolvedMemoryReport = injectedMemoryReport
    ? injectedMemoryReport
    : await runMemoryAiResearch({
        symbol: normalizedSymbol,
        sessionTag: normalizedSession,
        limit: 200,
      });

  const neededSignalIds = Array.from(
    new Set(
      resolvedMemoryReport.episodicMemories
        .map((m) =>
          typeof m.experience.market_conditions?.signal_id === "string"
            ? m.experience.market_conditions.signal_id
            : null
        )
        .filter((id): id is string => Boolean(id))
    )
  );

  const [memoryAiReport, tradesResp, signalsResp] = await Promise.all([
    Promise.resolve(resolvedMemoryReport),
    sb
      ? sb
          .from("trade_history")
          .select(
            "ticket,symbol,side,volume,entry_price,close_price,stop_loss,take_profit,pnl_usd,result,close_reason,opened_at,closed_at"
          )
          .order("closed_at", { ascending: false })
          .limit(250)
      : Promise.resolve({ data: null, error: null }),
    sb && neededSignalIds.length > 0
      ? sb
          .from("signals")
          .select("id,symbol,timeframe,atr_value,rsi_14,ema_20,ema_50,ema_200")
          .in("id", neededSignalIds)
      : Promise.resolve({ data: null, error: null }),
  ]);

  const tradesByTicket = new Map<number, RawTradeRow>();
  for (const raw of (tradesResp.data || []) as RawTradeRow[]) {
    tradesByTicket.set(Number(raw.ticket), {
      ...raw,
      ticket: Number(raw.ticket),
      volume: Number(raw.volume),
      entry_price: Number(raw.entry_price),
      close_price: Number(raw.close_price),
      stop_loss: raw.stop_loss !== null ? Number(raw.stop_loss) : null,
      take_profit: raw.take_profit !== null ? Number(raw.take_profit) : null,
      pnl_usd: Number(raw.pnl_usd),
    });
  }

  const signalsById = new Map<string, RawSignalRow>();
  for (const sig of (signalsResp.data || []) as RawSignalRow[]) {
    signalsById.set(sig.id, sig);
  }

  // First pass: collect per-symbol SL-distance % values to establish empirical volatility medians
  const slPctBySymbol = new Map<string, number[]>();
  for (const item of memoryAiReport.episodicMemories) {
    const exp = item.experience;
    if (exp.entry_price > 0 && exp.stop_loss !== null) {
      const pct = (Math.abs(exp.entry_price - exp.stop_loss) / exp.entry_price) * 100;
      const arr = slPctBySymbol.get(exp.symbol) ?? [];
      arr.push(pct);
      slPctBySymbol.set(exp.symbol, arr);
    }
  }
  const medianSlPctBySymbol = new Map<string, number>();
  for (const [sym, arr] of Array.from(slPctBySymbol.entries())) {
    medianSlPctBySymbol.set(sym, computeMedian(arr));
  }

  // Second pass: classify every experience deterministically
  const allSamples: MarketResearchExperienceSample[] =
    memoryAiReport.episodicMemories.map((item) => {
      const exp = item.experience;
      const mc = (exp.market_conditions || {}) as Record<string, unknown>;
      const tradeRow = tradesByTicket.get(exp.trade_ticket);
      const linkedSig = item.evidence.signalId
        ? signalsById.get(item.evidence.signalId)
        : undefined;

      const atrValue =
        toNum(mc.atr_value) ?? toNum(linkedSig?.atr_value) ?? null;
      const rsi14 = toNum(mc.rsi_14) ?? toNum(linkedSig?.rsi_14) ?? null;
      const ema20 = toNum(mc.ema_20) ?? toNum(linkedSig?.ema_20) ?? null;
      const ema50 = toNum(mc.ema_50) ?? toNum(linkedSig?.ema_50) ?? null;
      const ema200 = toNum(mc.ema_200) ?? toNum(linkedSig?.ema_200) ?? null;

      const slDistancePct =
        exp.entry_price > 0 && exp.stop_loss !== null
          ? Number(
              (
                (Math.abs(exp.entry_price - exp.stop_loss) / exp.entry_price) *
                100
              ).toFixed(4)
            )
          : null;

      const medSlPct = medianSlPctBySymbol.get(exp.symbol) ?? 0;
      let volatilityTier: MarketVolatilityTier = "UNKNOWN";
      if (slDistancePct !== null && medSlPct > 0) {
        if (slDistancePct >= medSlPct * 1.2) {
          volatilityTier = "HIGH";
        } else if (slDistancePct <= medSlPct * 0.8) {
          volatilityTier = "LOW";
        } else {
          volatilityTier = "NORMAL";
        }
      }

      const emaAlignment = classifyEmaAlignment(ema20, ema50, ema200);
      const directionVsEma = classifyDirectionVsEma(exp.side, emaAlignment);

      // Deterministic regime classification
      let regime: MarketRegimeType = "UNCERTAIN";
      if (rsi14 === null && emaAlignment === "MISSING" && slDistancePct === null) {
        regime = "UNCERTAIN";
      } else if (volatilityTier === "HIGH") {
        regime = "VOLATILE";
      } else if (
        emaAlignment === "BULLISH_STACK" ||
        emaAlignment === "BEARISH_STACK" ||
        (rsi14 !== null && (rsi14 >= 58 || rsi14 <= 42))
      ) {
        regime = "TRENDING";
      } else if (
        rsi14 !== null &&
        rsi14 > 42 &&
        rsi14 < 58 &&
        (emaAlignment === "MIXED" || emaAlignment === "MISSING")
      ) {
        regime = "RANGING";
      } else {
        regime = "UNCERTAIN";
      }

      const mult = CONTRACT_MULTIPLIER[exp.symbol] ?? 1;
      const dpu = mult * (exp.volume || 0.01);
      const risk1RUsd =
        exp.stop_loss !== null
          ? Number((Math.abs(exp.entry_price - exp.stop_loss) * dpu).toFixed(2))
          : Math.abs(exp.pnl_usd);
      const plannedTp2RUsd =
        exp.take_profit !== null
          ? Number((Math.abs(exp.take_profit - exp.entry_price) * dpu).toFixed(2))
          : 0;
      const rMultiple =
        risk1RUsd > 0 ? Number((exp.pnl_usd / risk1RUsd).toFixed(2)) : 0;

      const openedMs = exp.opened_at ? Date.parse(exp.opened_at) : NaN;
      const closedMs = exp.closed_at ? Date.parse(exp.closed_at) : NaN;
      const durationMinutes =
        Number.isFinite(openedMs) && Number.isFinite(closedMs) && closedMs >= openedMs
          ? Number(((closedMs - openedMs) / 60000).toFixed(1))
          : 0;

      return {
        tradeTicket: exp.trade_ticket,
        symbol: exp.symbol,
        side: exp.side,
        outcome: exp.outcome,
        pnlUsd: exp.pnl_usd,
        risk1RUsd,
        plannedTp2RUsd,
        rMultiple,
        durationMinutes,
        sessionTag: exp.session_tag || "UNSPECIFIED_SESSION",
        strategyName: exp.strategy_name,
        timeframe: exp.timeframe || "15m",
        closeReason: tradeRow?.close_reason || String(mc.close_reason || ""),
        regime,
        volatilityTier,
        slDistancePct,
        atrValue,
        rsi14,
        emaAlignment,
        directionVsEma,
        evidence: item.evidence,
        epistemicTags: {
          rawMetrics: "VERIFIED_FACT",
          regimeClassification: "AI_INTERPRETATION",
          historicalSensitivity: "UNCERTAIN_HYPOTHESIS",
        },
      };
    });

  // Apply optional regime filter after computing regime classifications
  const filteredSamples = query.regime
    ? allSamples.filter((s) => s.regime === query.regime)
    : allSamples;

  // 1. Regime Summaries
  const REGIMES: MarketRegimeType[] = [
    "TRENDING",
    "RANGING",
    "VOLATILE",
    "UNCERTAIN",
  ];
  const regimeSummaries: MarketRegimeSummary[] = REGIMES.map((regime) => {
    const group = filteredSamples.filter((s) => s.regime === regime);
    const wins = group.filter((s) => s.outcome === "WIN").length;
    const losses = group.filter((s) => s.outcome === "LOSS").length;
    const netPnl = group.reduce((acc, s) => acc + s.pnlUsd, 0);
    const avgDur =
      group.length > 0
        ? group.reduce((acc, s) => acc + s.durationMinutes, 0) / group.length
        : 0;
    const avgR =
      group.length > 0
        ? group.reduce((acc, s) => acc + s.rMultiple, 0) / group.length
        : 0;
    const lowSampleWarning = group.length > 0 && group.length < 3;
    return {
      regime,
      count: group.length,
      wins,
      losses,
      winRatePct:
        group.length > 0 ? Number(((wins / group.length) * 100).toFixed(1)) : 0,
      netPnlUsd: Number(netPnl.toFixed(2)),
      avgDurationMinutes: Number(avgDur.toFixed(1)),
      avgRMultiple: Number(avgR.toFixed(2)),
      lowSampleWarning,
      sampleTickets: group.slice(0, 5).map((g) => g.tradeTicket),
      epistemicTag: lowSampleWarning ? "UNCERTAIN_HYPOTHESIS" : "AI_INTERPRETATION",
    };
  });

  // 2. Session & Volatility Breakdown
  const sessionMap = new Map<string, MarketResearchExperienceSample[]>();
  for (const s of filteredSamples) {
    const arr = sessionMap.get(s.sessionTag) ?? [];
    arr.push(s);
    sessionMap.set(s.sessionTag, arr);
  }
  const sessionVolatility: MarketSessionVolatilityBucket[] = Array.from(
    sessionMap.entries()
  )
    .map(([sessionTag, group]) => {
      const wins = group.filter((s) => s.outcome === "WIN").length;
      const losses = group.filter((s) => s.outcome === "LOSS").length;
      const netPnl = group.reduce((acc, s) => acc + s.pnlUsd, 0);
      const slPcts = group
        .map((s) => s.slDistancePct)
        .filter((x): x is number => x !== null);
      const avgSlDistancePct =
        slPcts.length > 0
          ? Number(
              (slPcts.reduce((a, b) => a + b, 0) / slPcts.length).toFixed(4)
            )
          : null;
      const avgDurationMinutes =
        group.length > 0
          ? Number(
              (
                group.reduce((acc, s) => acc + s.durationMinutes, 0) /
                group.length
              ).toFixed(1)
            )
          : 0;
      const volDist: Record<MarketVolatilityTier, number> = {
        LOW: 0,
        NORMAL: 0,
        HIGH: 0,
        UNKNOWN: 0,
      };
      for (const s of group) {
        volDist[s.volatilityTier] += 1;
      }
      return {
        sessionTag,
        totalTrades: group.length,
        wins,
        losses,
        winRatePct:
          group.length > 0
            ? Number(((wins / group.length) * 100).toFixed(1))
            : 0,
        netPnlUsd: Number(netPnl.toFixed(2)),
        avgSlDistancePct,
        avgDurationMinutes,
        volatilityDistribution: volDist,
        epistemicTag: "VERIFIED_FACT" as const,
      };
    })
    .sort((a, b) => b.totalTrades - a.totalTrades);

  // 3. Comparison of Historical Market Conditions vs Stored Experiences & Active Rules
  const activeRuleCountBySymbol = new Map<string, number>();
  for (const cl of memoryAiReport.semanticClusters) {
    if (cl.dimension === "SYMBOL") {
      activeRuleCountBySymbol.set(cl.label, cl.activeLossRulesCount);
    }
  }
  const condMap = new Map<string, MarketResearchExperienceSample[]>();
  for (const s of filteredSamples) {
    const key = `${s.symbol}|${s.regime}|${s.sessionTag}`;
    const arr = condMap.get(key) ?? [];
    arr.push(s);
    condMap.set(key, arr);
  }
  const conditionComparisons: MarketConditionComparisonRow[] = Array.from(
    condMap.entries()
  )
    .map(([key, group]) => {
      const [symbol, regimeRaw, sessionTag] = key.split("|");
      const regime = regimeRaw as MarketRegimeType;
      const wins = group.filter((s) => s.outcome === "WIN").length;
      const losses = group.filter((s) => s.outcome === "LOSS").length;
      const netPnl = group.reduce((acc, s) => acc + s.pnlUsd, 0);
      const mixed = wins > 0 && losses > 0;
      const alignedCount = group.filter(
        (s) => s.directionVsEma === "ALIGNED"
      ).length;
      const counterCount = group.filter(
        (s) => s.directionVsEma === "COUNTER_TREND"
      ).length;
      return {
        comparisonKey: key,
        symbol,
        regime,
        sessionTag,
        totalTrades: group.length,
        wins,
        losses,
        winRatePct: Number(((wins / group.length) * 100).toFixed(1)),
        netPnlUsd: Number(netPnl.toFixed(2)),
        storedActiveRulesCount: activeRuleCountBySymbol.get(symbol) ?? 0,
        conditionNote: `${alignedCount} EMA-aligned, ${counterCount} counter-trend; ${
          mixed
            ? "mixed WIN/LOSS outcomes observed in stored experiences"
            : wins > 0
            ? "historically positive sample (small-N caution)"
            : "historically losing sample"
        }.`,
        epistemicTag: (mixed || group.length < 3
          ? "UNCERTAIN_HYPOTHESIS"
          : "AI_INTERPRETATION") as "AI_INTERPRETATION" | "UNCERTAIN_HYPOTHESIS",
      };
    })
    .sort((a, b) => b.totalTrades - a.totalTrades);

  // 4. Historical Pullback & Reversal Analysis + Observed Slippage
  let tpHitCount = 0;
  let tpHitNetPnlUsd = 0;
  let trailedSlWinCount = 0;
  let trailedSlWinNetPnlUsd = 0;
  let slHitLossCount = 0;
  let slHitLossNetPnlUsd = 0;
  let circuitBreakerCount = 0;
  let circuitBreakerNetPnlUsd = 0;
  const observedSlSlippageEvents: Array<{
    ticket: number;
    symbol: string;
    slippageUsd: number;
  }> = [];

  for (const s of filteredSamples) {
    const cr = s.closeReason.toLowerCase();
    if (cr.includes("circuit_breaker")) {
      circuitBreakerCount += 1;
      circuitBreakerNetPnlUsd += s.pnlUsd;
    } else if (s.outcome === "WIN" && cr.includes("[tp")) {
      tpHitCount += 1;
      tpHitNetPnlUsd += s.pnlUsd;
    } else if (s.outcome === "WIN" && cr.includes("[sl")) {
      trailedSlWinCount += 1;
      trailedSlWinNetPnlUsd += s.pnlUsd;
    } else {
      slHitLossCount += 1;
      slHitLossNetPnlUsd += s.pnlUsd;
      const tr = tradesByTicket.get(s.tradeTicket);
      if (tr && tr.stop_loss !== null) {
        const mult = CONTRACT_MULTIPLIER[s.symbol] ?? 1;
        const dpu = mult * tr.volume;
        const diff =
          tr.side === "BUY"
            ? tr.close_price - tr.stop_loss
            : tr.stop_loss - tr.close_price;
        const slipUsd = Number((diff * dpu).toFixed(3));
        if (Math.abs(slipUsd) >= 0.01) {
          observedSlSlippageEvents.push({
            ticket: s.tradeTicket,
            symbol: s.symbol,
            slippageUsd: slipUsd,
          });
        }
      }
    }
  }

  const winSamples = filteredSamples.filter((s) => s.outcome === "WIN");
  const lossSamples = filteredSamples.filter((s) => s.outcome === "LOSS");
  const avgWinDurationMin =
    winSamples.length > 0
      ? Number(
          (
            winSamples.reduce((a, s) => a + s.durationMinutes, 0) /
            winSamples.length
          ).toFixed(1)
        )
      : 0;
  const avgLossDurationMin =
    lossSamples.length > 0
      ? Number(
          (
            lossSamples.reduce((a, s) => a + s.durationMinutes, 0) /
            lossSamples.length
          ).toFixed(1)
        )
      : 0;

  const pullbackReversal: PullbackReversalAnalysis = {
    tpHitCount,
    tpHitNetPnlUsd: Number(tpHitNetPnlUsd.toFixed(2)),
    trailedSlWinCount,
    trailedSlWinNetPnlUsd: Number(trailedSlWinNetPnlUsd.toFixed(2)),
    slHitLossCount,
    slHitLossNetPnlUsd: Number(slHitLossNetPnlUsd.toFixed(2)),
    circuitBreakerCount,
    circuitBreakerNetPnlUsd: Number(circuitBreakerNetPnlUsd.toFixed(2)),
    observedSlSlippageEvents,
    avgWinDurationMin,
    avgLossDurationMin,
    intraTradeMfeAvailable: false,
    uncertaintyNote:
      "trade_history and ai_memory_experiences record entry/exit prices only—not intra-trade tick MFE/MAE excursions. Reversal counts prior to final SL/TP exit cannot be observed without broker tick replay.",
  };

  // 5. Offline Research into Premature Exits & Profit Protection Limitations (Descriptive Only)
  const symbolStats = new Map<
    string,
    { total: number; reachable: number; sum1R: number; sum2R: number }
  >();
  for (const s of filteredSamples) {
    const cur = symbolStats.get(s.symbol) ?? {
      total: 0,
      reachable: 0,
      sum1R: 0,
      sum2R: 0,
    };
    cur.total += 1;
    if (s.plannedTp2RUsd >= 10.0) cur.reachable += 1;
    cur.sum1R += s.risk1RUsd;
    cur.sum2R += s.plannedTp2RUsd;
    symbolStats.set(s.symbol, cur);
  }
  const reachableCount = filteredSamples.filter(
    (s) => s.plannedTp2RUsd >= 10.0
  ).length;
  const unreachableCount = filteredSamples.length - reachableCount;

  const profitProtectionResearch = {
    descriptiveDisclaimer:
      "Offline descriptive historical research only. Does NOT recommend, optimize, or modify live Profit Protection, stop-loss parameters, or MT5 execution settings.",
    currentPolicyObserved: {
      activationThresholdUsd: 10.0,
      lockRatio: 0.5,
      totalTrades: filteredSamples.length,
      reachableTpAtOrAbove10Count: reachableCount,
      unreachableTpBelow10Count: unreachableCount,
      unreachablePct:
        filteredSamples.length > 0
          ? Number(((unreachableCount / filteredSamples.length) * 100).toFixed(1))
          : 0,
      bySymbol: Array.from(symbolStats.entries()).map(([symbol, st]) => ({
        symbol,
        total: st.total,
        reachable: st.reachable,
        avgRisk1RUsd: Number((st.sum1R / st.total).toFixed(2)),
        avgPlannedTp2RUsd: Number((st.sum2R / st.total).toFixed(2)),
      })),
    },
    offlineScenarios: runOfflineProfitProtectionSensitivity(filteredSamples),
  };

  // 6. Data Quality & Conflicting Evidence Identification
  const issues: MarketResearchDataQualityIssue[] = [];
  const missingEmaTickets = filteredSamples
    .filter((s) => s.emaAlignment === "MISSING")
    .map((s) => s.tradeTicket);
  if (missingEmaTickets.length > 0) {
    issues.push({
      issueId: "incomplete:missing_ema_stack",
      severity: "WARN",
      category: "INCOMPLETE_DATA",
      title: "Experiences missing EMA 20/50/200 snapshot",
      detail: `${missingEmaTickets.length} of ${filteredSamples.length} historical trade(s) lack full EMA stack values in stored market_conditions/signals, limiting trend-stack verification.`,
      affectedTickets: missingEmaTickets,
      epistemicTag: "VERIFIED_FACT",
    });
  }

  const missingAtrTickets = filteredSamples
    .filter((s) => s.atrValue === null)
    .map((s) => s.tradeTicket);
  if (missingAtrTickets.length > 0) {
    issues.push({
      issueId: "incomplete:missing_atr",
      severity: "INFO",
      category: "INCOMPLETE_DATA",
      title: "Experiences missing explicit ATR(14) value",
      detail: `${missingAtrTickets.length} trade(s) lack stored atr_value; volatility tier fell back to normalized SL-distance %.`,
      affectedTickets: missingAtrTickets,
      epistemicTag: "VERIFIED_FACT",
    });
  }

  issues.push({
    issueId: "unobserved:intra_trade_mfe_mae",
    severity: "INFO",
    category: "UNOBSERVED_TICK_PATH",
    title: "Intra-trade MFE/MAE tick excursions unavailable",
    detail:
      "Closed trade records capture entry and exit only; mid-trade pullback depth and peak unrealized profit are unobserved in stored tables.",
    affectedTickets: [],
    epistemicTag: "VERIFIED_FACT",
  });

  const conflictingBuckets = conditionComparisons.filter(
    (c) => c.wins > 0 && c.losses > 0
  );
  for (const cb of conflictingBuckets.slice(0, 6)) {
    issues.push({
      issueId: `conflict:${cb.comparisonKey}`,
      severity: "INFO",
      category: "CONFLICTING_EVIDENCE",
      title: `Conflicting outcomes in ${cb.symbol} ${cb.regime} (${cb.sessionTag})`,
      detail: `Observed ${cb.wins} WIN(s) and ${cb.losses} LOSS(es) under the same regime/session classification.`,
      affectedTickets: filteredSamples
        .filter(
          (s) =>
            s.symbol === cb.symbol &&
            s.regime === cb.regime &&
            s.sessionTag === cb.sessionTag
        )
        .map((s) => s.tradeTicket),
      epistemicTag: "UNCERTAIN_HYPOTHESIS",
    });
  }

  const unreliableRegimes = regimeSummaries.filter((r) => r.lowSampleWarning);
  for (const ur of unreliableRegimes) {
    issues.push({
      issueId: `unreliable:low_sample:${ur.regime}`,
      severity: "WARN",
      category: "UNRELIABLE_SAMPLE",
      title: `Low historical sample size for ${ur.regime} regime (N=${ur.count})`,
      detail: `Only ${ur.count} experience(s) classified as ${ur.regime}; statistically insufficient for generalization.`,
      affectedTickets: ur.sampleTickets,
      epistemicTag: "UNCERTAIN_HYPOTHESIS",
    });
  }

  const evidenceCovered = filteredSamples.filter(
    (s) =>
      s.evidence.tradeTicket > 0 &&
      Boolean(s.evidence.experienceId) &&
      s.evidence.contentSha256.length === 64
  ).length;
  const evidenceCoveragePct =
    filteredSamples.length > 0
      ? Number(((evidenceCovered / filteredSamples.length) * 100).toFixed(1))
      : 100;

  const incompleteCount = missingEmaTickets.length + missingAtrTickets.length;
  const conflictingCount = conflictingBuckets.length;
  const unreliableCount = unreliableRegimes.length;

  return {
    generatedAt: new Date().toISOString(),
    retrievalLatencyMs: Math.max(1, Date.now() - startedAt),
    mode: "READ_ONLY_RESEARCH",
    demoModeLocked: memoryAiReport.demoModeLocked,
    databaseConnected: memoryAiReport.databaseConnected,
    researchDisclaimer:
      "Read-only historical market research over stored Exness Demo experiences. Zero trading signals generated, zero live execution modifications, and zero claims of future trading accuracy.",
    query: {
      symbol: normalizedSymbol,
      regime: query.regime,
      sessionTag: normalizedSession,
      limit: query.limit,
    },
    totalAnalyzedExperiences: filteredSamples.length,
    evidenceCoveragePct,
    regimeSummaries,
    sessionVolatility,
    conditionComparisons,
    pullbackReversal,
    profitProtectionResearch,
    dataQuality: {
      incompleteCount,
      conflictingCount,
      unreliableCount,
      issues,
    },
    reliabilitySummary: {
      verifiedFactsCount: filteredSamples.length,
      aiInterpretationsCount:
        filteredSamples.length +
        regimeSummaries.filter((r) => r.count > 0).length,
      uncertainHypothesesCount:
        conflictingCount +
        unreliableCount +
        profitProtectionResearch.offlineScenarios.length,
      policyNote:
        "VERIFIED_FACT reflects raw trade prices, durations, outcomes, and recorded slippage; AI_INTERPRETATION reflects deterministic regime/volatility classifications; UNCERTAIN_HYPOTHESIS reflects mixed-outcome regimes, low-N samples, and offline pullback sensitivity models.",
    },
    samples: filteredSamples.slice(0, Math.min(Math.max(query.limit ?? 45, 1), 100)),
  };
}
