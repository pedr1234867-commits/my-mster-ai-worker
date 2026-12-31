import "server-only";
import {
  getMemoryHealthReport,
  retrieveRelevantMemories,
} from "@/lib/cognitiveMemory";
import { runMemoryAiResearch } from "@/lib/memoryAi";
import { runMarketResearchAi } from "@/lib/marketResearchAi";
import type {
  CriticAiQuery,
  CriticAiReport,
  CriticCounterevidenceChallenge,
  CriticCoverageDistinction,
  CriticFinding,
  CriticInfrastructureSafetyAdvisory,
  CriticModuleReview,
  CriticReasoningArchitecture,
  CriticScoreFactor,
  CriticSimulationWeakness,
  CriticStatisticalInterval,
  CriticTargetModule,
  MarketResearchReport,
  MemoryAiResearchReport,
  MemoryEpistemicTag,
  MemoryHealthReport,
  MemoryRetrievalResult,
} from "@/types/system";

/**
 * PHASE 5 — ADVANCED CRITIC AI (Refined Strictly Read-Only Skeptic & Audit Engine)
 *
 * - Validates summary arithmetic, counts, and per-record consistency independently.
 * - Detects misleading conclusions in both directions (low-WR/positive-PnL AND high-WR/negative-PnL).
 * - Uses Wilson Score 95% confidence intervals rather than rigid N<5 cutoffs alone.
 * - Distinguishes deterministic rule-based validation from statistical/AI reasoning.
 * - Reports unresolved execution-layer safety advisories separately from research scoring.
 */

export interface CriticAuditInputBundle {
  health: MemoryHealthReport;
  rawMemory: MemoryRetrievalResult;
  memoryAiReport: MemoryAiResearchReport;
  marketReport: MarketResearchReport;
}

function bandFromScore(score: number): "LOW" | "MODERATE" | "HIGH" {
  if (score >= 75) return "HIGH";
  if (score >= 50) return "MODERATE";
  return "LOW";
}

