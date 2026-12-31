import "server-only";
import {
  getMemoryHealthReport,
  retrieveRelevantMemories,
} from "@/lib/cognitiveMemory";
import { runMemoryAiResearch } from "@/lib/memoryAi";
import { runMarketResearchAi } from "@/lib/marketResearchAi";
import { runCriticAiAudit } from "@/lib/criticAi";
import { runStrategyResearchAi } from "@/lib/strategyResearchAi";
import { runSimulationAi } from "@/lib/simulationAi";
import { MASTER_BRAIN_MODULE_SLOTS } from "@/lib/masterBrainModules";
import {
  MasterBrainOverview,
  MasterBrainResearchBriefing,
  MasterBrainSymbolBreakdown,
} from "@/types/system";

/**
 * PHASE 2 — MK MASTER AI BRAIN (Central Read-Only Research Coordinator)
 *
 * Strictly read-only interface over Phase 1 Permanent Memory (`ai_memory_experiences`,
 * `ai_memory_long_term`, `ai_memory_short_term`) and existing MK Mentality health telemetry.
 * - Zero duplicate memory databases.
 * - Zero competing learning engines.
 * - Zero modifications to live MT5 trading strategies or execution rules.
 * - Upcoming modules (Memory AI, Market Research AI, Critic AI, Strategy Research AI,
 *   Simulation AI, Learning AI, AI Council) are exposed strictly as labeled integration slots.
 */
export { MASTER_BRAIN_MODULE_SLOTS };

export async function runReadOnlyResearchBriefing(
  symbolFilter?: string
): Promise<MasterBrainResearchBriefing> {
  const startedAt = Date.now();
  const normalizedSymbol =
    symbolFilter && symbolFilter !== "ALL"
      ? symbolFilter.trim().toUpperCase()
      : undefined;

  const memoryResult = await retrieveRelevantMemories({
    symbol: normalizedSymbol,
    limit: 200,
  });

  return {
    queriedAt: memoryResult.queriedAt,
    queryDurationMs: Math.max(1, Date.now() - startedAt),
    symbolFilter: normalizedSymbol || "ALL",
    matchedExperiences: memoryResult.stats.matchedExperiences,
    wins: memoryResult.stats.wins,
    losses: memoryResult.stats.losses,
    winRatePct: memoryResult.stats.winRatePct,
    netPnlUsd: memoryResult.stats.netPnlUsd,
    signalMatchedCount: memoryResult.stats.signalMatchedCount,
    activeLongTermRulesCount: memoryResult.longTermRules.length,
    shortTermCheckpointsCount: memoryResult.shortTermContext.length,
    topLongTermRules: memoryResult.longTermRules.slice(0, 6),
    recentExperiences: memoryResult.experiences.slice(0, 6),
  };
}

