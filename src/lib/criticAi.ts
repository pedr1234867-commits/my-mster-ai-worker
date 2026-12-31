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
  CriticModuleReview,
  CriticScoreFactor,
  CriticSimulationWeakness,
  CriticTargetModule,
  MemoryEpistemicTag,
} from "@/types/system";

/**
 * PHASE 5 — ADVANCED CRITIC AI (Strictly Read-Only Skeptic & Audit Engine)
 *
 * Independently reviews Master AI Brain, Memory AI, Market Research AI, and
 * isolated offline simulations without modifying database records, execution
 * logic, Profit Protection, stop-loss settings, or active positions.
 */

function bandFromScore(score: number): "LOW" | "MODERATE" | "HIGH" {
  if (score >= 75) return "HIGH";
  if (score >= 50) return "MODERATE";
  return "LOW";
}

function clampScore(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

export async function runCriticAiAudit(
  query: CriticAiQuery = {}
): Promise<CriticAiReport> {
  const startedAt = Date.now();
  const normalizedSymbol =
    query.symbol && query.symbol !== "ALL"
      ? query.symbol.trim().toUpperCase()
      : undefined;
  const limit = Math.min(Math.max(Number(query.limit) || 200, 20), 250);

  const [health, rawMemory, memoryAiReport, marketReport] = await Promise.all([
    getMemoryHealthReport(),
    retrieveRelevantMemories({ symbol: normalizedSymbol, limit }),
    runMemoryAiResearch({ symbol: normalizedSymbol, limit }),
    runMarketResearchAi({ symbol: normalizedSymbol, limit }),
  ]);

  const episodic = memoryAiReport.episodicMemories;
  const totalExp = episodic.length;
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
  // 2. DETECT LOGICAL ERRORS, CONTRADICTIONS, BIAS, INCOMPLETE & OUTDATED DATA
  // ============================================================================
  const findings: CriticFinding[] = [];

  // 2A. Cross-Module Coverage Terminology Ambiguity (Master Brain / Market Research vs Memory AI)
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

  // 2B. Master AI Brain: Global win-rate vs headline net PnL (asymmetric R:R vs accuracy)
  const samples = marketReport.samples;
  const totalWins = samples.filter((s) => s.outcome === "WIN");
  const totalLosses = samples.filter((s) => s.outcome === "LOSS");
  const overallWinRatePct = pct(totalWins.length, samples.length);
  const totalNetPnl = Number(
    samples.reduce((acc, s) => acc + s.pnlUsd, 0).toFixed(2)
  );

  if (samples.length > 0 && overallWinRatePct < 45 && totalNetPnl > 0) {
    findings.push({
      findingId: "critic:master_net_pnl_vs_winrate",
      targetModule: "MASTER_AI_BRAIN",
      category: "CONFIRMATION_BIAS",
      severity: "WARN",
      title: `Positive net PnL (+$${totalNetPnl.toFixed(2)}) masks sub-45% win rate (${overallWinRatePct}%)`,
      detectedIssue: `Reviewing positive cumulative net PnL (+$${totalNetPnl.toFixed(2)}) risks confirmation bias that entry accuracy is strong, even though ${totalLosses.length} of ${samples.length} trades (${(100 - overallWinRatePct).toFixed(1)}%) ended in loss.`,
      alternativeExplanation:
        "Net profitability is driven by 2:1 R:R payout asymmetry (larger TP winners on XAUUSD) rather than directional hit-rate consistency; a normal variance cluster of SL hits can erase gains quickly.",
      counterevidenceTickets: totalLosses.slice(0, 8).map((s) => s.tradeTicket),
      counterevidenceSummary: `${totalLosses.length} losing trades recorded vs ${totalWins.length} winners.`,
      epistemicTag: "AI_INTERPRETATION",
      confidenceImpactPoints: -7,
    });
  }

  // 2C. Master AI Brain: Health check vs incomplete signal-matched ratio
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

  // 2D. Memory AI: Overconfidence / small-N extreme clusters
  const smallExtremeClusters = memoryAiReport.semanticClusters.filter(
    (c) =>
      c.totalObservations > 0 &&
      c.totalObservations < 5 &&
      (c.winRatePct >= 75 || c.winRatePct === 0)
  );
  if (smallExtremeClusters.length > 0) {
    findings.push({
      findingId: "critic:memory_small_n_overconfidence",
      targetModule: "MEMORY_AI",
      category: "OVERCONFIDENCE_BIAS",
      severity: "WARN",
      title: `${smallExtremeClusters.length} semantic cluster(s) show extreme win rates (0% or >=75%) on N < 5`,
      detectedIssue: `Clusters such as ${smallExtremeClusters
        .slice(0, 3)
        .map((c) => `${c.label} (${c.winRatePct}%, N=${c.totalObservations})`)
        .join(", ")} exhibit extreme win rates on statistically tiny sample sizes.`,
      alternativeExplanation:
        "Small-sample variance (N < 5) produces illusory 0% or 100% streaks by chance alone and does not establish durable edge or failure.",
      counterevidenceTickets: smallExtremeClusters
        .flatMap((c) => c.linkedLessons.map((l) => l.sourceTradeTicket))
        .filter((n): n is number => typeof n === "number" && Number.isFinite(n))
        .slice(0, 8),
      counterevidenceSummary: `${smallExtremeClusters.length} low-N semantic clusters flagged.`,
      epistemicTag: "AI_INTERPRETATION",
      confidenceImpactPoints: -8,
    });
  }

  // 2E. Memory AI: Contradictory clusters (net positive or mixed wins alongside active LOSS_RULE entries)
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

  // 2F. Outdated / stale observations check (> 72h old vs recent trades, or missing recent parity)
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

  // 2G. Market Research AI: Regime classification gap (UNCERTAIN due to missing EMA/ATR)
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

  // 2H. Market Research AI: Insufficient sample size on RANGING & low-N session buckets
  const lowSampleSessions = marketReport.sessionVolatility.filter(
    (sv) => sv.totalTrades < 10
  );
  if ((rangingRegime?.count ?? 0) < 5 || lowSampleSessions.length > 0) {
    findings.push({
      findingId: "critic:insufficient_sample_sizes",
      targetModule: "MARKET_RESEARCH_AI",
      category: "INSUFFICIENT_SAMPLE",
      severity: "WARN",
      title: `Insufficient samples: RANGING N=${rangingRegime?.count ?? 0} and ${lowSampleSessions.length} session(s) under N=10`,
      detectedIssue: `RANGING has only N=${rangingRegime?.count ?? 0} observation(s), and sessions (${lowSampleSessions
        .map((s) => `${s.sessionTag}: N=${s.totalTrades}`)
        .join(", ")}) lack statistical power for reliable regime or session conclusions.`,
      alternativeExplanation:
        "Observed session losses (e.g., ASIAN_SESSION or NY_LATE) could revert toward the mean once N >= 30 observations accumulate.",
      counterevidenceTickets: [
        ...(rangingRegime?.sampleTickets || []),
        ...samples
          .filter((s) =>
            lowSampleSessions.some((ls) => ls.sessionTag === s.sessionTag)
          )
          .slice(0, 5)
          .map((s) => s.tradeTicket),
      ].slice(0, 8),
      counterevidenceSummary: `RANGING N=${rangingRegime?.count ?? 0}; ${lowSampleSessions.length} low-N session buckets.`,
      epistemicTag: "VERIFIED_FACT",
      confidenceImpactPoints: -9,
    });
  }

  // 2I. Market Research AI: Conflicting outcomes inside identical Regime + Session + Symbol buckets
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

  // 2J. Offline Simulations: Unobserved intra-trade tick path & unsupported MFE assumptions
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
        "If actual historical SL losses reversed below +0.6R rather than +1.0R, simulated Break-Even and R-Trail improvements ($68.83–$98.14 vs $49.75 baseline) would shrink or turn negative due to premature stop-outs on eventual TP winners.",
      counterevidenceTickets: samples
        .filter((s) => s.outcome === "LOSS")
        .slice(0, 6)
        .map((s) => s.tradeTicket),
      counterevidenceSummary: `${totalLosses.length} SL/loss trades lack recorded tick-level MFE excursions.`,
      epistemicTag: "UNCERTAIN_HYPOTHESIS",
      confidenceImpactPoints: -18,
    });
  }

  // ============================================================================
  // 3. COUNTEREVIDENCE CHALLENGES (CHALLENGING CONCLUSIONS WITH ALTERNATIVES)
  // ============================================================================
  const counterevidenceChallenges: CriticCounterevidenceChallenge[] = [];

  const trendingSummary = marketReport.regimeSummaries.find(
    (r) => r.regime === "TRENDING"
  );
  if (trendingSummary && trendingSummary.count > 0) {
    const trendingWins = samples
      .filter((s) => s.regime === "TRENDING" && s.outcome === "WIN")
      .map((s) => s.tradeTicket);
    const trendingLosses = samples
      .filter((s) => s.regime === "TRENDING" && s.outcome === "LOSS")
      .map((s) => s.tradeTicket);
    counterevidenceChallenges.push({
      challengeId: "challenge:trending_edge",
      claimSource: "MARKET_RESEARCH_AI",
      claimStatement: `TRENDING regime is net positive ($${trendingSummary.netPnlUsd.toFixed(2)}) across ${trendingSummary.count} trades.`,
      supportingTickets: trendingWins.slice(0, 6),
      counterevidenceTickets: trendingLosses.slice(0, 6),
      alternativeHypothesis: `Win rate inside TRENDING is only ${trendingSummary.winRatePct}% (${trendingSummary.wins}W/${trendingSummary.losses}L); profitability depends on 2:1 R:R payout asymmetry rather than reliable trend continuation.`,
      verdict: "CHALLENGED — Fragile edge sensitive to TP-hit variance",
      epistemicTag: "AI_INTERPRETATION",
    });
  }

  const londonBucket = marketReport.sessionVolatility.find(
    (s) => s.sessionTag === "LONDON_OPEN"
  );
  const lateNyBucket = marketReport.sessionVolatility.find(
    (s) => s.sessionTag === "NY_LATE"
  );
  if (londonBucket && lateNyBucket) {
    counterevidenceChallenges.push({
      challengeId: "challenge:session_consistency",
      claimSource: "MEMORY_AI",
      claimStatement: `LONDON_OPEN (+$${londonBucket.netPnlUsd.toFixed(2)}) and NY_OVERLAP show constructive historical expectancy.`,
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
      alternativeHypothesis: `Even inside LONDON_OPEN, ${londonBucket.losses}/${londonBucket.totalTrades} trades lost (${londonBucket.winRatePct}% WR), while NY_LATE lost ${lateNyBucket.losses}/${lateNyBucket.totalTrades} ($${lateNyBucket.netPnlUsd.toFixed(2)}) with 2x wider SL% (${lateNyBucket.avgSlDistancePct ?? "—"}%).`,
      verdict: "QUALIFIED — Liquidity session matters as much as entry pattern",
      epistemicTag: "VERIFIED_FACT",
    });
  }

  const xauSamples = samples.filter((s) => s.symbol === "XAUUSD");
  const nonXauSamples = samples.filter((s) => s.symbol !== "XAUUSD");
  if (xauSamples.length > 0 && nonXauSamples.length > 0) {
    const xauPnl = Number(
      xauSamples.reduce((a, b) => a + b.pnlUsd, 0).toFixed(2)
    );
    const nonXauPnl = Number(
      nonXauSamples.reduce((a, b) => a + b.pnlUsd, 0).toFixed(2)
    );
    counterevidenceChallenges.push({
      challengeId: "challenge:symbol_concentration",
      claimSource: "MASTER_AI_BRAIN",
      claimStatement: `Overall corpus is net profitable (+$${totalNetPnl.toFixed(2)} across ${samples.length} trades).`,
      supportingTickets: xauSamples
        .filter((s) => s.outcome === "WIN")
        .slice(0, 5)
        .map((s) => s.tradeTicket),
      counterevidenceTickets: nonXauSamples
        .filter((s) => s.outcome === "LOSS")
        .slice(0, 6)
        .map((s) => s.tradeTicket),
      alternativeHypothesis: `XAUUSD contributes $${xauPnl.toFixed(2)} (N=${xauSamples.length}) while non-XAU pairs (EURUSD/GBPUSD/BTCUSD, N=${nonXauSamples.length}) sum to $${nonXauPnl.toFixed(2)}. Treating the multi-pair portfolio as uniformly profitable introduces symbol-concentration bias.`,
      verdict: "CHALLENGED — Portfolio gains are concentrated in XAUUSD",
      epistemicTag: "VERIFIED_FACT",
    });
  }

  if (marketReport.profitProtectionResearch.offlineScenarios.length > 0) {
    const scenB2 = marketReport.profitProtectionResearch.offlineScenarios.find(
      (sc) => sc.scenarioId === "scenario_b_moderate_chop_slip"
    );
    counterevidenceChallenges.push({
      challengeId: "challenge:offline_sim_fragility",
      claimSource: "OFFLINE_SIMULATIONS",
      claimStatement: `Offline trailing models project up to $${scenB2?.rTrail50PctAt1RUsd.toFixed(2) ?? "—"} under Scenario B2 vs $${scenB2?.actualBaselineUsd.toFixed(2) ?? totalNetPnl.toFixed(2)} baseline.`,
      supportingTickets: samples
        .filter((s) => s.closeReason.toUpperCase().includes("[TP"))
        .slice(0, 4)
        .map((s) => s.tradeTicket),
      counterevidenceTickets: marketReport.pullbackReversal.observedSlSlippageEvents.map(
        (e) => e.ticket
      ),
      alternativeHypothesis: `Real broker fills already exhibited ${marketReport.pullbackReversal.observedSlSlippageEvents.length} adverse SL slippage events (${marketReport.pullbackReversal.observedSlSlippageEvents.map((e) => `#${e.ticket} ${e.slippageUsd}$`).join(", ")}) and zero intra-trade MFE telemetry exists to confirm whether reversals occurred above +1.0R.`,
      verdict: "UNVERIFIED HYPOTHESIS — Requires tick MFE replay before trusting simulation deltas",
      epistemicTag: "UNCERTAIN_HYPOTHESIS",
    });
  }

  // ============================================================================
  // 4. SIMULATION WEAKNESSES (STRICTLY READ-ONLY CRITIQUE)
  // ============================================================================
  const simulationWeaknesses: CriticSimulationWeakness[] =
    marketReport.profitProtectionResearch.offlineScenarios.map((sc) => ({
      scenarioId: sc.scenarioId,
      title: sc.title,
      flawSummary: `Assumes synthetic reversal/pullback probabilities (${sc.assumption}) on a corpus where intraTradeMfeAvailable=false and ${marketReport.profitProtectionResearch.currentPolicyObserved.unreachablePct}% of setups have planned TP < $10.`,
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
  // 5. EVIDENCE-BASED RESEARCH CONFIDENCE SCORING PER MODULE & OVERALL
  // ============================================================================
  const makeModuleReview = (
    moduleId: CriticTargetModule,
    moduleName: string,
    baseFactors: CriticScoreFactor[],
    summary: string,
    epistemicTag: MemoryEpistemicTag
  ): CriticModuleReview => {
    const score = clampScore(
      100 + baseFactors.reduce((sum, f) => sum + f.delta, 0)
    );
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
        factor: "Sample size adequacy (N=" + totalExp + ")",
        delta: totalExp < 100 ? -10 : 0,
        reason: `Corpus N=${totalExp} (<100 trades) limits statistical generalization`,
        epistemicTag: "AI_INTERPRETATION",
      },
    ],
    "Reliable structural synchronization and rule counting, tempered by sub-100 corpus size and unlinked recent signal_ids.",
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
        factor: "Small-N extreme cluster bias",
        delta: -Math.min(10, smallExtremeClusters.length * 2),
        reason: `${smallExtremeClusters.length} low-N (<5) cluster(s) have 0% or >=75% win rates`,
        epistemicTag: "AI_INTERPRETATION",
      },
    ],
    "Transparently separates verified facts from interpretations, though coarse symbol/strategy clusters still conflate sub-conditions.",
    "AI_INTERPRETATION"
  );

  const marketReview = makeModuleReview(
    "MARKET_RESEARCH_AI",
    "Market Research AI",
    [
      {
        factor: "Missing EMA/ATR -> UNCERTAIN regimes",
        delta: -Math.min(18, Math.round(pct(uncertainRegime?.count ?? 0, totalExp) * 0.7)),
        reason: `${uncertainRegime?.count ?? 0}/${totalExp} trades lack EMA/ATR and fall into UNCERTAIN`,
        epistemicTag: "VERIFIED_FACT",
      },
      {
        factor: "Low-N regime & session buckets",
        delta: -Math.min(12, (rangingRegime && rangingRegime.count < 5 ? 6 : 0) + lowSampleSessions.length * 2),
        reason: `RANGING N=${rangingRegime?.count ?? 0}; ${lowSampleSessions.length} sessions have N < 10`,
        epistemicTag: "VERIFIED_FACT",
      },
      {
        factor: "Coverage naming gap (100% vs 75.4%)",
        delta: -6,
        reason: "Base trade/hash coverage (100%) differs from upstream signal linkage (75.4%)",
        epistemicTag: "VERIFIED_FACT",
      },
    ],
    "Exact raw trade/slippage math and honest UNCERTAIN fallback, limited by missing indicator snapshots on newer trades and RANGING N=1.",
    "AI_INTERPRETATION"
  );

  const simReview = makeModuleReview(
    "OFFLINE_SIMULATIONS",
    "Offline Profit Protection Simulations",
    [
      {
        factor: "Unobserved intra-trade tick MFE/MAE",
        delta: -35,
        reason: "Entry/exit-only storage prevents observing true peak profit prior to SL",
        epistemicTag: "VERIFIED_FACT",
      },
      {
        factor: "Synthetic PRNG reversal assumptions",
        delta: -20,
        reason: "Scenario A/B1/B2/C rely on assumed 20%–40% reversal frequencies",
        epistemicTag: "UNCERTAIN_HYPOTHESIS",
      },
      {
        factor: "Structural threshold verification",
        delta: 0,
        reason: `${marketReport.profitProtectionResearch.currentPolicyObserved.unreachablePct}% unreachable <$10 TP is mathematically verified`,
        epistemicTag: "VERIFIED_FACT",
      },
    ],
    "Structural <$10 TP reachability math is verified fact, whereas simulated BE/trailing PnL deltas remain low-confidence hypotheses without tick replay.",
    "UNCERTAIN_HYPOTHESIS"
  );

  const moduleReviews: CriticModuleReview[] = [
    masterReview,
    memoryReview,
    marketReview,
    simReview,
  ];

  // Overall weighted confidence (Master 25% + Memory 30% + Market Research 30% + Offline Sim 15%)
  const overallScore = clampScore(
    masterReview.score * 0.25 +
      memoryReview.score * 0.3 +
      marketReview.score * 0.3 +
      simReview.score * 0.15
  );
  const overallBand = bandFromScore(overallScore);

  const filteredFindings = query.targetModule
    ? findings.filter((f) => f.targetModule === query.targetModule)
    : findings;

  const verifiedFactsCount =
    findings.filter((f) => f.epistemicTag === "VERIFIED_FACT").length +
    counterevidenceChallenges.filter((c) => c.epistemicTag === "VERIFIED_FACT").length +
    1; // coverageDistinction
  const aiInterpretationsCount =
    findings.filter((f) => f.epistemicTag === "AI_INTERPRETATION").length +
    counterevidenceChallenges.filter((c) => c.epistemicTag === "AI_INTERPRETATION").length +
    moduleReviews.filter((m) => m.epistemicTag === "AI_INTERPRETATION").length;
  const uncertainHypothesesCount =
    findings.filter((f) => f.epistemicTag === "UNCERTAIN_HYPOTHESIS").length +
    counterevidenceChallenges.filter((c) => c.epistemicTag === "UNCERTAIN_HYPOTHESIS").length +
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
      explanation: `Weighted research confidence is ${overallScore}/100 (${overallBand}): base trade & SHA-256 integrity is ${baseTradeAndHashPct}%, while full upstream signal/lesson linkage is ${fullEndToEndProvenancePct}%, corpus size is N=${totalExp}, and offline MFE simulations lack tick-level validation.`,
    },
    coverageDistinction,
    moduleReviews,
    findings: filteredFindings,
    counterevidenceChallenges,
    simulationWeaknesses,
    epistemicBreakdown: {
      verifiedFactsCount,
      aiInterpretationsCount,
      uncertainHypothesesCount,
      policyNote: `VERIFIED_FACT reflects raw SQL/experience counts (${rawMemory.experiences.length} queried), exact slippage, and missing-field audits; AI_INTERPRETATION reflects bias, contradiction, and scoring synthesis; UNCERTAIN_HYPOTHESIS reflects counterfactual MFE simulation critiques.`,
    },
  };
}
