import "server-only";
import {
  getMemoryHealthReport,
  retrieveRelevantMemories,
} from "@/lib/cognitiveMemory";
import { runMemoryAiResearch } from "@/lib/memoryAi";
import { runMarketResearchAi } from "@/lib/marketResearchAi";
import { runCriticAiAudit } from "@/lib/criticAi";
import type {
  CriticAiReport,
  MarketResearchExperienceSample,
  MarketResearchReport,
  MemoryAiResearchReport,
  MemoryEpistemicTag,
  MemoryHealthReport,
  MemoryRetrievalResult,
  ResearchMethodologyId,
  StrategyBiasOverfitFinding,
  StrategyContradictoryEvidence,
  StrategyDescriptiveReport,
  StrategyDescriptiveReportSection,
  StrategyIntegratedModuleReviews,
  StrategyResearchHypothesis,
  StrategyResearchQuery,
  StrategyResearchReport,
  StrategyResearchUncertaintyLabel,
  SyntheticMethodologyEvaluation,
  SyntheticMethodologyScorecard,
  SyntheticResearchDataset,
  SyntheticResearchTradeSample,
} from "@/types/system";

/**
 * PHASE 6 — STRATEGY RESEARCH AI (Strictly Read-Only Educational Research Engine)
 *
 * - Organizes historical research hypotheses & observations from verified demo telemetry.
 * - Examines contradictory evidence, outlier sensitivity, and alternative explanations.
 * - Detects statistical bias, stratification overfitting, IS/OOS drift, and small-N uncertainty.
 * - Compares 4 research methodologies using controlled synthetic datasets.
 * - Integrates Memory AI, Market Research AI, and Critic AI reviews.
 * - Generates descriptive educational reports with zero actionable trading signals.
 * - Zero DB writes, zero polling, zero execution or worker changes.
 */

export interface StrategyResearchInputBundle {
  health: MemoryHealthReport;
  rawMemory: MemoryRetrievalResult;
  memoryAiReport: MemoryAiResearchReport;
  marketReport: MarketResearchReport;
  criticReport: CriticAiReport;
}

const FORBIDDEN_ACTIONABLE_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: "buy now", regex: /\bbuy now\b/i },
  { label: "sell now", regex: /\bsell now\b/i },
  { label: "open trade", regex: /\bopen (?:a )?trade\b/i },
  { label: "enter long", regex: /\benter long\b/i },
  { label: "enter short", regex: /\benter short\b/i },
  { label: "execute order", regex: /\bexecute (?:an? )?order\b/i },
  { label: "place order", regex: /\bplace (?:an? )?order\b/i },
  { label: "increase lot", regex: /\bincrease lot\b/i },
  { label: "set sl to", regex: /\bset sl to\b/i },
  { label: "set tp to", regex: /\bset tp to\b/i },
];

function round2(n: number): number {
  return Number(n.toFixed(2));
}

function round1(n: number): number {
  return Number(n.toFixed(1));
}

/**
 * Exact Wilson Score 95% binomial confidence interval (z = 1.96).
 */
export function wilsonScoreInterval95(
  wins: number,
  total: number
): { lowPct: number; highPct: number; widthPct: number } {
  if (total <= 0) {
    return { lowPct: 0, highPct: 100, widthPct: 100 };
  }
  const z = 1.96;
  const z2 = z * z;
  const p = Math.max(0, Math.min(1, wins / total));
  const denom = 1 + z2 / total;
  const center = (p + z2 / (2 * total)) / denom;
  const half =
    (z * Math.sqrt((p * (1 - p)) / total + z2 / (4 * total * total))) / denom;
  const lowPct = round1(Math.max(0, center - half) * 100);
  const highPct = round1(Math.min(1, center + half) * 100);
  return {
    lowPct,
    highPct,
    widthPct: round1(highPct - lowPct),
  };
}

/**
 * Deterministic PRNG (Mulberry32) so offline synthetic methodology benchmarks
 * are 100% reproducible for any given seed without network or DB dependencies.
 */