export async function getMasterBrainOverview(
  symbolFilter?: string
): Promise<MasterBrainOverview> {
  const startedAt = Date.now();

  const [
    health,
    allMemory,
    briefing,
    memoryAiReport,
  ] = await Promise.all([
    getMemoryHealthReport(),
    retrieveRelevantMemories({ limit: 200 }),
    symbolFilter && symbolFilter !== "ALL"
      ? runReadOnlyResearchBriefing(symbolFilter)
      : Promise.resolve(null),
    runMemoryAiResearch({ symbol: symbolFilter, limit: 200 }),
  ]);

  const marketResearchReport = await runMarketResearchAi(
    { symbol: symbolFilter, limit: 200 },
    memoryAiReport
  );

  const criticReport = await runCriticAiAudit(
    { symbol: symbolFilter, limit: 200 },
    {
      health,
      rawMemory: allMemory,
      memoryAiReport,
      marketReport: marketResearchReport,
    }
  );

  const strategyResearchReport = await runStrategyResearchAi(
    { symbol: symbolFilter, limit: 200 },
    {
      health,
      rawMemory: allMemory,
      memoryAiReport,
      marketReport: marketResearchReport,
      criticReport,
    }
  );

  const simulationReport = await runSimulationAi(
    { seed: 2026, tradesPerRegime: 60, monteCarloRuns: 300 },
    {
      memoryAiReport,
      marketReport: marketResearchReport,
      criticReport,
      strategyReport: strategyResearchReport,
    }
  );

  const effectiveBriefing: MasterBrainResearchBriefing = briefing ?? {
    queriedAt: allMemory.queriedAt,
    queryDurationMs: Math.max(1, Date.now() - startedAt),
    symbolFilter: "ALL",
    matchedExperiences: allMemory.stats.matchedExperiences,
    wins: allMemory.stats.wins,
    losses: allMemory.stats.losses,
    winRatePct: allMemory.stats.winRatePct,
    netPnlUsd: allMemory.stats.netPnlUsd,
    signalMatchedCount: allMemory.stats.signalMatchedCount,
    activeLongTermRulesCount: allMemory.longTermRules.length,
    shortTermCheckpointsCount: allMemory.shortTermContext.length,
    topLongTermRules: allMemory.longTermRules.slice(0, 6),
    recentExperiences: allMemory.experiences.slice(0, 6),
  };

  // Compute genuine per-symbol breakdown directly from stored experiences
  const bySymbol = new Map<
    string,
    { total: number; wins: number; losses: number; pnl: number }
  >();
  for (const exp of allMemory.experiences) {
    const entry = bySymbol.get(exp.symbol) ?? {
      total: 0,
      wins: 0,
      losses: 0,
      pnl: 0,
    };
    entry.total += 1;
    if (exp.outcome === "WIN") entry.wins += 1;
    if (exp.outcome === "LOSS") entry.losses += 1;
    entry.pnl += exp.pnl_usd;
    bySymbol.set(exp.symbol, entry);
  }

  const symbolBreakdown: MasterBrainSymbolBreakdown[] = Array.from(bySymbol.entries())
    .map(([symbol, s]) => ({
      symbol,
      totalTrades: s.total,
      wins: s.wins,
      losses: s.losses,
      winRatePct: s.total > 0 ? Number(((s.wins / s.total) * 100).toFixed(1)) : 0,
      netPnlUsd: Number(s.pnl.toFixed(2)),
    }))
    .sort((a, b) => b.totalTrades - a.totalTrades);

  const passedCount = health.integrityChecks.filter((c) => c.passed).length;
  const totalCount = health.integrityChecks.length;

  return {
    generatedAt: new Date().toISOString(),
    coordinatorMode: "READ_ONLY_RESEARCH",
    demoModeLocked: health.demoModeLocked,
    accountLogin: health.accountLogin,
    databaseConnected: health.databaseConnected,
    writeAccessMode: health.writeAccessMode,
    integritySummary: {
      passedCount,
      totalCount,
      allPassed: totalCount > 0 && passedCount === totalCount,
    },
    counters: {
      tradeHistoryTotal: health.counts.tradeHistoryTotal,
      tradeWins: health.counts.tradeWins,
      tradeLosses: health.counts.tradeLosses,
      experiencesTotal: health.counts.experiencesTotal,
      signalMatchedExperiences: health.counts.signalMatchedExperiences,
      longTermMemoriesTotal: health.counts.longTermMemoriesTotal,
      shortTermMemoriesTotal: health.counts.shortTermMemoriesTotal,
      mkLessonsTotal: health.counts.mkLessonsTotal,
      mkActiveLossRules: health.counts.mkActiveRules,
      backupsTotal: health.counts.backupsTotal,
    },
    genuineActivity: {
      latestExperienceClosedAt: allMemory.experiences[0]?.closed_at ?? null,
      latestBackupLabel: health.latestBackup?.backup_label ?? null,
      latestBackupAt: health.latestBackup?.created_at ?? null,
      healthCheckedAt: health.checkedAt,
      queryDurationMs: Math.max(1, Date.now() - startedAt),
    },
    symbolBreakdown,
    moduleSlots: MASTER_BRAIN_MODULE_SLOTS,
    briefing: effectiveBriefing,
    memoryAiSummary: {
      status: "ACTIVE_READ_ONLY",
      episodicTotal: memoryAiReport.episodicMemories.length,
      semanticClustersTotal: memoryAiReport.semanticClusters.length,
      qualityIssuesTotal: memoryAiReport.qualityAudit.issues.length,
      contradictionsCount: memoryAiReport.qualityAudit.contradictoryCount,
      traceabilityCoveragePct: memoryAiReport.qualityAudit.traceabilityCoveragePct,
      verifiedFactsCount: memoryAiReport.reliabilitySummary.verifiedFactsCount,
      aiInterpretationsCount: memoryAiReport.reliabilitySummary.aiInterpretationsCount,
      uncertainHypothesesCount: memoryAiReport.reliabilitySummary.uncertainHypothesesCount,
      retrievalLatencyMs: memoryAiReport.retrievalLatencyMs,
    },
    marketResearchSummary: {
      status: "ACTIVE_READ_ONLY",
      analyzedExperiences: marketResearchReport.totalAnalyzedExperiences,
      evidenceCoveragePct: marketResearchReport.evidenceCoveragePct,
      dominantRegime:
        [...marketResearchReport.regimeSummaries].sort(
          (a, b) => b.count - a.count
        )[0]?.regime ?? "UNCERTAIN",
      regimeCounts: {
        TRENDING:
          marketResearchReport.regimeSummaries.find((r) => r.regime === "TRENDING")
            ?.count ?? 0,
        RANGING:
          marketResearchReport.regimeSummaries.find((r) => r.regime === "RANGING")
            ?.count ?? 0,
        VOLATILE:
          marketResearchReport.regimeSummaries.find((r) => r.regime === "VOLATILE")
            ?.count ?? 0,
        UNCERTAIN:
          marketResearchReport.regimeSummaries.find((r) => r.regime === "UNCERTAIN")
            ?.count ?? 0,
      },
      dataQualityIssuesCount: marketResearchReport.dataQuality.issues.length,
      profitLockUnreachablePct:
        marketResearchReport.profitProtectionResearch.currentPolicyObserved
          .unreachablePct,
      retrievalLatencyMs: marketResearchReport.retrievalLatencyMs,
    },
    criticSummary: {
      status: "ACTIVE_READ_ONLY",
      overallConfidenceScore: criticReport.overallResearchConfidence.score,
      confidenceBand: criticReport.overallResearchConfidence.band,
      totalFindings: criticReport.findings.length,
      criticalFindings: criticReport.findings.filter(
        (f) => f.severity === "CRITICAL"
      ).length,
      warnFindings: criticReport.findings.filter((f) => f.severity === "WARN")
        .length,
      baseTradeHashCoveragePct:
        criticReport.coverageDistinction.baseTradeAndHashPct,
      fullSignalLessonCoveragePct:
        criticReport.coverageDistinction.fullEndToEndProvenancePct,
      simulationWeaknessesCount: criticReport.simulationWeaknesses.length,
      arithmeticConsistencyPassed: criticReport.arithmeticConsistencyPassed,
      uncertainIntervalsCount: criticReport.statisticalIntervals.filter(
        (s) => s.statisticallyUncertain
      ).length,
      retrievalLatencyMs: criticReport.retrievalLatencyMs,
    },
    strategyResearchSummary: {
      status: "ACTIVE_READ_ONLY",
      hypothesesCount: strategyResearchReport.hypotheses.length,
      contradictionsCount: strategyResearchReport.contradictions.length,
      biasFindingsCount: strategyResearchReport.biasAndOverfitFindings.length,
      syntheticBenchmarksCount:
        strategyResearchReport.syntheticMethodologyComparison.datasetsTested,
      bestMethodologyAccuracyPct: Math.max(
        0,
        ...strategyResearchReport.syntheticMethodologyComparison.scorecards.map(
          (s) => s.accuracyPct
        )
      ),
      nonActionableGuardrailPassed:
        strategyResearchReport.descriptiveReport.nonActionableGuardrailPassed,
      retrievalLatencyMs: strategyResearchReport.retrievalLatencyMs,
    },
    strategyResearchReport,
    memoryAiReport,
    marketResearchReport,
    criticReport,
    simulationSummary: {
      status: "ACTIVE_READ_ONLY",
      completedSimulationsCount:
        simulationReport.activityMetrics.completedSimulationsCount,
      totalMonteCarloRuns:
        simulationReport.activityMetrics.totalMonteCarloRuns,
      weaknessesCount:
        simulationReport.activityMetrics.detectedWeaknessesCount,
      stressTestsSurvivedCount:
        simulationReport.activityMetrics.stressTestsSurvived,
      stressTestsTotalCount:
        simulationReport.activityMetrics.stressTestsExecuted,
      reliabilityScore:
        simulationReport.reliabilityReport.overallReliabilityScore,
      reliabilityBand: simulationReport.reliabilityReport.reliabilityBand,
      syntheticSeed: simulationReport.query.seed,
      databaseContacted: false,
      retrievalLatencyMs: simulationReport.retrievalLatencyMs,
    },
    simulationReport,
  };
}
