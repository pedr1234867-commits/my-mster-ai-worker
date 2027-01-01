import "server-only";
import { wilsonScoreInterval95 } from "@/lib/strategyResearchAi";
import type {
  CriticAiReport,
  MarketResearchReport,
  MemoryAiResearchReport,
  MonteCarloExperimentResult,
  SimulationAiQuery,
  SimulationAiReport,
  SimulationExpectedVsObserved,
  SimulationIntegratedModules,
  SimulationRegimeKind,
  SimulationRegimeScenario,
  SimulationReliabilityReport,
  SimulationReliabilitySection,
  SimulationStressTestResult,
  SimulationSyntheticTrade,
  SimulationUncertaintyLevel,
  SimulationWeaknessFinding,
  StrategyResearchReport,
} from "@/types/system";

/**
 * PHASE 7 — ADVANCED SIMULATION AI (Isolated Offline Synthetic Monte Carlo Lab)
 *
 * - Strictly offline synthetic simulation engine; ZERO Supabase contact, ZERO DB writes.
 * - Simulates Trending, Ranging, Volatile, and Uncertain market conditions.
 * - Executes deterministic Monte Carlo bootstrap experiments & perturbation stress tests.
 * - Integrates Memory AI, Market Research AI, Critic AI, and Strategy Research AI outputs.
 * - Clearly distinguishes synthetic simulated projections from verified historical facts.
 * - Generates simulation reliability reports with zero actionable trading signals.
 */