function clampScore(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

/**
 * Exact Wilson Score 95% binomial confidence interval (z = 1.96).
 * Avoids naive small-N thresholds by quantifying true win-rate uncertainty width.
 */
function wilsonScoreInterval95(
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
  const lowPct = Number((Math.max(0, center - half) * 100).toFixed(1));
  const highPct = Number((Math.min(1, center + half) * 100).toFixed(1));
  const widthPct = Number((highPct - lowPct).toFixed(1));
  return { lowPct, highPct, widthPct };
}

export async function runCriticAiAudit(
  query: CriticAiQuery = {},
  injectedInputs?: CriticAuditInputBundle
): Promise<CriticAiReport> {
  const startedAt = Date.now();
  const normalizedSymbol =
    query.symbol && query.symbol !== "ALL"
      ? query.symbol.trim().toUpperCase()
      : undefined;
  const limit = Math.min(Math.max(Number(query.limit) || 200, 20), 250);

  let health: MemoryHealthReport;
  let rawMemory: MemoryRetrievalResult;
  let memoryAiReport: MemoryAiResearchReport;
  let marketReport: MarketResearchReport;

  if (injectedInputs) {
    health = injectedInputs.health;
    rawMemory = injectedInputs.rawMemory;
    memoryAiReport = injectedInputs.memoryAiReport;
    marketReport = injectedInputs.marketReport;
  } else {
    const [h, rm] = await Promise.all([
      getMemoryHealthReport(),
      retrieveRelevantMemories({ symbol: normalizedSymbol, limit }),
    ]);
    health = h;
    rawMemory = rm;
    memoryAiReport = await runMemoryAiResearch(
      { symbol: normalizedSymbol, limit },
      { health: h, corpus: rm }
    );
    marketReport = await runMarketResearchAi(
      { symbol: normalizedSymbol, limit },
      memoryAiReport
    );
  }

  const episodic = memoryAiReport.episodicMemories;
  const totalExp = episodic.length;
  const samples = marketReport.samples;
  const passedIntegrityCount = health.integrityChecks.filter(
    (c) => c.passed
  ).length;
  const totalIntegrityCount = health.integrityChecks.length;

  // ============================================================================
  // 1. CLEAR DISTINCTION: BASE TRADE/HASH COVERAGE VS FULL SIGNAL/LESSON LINKAGE
  // ============================================================================
  let baseTradeAndHashCount = 0;
  let fullSignalLinkageCount = 0;
  let fullLessonLinkageCount = 0;
  let fullEndToEndProvenanceCount = 0;
  const missingSignalIdTickets: number[] = [];

  for (const item of episodic) {
    const exp = item.experience;
    const hasBase =
      exp.trade_ticket > 0 &&
      Boolean(exp.id) &&
      typeof exp.content_sha256 === "string" &&
      exp.content_sha256.length === 64;
    const hasSignal = Boolean(item.evidence.signalId);
    const hasLesson = Boolean(item.evidence.lessonId);

    if (hasBase) baseTradeAndHashCount += 1;
    if (hasSignal) fullSignalLinkageCount += 1;
    else missingSignalIdTickets.push(exp.trade_ticket);
    if (hasLesson) fullLessonLinkageCount += 1;
    if (hasBase && (hasSignal || hasLesson)) fullEndToEndProvenanceCount += 1;
  }

  const pct = (count: number, denom: number): number =>
    denom > 0 ? Number(((count / denom) * 100).toFixed(1)) : 0;

  const baseTradeAndHashPct = pct(baseTradeAndHashCount, totalExp);
  const fullSignalLinkagePct = pct(fullSignalLinkageCount, totalExp);
  const fullLessonLinkagePct = pct(fullLessonLinkageCount, totalExp);
  const fullEndToEndProvenancePct = pct(fullEndToEndProvenanceCount, totalExp);

  const coverageDistinction: CriticCoverageDistinction = {
    totalExperiences: totalExp,
    baseTradeAndHashCount,
    baseTradeAndHashPct,
    fullSignalLinkageCount,
    fullSignalLinkagePct,
    fullLessonLinkageCount,
    fullLessonLinkagePct,
    fullEndToEndProvenanceCount,
    fullEndToEndProvenancePct,
    missingSignalIdTickets,
    reconciliationNote:
      totalExp === 0
        ? "No experiences available in current filter."
        : `Base trade/hash provenance is ${baseTradeAndHashPct}% (${baseTradeAndHashCount}/${totalExp} trades have valid trade_ticket, experience UUID, and 64-char SHA-256), whereas full upstream signal linkage is ${fullSignalLinkagePct}% (${fullSignalLinkageCount}/${totalExp}) and full lesson linkage is ${fullLessonLinkagePct}% (${fullLessonLinkageCount}/${totalExp}). ${missingSignalIdTickets.length} trade(s) lack stored signal_id/EMA/ATR snapshots and must NOT be treated as fully indicator-verified.`,
    epistemicTag: "VERIFIED_FACT",
  };

  // ============================================================================
  // 2. INDEPENDENT RULE-BASED ARITHMETIC, INTEGRITY & FABRICATION VALIDATION
  // ============================================================================
  const findings: CriticFinding[] = [];
  const ruleBasedChecks: CriticReasoningArchitecture["ruleBasedChecks"] = [];

  // 2A. Recompute raw sample counts & PnL directly from underlying records
  const rawWins = samples.filter((s) => s.outcome === "WIN").length;
  const rawLosses = samples.filter((s) => s.outcome === "LOSS").length;
  const rawNetPnl = Number(
    samples.reduce((acc, s) => acc + s.pnlUsd, 0).toFixed(2)
  );
  const overallWinRatePct = pct(rawWins, samples.length);

  // Regime Summary Parity Check
  const regimeSumCount = marketReport.regimeSummaries.reduce(
    (a, r) => a + r.count,
    0
  );
  const regimeSumWins = marketReport.regimeSummaries.reduce(
    (a, r) => a + r.wins,
    0
  );
  const regimeSumLosses = marketReport.regimeSummaries.reduce(
    (a, r) => a + r.losses,
    0
  );
  const regimeSumPnl = Number(
    marketReport.regimeSummaries.reduce((a, r) => a + r.netPnlUsd, 0).toFixed(2)
  );
  const regimeInvalidBucket = marketReport.regimeSummaries.find(
    (r) =>
      r.wins + r.losses > r.count ||
      r.winRatePct < 0 ||
      r.winRatePct > 100 ||
      r.count !== samples.filter((s) => s.regime === r.regime).length
  );
  const regimeParityOk =
    regimeSumCount === samples.length &&
    regimeSumWins === rawWins &&
    regimeSumLosses === rawLosses &&
    Math.abs(regimeSumPnl - rawNetPnl) <= 0.1 &&
    !regimeInvalidBucket;

  ruleBasedChecks.push({
    checkName: "Regime Summary Arithmetic Parity",
    passed: regimeParityOk,
    detail: regimeParityOk
      ? `Sum of regime counts (${regimeSumCount}) & PnL ($${regimeSumPnl.toFixed(2)}) match raw samples (${samples.length}, $${rawNetPnl.toFixed(2)}).`
      : `MISMATCH: Regime summary reports count=${regimeSumCount}, wins=${regimeSumWins}, PnL=$${regimeSumPnl.toFixed(2)} vs raw samples count=${samples.length}, wins=${rawWins}, PnL=$${rawNetPnl.toFixed(2)}.`,
  });

  // Session Summary Parity Check
  const sessionSumCount = marketReport.sessionVolatility.reduce(
    (a, s) => a + s.totalTrades,
    0
  );
  const sessionSumPnl = Number(
    marketReport.sessionVolatility
      .reduce((a, s) => a + s.netPnlUsd, 0)
      .toFixed(2)
  );
  const sessionInvalidBucket = marketReport.sessionVolatility.find(
    (s) =>
      s.wins + s.losses > s.totalTrades ||
      s.winRatePct < 0 ||
      s.winRatePct > 100 ||
      s.totalTrades !== samples.filter((x) => x.sessionTag === s.sessionTag).length
  );
  const sessionParityOk =
    sessionSumCount === samples.length &&
    Math.abs(sessionSumPnl - rawNetPnl) <= 0.1 &&
    !sessionInvalidBucket;

  ruleBasedChecks.push({
    checkName: "Session Summary Arithmetic Parity",
    passed: sessionParityOk,
    detail: sessionParityOk
      ? `Sum of session buckets (${sessionSumCount}) & PnL ($${sessionSumPnl.toFixed(2)}) match raw samples.`
      : `MISMATCH: Session totals (${sessionSumCount}, $${sessionSumPnl.toFixed(2)}) disagree with raw samples (${samples.length}, $${rawNetPnl.toFixed(2)}).`,
  });

  // Per-Record Fabrication / Corruption / Contradiction Check
  const seenTickets = new Set<number>();
  const duplicateTickets: number[] = [];
  const signContradictionTickets: number[] = [];
  const badHashOrPriceTickets: number[] = [];
  const badGeometryTickets: number[] = [];

  for (const item of episodic) {
    const e = item.experience;
    if (seenTickets.has(e.trade_ticket)) duplicateTickets.push(e.trade_ticket);
    seenTickets.add(e.trade_ticket);

    if (
      (e.outcome === "WIN" && e.pnl_usd < -0.01) ||
      (e.outcome === "LOSS" && e.pnl_usd > 0.01)
    ) {
      signContradictionTickets.push(e.trade_ticket);
    }
    if (
      !e.content_sha256 ||
      e.content_sha256.length !== 64 ||
      e.entry_price <= 0
    ) {
      badHashOrPriceTickets.push(e.trade_ticket);
    }
    if (e.stop_loss !== null && e.take_profit !== null && e.entry_price > 0) {
      const invalidBuy =
        e.side === "BUY" &&
        (e.stop_loss >= e.entry_price || e.take_profit <= e.entry_price);
      const invalidSell =
        e.side === "SELL" &&
        (e.stop_loss <= e.entry_price || e.take_profit >= e.entry_price);
      if (invalidBuy || invalidSell) {
        badGeometryTickets.push(e.trade_ticket);
      }
    }
  }

  const recordIntegrityOk =
    duplicateTickets.length === 0 &&
    signContradictionTickets.length === 0 &&
    badHashOrPriceTickets.length === 0 &&
    badGeometryTickets.length === 0;

  ruleBasedChecks.push({
    checkName: "Record-Level Integrity & Anti-Fabrication",
    passed: recordIntegrityOk,
    detail: recordIntegrityOk
      ? `Zero duplicate tickets, zero WIN/LOSS vs PnL sign contradictions, zero SL/TP geometry inversions across ${totalExp} records.`
      : `CORRUPTION/FABRICATION: dup=${duplicateTickets.length}, signMismatch=${signContradictionTickets.length}, badHashOrPrice=${badHashOrPriceTickets.length}, slTpInverted=${badGeometryTickets.length}.`,
  });

  // Coverage Claim Integrity Check
  const coverageClaimConsistent =
    Math.abs(marketReport.evidenceCoveragePct - baseTradeAndHashPct) <= 0.2;
  ruleBasedChecks.push({
    checkName: "Cross-Module Coverage Claim Parity",
    passed: coverageClaimConsistent,
    detail: coverageClaimConsistent
      ? `Market Research evidenceCoveragePct (${marketReport.evidenceCoveragePct}%) matches recomputed base trade/hash rate (${baseTradeAndHashPct}%).`
      : `MISMATCH: Market Research claims ${marketReport.evidenceCoveragePct}% coverage vs recomputed ${baseTradeAndHashPct}%.`,
  });

  const arithmeticConsistencyPassed =
    regimeParityOk && sessionParityOk && recordIntegrityOk && coverageClaimConsistent;

  if (!regimeParityOk || !sessionParityOk || !coverageClaimConsistent) {
    findings.push({
      findingId: "critic:arithmetic_integrity_mismatch",
      targetModule: "MARKET_RESEARCH_AI",
      category: "LOGICAL_ERROR",
      severity: "CRITICAL",
      title: "Summary totals or arithmetic disagree with underlying trade records",
      detectedIssue: `Independent audit found summary-vs-record discrepancy: regimeSum=${regimeSumCount} ($${regimeSumPnl.toFixed(2)}), sessionSum=${sessionSumCount} ($${sessionSumPnl.toFixed(2)}), rawSamples=${samples.length} ($${rawNetPnl.toFixed(2)}), claimedCov=${marketReport.evidenceCoveragePct}% vs actual=${baseTradeAndHashPct}%.`,
      alternativeExplanation:
        "Upstream aggregation returned stale, truncated, or fabricated summary totals that do not reconcile with the underlying trade array.",
      counterevidenceTickets: samples.slice(0, 8).map((s) => s.tradeTicket),
      counterevidenceSummary: "Aggregate totals failed independent recomputation.",
      epistemicTag: "VERIFIED_FACT",
      confidenceImpactPoints: -35,
    });
  }

  if (!recordIntegrityOk) {
    findings.push({
      findingId: "critic:fabricated_or_corrupt_records",
      targetModule: "MEMORY_AI",
      category: "LOGICAL_ERROR",
      severity: "CRITICAL",
      title: "Inconsistent or potentially fabricated trade record geometry/outcomes detected",
      detectedIssue: `Detected duplicateTickets=${duplicateTickets.length}, outcome-vs-PnL sign contradictions=${signContradictionTickets.length}, invalid SHA-256/prices=${badHashOrPriceTickets.length}, inverted SL/TP=${badGeometryTickets.length}.`,
      alternativeExplanation:
        "Corrupted ingest or synthetic/tampered rows violate broker trade invariants (e.g., BUY SL >= entry or WIN with negative PnL).",
      counterevidenceTickets: [
        ...duplicateTickets,
        ...signContradictionTickets,
        ...badHashOrPriceTickets,
        ...badGeometryTickets,
      ].slice(0, 10),
      counterevidenceSummary: "Broker record invariants violated.",
      epistemicTag: "VERIFIED_FACT",
      confidenceImpactPoints: -30,
    });
  }

  // ============================================================================
  // 3. STATISTICAL & AI REASONING AUDITS (WILSON 95% CI, BIDIRECTIONAL BIAS, ETC.)
  // ============================================================================

  // 3A. Coverage Ambiguity (100% base hash vs <100% upstream signal linkage)
  if (baseTradeAndHashPct > fullEndToEndProvenancePct) {
    findings.push({
      findingId: "critic:coverage_ambiguity",
      targetModule: "MARKET_RESEARCH_AI",
      category: "LOGICAL_ERROR",
      severity: "WARN",
      title: `Coverage terminology gap: ${baseTradeAndHashPct}% base hash coverage vs ${fullEndToEndProvenancePct}% upstream linkage`,
      detectedIssue: `Market Research AI reports ${marketReport.evidenceCoveragePct}% evidenceCoveragePct (measuring trade_ticket + experience UUID + SHA-256), while Memory AI reports ${memoryAiReport.qualityAudit.traceabilityCoveragePct}% traceabilityCoveragePct (requiring signal_id or lesson_id). Conflating the two overstates indicator verification.`,
      alternativeExplanation:
        "Both figures are mathematically accurate under their respective formulas, but only full signal_id/lesson_id linkage proves entry-indicator provenance.",
      counterevidenceTickets: missingSignalIdTickets.slice(0, 14),
      counterevidenceSummary: `${missingSignalIdTickets.length} closed trade(s) lack upstream signal_id linkage.`,
      epistemicTag: "VERIFIED_FACT",
      confidenceImpactPoints: -8,
    });
  }

  // 3B. Bidirectional Misleading Statistical Conclusions
  if (samples.length > 0 && overallWinRatePct < 45 && rawNetPnl > 0) {
    findings.push({
      findingId: "critic:master_net_pnl_vs_winrate",
      targetModule: "MASTER_AI_BRAIN",
      category: "CONFIRMATION_BIAS",
      severity: "WARN",
      title: `Positive net PnL (+$${rawNetPnl.toFixed(2)}) masks sub-45% win rate (${overallWinRatePct}%)`,
      detectedIssue: `Reviewing positive cumulative net PnL (+$${rawNetPnl.toFixed(2)}) risks confirmation bias that entry accuracy is strong, even though ${rawLosses} of ${samples.length} trades (${(100 - overallWinRatePct).toFixed(1)}%) ended in loss.`,
      alternativeExplanation:
        "Net profitability is driven by 2:1 R:R payout asymmetry rather than directional hit-rate consistency; a normal variance cluster of SL hits can erase gains quickly.",
      counterevidenceTickets: samples
        .filter((s) => s.outcome === "LOSS")
        .slice(0, 8)
        .map((s) => s.tradeTicket),
      counterevidenceSummary: `${rawLosses} losing trades recorded vs ${rawWins} winners.`,
      epistemicTag: "AI_INTERPRETATION",
      confidenceImpactPoints: -7,
    });
  }

  if (samples.length > 0 && overallWinRatePct >= 50 && rawNetPnl < 0) {
    findings.push({
      findingId: "critic:inverse_rr_expectancy_trap",
      targetModule: "MASTER_AI_BRAIN",
      category: "LOGICAL_ERROR",
      severity: "CRITICAL",
      title: `Winning >=50% of trades (${overallWinRatePct}%) hides negative net expectancy ($${rawNetPnl.toFixed(2)})`,
      detectedIssue: `Despite winning ${rawWins}/${samples.length} trades (${overallWinRatePct}%), cumulative PnL is negative ($${rawNetPnl.toFixed(2)}) because average loss exceeds average win (inverse R:R / tail-loss trap).`,
      alternativeExplanation:
        "Optimizing or trusting a high win-rate metric without profit-factor / R-multiple weighting creates severe ruin risk from infrequent large losses.",
      counterevidenceTickets: samples
        .filter((s) => s.outcome === "LOSS")
        .slice(0, 8)
        .map((s) => s.tradeTicket),
      counterevidenceSummary: `Negative expectancy ($${(rawNetPnl / samples.length).toFixed(2)}/trade) despite ${overallWinRatePct}% win rate.`,
      epistemicTag: "VERIFIED_FACT",
      confidenceImpactPoints: -18,
    });
  }

  // 3C. Master AI Brain: Health check vs incomplete signal-matched ratio
  if (
    health.counts.experiencesTotal > 0 &&
    health.counts.signalMatchedExperiences < health.counts.experiencesTotal
  ) {
    const unmatchedCount =
      health.counts.experiencesTotal - health.counts.signalMatchedExperiences;
    findings.push({
      findingId: "critic:master_signal_match_gap",
      targetModule: "MASTER_AI_BRAIN",
      category: "INCOMPLETE_DATA",
      severity: "WARN",
      title: `Master Brain integrity checks pass (${passedIntegrityCount}/${totalIntegrityCount}) despite ${unmatchedCount} unlinked experiences`,
      detectedIssue: `Phase 1/2 structural health checks verify table presence and SHA-256 integrity, but ${unmatchedCount} of ${health.counts.experiencesTotal} experiences lack signal-matched indicator snapshots.`,
      alternativeExplanation:
        "Newer closed trades synced before signal_id backfill or from independent scan cycles preserve raw broker prices accurately without indicator context.",
      counterevidenceTickets: missingSignalIdTickets.slice(0, 10),
      counterevidenceSummary: `${unmatchedCount} experiences missing signal_id.`,
      epistemicTag: "VERIFIED_FACT",
      confidenceImpactPoints: -6,
    });
  }

  // 3D. Wilson Score 95% Confidence Intervals across Regimes, Sessions & Semantic Clusters
  const statisticalIntervals: CriticStatisticalInterval[] = [];

  for (const r of marketReport.regimeSummaries) {
    if (r.count <= 0) continue;
    const ci = wilsonScoreInterval95(r.wins, r.count);
    const uncertain =
      ci.widthPct >= 30 ||
      (r.winRatePct >= 80 && ci.lowPct < 65) ||
      (r.winRatePct <= 20 && ci.highPct > 35);
    statisticalIntervals.push({
      sourceLabel: r.regime,
      sourceType: "REGIME",
      wins: r.wins,
      total: r.count,
      observedWinRatePct: r.winRatePct,
      wilson95LowPct: ci.lowPct,
      wilson95HighPct: ci.highPct,
      ciWidthPct: ci.widthPct,
      statisticallyUncertain: uncertain,
      reason: uncertain
        ? `Wide 95% Wilson CI [${ci.lowPct}%, ${ci.highPct}%] (width ${ci.widthPct}pp) at N=${r.count}`
        : `Tight 95% Wilson CI [${ci.lowPct}%, ${ci.highPct}%] (width ${ci.widthPct}pp) at N=${r.count}`,
    });
  }

  for (const sv of marketReport.sessionVolatility) {
    if (sv.totalTrades <= 0) continue;
    const ci = wilsonScoreInterval95(sv.wins, sv.totalTrades);
    const uncertain =
      ci.widthPct >= 30 ||
      (sv.winRatePct >= 80 && ci.lowPct < 65) ||
      (sv.winRatePct <= 20 && ci.highPct > 35);
    statisticalIntervals.push({
      sourceLabel: sv.sessionTag,
      sourceType: "SESSION",
      wins: sv.wins,
      total: sv.totalTrades,
      observedWinRatePct: sv.winRatePct,
      wilson95LowPct: ci.lowPct,
      wilson95HighPct: ci.highPct,
      ciWidthPct: ci.widthPct,
      statisticallyUncertain: uncertain,
      reason: uncertain
        ? `Wide 95% Wilson CI [${ci.lowPct}%, ${ci.highPct}%] (width ${ci.widthPct}pp) at N=${sv.totalTrades}`
        : `Tight 95% Wilson CI [${ci.lowPct}%, ${ci.highPct}%] (width ${ci.widthPct}pp) at N=${sv.totalTrades}`,
    });
  }

  for (const c of memoryAiReport.semanticClusters) {
    if (c.totalObservations <= 0) continue;
    const ci = wilsonScoreInterval95(c.wins, c.totalObservations);
    const uncertain =
      ci.widthPct >= 30 ||
      (c.winRatePct >= 80 && ci.lowPct < 65) ||
      (c.winRatePct <= 20 && ci.highPct > 35);
    statisticalIntervals.push({
      sourceLabel: c.label,
      sourceType: "SEMANTIC_CLUSTER",
      wins: c.wins,
      total: c.totalObservations,
      observedWinRatePct: c.winRatePct,
      wilson95LowPct: ci.lowPct,
      wilson95HighPct: ci.highPct,
      ciWidthPct: ci.widthPct,
      statisticallyUncertain: uncertain,
      reason: uncertain
        ? `Wide 95% Wilson CI [${ci.lowPct}%, ${ci.highPct}%] (width ${ci.widthPct}pp) at N=${c.totalObservations}`
        : `Tight 95% Wilson CI [${ci.lowPct}%, ${ci.highPct}%] (width ${ci.widthPct}pp) at N=${c.totalObservations}`,
    });
  }

  // Flag Memory AI overconfidence via Wilson 95% CI rather than naive N<5 cutoff
  const uncertainExtremeClusters = memoryAiReport.semanticClusters.filter((c) => {
    if (c.totalObservations <= 0) return false;
    const ci = wilsonScoreInterval95(c.wins, c.totalObservations);
    return (
      (c.winRatePct >= 75 && ci.lowPct < 65) ||
      (c.winRatePct <= 20 && ci.highPct > 35) ||
      (ci.widthPct >= 35 && (c.winRatePct >= 75 || c.winRatePct === 0))
    );
  });

  if (uncertainExtremeClusters.length > 0) {
    findings.push({
      findingId: "critic:memory_small_n_overconfidence",
      targetModule: "MEMORY_AI",
      category: "OVERCONFIDENCE_BIAS",
      severity: "WARN",
      title: `${uncertainExtremeClusters.length} semantic cluster(s) show statistically uncertain extreme win rates (Wilson 95% CI)`,
      detectedIssue: `Clusters (${uncertainExtremeClusters
        .slice(0, 3)
        .map((c) => {
          const ci = wilsonScoreInterval95(c.wins, c.totalObservations);
          return `${c.label}: ${c.winRatePct}% obs (N=${c.totalObservations}, 95% CI [${ci.lowPct}%, ${ci.highPct}%])`;
        })
        .join("; ")}) claim extreme win rates whose Wilson 95% lower/upper bounds span broad uncertainty.`,
      alternativeExplanation:
        "Small-sample binomial variance makes 0%–100% observed streaks indistinguishable from ~50%–65% base rates.",
      counterevidenceTickets: uncertainExtremeClusters
        .flatMap((c) => c.linkedLessons.map((l) => l.sourceTradeTicket))
        .filter((n): n is number => typeof n === "number" && Number.isFinite(n))
        .slice(0, 8),
      counterevidenceSummary: `${uncertainExtremeClusters.length} clusters failed Wilson 95% CI stability.`,
      epistemicTag: "AI_INTERPRETATION",
      confidenceImpactPoints: -8,
    });
  }

  // 3E. Memory AI: Contradictory clusters (mixed wins alongside active LOSS_RULE entries)
  const mixedClustersWithRules = memoryAiReport.semanticClusters.filter(
    (c) => c.wins > 0 && c.losses > 0 && c.activeLossRulesCount > 0
  );
  if (mixedClustersWithRules.length > 0) {
    findings.push({
      findingId: "critic:memory_contradictory_clusters",
      targetModule: "MEMORY_AI",
      category: "CONTRADICTION",
      severity: "WARN",
      title: `${mixedClustersWithRules.length} Memory AI cluster(s) combine winning trades with active LOSS_RULE blocks`,
      detectedIssue: `Clusters (${mixedClustersWithRules
        .slice(0, 3)
        .map((c) => `${c.label}: ${c.wins}W/${c.losses}L, ${c.activeLossRulesCount} rules`)
        .join("; ")}) contain both profitable outcomes and active loss-avoidance blocks under the same coarse label.`,
      alternativeExplanation:
        "Coarse grouping by symbol, strategy, or session alone hides sub-condition differences (volatility spike, ATR width, or counter-trend alignment).",
      counterevidenceTickets: mixedClustersWithRules
        .flatMap((c) => c.linkedLessons.map((l) => l.sourceTradeTicket))
        .filter((n): n is number => typeof n === "number" && Number.isFinite(n))
        .slice(0, 8),
      counterevidenceSummary: `${memoryAiReport.qualityAudit.contradictoryCount} contradictory buckets reported by Memory AI.`,
      epistemicTag: "AI_INTERPRETATION",
      confidenceImpactPoints: -7,
    });
  }

  // 3F. Outdated / stale observations check (> 72h old)
  const nowMs = Date.now();
  const olderThan72h = samples.filter((s) => {
    const exp = episodic.find((e) => e.experience.trade_ticket === s.tradeTicket);
    if (!exp?.experience.closed_at) return false;
    const ms = new Date(exp.experience.closed_at).getTime();
    return Number.isFinite(ms) && nowMs - ms > 72 * 3600 * 1000;
  });
  const recent72h = samples.filter((s) => {
    const exp = episodic.find((e) => e.experience.trade_ticket === s.tradeTicket);
    if (!exp?.experience.closed_at) return false;
    const ms = new Date(exp.experience.closed_at).getTime();
    return Number.isFinite(ms) && nowMs - ms <= 72 * 3600 * 1000;
  });

  if (olderThan72h.length > 0 || memoryAiReport.qualityAudit.outdatedCount > 0) {
    findings.push({
      findingId: "critic:outdated_observations",
      targetModule: "MEMORY_AI",
      category: "OUTDATED_OBSERVATION",
      severity: "INFO",
      title: `Temporal drift risk: ${olderThan72h.length} observation(s) older than 72h (${recent72h.length} recent)`,
      detectedIssue: `Older historical lessons and experiences (${memoryAiReport.qualityAudit.outdatedCount} flagged >7d stale by Memory AI) may reflect prior volatility regimes or retired rule states rather than current market microstructure.`,
      alternativeExplanation:
        "Comparing older trades without weighting recency or volatility regime shift can preserve stale rules after market behavior changes.",
      counterevidenceTickets: olderThan72h.slice(0, 6).map((s) => s.tradeTicket),
      counterevidenceSummary: `${olderThan72h.length} trades >72h old; ${recent72h.length} trades within 72h.`,
      epistemicTag: "VERIFIED_FACT",
      confidenceImpactPoints: -3,
    });
  }

  // 3G. Market Research AI: Regime classification gap (UNCERTAIN due to missing EMA/ATR)
  const uncertainRegime = marketReport.regimeSummaries.find(
    (r) => r.regime === "UNCERTAIN"
  );
  const rangingRegime = marketReport.regimeSummaries.find(
    (r) => r.regime === "RANGING"
  );
  if ((uncertainRegime?.count ?? 0) > 0) {
    findings.push({
      findingId: "critic:regime_uncertain_missing_indicators",
      targetModule: "MARKET_RESEARCH_AI",
      category: "INCOMPLETE_DATA",
      severity: "CRITICAL",
      title: `${uncertainRegime?.count} of ${samples.length} trades (${pct(uncertainRegime?.count ?? 0, samples.length)}%) forced into UNCERTAIN regime due to missing EMA/ATR`,
      detectedIssue: `Deterministic regime classification cannot separate TRENDING from RANGING when EMA 20/50/200 and ATR are absent, leaving ${uncertainRegime?.count} recent trades unclassified unless SL% exceeded the HIGH volatility median threshold.`,
      alternativeExplanation:
        "Avoiding forced regime guesses preserves epistemic honesty, but shrinks verifiable TRENDING/RANGING sample coverage on recent trades.",
      counterevidenceTickets: uncertainRegime?.sampleTickets || [],
      counterevidenceSummary: `${uncertainRegime?.count} UNCERTAIN regime samples (${uncertainRegime?.wins}W/${uncertainRegime?.losses}L).`,
      epistemicTag: "VERIFIED_FACT",
      confidenceImpactPoints: -12,
    });
  }

  // 3H. Insufficient sample size via Wilson CI width (>= 30pp) on non-empty Regimes & Sessions
  const uncertainRegimeOrSessionIntervals = statisticalIntervals.filter(
    (si) =>
      (si.sourceType === "REGIME" || si.sourceType === "SESSION") &&
      si.statisticallyUncertain
  );
  if (uncertainRegimeOrSessionIntervals.length > 0) {
    findings.push({
      findingId: "critic:insufficient_sample_sizes",
      targetModule: "MARKET_RESEARCH_AI",
      category: "INSUFFICIENT_SAMPLE",
      severity: "WARN",
      title: `${uncertainRegimeOrSessionIntervals.length} regime/session bucket(s) carry wide Wilson 95% uncertainty (>=30pp CI width)`,
      detectedIssue: `Buckets (${uncertainRegimeOrSessionIntervals
        .slice(0, 4)
        .map((u) => `${u.sourceLabel} N=${u.total} [${u.wilson95LowPct}%-${u.wilson95HighPct}%]`)
        .join(", ")}) lack statistical precision for reliable generalization.`,
      alternativeExplanation:
        "Observed session or regime edge/loss can easily reverse within the 95% confidence bounds as sample count grows past N >= 30.",
      counterevidenceTickets: samples
        .filter((s) =>
          uncertainRegimeOrSessionIntervals.some(
            (u) => u.sourceLabel === s.regime || u.sourceLabel === s.sessionTag
          )
        )
        .slice(0, 8)
        .map((s) => s.tradeTicket),
      counterevidenceSummary: `${uncertainRegimeOrSessionIntervals.length} regime/session buckets have >=30pp 95% CI width.`,
      epistemicTag: "VERIFIED_FACT",
      confidenceImpactPoints: -9,
    });
  }

  // 3I. Conflicting outcomes inside identical Regime + Session + Symbol buckets
  const conflictIssues = marketReport.dataQuality.issues.filter(
    (i) => i.category === "CONFLICTING_EVIDENCE"
  );
  if (conflictIssues.length > 0) {
    findings.push({
      findingId: "critic:regime_session_contradictions",
      targetModule: "MARKET_RESEARCH_AI",
      category: "CONTRADICTION",
      severity: "WARN",
      title: `${conflictIssues.length} symbol+regime+session bucket(s) exhibit conflicting WIN/LOSS outcomes`,
      detectedIssue: `Identical macro classifications (${conflictIssues
        .slice(0, 3)
        .map((i) => i.title.replace("Conflicting outcomes in ", ""))
        .join("; ")}) produced both wins and losses.`,
      alternativeExplanation:
        "15m/H1 regime tags do not capture intra-session news spikes, spread expansion, or M5 entry timing differences.",
      counterevidenceTickets: conflictIssues
        .flatMap((i) => i.affectedTickets)
        .slice(0, 10),
      counterevidenceSummary: `${conflictIssues.length} conflicting regime/session buckets detected.`,
      epistemicTag: "AI_INTERPRETATION",
      confidenceImpactPoints: -6,
    });
  }

  // 3J. Offline Simulations: Unobserved intra-trade tick path
  if (!marketReport.pullbackReversal.intraTradeMfeAvailable) {
    findings.push({
      findingId: "critic:simulation_unobserved_mfe",
      targetModule: "OFFLINE_SIMULATIONS",
      category: "SIMULATION_WEAKNESS",
      severity: "CRITICAL",
      title: "Offline Profit Protection simulations rely on synthetic MFE/pullback probabilities",
      detectedIssue:
        "Closed trade tables record entry and exit prices only (intraTradeMfeAvailable=false). Offline Scenarios A/B1/B2/C assume 20%–40% of SL losses reached +1.0R–+1.2R before reversing without broker tick replay.",
      alternativeExplanation:
        "If actual historical SL losses reversed below +0.6R rather than +1.0R, simulated Break-Even and R-Trail improvements would shrink or turn negative due to premature stop-outs on eventual TP winners.",
      counterevidenceTickets: samples
        .filter((s) => s.outcome === "LOSS")
        .slice(0, 6)
        .map((s) => s.tradeTicket),
      counterevidenceSummary: `${rawLosses} SL/loss trades lack recorded tick-level MFE excursions.`,
      epistemicTag: "UNCERTAIN_HYPOTHESIS",
      confidenceImpactPoints: -18,
    });
  }

  // ============================================================================
  // 4. COUNTEREVIDENCE CHALLENGES (GENUINE TRIGGERED CHALLENGES ONLY)
  // ============================================================================
  const counterevidenceChallenges: CriticCounterevidenceChallenge[] = [];

  const trendingSummary = marketReport.regimeSummaries.find(
    (r) => r.regime === "TRENDING"
  );
  if (trendingSummary && trendingSummary.count > 0) {
    const tCi = wilsonScoreInterval95(
      trendingSummary.wins,
      trendingSummary.count
    );
    if (
      trendingSummary.winRatePct < 55 ||
      trendingSummary.netPnlUsd <= 0 ||
      tCi.lowPct < 45
    ) {
      counterevidenceChallenges.push({
        challengeId: "challenge:trending_edge",
        claimSource: "MARKET_RESEARCH_AI",
        claimStatement: `TRENDING regime reports ${trendingSummary.winRatePct}% WR ($${trendingSummary.netPnlUsd.toFixed(2)}) across ${trendingSummary.count} trades.`,
        supportingTickets: samples
          .filter((s) => s.regime === "TRENDING" && s.outcome === "WIN")
          .slice(0, 6)
          .map((s) => s.tradeTicket),
        counterevidenceTickets: samples
          .filter((s) => s.regime === "TRENDING" && s.outcome === "LOSS")
          .slice(0, 6)
          .map((s) => s.tradeTicket),
        alternativeHypothesis: `95% Wilson CI for TRENDING WR spans [${tCi.lowPct}%, ${tCi.highPct}%] (${trendingSummary.wins}W/${trendingSummary.losses}L); net result depends on R:R asymmetry or sample variance rather than reliable directional accuracy.`,
        verdict: "CHALLENGED — Fragile or wide-CI directional edge",
        epistemicTag: "AI_INTERPRETATION",
      });
    }
  }

  const londonBucket = marketReport.sessionVolatility.find(
    (s) => s.sessionTag === "LONDON_OPEN"
  );
  const lateNyBucket = marketReport.sessionVolatility.find(
    (s) => s.sessionTag === "NY_LATE"
  );
  if (londonBucket && lateNyBucket && lateNyBucket.netPnlUsd < 0) {
    counterevidenceChallenges.push({
      challengeId: "challenge:session_consistency",
      claimSource: "MEMORY_AI",
      claimStatement: `LONDON_OPEN (+$${londonBucket.netPnlUsd.toFixed(2)}) shows constructive historical expectancy.`,
      supportingTickets: samples
        .filter((s) => s.sessionTag === "LONDON_OPEN" && s.outcome === "WIN")
        .slice(0, 5)
        .map((s) => s.tradeTicket),
      counterevidenceTickets: samples
        .filter(
          (s) =>
            (s.sessionTag === "NY_LATE" || s.sessionTag === "ASIAN_SESSION") &&
            s.outcome === "LOSS"
        )
        .slice(0, 6)
        .map((s) => s.tradeTicket),
      alternativeHypothesis: `Inside LONDON_OPEN, ${londonBucket.losses}/${londonBucket.totalTrades} lost (${londonBucket.winRatePct}% WR), while NY_LATE lost ${lateNyBucket.losses}/${lateNyBucket.totalTrades} ($${lateNyBucket.netPnlUsd.toFixed(2)}) with wider SL% (${lateNyBucket.avgSlDistancePct ?? "—"}%).`,
      verdict: "QUALIFIED — Liquidity session matters as much as entry pattern",
      epistemicTag: "VERIFIED_FACT",
    });
  }

  // Trigger symbol concentration challenge ONLY when one symbol dominates >75% or others lose
  const pnlBySymbol = new Map<string, number>();
  for (const s of samples) {
    pnlBySymbol.set(s.symbol, (pnlBySymbol.get(s.symbol) ?? 0) + s.pnlUsd);
  }
  const symEntries = Array.from(pnlBySymbol.entries()).sort(
    (a, b) => b[1] - a[1]
  );
  if (symEntries.length >= 2) {
    const [topSym, topPnl] = symEntries[0];
    const restPnl = Number(
      symEntries
        .slice(1)
        .reduce((a, b) => a + b[1], 0)
        .toFixed(2)
    );
    const topShare = rawNetPnl > 0 ? topPnl / rawNetPnl : 0;
    if ((rawNetPnl > 0 && (topShare > 0.75 || restPnl < 0)) || (rawNetPnl < 0 && overallWinRatePct >= 50)) {
      counterevidenceChallenges.push({
        challengeId: "challenge:symbol_concentration",
        claimSource: "MASTER_AI_BRAIN",
        claimStatement: `Overall corpus reports net PnL $${rawNetPnl.toFixed(2)} across ${samples.length} trades (${overallWinRatePct}% WR).`,
        supportingTickets: samples
          .filter((s) => s.symbol === topSym && s.outcome === "WIN")
          .slice(0, 5)
          .map((s) => s.tradeTicket),
        counterevidenceTickets: samples
          .filter((s) => s.outcome === "LOSS")
          .slice(0, 6)
          .map((s) => s.tradeTicket),
        alternativeHypothesis:
          rawNetPnl < 0
            ? `Win rate (${overallWinRatePct}%) gives a misleading impression because net PnL is $${rawNetPnl.toFixed(2)} (losses outweigh wins in dollar terms).`
            : `${topSym} contributes $${topPnl.toFixed(2)} while all other pairs sum to $${restPnl.toFixed(2)}. Portfolio performance is concentrated rather than broadly diversified.`,
        verdict:
          rawNetPnl < 0
            ? "CHALLENGED — Negative expectancy despite high win rate"
            : "CHALLENGED — Portfolio gains are concentrated in a single symbol",
        epistemicTag: "VERIFIED_FACT",
      });
    }
  }

  if (
    !marketReport.pullbackReversal.intraTradeMfeAvailable &&
    marketReport.profitProtectionResearch.offlineScenarios.length > 0
  ) {
    const scenB2 = marketReport.profitProtectionResearch.offlineScenarios.find(
      (sc) => sc.scenarioId === "scenario_b_moderate_chop_slip"
    );
    counterevidenceChallenges.push({
      challengeId: "challenge:offline_sim_fragility",
      claimSource: "OFFLINE_SIMULATIONS",
      claimStatement: `Offline trailing models project up to $${scenB2?.rTrail50PctAt1RUsd.toFixed(2) ?? "—"} under Scenario B2 vs $${scenB2?.actualBaselineUsd.toFixed(2) ?? rawNetPnl.toFixed(2)} baseline.`,
      supportingTickets: samples
        .filter((s) => s.closeReason.toUpperCase().includes("[TP"))
        .slice(0, 4)
        .map((s) => s.tradeTicket),
      counterevidenceTickets:
        marketReport.pullbackReversal.observedSlSlippageEvents.map(
          (e) => e.ticket
        ),
      alternativeHypothesis: `Real broker fills exhibited ${marketReport.pullbackReversal.observedSlSlippageEvents.length} adverse SL slippage event(s) and zero intra-trade MFE telemetry exists to confirm whether reversals occurred above +1.0R.`,
      verdict:
        "UNVERIFIED HYPOTHESIS — Requires tick MFE replay before trusting simulation deltas",
      epistemicTag: "UNCERTAIN_HYPOTHESIS",
    });
  }

  // ============================================================================
  // 5. SIMULATION WEAKNESSES (STRICTLY READ-ONLY CRITIQUE)
  // ============================================================================
  const simulationWeaknesses: CriticSimulationWeakness[] =
    marketReport.profitProtectionResearch.offlineScenarios.map((sc) => ({
      scenarioId: sc.scenarioId,
      title: sc.title,
      flawSummary: `Assumes synthetic reversal/pullback probabilities (${sc.assumption}) on a corpus where intraTradeMfeAvailable=${String(marketReport.pullbackReversal.intraTradeMfeAvailable)} and ${marketReport.profitProtectionResearch.currentPolicyObserved.unreachablePct}% of setups have planned TP < $10.`,
      unverifiedAssumptions: [
        "Assumes SL losses uniformly reached +1.0R to +1.2R when triggered by synthetic PRNG.",
        `Models slippage as uniform ${sc.slippageAssumption} instead of symbol-specific spread spikes.`,
        "Ignores broker stop-level minimum distance constraints (e.g., XAUUSD/BTCUSD stop-level freezes).",
      ],
      caveat:
        "Read-only research critique only: do NOT modify live Profit Protection or SL settings from synthetic sensitivity runs.",
      epistemicTag: "UNCERTAIN_HYPOTHESIS",
    }));

  // ============================================================================
  // 6. CALIBRATED EVIDENCE-BASED CONFIDENCE SCORING
  // ============================================================================
  const makeModuleReview = (
    moduleId: CriticTargetModule,
    moduleName: string,
    baseFactors: CriticScoreFactor[],
    summary: string,
    epistemicTag: MemoryEpistemicTag,
    maxCap = 100
  ): CriticModuleReview => {
    const raw = 100 + baseFactors.reduce((sum, f) => sum + f.delta, 0);
    const score = Math.min(maxCap, clampScore(raw));
    const findingsCount = findings.filter(
      (f) => f.targetModule === moduleId
    ).length;
    return {
      moduleId,
      moduleName,
      score,
      band: bandFromScore(score),
      findingsCount,
      summary,
      scoreBreakdown: baseFactors,
      epistemicTag,
    };
  };

  const inverseExpectancyPenalty =
    samples.length > 0 && overallWinRatePct >= 50 && rawNetPnl < 0 ? -28 : 0;
  const smallCorpusPenalty =
    totalExp < 30 ? -16 : totalExp < 100 ? -10 : 0;

  const masterReview = makeModuleReview(
    "MASTER_AI_BRAIN",
    "MK Master AI Brain",
    [
      {
        factor: "DB & SHA-256 integrity checks",
        delta: 0,
        reason: `${passedIntegrityCount}/${totalIntegrityCount} structural checks passed`,
        epistemicTag: "VERIFIED_FACT",
      },
      {
        factor: "Signal-matched linkage gap",
        delta: -Math.round((100 - fullSignalLinkagePct) * 0.45),
        reason: `${missingSignalIdTickets.length}/${totalExp} trades lack upstream signal_id`,
        epistemicTag: "VERIFIED_FACT",
      },
      {
        factor: `Sample size adequacy (N=${totalExp})`,
        delta: smallCorpusPenalty,
        reason:
          totalExp >= 100
            ? `Corpus N=${totalExp} supports baseline generalization`
            : `Corpus N=${totalExp} (<100 trades) limits statistical generalization`,
        epistemicTag: "AI_INTERPRETATION",
      },
      ...(inverseExpectancyPenalty < 0
        ? [
            {
              factor: "Inverse R:R negative expectancy",
              delta: inverseExpectancyPenalty,
              reason: `Win rate ${overallWinRatePct}% fails to offset negative PnL ($${rawNetPnl.toFixed(2)})`,
              epistemicTag: "VERIFIED_FACT" as MemoryEpistemicTag,
            },
          ]
        : []),
    ],
    "Evaluates coordinator integrity, upstream signal coverage, corpus adequacy, and win-rate vs expectancy alignment.",
    "AI_INTERPRETATION"
  );

  const memoryReview = makeModuleReview(
    "MEMORY_AI",
    "Advanced Memory AI",
    [
      {
        factor: "Strict upstream traceability",
        delta: -Math.round((100 - fullEndToEndProvenancePct) * 0.6),
        reason: `Full signal/lesson linkage is ${fullEndToEndProvenancePct}% (${fullEndToEndProvenanceCount}/${totalExp})`,
        epistemicTag: "VERIFIED_FACT",
      },
      {
        factor: "Mixed-outcome clusters & active rules",
        delta: -Math.min(14, mixedClustersWithRules.length * 2),
        reason: `${mixedClustersWithRules.length} cluster(s) combine wins with active LOSS_RULE entries`,
        epistemicTag: "AI_INTERPRETATION",
      },
      {
        factor: "Wilson 95% CI extreme-cluster uncertainty",
        delta: -Math.min(12, uncertainExtremeClusters.length * 3),
        reason: `${uncertainExtremeClusters.length} extreme cluster(s) have unstable Wilson 95% CI`,
        epistemicTag: "AI_INTERPRETATION",
      },
      ...(!recordIntegrityOk
        ? [
            {
              factor: "Record-level corruption/fabrication",
              delta: -35,
              reason: "Broker record invariants failed anti-fabrication validation",
              epistemicTag: "VERIFIED_FACT" as MemoryEpistemicTag,
            },
          ]
        : []),
    ],
    "Scores upstream memory linkage, cluster homogeneity, Wilson 95% CI stability, and record integrity.",
    "AI_INTERPRETATION",
    recordIntegrityOk ? 100 : 45
  );

  const marketArithmeticOk = regimeParityOk && sessionParityOk && coverageClaimConsistent;
  const marketReview = makeModuleReview(
    "MARKET_RESEARCH_AI",
    "Market Research AI",
    [
      {
        factor: "Arithmetic & summary parity",
        delta: marketArithmeticOk ? 0 : -40,
        reason: marketArithmeticOk
          ? "Regime, session & coverage totals match raw records"
          : "Summary totals disagree with underlying trade records",
        epistemicTag: "VERIFIED_FACT",
      },
      {
        factor: "Missing EMA/ATR -> UNCERTAIN regimes",
        delta: -Math.min(
          18,
          Math.round(pct(uncertainRegime?.count ?? 0, totalExp) * 0.7)
        ),
        reason: `${uncertainRegime?.count ?? 0}/${totalExp} trades lack EMA/ATR and fall into UNCERTAIN`,
        epistemicTag: "VERIFIED_FACT",
      },
      {
        factor: "Wilson 95% CI wide regime/session buckets",
        delta: -Math.min(15, uncertainRegimeOrSessionIntervals.length * 3),
        reason: `${uncertainRegimeOrSessionIntervals.length} bucket(s) carry >=30pp 95% CI width`,
        epistemicTag: "VERIFIED_FACT",
      },
      ...(baseTradeAndHashPct > fullEndToEndProvenancePct
        ? [
            {
              factor: "Coverage naming gap",
              delta: -6,
              reason: `Base trade/hash (${baseTradeAndHashPct}%) differs from upstream linkage (${fullEndToEndProvenancePct}%)`,
              epistemicTag: "VERIFIED_FACT" as MemoryEpistemicTag,
            },
          ]
        : []),
    ],
    "Validates regime/session arithmetic parity, EMA/ATR completeness, and Wilson 95% CI precision.",
    "AI_INTERPRETATION",
    marketArithmeticOk ? 100 : 40
  );

  const simHasScenarios =
    marketReport.profitProtectionResearch.offlineScenarios.length > 0;
  const simFactors: CriticScoreFactor[] = marketReport.pullbackReversal
    .intraTradeMfeAvailable
    ? [
        {
          factor: "Intra-trade tick MFE/MAE telemetry",
          delta: 0,
          reason: "Tick-level MFE/MAE excursions observed in dataset",
          epistemicTag: "VERIFIED_FACT",
        },
      ]
    : [
        {
          factor: "Unobserved intra-trade tick MFE/MAE",
          delta: -35,
          reason:
            "Entry/exit-only storage prevents observing true peak profit prior to SL",
          epistemicTag: "VERIFIED_FACT",
        },
        ...(simHasScenarios
          ? [
              {
                factor: "Synthetic PRNG reversal assumptions",
                delta: -20,
                reason:
                  "Offline scenarios rely on assumed 20%–40% reversal frequencies",
                epistemicTag: "UNCERTAIN_HYPOTHESIS" as MemoryEpistemicTag,
              },
            ]
          : []),
      ];

  const simReview = makeModuleReview(
    "OFFLINE_SIMULATIONS",
    "Offline Profit Protection Simulations",
    simFactors,
    marketReport.pullbackReversal.intraTradeMfeAvailable
      ? "Tick-level MFE observability available for historical exit validation."
      : "Structural <$10 TP reachability math is verified fact, whereas simulated BE/trailing PnL deltas remain low-confidence hypotheses without tick replay.",
    marketReport.pullbackReversal.intraTradeMfeAvailable
      ? "VERIFIED_FACT"
      : "UNCERTAIN_HYPOTHESIS"
  );

  const moduleReviews: CriticModuleReview[] = [
    masterReview,
    memoryReview,
    marketReview,
    simReview,
  ];

  // Overall weighted confidence, calibrated downward when critical domain errors or arithmetic corruption exist
  let overallScore = clampScore(
    masterReview.score * 0.25 +
      memoryReview.score * 0.3 +
      marketReview.score * 0.3 +
      simReview.score * 0.15
  );
  const hasCriticalDomainFinding = findings.some(
    (f) => f.severity === "CRITICAL" && f.targetModule !== "OFFLINE_SIMULATIONS"
  );
  const domainWarnFindings = findings.filter(
    (f) => f.severity === "WARN" && f.targetModule !== "OFFLINE_SIMULATIONS"
  );
  const hasSignificantWarnPattern =
    domainWarnFindings.length >= 2 ||
    domainWarnFindings.some(
      (f) => f.category === "CONTRADICTION" || f.category === "OVERCONFIDENCE_BIAS"
    );
  const severeSampleDeficit = totalExp > 0 && totalExp < 10;
  const broadStatisticalUncertainty =
    totalExp > 0 &&
    (totalExp < 15 ||
      (statisticalIntervals.length > 0 &&
        uncertainRegimeOrSessionIntervals.length / statisticalIntervals.length >= 0.75));
  if (!arithmeticConsistencyPassed) {
    overallScore = Math.min(overallScore, 45);
  } else if (hasCriticalDomainFinding || severeSampleDeficit) {
    overallScore = Math.min(overallScore, 64);
  } else if (hasSignificantWarnPattern || broadStatisticalUncertainty) {
    overallScore = Math.min(overallScore, 74);
  }
  const overallBand = bandFromScore(overallScore);

  const filteredFindings = query.targetModule
    ? findings.filter((f) => f.targetModule === query.targetModule)
    : findings;

  // ============================================================================
  // 7. REASONING ARCHITECTURE & SEPARATE INFRASTRUCTURE SAFETY ADVISORIES
  // ============================================================================
  const reasoningArchitecture: CriticReasoningArchitecture = {
    ruleBasedChecks,
    statisticalAndReasoningAudits: [
      {
        auditName: "Wilson Score 95% Binomial Confidence Intervals",
        method: `Exact Wilson 95% CI across ${statisticalIntervals.length} regime/session/cluster buckets`,
        outcome: `${statisticalIntervals.filter((s) => s.statisticallyUncertain).length} statistically uncertain bucket(s) detected (>=30pp CI width or unstable extreme WR)`,
      },
      {
        auditName: "Bidirectional Expectancy & Bias Detection",
        method: "Evaluates both low-WR/positive-PnL confirmation bias and high-WR/negative-PnL inverse R:R traps",
        outcome: `Observed WR=${overallWinRatePct}%, Net=$${rawNetPnl.toFixed(2)}, Portfolio Concentration=${symEntries[0] ? `${symEntries[0][0]} $${symEntries[0][1].toFixed(2)}` : "N/A"}`,
      },
      {
        auditName: "Cross-Module Counterevidence & Simulation Critique",
        method: "Tests headline claims against opposing trade tickets and unobserved tick MFE constraints",
        outcome: `${counterevidenceChallenges.length} counterevidence challenge(s), ${simulationWeaknesses.length} simulation critique(s)`,
      },
    ],
    distinctionNote:
      "Rule-based validation deterministically checks arithmetic sums, SHA-256 hashes, coverage formulas, and SL/TP geometry; independent AI reasoning evaluates Wilson 95% statistical uncertainty, bidirectional expectancy traps, bias, and counterevidence.",
  };

  const infrastructureSafetyAdvisories: CriticInfrastructureSafetyAdvisory[] = [
    {
      advisoryId: "infra:multi_launcher_concurrency",
      subsystem: "WORKER_CONCURRENCY",
      severity: "WARN",
      title: "Cross-launcher duplicate worker protection remains unimplemented in execution layer",
      detail:
        "Three MT5 worker launchers (Windows PC, Docker container, GitHub Actions) lack an OS single-instance mutex and shared distributed lease in worker_control.",
      affectsExecutionLayerOnly: true,
      status: "UNRESOLVED_OUT_OF_PHASE_SCOPE",
    },
    {
      advisoryId: "infra:ram_peak_profit_state",
      subsystem: "RAM_PEAK_STATE",
      severity: "INFO",
      title: "Worker peak_profit_by_ticket is stored in process RAM only",
      detail:
        "Process restart clears RAM peak tracking until new unrealized highs exceed broker SL; preserved intentionally without touching bot_worker.py.",
      affectsExecutionLayerOnly: true,
      status: "UNRESOLVED_OUT_OF_PHASE_SCOPE",
    },
    {
      advisoryId: "infra:fixed_10usd_profit_lock",
      subsystem: "PROFIT_LOCK_REACHABILITY",
      severity: "INFO",
      title: `Fixed $10.00 Profit Lock threshold unreachable on ${marketReport.profitProtectionResearch.currentPolicyObserved.unreachablePct}% of historical planned TPs`,
      detail:
        "Structural observation reported read-only; live Profit Protection thresholds remain untouched per strict protection rules.",
      affectsExecutionLayerOnly: true,
      status: "UNRESOLVED_OUT_OF_PHASE_SCOPE",
    },
  ];

  const verifiedFactsCount =
    findings.filter((f) => f.epistemicTag === "VERIFIED_FACT").length +
    counterevidenceChallenges.filter((c) => c.epistemicTag === "VERIFIED_FACT")
      .length +
    ruleBasedChecks.length +
    1;
  const aiInterpretationsCount =
    findings.filter((f) => f.epistemicTag === "AI_INTERPRETATION").length +
    counterevidenceChallenges.filter(
      (c) => c.epistemicTag === "AI_INTERPRETATION"
    ).length +
    moduleReviews.filter((m) => m.epistemicTag === "AI_INTERPRETATION").length;
  const uncertainHypothesesCount =
    findings.filter((f) => f.epistemicTag === "UNCERTAIN_HYPOTHESIS").length +
    counterevidenceChallenges.filter(
      (c) => c.epistemicTag === "UNCERTAIN_HYPOTHESIS"
    ).length +
    simulationWeaknesses.length;

  return {
    generatedAt: new Date().toISOString(),
    retrievalLatencyMs: Date.now() - startedAt,
    mode: "READ_ONLY_CRITIC",
    demoModeLocked: health.demoModeLocked,
    databaseConnected: health.databaseConnected,
    criticDisclaimer:
      "Phase 5 Critic AI operates strictly read-only for historical research auditing and offline simulation critique. Zero trading rules, Profit Protection settings, stop-losses, or executions are modified.",
    query: {
      symbol: normalizedSymbol,
      targetModule: query.targetModule,
      limit,
    },
    overallResearchConfidence: {
      score: overallScore,
      band: overallBand,
      explanation: `Weighted research confidence is ${overallScore}/100 (${overallBand}): arithmeticConsistency=${String(arithmeticConsistencyPassed)}, base trade/SHA-256=${baseTradeAndHashPct}%, upstream signal/lesson linkage=${fullEndToEndProvenancePct}%, corpus N=${totalExp}, Wilson-uncertain buckets=${statisticalIntervals.filter((s) => s.statisticallyUncertain).length}/${statisticalIntervals.length}.`,
    },
    arithmeticConsistencyPassed,
    coverageDistinction,
    statisticalIntervals,
    moduleReviews,
    findings: filteredFindings,
    counterevidenceChallenges,
    simulationWeaknesses,
    reasoningArchitecture,
    infrastructureSafetyAdvisories,
    epistemicBreakdown: {
      verifiedFactsCount,
      aiInterpretationsCount,
      uncertainHypothesesCount,
      policyNote: `VERIFIED_FACT reflects deterministic rule-based arithmetic checks (${ruleBasedChecks.length}), raw coverage gaps (${rawMemory.experiences.length} rows), and slippage evidence; AI_INTERPRETATION reflects Wilson 95% CI uncertainty, bias, and confidence synthesis; UNCERTAIN_HYPOTHESIS reflects counterfactual MFE simulation critiques.`,
    },
  };
}