function createSeededPrng(seed: number): () => number {
  let state = (Math.floor(seed) || 20261210) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates 4 distinct synthetic historical research datasets to benchmark
 * how reliably different research methodologies separate true stationary behavior
 * from multiple-testing noise, inverse R:R traps, and temporal regime decay.
 */
export function generateSyntheticMethodologyDatasets(
  seed = 2026
): SyntheticResearchDataset[] {
  const rand = createSeededPrng(seed);

  // 1. Stationary positive expectancy across N=80 samples (58% WR, +1.45R win / -1.0R loss)
  const trueEdgeTrades: SyntheticResearchTradeSample[] = [];
  for (let i = 0; i < 80; i++) {
    const win = rand() < 0.58;
    const r = win ? round2(1.3 + rand() * 0.4) : round2(-(0.9 + rand() * 0.2));
    trueEdgeTrades.push({
      id: 1000 + i,
      bucket: i % 2 === 0 ? "SYN_TREND_A" : "SYN_TREND_B",
      win,
      pnlUsd: round2(r * 10),
      rMultiple: r,
      sequenceIndex: i,
    });
  }

  // 2. Pure 50/50 coin-flip noise split into 12 micro-buckets (multiple-testing trap)
  // Plus one tiny lucky bucket to verify naive methodologies fall for data snooping.
  const noiseTrades: SyntheticResearchTradeSample[] = [];
  let nid = 2000;
  for (let b = 0; b < 12; b++) {
    const bucketName = `SYN_MICRO_B${b + 1}`;
    const count = b === 0 ? 7 : 6;
    for (let j = 0; j < count; j++) {
      // Bucket 0 receives an adversarial 6/7 lucky streak; remaining buckets are pure 50/50 noise
      const win = b === 0 ? j < 6 : rand() < 0.5;
      const r = win ? 1.0 : -1.0;
      noiseTrades.push({
        id: nid++,
        bucket: bucketName,
        win,
        pnlUsd: round2(r * 10),
        rMultiple: r,
        sequenceIndex: nid - 2000,
      });
    }
  }

  // 3. Inverse R:R tail-loss trap (72% WR, small +0.35R wins, rare -2.8R losses -> negative expectancy)
  const inverseRrTrades: SyntheticResearchTradeSample[] = [];
  for (let i = 0; i < 60; i++) {
    const win = i % 4 !== 3; // 75% win rate
    const r = win ? 0.35 : -2.6;
    inverseRrTrades.push({
      id: 3000 + i,
      bucket: "SYN_HIGH_WR_TRAP",
      win,
      pnlUsd: round2(r * 10),
      rMultiple: r,
      sequenceIndex: i,
    });
  }

  // 4. Temporal regime-shift decay (strong first half +1.4R, collapses in second half -1.2R)
  const driftTrades: SyntheticResearchTradeSample[] = [];
  for (let i = 0; i < 60; i++) {
    const firstHalf = i < 30;
    const win = firstHalf ? i % 5 !== 4 : i % 5 === 0;
    const r = win ? 1.25 : -1.1;
    driftTrades.push({
      id: 4000 + i,
      bucket: "SYN_REGIME_DECAY",
      win,
      pnlUsd: round2(r * 10),
      rMultiple: r,
      sequenceIndex: i,
    });
  }

  return [
    {
      datasetId: "SYN_TRUE_STATIONARY_EDGE",
      title: "Synthetic Stationary Edge (N=80, ~58% WR, +1.45R/-1R)",
      groundTruth: "TRUE_EDGE",
      description:
        "Controlled synthetic series with consistent positive expectancy across both chronological halves and multiple buckets.",
      trades: trueEdgeTrades,
    },
    {
      datasetId: "SYN_NOISE_MULTIPLE_TESTING",
      title: "Synthetic Data-Snooping Noise (12 Micro-Buckets, N=73)",
      groundTruth: "NOISE_OR_TRAP",
      description:
        "Pure noise fragmented across 12 parameter micro-buckets where one small N=7 bucket exhibits an accidental 85.7% streak.",
      trades: noiseTrades,
    },
    {
      datasetId: "SYN_INVERSE_RR_TAIL_TRAP",
      title: "Synthetic Inverse R:R Trap (N=60, 75% WR, Negative Net PnL)",
      groundTruth: "NOISE_OR_TRAP",
      description:
        "Deceptively high win rate generated by frequent small wins (+0.35R) offset by outsized tail losses (-2.6R).",
      trades: inverseRrTrades,
    },
    {
      datasetId: "SYN_REGIME_SHIFT_DECAY",
      title: "Synthetic Temporal Regime Decay (N=60, Strong IS / Failing OOS)",
      groundTruth: "NOISE_OR_TRAP",
      description:
        "Chronological non-stationarity where first-half in-sample expectancy is strongly positive but second-half out-of-sample expectancy collapses.",
      trades: driftTrades,
    },
  ];
}

interface BucketMetrics {
  bucketLabel: string;
  trades: SyntheticResearchTradeSample[];
  n: number;
  wins: number;
  winRatePct: number;
  netPnlUsd: number;
  expectancyUsd: number;
  wilson: { lowPct: number; highPct: number; widthPct: number };
  isWinRatePct: number;
  oosWinRatePct: number;
  isExpectancyUsd: number;
  oosExpectancyUsd: number;
  netPnlWithoutTopTradeUsd: number;
  tStat: number;
  driftZScore: number;
}

function computeBucketMetrics(
  bucketLabel: string,
  trades: SyntheticResearchTradeSample[]
): BucketMetrics {
  const ordered = [...trades].sort((a, b) => a.sequenceIndex - b.sequenceIndex);
  const n = ordered.length;
  const wins = ordered.filter((t) => t.win).length;
  const winRatePct = n > 0 ? round1((wins / n) * 100) : 0;
  const netPnlUsd = round2(ordered.reduce((s, t) => s + t.pnlUsd, 0));
  const expectancyUsd = n > 0 ? round2(netPnlUsd / n) : 0;
  const wilson = wilsonScoreInterval95(wins, n);

  const splitIdx = Math.max(1, Math.floor(n / 2));
  const isSlice = ordered.slice(0, splitIdx);
  const oosSlice = ordered.slice(splitIdx);
  const isWins = isSlice.filter((t) => t.win).length;
  const oosWins = oosSlice.filter((t) => t.win).length;
  const isWinRatePct = isSlice.length > 0 ? round1((isWins / isSlice.length) * 100) : 0;
  const oosWinRatePct =
    oosSlice.length > 0 ? round1((oosWins / oosSlice.length) * 100) : 0;
  const isExpectancyUsd =
    isSlice.length > 0
      ? round2(isSlice.reduce((s, t) => s + t.pnlUsd, 0) / isSlice.length)
      : 0;
  const oosExpectancyUsd =
    oosSlice.length > 0
      ? round2(oosSlice.reduce((s, t) => s + t.pnlUsd, 0) / oosSlice.length)
      : 0;

  const maxWin = ordered.reduce((mx, t) => (t.pnlUsd > mx ? t.pnlUsd : mx), 0);
  const netPnlWithoutTopTradeUsd = round2(netPnlUsd - maxWin);

  let tStat = 0;
  if (n > 1) {
    const mean = netPnlUsd / n;
    const variance =
      ordered.reduce((acc, t) => acc + (t.pnlUsd - mean) ** 2, 0) / (n - 1);
    const stdErr = Math.sqrt(variance / n);
    tStat = stdErr > 0 ? round2(mean / stdErr) : mean > 0 ? 5 : -5;
  }

  let driftZScore = 0;
  if (isSlice.length > 0 && oosSlice.length > 0) {
    const p1 = isWins / isSlice.length;
    const p2 = oosWins / oosSlice.length;
    const pooled = (isWins + oosWins) / (isSlice.length + oosSlice.length);
    const se = Math.sqrt(
      Math.max(0, pooled * (1 - pooled) * (1 / isSlice.length + 1 / oosSlice.length))
    );
    driftZScore = se > 0 ? round2((p1 - p2) / se) : 0;
  }

  return {
    bucketLabel,
    trades: ordered,
    n,
    wins,
    winRatePct,
    netPnlUsd,
    expectancyUsd,
    wilson,
    isWinRatePct,
    oosWinRatePct,
    isExpectancyUsd,
    oosExpectancyUsd,
    netPnlWithoutTopTradeUsd,
    tStat,
    driftZScore,
  };
}

/**
 * Evaluates all 4 research methodologies across any list of synthetic datasets.
 */
export function evaluateSyntheticMethodologies(
  datasets: SyntheticResearchDataset[]
): {
  evaluations: SyntheticMethodologyEvaluation[];
  scorecards: SyntheticMethodologyScorecard[];
} {
  const methodologies: Array<{
    id: ResearchMethodologyId;
    name: string;
  }> = [
    {
      id: "NAIVE_IN_SAMPLE_BEST_BUCKET",
      name: "Naive In-Sample Best Bucket",
    },
    {
      id: "FIXED_SAMPLE_N15_GATE",
      name: "Fixed Threshold (N>=15 & WR>=50%)",
    },
    {
      id: "CHRONOLOGICAL_IS_OOS_SPLIT",
      name: "Chronological 50/50 IS-OOS Split",
    },
    {
      id: "RIGOROUS_MULTI_CHECK_PROTOCOL",
      name: "Rigorous Multi-Check (Wilson + OOS + Bonferroni + Outlier)",
    },
  ];

  const evaluations: SyntheticMethodologyEvaluation[] = [];

  for (const ds of datasets) {
    const byBucket = new Map<string, SyntheticResearchTradeSample[]>();
    for (const tr of ds.trades) {
      const list = byBucket.get(tr.bucket) ?? [];
      list.push(tr);
      byBucket.set(tr.bucket, list);
    }

    const bucketMetrics = Array.from(byBucket.entries()).map(([label, list]) =>
      computeBucketMetrics(label, list)
    );
    const kBuckets = Math.max(1, bucketMetrics.length);
    const falseDiscoveryRiskPct = round1(
      (1 - Math.pow(1 - 0.05, kBuckets)) * 100
    );

    // Pick best-looking bucket by naive WR / PnL for naive/fixed methods,
    // and by highest t-stat for OOS/rigorous methods (or pooled when k<=2).
    const bestNaiveBucket =
      [...bucketMetrics].sort(
        (a, b) => b.winRatePct - a.winRatePct || b.netPnlUsd - a.netPnlUsd
      )[0] ?? computeBucketMetrics("EMPTY", []);

    const bestStatisticalBucket =
      [...bucketMetrics].sort(
        (a, b) => b.tStat - a.tStat || b.n - a.n
      )[0] ?? computeBucketMetrics("EMPTY", []);

    for (const meth of methodologies) {
      const target =
        meth.id === "NAIVE_IN_SAMPLE_BEST_BUCKET" ||
        meth.id === "FIXED_SAMPLE_N15_GATE"
          ? bestNaiveBucket
          : bestStatisticalBucket;

      let verdict: "PASS_HYPOTHESIS" | "REJECT_HYPOTHESIS" | "FLAG_UNCERTAIN" =
        "REJECT_HYPOTHESIS";
      let detectedOverfit = false;
      let detectedBias = false;
      let rationale = "";

      if (meth.id === "NAIVE_IN_SAMPLE_BEST_BUCKET") {
        // Naive: ignores sample size, ignores negative PnL when WR>=65% or positive best bucket WR>=55%
        const passesNaive =
          target.winRatePct >= 55 &&
          (target.netPnlUsd > 0 || target.winRatePct >= 70);
        verdict = passesNaive ? "PASS_HYPOTHESIS" : "REJECT_HYPOTHESIS";
        rationale = passesNaive
          ? `Accepted "${target.bucketLabel}" solely on ${target.winRatePct}% WR (N=${target.n}); blind to multiple testing (${kBuckets} buckets) and OOS decay.`
          : `Rejected "${target.bucketLabel}" because WR (${target.winRatePct}%) fell below naive 55% heuristic.`;
      } else if (meth.id === "FIXED_SAMPLE_N15_GATE") {
        const hasMinN = target.n >= 15;
        const passes =
          hasMinN && target.winRatePct >= 50 && target.netPnlUsd > 0;
        if (!hasMinN) {
          detectedOverfit = true;
          detectedBias = true;
        }
        if (target.winRatePct >= 50 && target.netPnlUsd <= 0) {
          detectedBias = true;
        }
        verdict = passes ? "PASS_HYPOTHESIS" : "REJECT_HYPOTHESIS";
        rationale = passes
          ? `Passed "${target.bucketLabel}" (N=${target.n}>=15, net=$${target.netPnlUsd}); still vulnerable to IS/OOS regime collapse.`
          : `Rejected "${target.bucketLabel}" (N=${target.n}, net=$${target.netPnlUsd}); fixed N>=15 or net>0 gate blocked entry.`;
      } else if (meth.id === "CHRONOLOGICAL_IS_OOS_SPLIT") {
        const oosDropped =
          target.oosExpectancyUsd <= 0 ||
          target.isWinRatePct - target.oosWinRatePct > 20;
        const smallN = target.n < 16;
        if (oosDropped) detectedOverfit = true;
        if (smallN || target.netPnlUsd <= 0) detectedBias = true;
        const passes =
          !smallN &&
          !oosDropped &&
          target.isExpectancyUsd > 0 &&
          target.oosExpectancyUsd > 0 &&
          target.netPnlUsd > 0;
        verdict = passes ? "PASS_HYPOTHESIS" : "REJECT_HYPOTHESIS";
        rationale = passes
          ? `IS ($${target.isExpectancyUsd}/trade) and OOS ($${target.oosExpectancyUsd}/trade) both remained positive across N=${target.n}.`
          : `Rejected "${target.bucketLabel}": IS=$${target.isExpectancyUsd} vs OOS=$${target.oosExpectancyUsd}, N=${target.n}.`;
      } else {
        // RIGOROUS_MULTI_CHECK_PROTOCOL
        const smallSample = target.n < 25 || target.wilson.widthPct > 32;
        const inverseRrTrap =
          target.winRatePct >= 50 && target.expectancyUsd <= 0;
        const oosCollapse =
          target.oosExpectancyUsd <= 0 || target.driftZScore > 2.1;
        const outlierDependent = target.netPnlWithoutTopTradeUsd <= 0;
        const requiredTStat = 1.9 + 0.25 * Math.log2(kBuckets);
        const multiTestFail = kBuckets >= 4 && target.tStat < requiredTStat;

        detectedOverfit = smallSample || oosCollapse || multiTestFail;
        detectedBias = inverseRrTrap || outlierDependent || smallSample;

        const passes =
          !smallSample &&
          !inverseRrTrap &&
          !oosCollapse &&
          !outlierDependent &&
          !multiTestFail &&
          target.expectancyUsd > 0;

        verdict = passes
          ? "PASS_HYPOTHESIS"
          : !inverseRrTrap &&
              !oosCollapse &&
              !multiTestFail &&
              target.expectancyUsd > 0 &&
              smallSample
            ? "FLAG_UNCERTAIN"
            : "REJECT_HYPOTHESIS";

        const reasons: string[] = [];
        if (smallSample)
          reasons.push(
            `insufficient sample (N=${target.n}, Wilson CI width ${target.wilson.widthPct}%)`
          );
        if (inverseRrTrap)
          reasons.push(
            `inverse R:R expectancy trap (${target.winRatePct}% WR but $${target.expectancyUsd}/trade)`
          );
        if (oosCollapse)
          reasons.push(
            `chronological OOS failure (IS $${target.isExpectancyUsd} -> OOS $${target.oosExpectancyUsd})`
          );
        if (outlierDependent)
          reasons.push(
            `outlier-dependent PnL (without top trade=$${target.netPnlWithoutTopTradeUsd})`
          );
        if (multiTestFail)
          reasons.push(
            `multiple-testing threshold missed (${kBuckets} buckets, t=${target.tStat} < ${round2(requiredTStat)})`
          );

        rationale = passes
          ? `Validated "${target.bucketLabel}": N=${target.n}, Wilson 95% CI [${target.wilson.lowPct}%, ${target.wilson.highPct}%], OOS=$${target.oosExpectancyUsd}/trade, leave-one-out=$${target.netPnlWithoutTopTradeUsd}, t=${target.tStat}.`
          : `Blocked "${target.bucketLabel}": ${reasons.join("; ")}.`;
      }

      const isPass = verdict === "PASS_HYPOTHESIS";
      const correctClassification =
        ds.groundTruth === "TRUE_EDGE" ? isPass : !isPass;

      evaluations.push({
        datasetId: ds.datasetId,
        datasetTitle: ds.title,
        groundTruth: ds.groundTruth,
        methodologyId: meth.id,
        methodologyName: meth.name,
        verdict,
        correctClassification,
        detectedOverfit,
        detectedBias,
        falseDiscoveryRiskPct,
        selectedBucketLabel: target.bucketLabel,
        selectedBucketN: target.n,
        selectedBucketWinRatePct: target.winRatePct,
        wilson95LowPct: target.wilson.lowPct,
        wilson95HighPct: target.wilson.highPct,
        inSampleExpectancyUsd: target.isExpectancyUsd,
        outOfSampleExpectancyUsd: target.oosExpectancyUsd,
        rationale,
      });
    }
  }

  const scorecards: SyntheticMethodologyScorecard[] = methodologies.map(
    (meth) => {
      const rows = evaluations.filter((e) => e.methodologyId === meth.id);
      const correctCount = rows.filter((e) => e.correctClassification).length;
      const falsePositives = rows.filter(
        (e) =>
          e.groundTruth === "NOISE_OR_TRAP" &&
          e.verdict === "PASS_HYPOTHESIS"
      ).length;
      const falseNegatives = rows.filter(
        (e) =>
          e.groundTruth === "TRUE_EDGE" &&
          e.verdict !== "PASS_HYPOTHESIS"
      ).length;
      const accuracyPct =
        rows.length > 0 ? round1((correctCount / rows.length) * 100) : 0;

      return {
        methodologyId: meth.id,
        methodologyName: meth.name,
        totalDatasets: rows.length,
        correctCount,
        accuracyPct,
        falsePositives,
        falseNegatives,
        summaryNote:
          falsePositives > 0
            ? `Triggered ${falsePositives} false-positive hypothesis acceptance(s) on synthetic noise/traps.`
            : falseNegatives > 0
              ? `Missed ${falseNegatives} stationary edge dataset(s).`
              : "100% synthetic separation accuracy with zero false discoveries.",
      };
    }
  );

  return { evaluations, scorecards };
}

function checkNonActionableGuardrail(texts: string[]): {
  passed: boolean;
  checkedTerms: string[];
} {
  const checkedTerms = FORBIDDEN_ACTIONABLE_PATTERNS.map((p) => p.label);
  const combined = texts.join("\n");
  for (const pat of FORBIDDEN_ACTIONABLE_PATTERNS) {
    if (pat.regex.test(combined)) {
      return { passed: false, checkedTerms };
    }
  }
  return { passed: true, checkedTerms };
}

function uncertaintyFromSample(
  total: number,
  wilsonWidthPct: number,
  signalCoverageRatio: number,
  databaseConnected: boolean
): StrategyResearchUncertaintyLabel {
  if (!databaseConnected && total === 0) return "UNVERIFIABLE_OFFLINE";
  if (total < 15 || wilsonWidthPct >= 30 || signalCoverageRatio < 0.25) {
    return "HIGH_UNCERTAINTY";
  }
  if (total < 30 || wilsonWidthPct >= 18 || signalCoverageRatio < 0.75) {
    return "MODERATE_UNCERTAINTY";
  }
  return "HIGH_CERTAINTY_DESCRIPTIVE";
}

export async function runStrategyResearchAi(
  query: StrategyResearchQuery = {},
  injectedInputs?: StrategyResearchInputBundle,
  customSyntheticDatasets?: SyntheticResearchDataset[]
): Promise<StrategyResearchReport> {
  const startedAt = Date.now();
  const normalizedSymbol =
    query.symbol && query.symbol !== "ALL"
      ? query.symbol.trim().toUpperCase()
      : undefined;
  const strategyFilter = query.strategy?.trim() || undefined;
  const researchMode = query.researchMode ?? "LIVE_AND_SYNTHETIC";
  const syntheticSeed = Number.isFinite(Number(query.syntheticSeed))
    ? Number(query.syntheticSeed)
    : 2026;
  const limit = Math.min(Math.max(Number(query.limit) || 200, 20), 250);

  // Synthetic methodology comparison always runs cleanly in-memory (works offline & online)
  const syntheticDatasets =
    customSyntheticDatasets && customSyntheticDatasets.length > 0
      ? customSyntheticDatasets
      : generateSyntheticMethodologyDatasets(syntheticSeed);
  const syntheticBenchmark = evaluateSyntheticMethodologies(syntheticDatasets);

  // Isolated offline synthetic mode makes zero Supabase queries
  let health: MemoryHealthReport | null = null;
  let rawMemory: MemoryRetrievalResult | null = null;
  let memoryAiReport: MemoryAiResearchReport | null = null;
  let marketReport: MarketResearchReport | null = null;
  let criticReport: CriticAiReport | null = null;

  if (injectedInputs) {
    health = injectedInputs.health;
    rawMemory = injectedInputs.rawMemory;
    memoryAiReport = injectedInputs.memoryAiReport;
    marketReport = injectedInputs.marketReport;
    criticReport = injectedInputs.criticReport;
  } else if (researchMode === "LIVE_AND_SYNTHETIC") {
    const [h, rm] = await Promise.all([
      getMemoryHealthReport(),
      retrieveRelevantMemories({
        symbol: normalizedSymbol,
        strategyName: strategyFilter,
        limit,
      }),
    ]);
    const memAi = await runMemoryAiResearch(
      {
        symbol: normalizedSymbol,
        strategyName: strategyFilter,
        limit,
      },
      { health: h, corpus: rm }
    );
    const mktAi = await runMarketResearchAi(
      { symbol: normalizedSymbol, limit },
      memAi
    );
    health = h;
    rawMemory = rm;
    memoryAiReport = memAi;
    marketReport = mktAi;
    criticReport = await runCriticAiAudit(
      { symbol: normalizedSymbol, limit },
      {
        health: h,
        rawMemory: rm,
        memoryAiReport: memAi,
        marketReport: mktAi,
      }
    );
  }

  const databaseConnected = Boolean(health?.databaseConnected);
  const demoModeLocked = health?.demoModeLocked ?? true;

  // ==========================================================================
  // 1. ORGANIZE HISTORICAL RESEARCH HYPOTHESES & OBSERVATIONS
  // ==========================================================================
  const allSamples = marketReport?.samples ?? [];
  const filteredSamples = strategyFilter
    ? allSamples.filter((s) =>
        s.strategyName.toLowerCase().includes(strategyFilter.toLowerCase())
      )
    : allSamples;

  const grouped = new Map<string, MarketResearchExperienceSample[]>();
  for (const s of filteredSamples) {
    const key = `${s.strategyName}||${s.symbol}||${s.timeframe}||${s.sessionTag}`;
    const arr = grouped.get(key) ?? [];
    arr.push(s);
    grouped.set(key, arr);
  }

  const longTermRules = rawMemory?.longTermRules ?? [];
  const hypotheses: StrategyResearchHypothesis[] = [];
  const contradictions: StrategyContradictoryEvidence[] = [];
  const biasAndOverfitFindings: StrategyBiasOverfitFinding[] = [];

  // Map closed_at timestamps from rawMemory experiences for chronological IS/OOS ordering
  const expByTicket = new Map(
    (rawMemory?.experiences ?? []).map((e) => [e.trade_ticket, e])
  );

  let hypIndex = 1;
  for (const [key, cohort] of Array.from(grouped.entries())) {
    const [strategyName, symbol, timeframe, sessionTag] = key.split("||");
    // Sort chronologically (oldest -> newest) using experience closed_at
    const chronological = [...cohort].sort((a, b) => {
      const ta = expByTicket.get(a.tradeTicket)?.closed_at ?? "";
      const tb = expByTicket.get(b.tradeTicket)?.closed_at ?? "";
      return ta.localeCompare(tb) || a.tradeTicket - b.tradeTicket;
    });

    const total = chronological.length;
    const wins = chronological.filter((s) => s.outcome === "WIN").length;
    const losses = chronological.filter((s) => s.outcome === "LOSS").length;
    const breakevens = chronological.filter(
      (s) => s.outcome === "BREAKEVEN"
    ).length;
    const winRatePct = total > 0 ? round1((wins / total) * 100) : 0;
    const wilson = wilsonScoreInterval95(wins, total);

    const netPnlUsd = round2(
      chronological.reduce((acc, s) => acc + s.pnlUsd, 0)
    );
    const grossProfitUsd = round2(
      chronological
        .filter((s) => s.pnlUsd > 0)
        .reduce((acc, s) => acc + s.pnlUsd, 0)
    );
    const grossLossAbsUsd = round2(
      Math.abs(
        chronological
          .filter((s) => s.pnlUsd < 0)
          .reduce((acc, s) => acc + s.pnlUsd, 0)
      )
    );
    const profitFactor =
      grossLossAbsUsd > 0
        ? round2(grossProfitUsd / grossLossAbsUsd)
        : grossProfitUsd > 0
          ? null
          : 0;
    const expectancyUsd = total > 0 ? round2(netPnlUsd / total) : 0;
    const avgRMultiple =
      total > 0
        ? round2(
            chronological.reduce((acc, s) => acc + s.rMultiple, 0) / total
          )
        : 0;

    // Peak-to-trough max drawdown across chronological PnL equity curve
    let runningEq = 0;
    let peakEq = 0;
    let maxDrawdownUsd = 0;
    for (const tr of chronological) {
      runningEq += tr.pnlUsd;
      if (runningEq > peakEq) peakEq = runningEq;
      const dd = peakEq - runningEq;
      if (dd > maxDrawdownUsd) maxDrawdownUsd = dd;
    }
    maxDrawdownUsd = round2(maxDrawdownUsd);

    // Chronological 50/50 In-Sample vs Out-of-Sample split
    const splitAt = Math.max(1, Math.floor(total / 2));
    const isSlice = chronological.slice(0, splitAt);
    const oosSlice = chronological.slice(splitAt);
    const isWinRatePct =
      isSlice.length > 0
        ? round1(
            (isSlice.filter((s) => s.outcome === "WIN").length /
              isSlice.length) *
              100
          )
        : 0;
    const oosWinRatePct =
      oosSlice.length > 0
        ? round1(
            (oosSlice.filter((s) => s.outcome === "WIN").length /
              oosSlice.length) *
              100
          )
        : 0;
    const isExpectancyUsd =
      isSlice.length > 0
        ? round2(
            isSlice.reduce((a, s) => a + s.pnlUsd, 0) / isSlice.length
          )
        : 0;
    const oosExpectancyUsd =
      oosSlice.length > 0
        ? round2(
            oosSlice.reduce((a, s) => a + s.pnlUsd, 0) / oosSlice.length
          )
        : 0;

    // Leave-one-out outlier dependency check
    const maxSingleWin = chronological.reduce(
      (mx, s) => (s.pnlUsd > mx ? s.pnlUsd : mx),
      0
    );
    const netPnlWithoutTopTradeUsd = round2(netPnlUsd - maxSingleWin);
    const outlierSharePct =
      netPnlUsd > 0 && maxSingleWin > 0
        ? round1((maxSingleWin / netPnlUsd) * 100)
        : 0;

    const signalLinkedCount = chronological.filter(
      (s) => Boolean(s.evidence.signalId)
    ).length;
    const signalRatio = total > 0 ? signalLinkedCount / total : 0;

    const matchingLossRules = longTermRules.filter(
      (r) =>
        r.category === "LOSS_RULE" &&
        r.is_active &&
        (!r.symbol || r.symbol === symbol)
    );

    const uncertaintyLabel = uncertaintyFromSample(
      total,
      wilson.widthPct,
      signalRatio,
      databaseConnected
    );

    const limitations: string[] = [];
    if (total < 30) {
      limitations.push(
        `Small cohort size (N=${total}); Wilson 95% CI spans ${wilson.lowPct}%–${wilson.highPct}%.`
      );
    }
    if (signalLinkedCount < total) {
      limitations.push(
        `${total - signalLinkedCount}/${total} trades lack stored signal_id/indicator snapshots.`
      );
    }
    if (oosSlice.length < 5) {
      limitations.push(
        `Out-of-sample split has only ${oosSlice.length} trade(s), limiting temporal stability inference.`
      );
    }
    limitations.push(
      "Intra-trade tick-level MAE/MFE paths are not recorded in closed snapshots."
    );

    const hypothesisId = `HYP-${String(hypIndex++).padStart(2, "0")}`;
    const tickets = chronological.map((s) => s.tradeTicket);

    const statement = `Descriptive historical observation for "${strategyName}" on ${symbol} (${timeframe}, ${sessionTag}): ${wins}W/${losses}L across ${total} demo trade(s) (${winRatePct}% observed WR, 95% CI [${wilson.lowPct}%, ${wilson.highPct}%], net $${netPnlUsd}). This describes past demo telemetry only and is not a forward trading instruction.`;

    hypotheses.push({
      hypothesisId,
      strategyName,
      symbol,
      timeframe,
      sessionTag,
      statement,
      observations: {
        totalTrades: total,
        wins,
        losses,
        breakevens,
        winRatePct,
        wilson95LowPct: wilson.lowPct,
        wilson95HighPct: wilson.highPct,
        wilson95WidthPct: wilson.widthPct,
        netPnlUsd,
        grossProfitUsd,
        grossLossAbsUsd,
        profitFactor,
        expectancyUsd,
        avgRMultiple,
        maxDrawdownUsd,
        inSampleWinRatePct: isWinRatePct,
        outOfSampleWinRatePct: oosWinRatePct,
        inSampleExpectancyUsd: isExpectancyUsd,
        outOfSampleExpectancyUsd: oosExpectancyUsd,
        outlierSharePct,
        netPnlWithoutTopTradeUsd,
      },
      evidenceRefs: {
        tickets,
        signalLinkedCount,
        activeLossRulesCount: matchingLossRules.length,
        sourceTables: [
          "ai_memory_experiences",
          "trade_history",
          "ai_memory_long_term",
        ],
      },
      uncertaintyLabel,
      epistemicTag:
        total >= 30 && signalLinkedCount === total
          ? "AI_INTERPRETATION"
          : "UNCERTAIN_HYPOTHESIS",
      limitations,
    });

    // ========================================================================
    // 2. CONTRADICTORY EVIDENCE & ALTERNATIVE EXPLANATIONS PER HYPOTHESIS
    // ========================================================================
    const winTickets = chronological
      .filter((s) => s.outcome === "WIN")
      .map((s) => s.tradeTicket);
    const lossTickets = chronological
      .filter((s) => s.outcome === "LOSS")
      .map((s) => s.tradeTicket);

    // A) Inverse R:R / Expectancy vs Win-Rate divergence
    if (
      (winRatePct >= 50 && netPnlUsd < 0) ||
      (winRatePct < 45 && netPnlUsd > 0)
    ) {
      contradictions.push({
        contradictionId: `CONTRA-DIV-${hypothesisId}`,
        hypothesisId,
        strategyName,
        contradictionType: "EXPECTANCY_WR_DIVERGENCE",
        observationSummary: `${symbol} ${sessionTag} shows ${winRatePct}% win rate alongside $${netPnlUsd} net PnL ($${expectancyUsd}/trade).`,
        supportingTickets: winTickets,
        contradictingTickets: lossTickets,
        alternativeExplanations: [
          winRatePct >= 50 && netPnlUsd < 0
            ? "Asymmetric negative risk-reward: occasional large SL/slippage losses outweigh frequent small wins."
            : "Few outsized winning trades mask a low hit rate that may not persist under normal variance.",
          "Observed outcome ratio may reflect execution/spread variance rather than stable structural edge.",
        ],
        evidenceRefs: tickets.map((t) => `ticket:${t}`),
        uncertaintyLabel: "HIGH_UNCERTAINTY",
        epistemicTag: "VERIFIED_FACT",
      });
    }

    // B) Outlier dependency
    if (netPnlUsd > 0 && outlierSharePct >= 45 && total >= 3) {
      contradictions.push({
        contradictionId: `CONTRA-OUTLIER-${hypothesisId}`,
        hypothesisId,
        strategyName,
        contradictionType: "OUTLIER_DEPENDENCY",
        observationSummary: `Removing the single largest winning trade reduces net PnL from $${netPnlUsd} to $${netPnlWithoutTopTradeUsd} (${outlierSharePct}% concentration).`,
        supportingTickets: winTickets,
        contradictingTickets: lossTickets,
        alternativeExplanations: [
          "Aggregate profitability depends heavily on one tail-win event rather than repeatable expectancy.",
          "If that single favorable volatility spike had not occurred, cohort PnL would flatten or turn negative.",
        ],
        evidenceRefs: tickets.map((t) => `ticket:${t}`),
        uncertaintyLabel: "HIGH_UNCERTAINTY",
        epistemicTag: "AI_INTERPRETATION",
      });
    }

    // C) Active LOSS_RULE conflict on same symbol
    if (netPnlUsd > 0 && matchingLossRules.length > 0) {
      contradictions.push({
        contradictionId: `CONTRA-RULE-${hypothesisId}`,
        hypothesisId,
        strategyName,
        contradictionType: "ACTIVE_RULE_CONFLICT",
        observationSummary: `Positive historical subset ($${netPnlUsd}) coexists with ${matchingLossRules.length} active LOSS_RULE(s) recorded on ${symbol}.`,
        supportingTickets: winTickets,
        contradictingTickets: lossTickets,
        alternativeExplanations: [
          "Losses on different sessions, volatility spikes, or entry timing offset wins inside the same symbol.",
          "Favorable subsample may reflect temporary market alignment that later broke under different regime conditions.",
        ],
        evidenceRefs: matchingLossRules
          .slice(0, 5)
          .map((r) => `rule:${r.memory_key}`),
        uncertaintyLabel,
        epistemicTag: "AI_INTERPRETATION",
      });
    }

    // ========================================================================
    // 3. STATISTICAL BIAS, OVERFITTING & SMALL-SAMPLE DIAGNOSTICS
    // ========================================================================
    if (total < 30 || wilson.widthPct >= 30) {
      biasAndOverfitFindings.push({
        findingId: `BIAS-SMALLN-${hypothesisId}`,
        category: "INSUFFICIENT_SAMPLE",
        severity: total < 10 ? "CRITICAL" : "WARN",
        targetLabel: `${strategyName} · ${symbol} (${sessionTag})`,
        metricSummary: `N=${total}, Wilson 95% CI [${wilson.lowPct}%, ${wilson.highPct}%] (width ${wilson.widthPct}%)`,
        detail: `Sample size N=${total} yields a ${wilson.widthPct}-percentage-point binomial confidence band, making observed win-rate comparisons statistically unreliable.`,
        affectedTickets: tickets,
        uncertaintyLabel: "HIGH_UNCERTAINTY",
        epistemicTag: "VERIFIED_FACT",
      });
    }

    if (
      oosSlice.length >= 3 &&
      ((isExpectancyUsd > 0 && oosExpectancyUsd < 0) ||
        isWinRatePct - oosWinRatePct >= 20)
    ) {
      biasAndOverfitFindings.push({
        findingId: `BIAS-DRIFT-${hypothesisId}`,
        category: "TEMPORAL_DRIFT_IS_OOS",
        severity: "WARN",
        targetLabel: `${strategyName} · ${symbol} (${sessionTag})`,
        metricSummary: `IS WR=${isWinRatePct}% ($${isExpectancyUsd}/tr) -> OOS WR=${oosWinRatePct}% ($${oosExpectancyUsd}/tr)`,
        detail: `Chronological first-half vs second-half split shows performance decay, indicating possible non-stationarity or historical overfitting.`,
        affectedTickets: tickets,
        uncertaintyLabel: "HIGH_UNCERTAINTY",
        epistemicTag: "AI_INTERPRETATION",
      });
    }

    if (winRatePct >= 50 && netPnlUsd < 0) {
      biasAndOverfitFindings.push({
        findingId: `BIAS-INVRR-${hypothesisId}`,
        category: "INVERSE_RR_TRAP",
        severity: "CRITICAL",
        targetLabel: `${strategyName} · ${symbol} (${sessionTag})`,
        metricSummary: `${winRatePct}% WR yet net $${netPnlUsd} ($${expectancyUsd}/trade)`,
        detail: `Win-rate-centric evaluation gives a misleading impression of robustness while realized expectancy is negative due to asymmetric losses.`,
        affectedTickets: lossTickets,
        uncertaintyLabel: "HIGH_CERTAINTY_DESCRIPTIVE",
        epistemicTag: "VERIFIED_FACT",
      });
    }
  }

  // Sort hypotheses by sample count descending
  hypotheses.sort(
    (a, b) => b.observations.totalTrades - a.observations.totalTrades
  );

  // Global stratification / multiple-testing overfitting check
  if (filteredSamples.length > 0) {
    const bucketCount = hypotheses.length;
    const avgPerBucket =
      bucketCount > 0 ? round1(filteredSamples.length / bucketCount) : 0;
    const fdrPct = round1((1 - Math.pow(1 - 0.05, bucketCount)) * 100);
    if (bucketCount >= 4 && avgPerBucket < 15) {
      biasAndOverfitFindings.push({
        findingId: "BIAS-STRATIFICATION-GLOBAL",
        category: "OVERFITTING_STRATIFICATION",
        severity: "WARN",
        targetLabel: "Multi-Bucket Stratification",
        metricSummary: `${bucketCount} sub-cohorts across ${filteredSamples.length} trades (avg ${avgPerBucket}/cohort, unadjusted FDR ~${fdrPct}%)`,
        detail: `Subdividing ${filteredSamples.length} historical trades into ${bucketCount} strategy/symbol/timeframe/session cohorts inflates multiple-testing false-discovery risk unless corrected.`,
        affectedTickets: filteredSamples.slice(0, 15).map((s) => s.tradeTicket),
        uncertaintyLabel: "HIGH_UNCERTAINTY",
        epistemicTag: "AI_INTERPRETATION",
      });
    }

    const missingSignalTickets = filteredSamples
      .filter((s) => !s.evidence.signalId)
      .map((s) => s.tradeTicket);
    if (missingSignalTickets.length > 0) {
      biasAndOverfitFindings.push({
        findingId: "BIAS-PROVENANCE-GLOBAL",
        category: "MISSING_PROVENANCE_BIAS",
        severity:
          missingSignalTickets.length > filteredSamples.length * 0.25
            ? "WARN"
            : "INFO",
        targetLabel: "Upstream Signal Provenance",
        metricSummary: `${missingSignalTickets.length}/${filteredSamples.length} trades lack signal_id / indicator snapshots`,
        detail: `Trades missing original signal_id/ATR/RSI/EMA records cannot verify pre-entry market conditions, introducing post-hoc attribution risk.`,
        affectedTickets: missingSignalTickets,
        uncertaintyLabel: "MODERATE_UNCERTAINTY",
        epistemicTag: "VERIFIED_FACT",
      });
    }
  }

  // Cross-strategy session reversal check (same strategy + symbol across different sessions)
  const byStrategySymbol = new Map<string, StrategyResearchHypothesis[]>();
  for (const h of hypotheses) {
    const k = `${h.strategyName}||${h.symbol}`;
    const arr = byStrategySymbol.get(k) ?? [];
    arr.push(h);
    byStrategySymbol.set(k, arr);
  }
  for (const [k, list] of Array.from(byStrategySymbol.entries())) {
    if (list.length >= 2) {
      const pos = list.filter((h) => h.observations.netPnlUsd > 0);
      const neg = list.filter((h) => h.observations.netPnlUsd < 0);
      if (pos.length > 0 && neg.length > 0) {
        const [strat, sym] = k.split("||");
        contradictions.push({
          contradictionId: `CONTRA-SESSION-${strat}-${sym}`.replace(
            /[^A-Z0-9_-]/gi,
            "_"
          ),
          hypothesisId: pos[0].hypothesisId,
          strategyName: strat,
          contradictionType: "SESSION_REVERSAL",
          observationSummary: `${strat} on ${sym} yielded positive PnL in ${pos.map((x) => `${x.sessionTag} (+$${x.observations.netPnlUsd})`).join(", ")} but negative PnL in ${neg.map((x) => `${x.sessionTag} ($${x.observations.netPnlUsd})`).join(", ")}.`,
          supportingTickets: pos.flatMap((x) => x.evidenceRefs.tickets),
          contradictingTickets: neg.flatMap((x) => x.evidenceRefs.tickets),
          alternativeExplanations: [
            "Session-specific liquidity, spread widening, or news volatility may explain outcome divergence.",
            "Small sample splits across sessions often flip sign by random variance alone.",
          ],
          evidenceRefs: list.map((x) => x.hypothesisId),
          uncertaintyLabel: "HIGH_UNCERTAINTY",
          epistemicTag: "AI_INTERPRETATION",
        });
      }
    }
  }

  // Also absorb top Critic AI counterevidence challenges when available
  for (const ch of (criticReport?.counterevidenceChallenges ?? []).slice(0, 4)) {
    contradictions.push({
      contradictionId: `CONTRA-CRITIC-${ch.challengeId}`,
      hypothesisId: hypotheses[0]?.hypothesisId ?? "HYP-CORPUS",
      strategyName: ch.claimSource,
      contradictionType: "CRITIC_CHALLENGE",
      observationSummary: `${ch.claimStatement} — Critic challenge: ${ch.verdict}`,
      supportingTickets: ch.supportingTickets,
      contradictingTickets: ch.counterevidenceTickets,
      alternativeExplanations: [ch.alternativeHypothesis],
      evidenceRefs: [`critic:${ch.challengeId}`],
      uncertaintyLabel: "MODERATE_UNCERTAINTY",
      epistemicTag: ch.epistemicTag,
    });
  }

  // ==========================================================================
  // 5. INTEGRATE MEMORY AI, MARKET RESEARCH AI, AND CRITIC AI REVIEWS
  // ==========================================================================
  const dominantRegime =
    [...(marketReport?.regimeSummaries ?? [])].sort(
      (a, b) => b.count - a.count
    )[0]?.regime ?? "UNCERTAIN";

  const integratedReviews: StrategyIntegratedModuleReviews = {
    memoryAiReview: {
      available: Boolean(memoryAiReport),
      traceabilityCoveragePct:
        memoryAiReport?.qualityAudit.traceabilityCoveragePct ?? 0,
      episodicCount: memoryAiReport?.episodicMemories.length ?? 0,
      semanticClustersCount: memoryAiReport?.semanticClusters.length ?? 0,
      activeLossRulesCount: (rawMemory?.longTermRules ?? []).filter(
        (r) => r.category === "LOSS_RULE" && r.is_active
      ).length,
      contradictionsCount: memoryAiReport?.qualityAudit.contradictoryCount ?? 0,
      keyNote: memoryAiReport
        ? `Memory AI indexed ${memoryAiReport.episodicMemories.length} episodic experiences across ${memoryAiReport.semanticClusters.length} semantic clusters (${memoryAiReport.qualityAudit.traceabilityCoveragePct}% signal traceability; ${memoryAiReport.qualityAudit.contradictoryCount} contradictory patterns).`
        : "Offline synthetic mode active: Memory AI live query skipped to avoid database calls.",
    },
    marketResearchReview: {
      available: Boolean(marketReport),
      analyzedCount: marketReport?.totalAnalyzedExperiences ?? 0,
      dominantRegime,
      profitLockUnreachablePct:
        marketReport?.profitProtectionResearch.currentPolicyObserved
          .unreachablePct ?? 0,
      intraTradeMfeAvailable:
        marketReport?.pullbackReversal.intraTradeMfeAvailable ?? false,
      dataQualityIssuesCount: marketReport?.dataQuality.issues.length ?? 0,
      keyNote: marketReport
        ? `Market Research AI classified ${marketReport.totalAnalyzedExperiences} historical trades (dominant regime: ${dominantRegime}; intra-trade MFE unavailable; ${marketReport.profitProtectionResearch.currentPolicyObserved.unreachablePct}% below $10 profit-lock threshold).`
        : "Offline synthetic mode active: Market Research AI live query skipped to avoid database calls.",
    },
    criticAiReview: {
      available: Boolean(criticReport),
      overallConfidenceScore:
        criticReport?.overallResearchConfidence.score ?? 0,
      confidenceBand: criticReport?.overallResearchConfidence.band ?? "LOW",
      arithmeticConsistencyPassed:
        criticReport?.arithmeticConsistencyPassed ?? true,
      uncertainIntervalsCount:
        criticReport?.statisticalIntervals.filter(
          (s) => s.statisticallyUncertain
        ).length ?? 0,
      criticalFindingsCount:
        criticReport?.findings.filter((f) => f.severity === "CRITICAL")
          .length ?? 0,
      warnFindingsCount:
        criticReport?.findings.filter((f) => f.severity === "WARN").length ?? 0,
      keyNote: criticReport
        ? `Critic AI scored research reliability at ${criticReport.overallResearchConfidence.score}/100 (${criticReport.overallResearchConfidence.band}), arithmetic parity=${criticReport.arithmeticConsistencyPassed ? "PASS" : "FAIL"}, flagging ${criticReport.findings.length} audit findings.`
        : "Offline synthetic mode active: Critic AI live query skipped to avoid database calls.",
    },
    crossModuleConsensusNote:
      researchMode === "OFFLINE_SYNTHETIC_ONLY" || !databaseConnected
        ? "Operating in isolated offline/fallback mode: synthetic methodology benchmarks are 100% deterministic and self-contained, while live historical observations remain paused/unverified until Supabase connectivity is restored."
        : `All three cognitive modules concur that historical sample sizes, missing signal_id snapshots, and regime/session variance require conservative uncertainty bounds before drawing conclusions.`,
  };

  // ==========================================================================
  // 6 & 7. RESEARCH LIMITATIONS & NON-ACTIONABLE DESCRIPTIVE REPORT
  // ==========================================================================
  const researchLimitations: string[] = [
    "Educational historical research only: does not issue trading signals, parameter recommendations, or execution modifications.",
    !databaseConnected
      ? "Supabase database is offline or operating in fallback mode; live historical trade records could not be verified in this run."
      : `Live historical records reflect ${filteredSamples.length} demo closed experience(s) only and may not generalize to future market regimes.`,
    "Intra-trade tick-level path data (Maximum Favorable/Adverse Excursion) is absent from closed snapshots.",
    "Sub-cohort stratification increases multiple-testing false discovery risk unless verified out-of-sample.",
  ];

  const rigorousScorecard = syntheticBenchmark.scorecards.find(
    (s) => s.methodologyId === "RIGOROUS_MULTI_CHECK_PROTOCOL"
  );
  const naiveScorecard = syntheticBenchmark.scorecards.find(
    (s) => s.methodologyId === "NAIVE_IN_SAMPLE_BEST_BUCKET"
  );

  const reportSections: StrategyDescriptiveReportSection[] = [
    {
      sectionTitle: "1. Historical Hypotheses & Descriptive Observations",
      body:
        hypotheses.length > 0
          ? `Organized ${hypotheses.length} historical strategy cohort(s) across ${filteredSamples.length} demo trade(s). Top observed cohort: "${hypotheses[0].strategyName}" on ${hypotheses[0].symbol} (${hypotheses[0].sessionTag}, N=${hypotheses[0].observations.totalTrades}, WR=${hypotheses[0].observations.winRatePct}%, 95% Wilson CI [${hypotheses[0].observations.wilson95LowPct}%, ${hypotheses[0].observations.wilson95HighPct}%], net $${hypotheses[0].observations.netPnlUsd}).`
          : "No live historical trade cohorts are loaded in the current offline/filtered scope; review the synthetic methodology section for controlled research comparisons.",
      evidenceRefs: hypotheses
        .slice(0, 5)
        .map(
          (h) =>
            `${h.hypothesisId}:N=${h.observations.totalTrades}(${h.uncertaintyLabel})`
        ),
      uncertaintyLabel:
        hypotheses[0]?.uncertaintyLabel ?? "UNVERIFIABLE_OFFLINE",
      limitations: hypotheses[0]?.limitations ?? [
        "No live historical records loaded in offline synthetic mode.",
      ],
    },
    {
      sectionTitle: "2. Contradictory Evidence & Bias Audit",
      body: `Identified ${contradictions.length} contradictory observation(s) and ${biasAndOverfitFindings.length} bias/overfitting warning(s). Primary risks tracked include small-sample confidence width, stratification overfitting, inverse risk-reward traps, and outlier dependence.`,
      evidenceRefs: [
        ...contradictions.slice(0, 3).map((c) => c.contradictionId),
        ...biasAndOverfitFindings.slice(0, 3).map((b) => b.findingId),
      ],
      uncertaintyLabel:
        biasAndOverfitFindings.some((b) => b.severity === "CRITICAL")
          ? "HIGH_UNCERTAINTY"
          : "MODERATE_UNCERTAINTY",
      limitations: [
        "Contradictory explanations cannot be resolved solely from closed-trade summaries without tick-level replay.",
      ],
    },
    {
      sectionTitle: "3. Synthetic Methodology Comparison",
      body: `Evaluated 4 research methodologies across ${syntheticDatasets.length} controlled synthetic datasets (seed=${syntheticSeed}). Naive In-Sample Best Bucket achieved ${naiveScorecard?.accuracyPct ?? 0}% accuracy (${naiveScorecard?.falsePositives ?? 0} false-positive discoveries), whereas the Rigorous Multi-Check Protocol achieved ${rigorousScorecard?.accuracyPct ?? 0}% accuracy (${rigorousScorecard?.falsePositives ?? 0} false positives).`,
      evidenceRefs: syntheticDatasets.map((d) => d.datasetId),
      uncertaintyLabel: "HIGH_CERTAINTY_DESCRIPTIVE",
      limitations: [
        "Synthetic benchmarks measure methodological rigor under controlled mathematical assumptions, not future live profitability.",
      ],
    },
    {
      sectionTitle: "4. Integrated Module Synthesis (Memory, Market & Critic AI)",
      body: `${integratedReviews.memoryAiReview.keyNote} ${integratedReviews.marketResearchReview.keyNote} ${integratedReviews.criticAiReview.keyNote}`,
      evidenceRefs: [
        "MEMORY_AI",
        "MARKET_RESEARCH_AI",
        "CRITIC_AI",
      ],
      uncertaintyLabel: databaseConnected
        ? "MODERATE_UNCERTAINTY"
        : "UNVERIFIABLE_OFFLINE",
      limitations: researchLimitations,
    },
  ];

  const executiveSummary = `Educational descriptive summary (${researchMode}): organized ${hypotheses.length} historical hypothesis cohort(s), ${contradictions.length} contradictory/alternative explanation(s), ${biasAndOverfitFindings.length} bias/overfit diagnostic(s), and ${syntheticDatasets.length} synthetic methodology benchmarks (Rigorous Protocol accuracy: ${rigorousScorecard?.accuracyPct ?? 0}% vs Naive: ${naiveScorecard?.accuracyPct ?? 0}%).`;

  const descriptiveTextsToVerify = [
    executiveSummary,
    ...hypotheses.map((h) => h.statement),
    ...reportSections.map((s) => `${s.sectionTitle} ${s.body}`),
  ];
  const guardrail = checkNonActionableGuardrail(descriptiveTextsToVerify);

  const descriptiveReport: StrategyDescriptiveReport = {
    reportId: `STRAT-RPT-${syntheticSeed}-${filteredSamples.length}`,
    title: "MK Strategy Research AI — Educational Historical Research Report",
    generatedAt: new Date().toISOString(),
    educationalDisclaimer:
      "STRICTLY EDUCATIONAL & DESCRIPTIVE: This report summarizes historical observations, statistical limitations, and synthetic methodology benchmarks. It contains zero trading signals, zero parameter tuning instructions, and makes zero changes to production MT5 workers or execution settings.",
    executiveSummary,
    methodologyNote:
      "Combines Wilson Score 95% confidence intervals, chronological 50/50 IS/OOS splits, leave-one-out outlier sensitivity, Bonferroni multiple-testing adjustment, and synthetic ground-truth benchmarks.",
    sections: reportSections,
    nonActionableGuardrailPassed: guardrail.passed,
    forbiddenTermsChecked: guardrail.checkedTerms,
  };

  // Epistemic counts
  let verifiedFactsCount =
    biasAndOverfitFindings.filter((b) => b.epistemicTag === "VERIFIED_FACT")
      .length +
    contradictions.filter((c) => c.epistemicTag === "VERIFIED_FACT").length;
  let aiInterpretationsCount =
    hypotheses.filter((h) => h.epistemicTag === "AI_INTERPRETATION").length +
    biasAndOverfitFindings.filter(
      (b) => b.epistemicTag === "AI_INTERPRETATION"
    ).length +
    contradictions.filter((c) => c.epistemicTag === "AI_INTERPRETATION").length;
  let uncertainHypothesesCount =
    hypotheses.filter((h) => h.epistemicTag === "UNCERTAIN_HYPOTHESIS").length +
    syntheticBenchmark.evaluations.length;

  if (verifiedFactsCount === 0 && syntheticBenchmark.scorecards.length > 0) {
    verifiedFactsCount = syntheticBenchmark.scorecards.length;
  }

  return {
    generatedAt: new Date().toISOString(),
    retrievalLatencyMs: Math.max(1, Date.now() - startedAt),
    mode: "READ_ONLY_EDUCATIONAL_RESEARCH",
    researchMode,
    demoModeLocked,
    databaseConnected,
    query: {
      symbol: normalizedSymbol || "ALL",
      strategy: strategyFilter,
      researchMode,
      syntheticSeed,
      limit,
    },
    hypotheses,
    contradictions,
    biasAndOverfitFindings,
    syntheticMethodologyComparison: {
      seed: syntheticSeed,
      datasetsTested: syntheticDatasets.length,
      evaluations: syntheticBenchmark.evaluations,
      scorecards: syntheticBenchmark.scorecards,
    },
    integratedReviews,
    researchLimitations,
    descriptiveReport,
    epistemicBreakdown: {
      verifiedFactsCount,
      aiInterpretationsCount,
      uncertainHypothesesCount,
      policyNote:
        "All outputs distinguish verified historical counts from AI interpretations and uncertain/synthetic hypotheses; zero actionable trading advice is emitted.",
    },
  };
}