export interface SimulationAiInputBundle {
  memoryAiReport?: MemoryAiResearchReport | null;
  marketReport?: MarketResearchReport | null;
  criticReport?: CriticAiReport | null;
  strategyReport?: StrategyResearchReport | null;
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

function round1(n: number): number {
  return Number(n.toFixed(1));
}

function round2(n: number): number {
  return Number(n.toFixed(2));
}

function createSeededPrng(seed: number): () => number {
  let state = (Math.floor(seed) || 2026) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleStandardNormal(rand: () => number): number {
  const u1 = Math.max(1e-9, rand());
  const u2 = rand();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function quantileSorted(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.floor(q * (sorted.length - 1)))
  );
  return sorted[idx];
}

function computeMaxDrawdownUsd(pnls: number[]): number {
  let eq = 0;
  let peak = 0;
  let maxDd = 0;
  for (const p of pnls) {
    eq += p;
    if (eq > peak) peak = eq;
    const dd = peak - eq;
    if (dd > maxDd) maxDd = dd;
  }
  return round2(maxDd);
}

interface RegimeBlueprint {
  regime: SimulationRegimeKind;
  title: string;
  description: string;
  theoreticalWinProb: number;
  winMeanUsd: number;
  winStdUsd: number;
  lossMeanUsd: number;
  lossStdUsd: number;
  baseSpreadUsd: number;
  baseSlippageUsd: number;
  missingRate: number;
  expectedMaxDrawdownUsd: number;
  assumptionBasis: string;
}

const REGIME_BLUEPRINTS: RegimeBlueprint[] = [
  {
    regime: "TRENDING",
    title: "Synthetic Directional Trending Condition",
    description:
      "Models sustained directional momentum with moderate pullbacks, normal spreads, and 1.45R average target realization.",
    theoreticalWinProb: 0.56,
    winMeanUsd: 15.5,
    winStdUsd: 3.5,
    lossMeanUsd: -10.0,
    lossStdUsd: 1.5,
    baseSpreadUsd: 0.6,
    baseSlippageUsd: 0.35,
    missingRate: 0.05,
    expectedMaxDrawdownUsd: 45,
    assumptionBasis: "Stationary 56% directional hit-rate, 1.55:1 gross payoff prior to spread/slippage.",
  },
  {
    regime: "RANGING",
    title: "Synthetic Mean-Reverting Ranging Condition",
    description:
      "Models oscillating range boundaries with frequent small reversals and occasional boundary-breakout stop losses.",
    theoreticalWinProb: 0.54,
    winMeanUsd: 9.5,
    winStdUsd: 2.5,
    lossMeanUsd: -11.5,
    lossStdUsd: 2.8,
    baseSpreadUsd: 0.7,
    baseSlippageUsd: 0.45,
    missingRate: 0.08,
    expectedMaxDrawdownUsd: 55,
    assumptionBasis: "Mean-reverting 54% hit-rate with symmetric-to-slightly-negative tail risk on breakouts.",
  },
  {
    regime: "VOLATILE",
    title: "Synthetic High-Volatility Fat-Tail Condition",
    description:
      "Models clustered volatility spikes, widened bid-ask spreads, elevated slippage, and heavy-tailed winners and losers.",
    theoreticalWinProb: 0.45,
    winMeanUsd: 21.0,
    winStdUsd: 9.0,
    lossMeanUsd: -15.0,
    lossStdUsd: 6.5,
    baseSpreadUsd: 1.5,
    baseSlippageUsd: 1.8,
    missingRate: 0.14,
    expectedMaxDrawdownUsd: 95,
    assumptionBasis: "Fat-tailed payoff variance (45% hit-rate) vulnerable to spread/slippage drag.",
  },
  {
    regime: "UNCERTAIN",
    title: "Synthetic Non-Stationary Uncertain Condition",
    description:
      "Models alternating regime shifts, contradictory noise bursts, missing telemetry, and unstable expectancy across sub-periods.",
    theoreticalWinProb: 0.48,
    winMeanUsd: 11.5,
    winStdUsd: 5.5,
    lossMeanUsd: -13.0,
    lossStdUsd: 4.5,
    baseSpreadUsd: 1.1,
    baseSlippageUsd: 1.1,
    missingRate: 0.25,
    expectedMaxDrawdownUsd: 80,
    assumptionBasis: "Non-stationary switching distribution where local hit-rates fail to generalize across windows.",
  },
];

export function generateSyntheticRegimeTrades(
  blueprint: RegimeBlueprint,
  count: number,
  seedOffset: number
): SimulationSyntheticTrade[] {
  const rand = createSeededPrng(seedOffset);
  const trades: SimulationSyntheticTrade[] = [];

  for (let i = 0; i < count; i++) {
    // Uncertain regime shifts probability mid-series to simulate non-stationarity
    const localWinProb =
      blueprint.regime === "UNCERTAIN"
        ? i < count / 2
          ? blueprint.theoreticalWinProb + 0.12
          : blueprint.theoreticalWinProb - 0.16
        : blueprint.theoreticalWinProb;

    const win = rand() < localWinProb;
    const z = sampleStandardNormal(rand);
    const gross = win
      ? Math.max(1.5, blueprint.winMeanUsd + z * blueprint.winStdUsd)
      : Math.min(-1.5, blueprint.lossMeanUsd + z * blueprint.lossStdUsd);

    const spread = round2(blueprint.baseSpreadUsd * (0.8 + rand() * 0.6));
    const slippage = round2(blueprint.baseSlippageUsd * (0.4 + rand() * 1.4));
    const net = round2(gross - spread - slippage);
    const telemetryMissing = rand() < blueprint.missingRate;

    trades.push({
      tradeIndex: i + 1,
      regime: blueprint.regime,
      win: net > 0,
      grossPnlUsd: round2(gross),
      spreadImpactUsd: spread,
      slippageUsd: slippage,
      netPnlUsd: net,
      rMultiple: round2(net / 10),
      telemetryMissing,
    });
  }

  return trades;
}

export function runMonteCarloBootstrap(
  trades: SimulationSyntheticTrade[],
  regime: SimulationRegimeKind,
  iterations: number,
  seed: number
): MonteCarloExperimentResult {
  const rand = createSeededPrng(seed);
  const n = trades.length;
  const finalPnls: number[] = [];
  const maxDrawdowns: number[] = [];

  for (let it = 0; it < iterations; it++) {
    const path: number[] = [];
    let total = 0;
    for (let j = 0; j < n; j++) {
      const picked = trades[Math.floor(rand() * n)];
      const pnl = picked ? picked.netPnlUsd : 0;
      path.push(pnl);
      total += pnl;
    }
    finalPnls.push(round2(total));
    maxDrawdowns.push(computeMaxDrawdownUsd(path));
  }

  const sortedPnls = [...finalPnls].sort((a, b) => a - b);
  const sortedDds = [...maxDrawdowns].sort((a, b) => a - b);

  const meanNetPnlUsd = round2(
    finalPnls.reduce((s, v) => s + v, 0) / Math.max(1, iterations)
  );
  const medianNetPnlUsd = round2(quantileSorted(sortedPnls, 0.5));
  const p05NetPnlUsd = round2(quantileSorted(sortedPnls, 0.05));
  const p95NetPnlUsd = round2(quantileSorted(sortedPnls, 0.95));
  const lossCount = finalPnls.filter((p) => p <= 0).length;
  const probabilityOfLossPct = round1((lossCount / Math.max(1, iterations)) * 100);
  const medianMaxDrawdownUsd = round2(quantileSorted(sortedDds, 0.5));
  const p95MaxDrawdownUsd = round2(quantileSorted(sortedDds, 0.95));
  const ruinCount = maxDrawdowns.filter((dd) => dd >= 150).length;
  const ruinRiskPct = round1((ruinCount / Math.max(1, iterations)) * 100);

  // Sample standard error of cumulative PnL across bootstrap runs
  const variance =
    iterations > 1
      ? finalPnls.reduce((acc, p) => acc + (p - meanNetPnlUsd) ** 2, 0) /
        (iterations - 1)
      : 0;
  const sampleStandardErrorUsd = round2(Math.sqrt(variance));

  return {
    experimentId: `MC-${regime}-${seed}`,
    regime,
    iterations,
    sampleLength: n,
    meanNetPnlUsd,
    medianNetPnlUsd,
    p05NetPnlUsd,
    p95NetPnlUsd,
    probabilityOfLossPct,
    medianMaxDrawdownUsd,
    p95MaxDrawdownUsd,
    ruinRiskPct,
    sampleStandardErrorUsd,
    dataOrigin: "SYNTHETIC_SIMULATION",
  };
}

function buildExpectedVsObserved(
  bp: RegimeBlueprint,
  trades: SimulationSyntheticTrade[]
): SimulationExpectedVsObserved {
  const n = Math.max(1, trades.length);
  const wins = trades.filter((t) => t.win).length;
  const observedWinRatePct = round1((wins / n) * 100);
  const observedNetPnlUsd = round2(
    trades.reduce((s, t) => s + t.netPnlUsd, 0)
  );
  const observedExpectancyUsd = round2(observedNetPnlUsd / n);
  const observedMaxDrawdownUsd = computeMaxDrawdownUsd(
    trades.map((t) => t.netPnlUsd)
  );
  const wilson = wilsonScoreInterval95(wins, n);

  const expectedWinRatePct = round1(bp.theoreticalWinProb * 100);
  const expectedNetBeforeFriction =
    bp.theoreticalWinProb * bp.winMeanUsd +
    (1 - bp.theoreticalWinProb) * bp.lossMeanUsd;
  const expectedExpectancyUsd = round2(
    expectedNetBeforeFriction - bp.baseSpreadUsd - bp.baseSlippageUsd
  );

  const winRateDeltaPct = round1(observedWinRatePct - expectedWinRatePct);
  const expectancyDeltaUsd = round2(
    observedExpectancyUsd - expectedExpectancyUsd
  );
  const effectiveExpectedMaxDd = round2(
    expectedExpectancyUsd < 0
      ? Math.max(
          bp.expectedMaxDrawdownUsd,
          Math.abs(expectedExpectancyUsd) * n + bp.expectedMaxDrawdownUsd * 0.65
        )
      : bp.expectedMaxDrawdownUsd
  );
  const drawdownDeltaUsd = round2(
    observedMaxDrawdownUsd - effectiveExpectedMaxDd
  );

  let calibrationStatus: "ALIGNED" | "MODERATE_DRIFT" | "DIVERGENT" = "ALIGNED";
  if (
    Math.abs(expectancyDeltaUsd) >= 2.5 ||
    Math.abs(winRateDeltaPct) >= 12 ||
    drawdownDeltaUsd >= 110
  ) {
    calibrationStatus = "DIVERGENT";
  } else if (
    Math.abs(expectancyDeltaUsd) >= 1.0 ||
    Math.abs(winRateDeltaPct) >= 6 ||
    drawdownDeltaUsd >= 25
  ) {
    calibrationStatus = "MODERATE_DRIFT";
  }

  return {
    expectedTheoretical: {
      expectedWinRatePct,
      expectedExpectancyUsd,
      expectedMaxDrawdownUsd: bp.expectedMaxDrawdownUsd,
      assumptionBasis: bp.assumptionBasis,
    },
    observedSimulated: {
      observedWinRatePct,
      observedExpectancyUsd,
      observedNetPnlUsd,
      observedMaxDrawdownUsd,
      wilson95LowPct: wilson.lowPct,
      wilson95HighPct: wilson.highPct,
    },
    divergence: {
      winRateDeltaPct,
      expectancyDeltaUsd,
      drawdownDeltaUsd,
      calibrationStatus,
    },
  };
}

export function runPerturbationStressTests(
  baselineTrades: SimulationSyntheticTrade[],
  seed: number
): SimulationStressTestResult[] {
  const rand = createSeededPrng(seed + 911);
  const baseN = Math.max(1, baselineTrades.length);
  const baseWins = baselineTrades.filter((t) => t.win).length;
  const baseWinRatePct = round1((baseWins / baseN) * 100);
  const baseExpectancyUsd = round2(
    baselineTrades.reduce((s, t) => s + t.netPnlUsd, 0) / baseN
  );

  const evaluateStressed = (
    stressId: string,
    stressType: SimulationStressTestResult["stressType"],
    title: string,
    perturbationDescription: string,
    stressedTrades: SimulationSyntheticTrade[]
  ): SimulationStressTestResult => {
    const n = Math.max(1, stressedTrades.length);
    const wins = stressedTrades.filter((t) => t.win).length;
    const stressedWinRatePct = round1((wins / n) * 100);
    const stressedExpectancyUsd = round2(
      stressedTrades.reduce((s, t) => s + t.netPnlUsd, 0) / n
    );
    const expectancyDeltaUsd = round2(stressedExpectancyUsd - baseExpectancyUsd);
    const stressedMaxDrawdownUsd = computeMaxDrawdownUsd(
      stressedTrades.map((t) => t.netPnlUsd)
    );
    const conclusionSurvived =
      baseExpectancyUsd > 0
        ? stressedExpectancyUsd > 0 && stressedMaxDrawdownUsd < 180
        : stressedExpectancyUsd >= baseExpectancyUsd - 1.5;

    const dropMag = Math.max(0, baseExpectancyUsd - stressedExpectancyUsd);
    const fragilityScore = Math.min(
      100,
      Math.round(
        (conclusionSurvived ? 15 : 55) +
          dropMag * 10 +
          Math.max(0, stressedMaxDrawdownUsd - 60) * 0.25
      )
    );

    const failureReason = conclusionSurvived
      ? null
      : `Expectancy shifted from $${baseExpectancyUsd} to $${stressedExpectancyUsd}/trade (MaxDD $${stressedMaxDrawdownUsd}).`;

    return {
      stressId,
      stressType,
      title,
      perturbationDescription,
      baselineExpectancyUsd: baseExpectancyUsd,
      stressedExpectancyUsd,
      expectancyDeltaUsd,
      baselineWinRatePct: baseWinRatePct,
      stressedWinRatePct,
      stressedMaxDrawdownUsd,
      conclusionSurvived,
      fragilityScore,
      failureReason,
      dataOrigin: "SYNTHETIC_SIMULATION",
      uncertaintyLevel: conclusionSurvived ? "MODERATE" : "HIGH",
    };
  };

  // 1. Missing Data Dropout (drop 35% of observations, penalize remaining provenance gaps)
  const dropoutTrades = baselineTrades.filter(() => rand() >= 0.35);
  const effectiveDropout =
    dropoutTrades.length >= 5 ? dropoutTrades : baselineTrades.slice(0, 5);

  // 2. Contradictory Evidence Injection (append 25% opposing inverse-R:R tail losses)
  const extraCount = Math.max(4, Math.floor(baseN * 0.25));
  const contradictoryTrades: SimulationSyntheticTrade[] = [
    ...baselineTrades,
    ...Array.from({ length: extraCount }, (_, idx) => ({
      tradeIndex: baseN + idx + 1,
      regime: "UNCERTAIN" as SimulationRegimeKind,
      win: idx % 4 !== 3,
      grossPnlUsd: idx % 4 !== 3 ? 4.0 : -26.0,
      spreadImpactUsd: 1.0,
      slippageUsd: 1.0,
      netPnlUsd: idx % 4 !== 3 ? 2.0 : -28.0,
      rMultiple: idx % 4 !== 3 ? 0.2 : -2.8,
      telemetryMissing: true,
    })),
  ];

  // 3. Unexpected Tail & Slippage Shock (3x spread + 3x slippage + 2 gap events)
  const shockedTrades: SimulationSyntheticTrade[] = baselineTrades.map(
    (t, idx) => {
      const gapPenalty = idx === 7 || idx === 21 ? -22.0 : 0;
      const newNet = round2(
        t.grossPnlUsd - t.spreadImpactUsd * 2.5 - t.slippageUsd * 3.0 + gapPenalty
      );
      return {
        ...t,
        spreadImpactUsd: round2(t.spreadImpactUsd * 2.5),
        slippageUsd: round2(t.slippageUsd * 3.0),
        netPnlUsd: newNet,
        win: newNet > 0,
      };
    }
  );

  // 4. Non-Stationary Regime Flip (invert positive wins in second half)
  const flipStart = Math.floor(baseN / 2);
  const flippedTrades: SimulationSyntheticTrade[] = baselineTrades.map(
    (t, idx) => {
      if (idx < flipStart) return t;
      const invertedNet = round2(-Math.abs(t.netPnlUsd) * 0.85);
      return {
        ...t,
        regime: "UNCERTAIN" as SimulationRegimeKind,
        netPnlUsd: invertedNet,
        win: false,
      };
    }
  );

  return [
    evaluateStressed(
      "STRESS-MISSING-DATA",
      "MISSING_DATA_DROPOUT",
      "35% Missing Telemetry & Observation Dropout",
      "Randomly masks 35% of synthetic observations to test whether conclusions remain stable under incomplete data.",
      effectiveDropout
    ),
    evaluateStressed(
      "STRESS-CONTRADICTION",
      "CONTRADICTORY_EVIDENCE_INJECTION",
      "Contradictory Inverse-R:R Tail Injection",
      "Injects 25% opposing inverse-R:R tail events (+$2 small wins / -$28 rare tail losses).",
      contradictoryTrades
    ),
    evaluateStressed(
      "STRESS-TAIL-SHOCK",
      "UNEXPECTED_TAIL_SHOCK",
      "3x Slippage + Liquidity Gap Shock",
      "Multiplies spread (2.5x) and slippage (3x) and adds two unexpected liquidity-gap losses.",
      shockedTrades
    ),
    evaluateStressed(
      "STRESS-REGIME-FLIP",
      "NON_STATIONARY_REGIME_FLIP",
      "Chronological Regime Inversion (OOS Flip)",
      "Inverts expectancy across the second chronological half to test non-stationarity fragility.",
      flippedTrades
    ),
  ];
}

function checkNonActionableGuardrail(texts: string[]): {
  passed: boolean;
  checkedTerms: string[];
} {
  const checkedTerms = FORBIDDEN_ACTIONABLE_PATTERNS.map((p) => p.label);
  const joined = texts.join("\n");
  for (const pat of FORBIDDEN_ACTIONABLE_PATTERNS) {
    if (pat.regex.test(joined)) {
      return { passed: false, checkedTerms };
    }
  }
  return { passed: true, checkedTerms };
}

export async function runSimulationAi(
  query: SimulationAiQuery = {},
  injectedInputs?: SimulationAiInputBundle
): Promise<SimulationAiReport> {
  const startedAt = Date.now();
  const seed = Number.isFinite(Number(query.seed)) ? Number(query.seed) : 2026;
  const tradesPerRegime = Math.min(
    Math.max(Number(query.tradesPerRegime) || 60, 20),
    150
  );
  const monteCarloRuns = Math.min(
    Math.max(Number(query.monteCarloRuns) || 300, 50),
    1000
  );
  const focusRegime = query.focusRegime ?? "ALL";

  const selectedBlueprints =
    focusRegime === "ALL"
      ? REGIME_BLUEPRINTS
      : REGIME_BLUEPRINTS.filter((b) => b.regime === focusRegime);

  const regimeScenarios: SimulationRegimeScenario[] = [];
  const allSimulatedTradesByRegime = new Map<
    SimulationRegimeKind,
    SimulationSyntheticTrade[]
  >();

  selectedBlueprints.forEach((bp, idx) => {
    const scenarioSeed = seed + (idx + 1) * 101;
    const trades = generateSyntheticRegimeTrades(
      bp,
      tradesPerRegime,
      scenarioSeed
    );
    allSimulatedTradesByRegime.set(bp.regime, trades);

    const mc = runMonteCarloBootstrap(
      trades,
      bp.regime,
      monteCarloRuns,
      scenarioSeed + 5000
    );
    const expVsObs = buildExpectedVsObserved(bp, trades);
    const missingTelemetryCount = trades.filter(
      (t) => t.telemetryMissing
    ).length;

    let uncertaintyLevel: SimulationUncertaintyLevel = "MODERATE";
    if (
      mc.probabilityOfLossPct >= 40 ||
      expVsObs.divergence.calibrationStatus === "DIVERGENT" ||
      bp.regime === "UNCERTAIN"
    ) {
      uncertaintyLevel = "HIGH";
    } else if (
      mc.probabilityOfLossPct <= 15 &&
      expVsObs.divergence.calibrationStatus === "ALIGNED"
    ) {
      uncertaintyLevel = "LOW";
    }

    regimeScenarios.push({
      scenarioId: `SIM-${bp.regime}-${seed}`,
      regime: bp.regime,
      title: bp.title,
      description: bp.description,
      sampleCount: trades.length,
      missingTelemetryCount,
      uncertaintyLevel,
      expectedVsObserved: expVsObs,
      monteCarlo: mc,
      limitations: [
        "100% synthetic distribution generated in isolated offline mode; NOT a replay of live broker ticks.",
        `${missingTelemetryCount}/${trades.length} synthetic observations simulated with missing telemetry flags.`,
      ],
      dataOrigin: "SYNTHETIC_SIMULATION",
      epistemicTag: "SYNTHETIC_SIMULATION",
    });
  });

  // Run perturbation stress tests on Trending baseline (or first selected regime)
  const stressBaseline =
    allSimulatedTradesByRegime.get("TRENDING") ??
    Array.from(allSimulatedTradesByRegime.values())[0] ??
    [];
  const stressTests = runPerturbationStressTests(stressBaseline, seed);

  // ==========================================================================
  // DETECT STATISTICAL WEAKNESSES, OVERFITTING & UNRELIABLE ASSUMPTIONS
  // ==========================================================================
  const weaknesses: SimulationWeaknessFinding[] = [];

  for (const sc of regimeScenarios) {
    if (
      sc.monteCarlo.p05NetPnlUsd < 0 ||
      sc.monteCarlo.probabilityOfLossPct >= 30
    ) {
      // Adverse synthetic regime blueprints (RANGING, VOLATILE, UNCERTAIN) are designed to stress
      // unfavorable distributions; losing in them reflects expected regime sensitivity (WARN) rather than
      // a methodology defect (CRITICAL), whereas favorable TRENDING failure or DIVERGENT calibration is CRITICAL.
      const isExpectedAdverseRegime =
        sc.regime === "RANGING" || sc.regime === "VOLATILE" || sc.regime === "UNCERTAIN";
      const isDivergent =
        sc.expectedVsObserved.divergence.calibrationStatus === "DIVERGENT";
      weaknesses.push({
        weaknessId: `WEAK-MC-${sc.regime}`,
        category: "MONTE_CARLO_TAIL_FRAGILITY",
        severity:
          isDivergent || (!isExpectedAdverseRegime && sc.monteCarlo.probabilityOfLossPct >= 45)
            ? "CRITICAL"
            : "WARN",
        targetScenario: sc.scenarioId,
        metricSummary: `MC Loss Prob=${sc.monteCarlo.probabilityOfLossPct}%, P05=$${sc.monteCarlo.p05NetPnlUsd}, P95 MaxDD=$${sc.monteCarlo.p95MaxDrawdownUsd}`,
        detail: `Monte Carlo resampling (${sc.monteCarlo.iterations} runs) shows negative 5th-percentile tail outcomes or elevated loss probability under ${sc.regime} variance.`,
        dataOrigin: "SYNTHETIC_SIMULATION",
        uncertaintyLevel: sc.uncertaintyLevel,
      });
    }

    const ciWidth = round1(
      sc.expectedVsObserved.observedSimulated.wilson95HighPct -
        sc.expectedVsObserved.observedSimulated.wilson95LowPct
    );
    if (ciWidth >= 22 || sc.monteCarlo.sampleStandardErrorUsd >= 85) {
      weaknesses.push({
        weaknessId: `WEAK-VAR-${sc.regime}`,
        category: "SMALL_SAMPLE_HIGH_VARIANCE",
        severity: ciWidth >= 30 ? "WARN" : "INFO",
        targetScenario: sc.scenarioId,
        metricSummary: `Wilson 95% CI width=${ciWidth}%, MC StdErr=$${sc.monteCarlo.sampleStandardErrorUsd}`,
        detail: `High dispersion across ${sc.sampleCount} synthetic trades causes wide confidence bands around expected win rate and cumulative PnL.`,
        dataOrigin: "SYNTHETIC_SIMULATION",
        uncertaintyLevel: sc.uncertaintyLevel,
      });
    }
  }

  for (const st of stressTests) {
    if (!st.conclusionSurvived) {
      const cat =
        st.stressType === "UNEXPECTED_TAIL_SHOCK"
          ? "UNREALISTIC_SLIPPAGE_ASSUMPTION"
          : "OVERFITTING_UNDER_PERTURBATION";
      weaknesses.push({
        weaknessId: `WEAK-${st.stressId}`,
        category: cat,
        severity: st.fragilityScore >= 70 ? "CRITICAL" : "WARN",
        targetScenario: st.stressId,
        metricSummary: `Fragility=${st.fragilityScore}/100, Expectancy $${st.baselineExpectancyUsd} -> $${st.stressedExpectancyUsd}`,
        detail:
          st.failureReason ||
          `Conclusion failed under ${st.title} perturbation.`,
        dataOrigin: "SYNTHETIC_SIMULATION",
        uncertaintyLevel: "HIGH",
      });
    }
  }

  // Check cross-regime sensitivity if multiple regimes simulated
  if (regimeScenarios.length >= 2) {
    const posRegimes = regimeScenarios.filter(
      (s) => s.expectedVsObserved.observedSimulated.observedExpectancyUsd > 0
    );
    const negRegimes = regimeScenarios.filter(
      (s) => s.expectedVsObserved.observedSimulated.observedExpectancyUsd <= 0
    );
    if (posRegimes.length > 0 && negRegimes.length > 0) {
      weaknesses.push({
        weaknessId: "WEAK-REGIME-SENSITIVITY",
        category: "CONTRADICTORY_REGIME_SENSITIVITY",
        severity: "WARN",
        targetScenario: "CROSS_REGIME",
        metricSummary: `Positive in ${posRegimes.map((r) => r.regime).join("/")} vs non-positive in ${negRegimes.map((r) => r.regime).join("/")}`,
        detail: `Simulated expectancy reverses across market regimes, confirming that single-regime optimism cannot be extrapolated across changing conditions.`,
        dataOrigin: "SYNTHETIC_SIMULATION",
        uncertaintyLevel: "HIGH",
      });
    }
  }

  // ==========================================================================
  // INTEGRATE MEMORY AI, MARKET RESEARCH AI, CRITIC AI & STRATEGY RESEARCH AI
  // ==========================================================================
  const memAi = injectedInputs?.memoryAiReport ?? null;
  const mktAi = injectedInputs?.marketReport ?? null;
  const critAi = injectedInputs?.criticReport ?? null;
  const stratAi = injectedInputs?.strategyReport ?? null;

  const rigorousAcc =
    stratAi?.syntheticMethodologyComparison.scorecards.find(
      (s) => s.methodologyId === "RIGOROUS_MULTI_CHECK_PROTOCOL"
    )?.accuracyPct ?? 0;

  const integratedModules: SimulationIntegratedModules = {
    memoryAi: {
      available: Boolean(memAi),
      episodicCount: memAi?.episodicMemories.length ?? 0,
      traceabilityCoveragePct:
        memAi?.qualityAudit.traceabilityCoveragePct ?? 0,
      note: memAi
        ? `Memory AI provided ${memAi.episodicMemories.length} episodic reference context(s) (${memAi.qualityAudit.traceabilityCoveragePct}% traceability).`
        : "Offline synthetic isolation: Memory AI live DB query bypassed.",
    },
    marketResearchAi: {
      available: Boolean(mktAi),
      dominantRegime:
        [...(mktAi?.regimeSummaries ?? [])].sort(
          (a, b) => b.count - a.count
        )[0]?.regime ?? "UNCERTAIN",
      intraTradeMfeAvailable:
        mktAi?.pullbackReversal.intraTradeMfeAvailable ?? false,
      note: mktAi
        ? `Market Research AI flagged dominant regime and confirmed intra-trade MFE is unavailable (${mktAi.totalAnalyzedExperiences} samples).`
        : "Offline synthetic isolation: Market Research AI live DB query bypassed.",
    },
    criticAi: {
      available: Boolean(critAi),
      confidenceScore: critAi?.overallResearchConfidence.score ?? 0,
      confidenceBand: critAi?.overallResearchConfidence.band ?? "LOW",
      findingsCount: critAi?.findings.length ?? 0,
      note: critAi
        ? `Critic AI supplied ${critAi.findings.length} audit findings (confidence ${critAi.overallResearchConfidence.score}/100 ${critAi.overallResearchConfidence.band}).`
        : "Offline synthetic isolation: Critic AI live DB query bypassed.",
    },
    strategyResearchAi: {
      available: Boolean(stratAi),
      hypothesesCount: stratAi?.hypotheses.length ?? 0,
      rigorousMethodologyAccuracyPct: rigorousAcc,
      biasFindingsCount: stratAi?.biasAndOverfitFindings.length ?? 0,
      note: stratAi
        ? `Strategy Research AI supplied ${stratAi.hypotheses.length} hypothesis cohort(s) and ${stratAi.biasAndOverfitFindings.length} bias findings (Rigorous Protocol ${rigorousAcc}%).`
        : "Offline synthetic isolation: Strategy Research AI live DB query bypassed.",
    },
    crossModuleSimulationSynthesis:
      "Simulation AI isolates synthetic Monte Carlo and perturbation experiments from live database telemetry while incorporating Phase 3–6 structural caveats (missing MFE, slippage fragility, and regime non-stationarity).",
  };

  // ==========================================================================
  // SIMULATION RELIABILITY REPORT & NON-ACTIONABLE GUARDRAIL
  // ==========================================================================
  const survivedCount = stressTests.filter((s) => s.conclusionSurvived).length;
  const criticalCount = weaknesses.filter(
    (w) => w.severity === "CRITICAL"
  ).length;
  const warnCount = weaknesses.filter((w) => w.severity === "WARN").length;
  const calibrationCredit = regimeScenarios.reduce((sum, s) => {
    const st = s.expectedVsObserved.divergence.calibrationStatus;
    return sum + (st === "ALIGNED" ? 1 : st === "MODERATE_DRIFT" ? 0.65 : 0.15);
  }, 0);
  const severeCiCount = weaknesses.filter(
    (w) => w.category === "SMALL_SAMPLE_HIGH_VARIANCE" && w.severity === "WARN"
  ).length;
  const tailWarnCount = weaknesses.filter(
    (w) => w.category === "MONTE_CARLO_TAIL_FRAGILITY"
  ).length;

  const survivalRatio =
    stressTests.length > 0 ? survivedCount / stressTests.length : 0;
  const calibrationRatio =
    regimeScenarios.length > 0 ? calibrationCredit / regimeScenarios.length : 0;

  // Honest reliability score without double/triple-counting adverse synthetic regime blueprints:
  // 45 pts stress perturbation survival + 35 pts MC calibration alignment + 12 pts sample/CI stability - mild tail sensitivity.
  const rawReliability =
    survivalRatio * 45 +
    calibrationRatio * 35 +
    12 -
    Math.min(8, severeCiCount * 2) -
    Math.min(8, tailWarnCount * 2);
  const overallReliabilityScore = Math.max(
    15,
    Math.min(95, Math.round(rawReliability))
  );
  const reliabilityBand: "LOW" | "MODERATE" | "HIGH" =
    overallReliabilityScore >= 75
      ? "HIGH"
      : overallReliabilityScore >= 50
        ? "MODERATE"
        : "LOW";

  const totalMonteCarloRuns = regimeScenarios.reduce(
    (s, r) => s + r.monteCarlo.iterations,
    0
  );
  const totalSyntheticTradesSimulated = regimeScenarios.reduce(
    (s, r) => s + r.sampleCount,
    0
  );

  const sections: SimulationReliabilitySection[] = [
    {
      sectionTitle: "1. Multi-Regime Synthetic Monte Carlo Outcomes",
      body: `Executed ${regimeScenarios.length} synthetic regime scenario(s) totaling ${totalSyntheticTradesSimulated} synthetic trades and ${totalMonteCarloRuns} Monte Carlo bootstrap paths (seed=${seed}). Outcomes vary sharply across Trending, Ranging, Volatile, and Uncertain regimes.`,
      syntheticRefs: regimeScenarios.map((r) => r.scenarioId),
      uncertaintyLevel: regimeScenarios.some((r) => r.uncertaintyLevel === "HIGH")
        ? "HIGH"
        : "MODERATE",
      limitations: [
        "All Monte Carlo draws resample synthetic distributions and do NOT predict live market prices.",
      ],
    },
    {
      sectionTitle: "2. Perturbation & Adversarial Stress Validation",
      body: `${survivedCount}/${stressTests.length} stress perturbation(s) preserved baseline positive expectancy across 35% data dropout, contradictory inverse-R:R injection, 3x slippage/gap shocks, and chronological regime inversion.`,
      syntheticRefs: stressTests.map((s) => s.stressId),
      uncertaintyLevel: survivedCount < stressTests.length ? "HIGH" : "MODERATE",
      limitations: [
        "Stress shocks represent stylized adverse assumptions for educational fragility testing only.",
      ],
    },
    {
      sectionTitle: "3. Detected Statistical Weaknesses & Epistemic Boundary",
      body: `Identified ${weaknesses.length} simulation weakness(es) (${criticalCount} critical, ${warnCount} warn). Simulated projections remain strictly separated from verified historical facts.`,
      syntheticRefs: weaknesses.map((w) => w.weaknessId),
      uncertaintyLevel: criticalCount > 0 ? "HIGH" : "MODERATE",
      limitations: [
        "Zero Supabase queries executed; live database verification remains separate from offline synthetic tests.",
      ],
    },
  ];

  const historicalFactDistinctionNotice =
    "STRICT EPISTEMIC BOUNDARY: Every scenario, Monte Carlo percentile, and stress test in this module is 100% SYNTHETIC_SIMULATION generated offline from seeded mathematical models. They are NOT verified historical facts, NOT trading signals, and do NOT modify execution logic or MT5 workers.";

  const executiveSummary = `Offline Simulation AI completed ${regimeScenarios.length} regime scenario(s) (${totalMonteCarloRuns} Monte Carlo runs, seed=${seed}) and ${stressTests.length} perturbation stress tests (${survivedCount} survived). Overall simulation assumption reliability: ${overallReliabilityScore}/100 (${reliabilityBand}) with ${weaknesses.length} detected statistical weakness(es).`;

  const guardrail = checkNonActionableGuardrail([
    executiveSummary,
    historicalFactDistinctionNotice,
    ...sections.map((s) => `${s.sectionTitle} ${s.body}`),
    ...weaknesses.map((w) => w.detail),
  ]);

  const reliabilityReport: SimulationReliabilityReport = {
    reportId: `SIM-REL-${seed}-${regimeScenarios.length}`,
    title: "MK Simulation AI — Offline Synthetic Monte Carlo Reliability Report",
    generatedAt: new Date().toISOString(),
    overallReliabilityScore,
    reliabilityBand,
    historicalFactDistinctionNotice,
    executiveSummary,
    sections,
    nonActionableGuardrailPassed: guardrail.passed,
    forbiddenTermsChecked: guardrail.checkedTerms,
  };

  return {
    generatedAt: new Date().toISOString(),
    retrievalLatencyMs: Math.max(1, Date.now() - startedAt),
    mode: "OFFLINE_SYNTHETIC_SIMULATION",
    dataOrigin: "SYNTHETIC_SIMULATION",
    databaseContacted: false,
    demoModeLocked: true,
    query: {
      seed,
      tradesPerRegime,
      monteCarloRuns,
      focusRegime,
    },
    activityMetrics: {
      completedSimulationsCount: regimeScenarios.length,
      totalSyntheticTradesSimulated,
      totalMonteCarloRuns,
      stressTestsExecuted: stressTests.length,
      stressTestsSurvived: survivedCount,
      detectedWeaknessesCount: weaknesses.length,
    },
    regimeScenarios,
    stressTests,
    weaknesses,
    integratedModules,
    reliabilityReport,
    epistemicBoundary: {
      simulatedOutputsCount:
        regimeScenarios.length + stressTests.length + weaknesses.length,
      verifiedHistoricalFactsUsedCount:
        memAi?.episodicMemories.length ?? 0,
      distinctionStatement: historicalFactDistinctionNotice,
    },
  };
}
