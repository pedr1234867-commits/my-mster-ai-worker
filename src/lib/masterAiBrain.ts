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
import { runLearningAiResearch } from "@/lib/learningAi";
import { runAiCouncilDeliberation } from "@/lib/aiCouncil";
import { runMetaLearningAiAudit } from "@/lib/metaLearningAi";
import { runIndependentValidationAi } from "@/lib/independentValidationAi";
import { runPermanentKnowledgeBank } from "@/lib/permanentKnowledgeBank";
import { runAiIntelligenceTestingLab } from "@/lib/aiTestingLab";
import { MASTER_BRAIN_MODULE_SLOTS } from "@/lib/masterBrainModules";
import {
  invalidateCachePrefixes,
  resilientCachedRead,
  runIsolatedModule,
} from "@/lib/resilienceEngine";
import type {
  AiCouncilReport,
  AiTestingLabReport,
  CriticAiReport,
  IndependentValidationAiReport,
  LearningAiReport,
  MarketResearchReport,
  MasterBrainOverview,
  MasterBrainResearchBriefing,
  MasterBrainSymbolBreakdown,
  MemoryAiResearchReport,
  MemoryRetrievalResult,
  MetaLearningAiReport,
  PermanentKnowledgeBankReport,
  SimulationAiReport,
  StrategyResearchReport,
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

function buildBriefingFromMemory(
  allMemory: MemoryRetrievalResult,
  symbolFilter: string | undefined,
  startedAt: number
): MasterBrainResearchBriefing {
  const normalizedSymbol =
    symbolFilter && symbolFilter !== "ALL"
      ? symbolFilter.trim().toUpperCase()
      : undefined;
  const exps = normalizedSymbol
    ? allMemory.experiences.filter((e) => e.symbol === normalizedSymbol)
    : allMemory.experiences;
  const rules = normalizedSymbol
    ? allMemory.longTermRules.filter((r) => !r.symbol || r.symbol === normalizedSymbol)
    : allMemory.longTermRules;
  const shortTerms = normalizedSymbol
    ? allMemory.shortTermContext.filter((s) => !s.symbol || s.symbol === normalizedSymbol)
    : allMemory.shortTermContext;
  const wins = exps.filter((e) => e.outcome === "WIN").length;
  const losses = exps.filter((e) => e.outcome === "LOSS").length;
  const netPnlUsd = Number(exps.reduce((s, e) => s + e.pnl_usd, 0).toFixed(2));
  const signalMatchedCount = exps.filter(
    (e) => e.market_conditions?.observation_status === "SIGNAL_MATCHED"
  ).length;

  return {
    queriedAt: allMemory.queriedAt,
    queryDurationMs: Math.max(1, Date.now() - startedAt),
    symbolFilter: normalizedSymbol || "ALL",
    matchedExperiences: exps.length,
    wins,
    losses,
    winRatePct: exps.length > 0 ? Number(((wins / exps.length) * 100).toFixed(1)) : 0,
    netPnlUsd,
    signalMatchedCount,
    activeLongTermRulesCount: rules.length,
    shortTermCheckpointsCount: shortTerms.length,
    topLongTermRules: rules.slice(0, 6),
    recentExperiences: exps.slice(0, 6),
  };
}

export async function getMasterBrainOverview(
  symbolFilter?: string,
  forceRefresh = false
): Promise<MasterBrainOverview> {
  const normalizedFilter =
    symbolFilter && symbolFilter !== "ALL"
      ? symbolFilter.trim().toUpperCase()
      : "ALL";
  const cacheKey = `master_brain_overview:${normalizedFilter}`;
  if (forceRefresh) {
    invalidateCachePrefixes(["master_brain_overview:"]);
  }

  return resilientCachedRead<MasterBrainOverview>(
    {
      key: cacheKey,
      lkgKey: `${cacheKey}_lkg`,
      ttlMs: 45_000,
      breakerName: "supabase_brain",
      timeoutMs: 20_000,
      isHealthyResult: (r) => r.databaseConnected,
      onStaleFallback: (lkg, reason) => {
        if (lkg) {
          return {
            ...lkg.value,
            isStale: true,
            staleReason: reason,
            lastSyncedAt: lkg.syncedAt,
          };
        }
        throw new Error(reason);
      },
    },
    async () => {
      const startedAt = Date.now();
      const degradedModules: Array<{ module: string; error: string }> = [];

      const [health, allMemory] = await Promise.all([
        getMemoryHealthReport(),
        retrieveRelevantMemories({ limit: 200 }),
      ]);

      const effectiveBriefing = buildBriefingFromMemory(
        allMemory,
        symbolFilter,
        startedAt
      );

      const fallbackMemoryAiReport: MemoryAiResearchReport = {
        generatedAt: new Date().toISOString(),
        retrievalLatencyMs: 0,
        mode: "READ_ONLY_RESEARCH",
        demoModeLocked: health.demoModeLocked,
        databaseConnected: health.databaseConnected,
        query: { symbol: symbolFilter, limit: 200 },
        episodicMemories: [],
        semanticClusters: [],
        workingMemory: {
          shortTermCheckpoints: [],
          activeContextSummary: "Memory AI temporarily degraded; fallback active.",
          focusTicket: null,
          appliedFilters: [],
        },
        associativeMatches: {
          anchorTicket: null,
          anchorSummary: "Memory AI temporarily degraded; fallback active.",
          matches: [],
        },
        qualityAudit: {
          totalCheckedExperiences: 0,
          totalCheckedLongTermRules: 0,
          incompleteCount: 0,
          contradictoryCount: 0,
          outdatedCount: 0,
          unsupportedCount: 0,
          traceabilityCoveragePct: 0,
          issues: [],
        },
        reliabilitySummary: {
          verifiedFactsCount: 0,
          aiInterpretationsCount: 0,
          uncertainHypothesesCount: 0,
          policyNote: "Isolated fallback while Memory AI recovers.",
        },
      };

      const memRes = await runIsolatedModule(
        "MEMORY_AI",
        8_000,
        () =>
          runMemoryAiResearch(
            { symbol: symbolFilter, limit: 200 },
            { health, corpus: allMemory }
          ),
        fallbackMemoryAiReport
      );
      if (!memRes.ok && memRes.error) {
        degradedModules.push({ module: "MEMORY_AI", error: memRes.error });
      }
      const memoryAiReport = memRes.value;

      const fallbackMarketReport: MarketResearchReport = {
        generatedAt: new Date().toISOString(),
        retrievalLatencyMs: 0,
        mode: "READ_ONLY_RESEARCH",
        demoModeLocked: health.demoModeLocked,
        databaseConnected: health.databaseConnected,
        researchDisclaimer: "Market Research AI temporarily degraded; isolated fallback.",
        query: { symbol: symbolFilter, limit: 200 },
        totalAnalyzedExperiences: 0,
        evidenceCoveragePct: 0,
        regimeSummaries: [],
        sessionVolatility: [],
        conditionComparisons: [],
        pullbackReversal: {
          tpHitCount: 0,
          tpHitNetPnlUsd: 0,
          trailedSlWinCount: 0,
          trailedSlWinNetPnlUsd: 0,
          slHitLossCount: 0,
          slHitLossNetPnlUsd: 0,
          circuitBreakerCount: 0,
          circuitBreakerNetPnlUsd: 0,
          observedSlSlippageEvents: [],
          avgWinDurationMin: 0,
          avgLossDurationMin: 0,
          intraTradeMfeAvailable: false,
          uncertaintyNote: "Isolated fallback while Market Research AI recovers.",
        },
        profitProtectionResearch: {
          descriptiveDisclaimer: "Market Research AI temporarily degraded; isolated fallback.",
          currentPolicyObserved: {
            activationThresholdUsd: 10,
            lockRatio: 0.5,
            totalTrades: 0,
            reachableTpAtOrAbove10Count: 0,
            unreachableTpBelow10Count: 0,
            unreachablePct: 0,
            bySymbol: [],
          },
          offlineScenarios: [],
        },
        dataQuality: {
          incompleteCount: 0,
          conflictingCount: 0,
          unreliableCount: 0,
          issues: [],
        },
        reliabilitySummary: {
          verifiedFactsCount: 0,
          aiInterpretationsCount: 0,
          uncertainHypothesesCount: 0,
          policyNote: "Isolated fallback while Market Research AI recovers.",
        },
        samples: [],
      };

      const mktRes = await runIsolatedModule(
        "MARKET_RESEARCH_AI",
        8_000,
        () => runMarketResearchAi({ symbol: symbolFilter, limit: 200 }, memoryAiReport),
        fallbackMarketReport
      );
      if (!mktRes.ok && mktRes.error) {
        degradedModules.push({ module: "MARKET_RESEARCH_AI", error: mktRes.error });
      }
      const marketResearchReport = mktRes.value;

      const fallbackCriticReport: CriticAiReport = {
        generatedAt: new Date().toISOString(),
        retrievalLatencyMs: 0,
        mode: "READ_ONLY_CRITIC",
        demoModeLocked: health.demoModeLocked,
        databaseConnected: health.databaseConnected,
        criticDisclaimer: "Critic AI temporarily isolated.",
        query: { symbol: symbolFilter, limit: 200 },
        overallResearchConfidence: {
          score: 0,
          band: "LOW",
          explanation: "Critic AI temporarily isolated.",
        },
        arithmeticConsistencyPassed: false,
        coverageDistinction: {
          totalExperiences: 0,
          baseTradeAndHashCount: 0,
          baseTradeAndHashPct: 0,
          fullSignalLinkageCount: 0,
          fullSignalLinkagePct: 0,
          fullLessonLinkageCount: 0,
          fullLessonLinkagePct: 0,
          fullEndToEndProvenanceCount: 0,
          fullEndToEndProvenancePct: 0,
          missingSignalIdTickets: [],
          reconciliationNote: "Isolated fallback.",
          epistemicTag: "VERIFIED_FACT",
        },
        statisticalIntervals: [],
        moduleReviews: [],
        findings: [],
        counterevidenceChallenges: [],
        simulationWeaknesses: [],
        reasoningArchitecture: {
          ruleBasedChecks: [],
          statisticalAndReasoningAudits: [],
          distinctionNote: "Isolated fallback.",
        },
        infrastructureSafetyAdvisories: [],
        epistemicBreakdown: {
          verifiedFactsCount: 0,
          aiInterpretationsCount: 0,
          uncertainHypothesesCount: 0,
          policyNote: "Isolated fallback.",
        },
      };

      const criticRes = await runIsolatedModule(
        "CRITIC_AI",
        8_000,
        () =>
          runCriticAiAudit(
            { symbol: symbolFilter, limit: 200 },
            {
              health,
              rawMemory: allMemory,
              memoryAiReport,
              marketReport: marketResearchReport,
            }
          ),
        fallbackCriticReport
      );
      if (!criticRes.ok && criticRes.error) {
        degradedModules.push({ module: "CRITIC_AI", error: criticRes.error });
      }
      const criticReport = criticRes.value;

      const fallbackStrategyReport: StrategyResearchReport = {
        generatedAt: new Date().toISOString(),
        retrievalLatencyMs: 0,
        mode: "READ_ONLY_EDUCATIONAL_RESEARCH",
        researchMode: "LIVE_AND_SYNTHETIC",
        demoModeLocked: health.demoModeLocked,
        databaseConnected: health.databaseConnected,
        query: { symbol: symbolFilter, limit: 200 },
        hypotheses: [],
        contradictions: [],
        biasAndOverfitFindings: [],
        syntheticMethodologyComparison: {
          seed: 2026,
          datasetsTested: 0,
          evaluations: [],
          scorecards: [],
        },
        integratedReviews: {
          memoryAiReview: {
            available: false,
            traceabilityCoveragePct: 0,
            episodicCount: 0,
            semanticClustersCount: 0,
            activeLossRulesCount: 0,
            contradictionsCount: 0,
            keyNote: "Isolated fallback.",
          },
          marketResearchReview: {
            available: false,
            analyzedCount: 0,
            dominantRegime: "UNCERTAIN",
            profitLockUnreachablePct: 0,
            intraTradeMfeAvailable: false,
            dataQualityIssuesCount: 0,
            keyNote: "Isolated fallback.",
          },
          criticAiReview: {
            available: false,
            overallConfidenceScore: 0,
            confidenceBand: "LOW",
            arithmeticConsistencyPassed: false,
            uncertainIntervalsCount: 0,
            criticalFindingsCount: 0,
            warnFindingsCount: 0,
            keyNote: "Isolated fallback.",
          },
          crossModuleConsensusNote: "Strategy Research AI temporarily isolated.",
        },
        researchLimitations: ["Strategy Research AI temporarily isolated."],
        descriptiveReport: {
          reportId: "strategy_isolated_fallback",
          title: "Strategy Research AI (Isolated Fallback)",
          generatedAt: new Date().toISOString(),
          educationalDisclaimer: "Isolated fallback.",
          executiveSummary: "Strategy Research AI temporarily degraded.",
          methodologyNote: "Isolated fallback.",
          sections: [],
          nonActionableGuardrailPassed: true,
          forbiddenTermsChecked: [],
        },
        epistemicBreakdown: {
          verifiedFactsCount: 0,
          aiInterpretationsCount: 0,
          uncertainHypothesesCount: 0,
          policyNote: "Isolated fallback.",
        },
      };

      const stratRes = await runIsolatedModule(
        "STRATEGY_RESEARCH_AI",
        8_000,
        () =>
          runStrategyResearchAi(
            { symbol: symbolFilter, limit: 200 },
            {
              health,
              rawMemory: allMemory,
              memoryAiReport,
              marketReport: marketResearchReport,
              criticReport,
            }
          ),
        fallbackStrategyReport
      );
      if (!stratRes.ok && stratRes.error) {
        degradedModules.push({
          module: "STRATEGY_RESEARCH_AI",
          error: stratRes.error,
        });
      }
      const strategyResearchReport = stratRes.value;

      const fallbackSimulationReport: SimulationAiReport = {
        generatedAt: new Date().toISOString(),
        retrievalLatencyMs: 0,
        mode: "OFFLINE_SYNTHETIC_SIMULATION",
        dataOrigin: "SYNTHETIC_SIMULATION",
        databaseContacted: false,
        demoModeLocked: true,
        query: { seed: 2026, tradesPerRegime: 60, monteCarloRuns: 300, focusRegime: "ALL" },
        activityMetrics: {
          completedSimulationsCount: 0,
          totalSyntheticTradesSimulated: 0,
          totalMonteCarloRuns: 0,
          stressTestsExecuted: 0,
          stressTestsSurvived: 0,
          detectedWeaknessesCount: 0,
        },
        regimeScenarios: [],
        stressTests: [],
        weaknesses: [],
        integratedModules: {
          memoryAi: {
            available: false,
            episodicCount: 0,
            traceabilityCoveragePct: 0,
            note: "Isolated fallback.",
          },
          marketResearchAi: {
            available: false,
            dominantRegime: "UNCERTAIN",
            intraTradeMfeAvailable: false,
            note: "Isolated fallback.",
          },
          criticAi: {
            available: false,
            confidenceScore: 0,
            confidenceBand: "LOW",
            findingsCount: 0,
            note: "Isolated fallback.",
          },
          strategyResearchAi: {
            available: false,
            hypothesesCount: 0,
            rigorousMethodologyAccuracyPct: 0,
            biasFindingsCount: 0,
            note: "Isolated fallback.",
          },
          crossModuleSimulationSynthesis: "Simulation AI temporarily isolated.",
        },
        reliabilityReport: {
          reportId: "simulation_isolated_fallback",
          title: "Simulation AI (Isolated Fallback)",
          generatedAt: new Date().toISOString(),
          overallReliabilityScore: 0,
          reliabilityBand: "LOW",
          historicalFactDistinctionNotice: "Isolated fallback.",
          executiveSummary: "Simulation AI temporarily degraded.",
          sections: [],
          nonActionableGuardrailPassed: true,
          forbiddenTermsChecked: [],
        },
        epistemicBoundary: {
          simulatedOutputsCount: 0,
          verifiedHistoricalFactsUsedCount: 0,
          distinctionStatement: "Isolated fallback.",
        },
      };

      const simRes = await runIsolatedModule(
        "SIMULATION_AI",
        8_000,
        () =>
          runSimulationAi(
            { seed: 2026, tradesPerRegime: 60, monteCarloRuns: 300 },
            {
              memoryAiReport,
              marketReport: marketResearchReport,
              criticReport,
              strategyReport: strategyResearchReport,
            }
          ),
        fallbackSimulationReport
      );
      if (!simRes.ok && simRes.error) {
        degradedModules.push({ module: "SIMULATION_AI", error: simRes.error });
      }
      const simulationReport = simRes.value;

      const fallbackLearningReport: LearningAiReport = {
        generatedAt: new Date().toISOString(),
        retrievalLatencyMs: 0,
        mode: "READ_ONLY_LEARNING_RESEARCH",
        researchMode: "LIVE_AND_SYNTHETIC",
        demoModeLocked: true,
        databaseConnected: health.databaseConnected,
        autoActivationBlocked: true,
        query: { symbol: symbolFilter, researchMode: "LIVE_AND_SYNTHETIC", syntheticSeed: 8080, limit: 200 },
        overallAssessment: {
          evidenceScore: 0,
          uncertaintyScore: 100,
          knowledgeFreshnessPct: 0,
          confidenceBand: "LOW",
          summary: "Learning AI temporarily isolated.",
        },
        recurringMistakes: [],
        contradictoryObservations: [],
        outdatedKnowledge: [],
        proposedLessons: [],
        unseenSyntheticTests: [],
        integratedModules: {
          masterBrain: { available: false, tradesIndexed: 0, integrityPassedCount: 0, note: "Isolated fallback." },
          memoryAi: { available: false, episodicCount: 0, traceabilityCoveragePct: 0, qualityIssuesCount: 0, note: "Isolated fallback." },
          marketResearchAi: { available: false, dominantRegime: "UNCERTAIN", profitLockUnreachablePct: 0, note: "Isolated fallback." },
          criticAi: { available: false, confidenceScore: 0, confidenceBand: "LOW", findingsCount: 0, note: "Isolated fallback." },
          strategyResearchAi: { available: false, hypothesesCount: 0, contradictionsCount: 0, biasWarningsCount: 0, note: "Isolated fallback." },
          simulationAi: { available: false, reliabilityScore: 0, weaknessesCount: 0, stressTestsSurvived: 0, stressTestsTotal: 0, note: "Isolated fallback." },
          crossModuleSynthesis: "Learning AI temporarily isolated.",
        },
        readOnlyReport: {
          reportId: "learning_isolated_fallback",
          title: "Learning AI (Isolated Fallback)",
          generatedAt: new Date().toISOString(),
          autoActivationBlocked: true,
          nonActionableGuardrailPassed: true,
          forbiddenTermsChecked: [],
          executiveSummary: "Learning AI temporarily isolated.",
          sections: [],
        },
        epistemicBreakdown: {
          verifiedFactsCount: 0,
          interpretationsCount: 0,
          uncertainHypothesesCount: 0,
          policyNote: "Isolated fallback.",
        },
      };

      const learnRes = await runIsolatedModule(
        "LEARNING_AI",
        8_000,
        () =>
          runLearningAiResearch(
            { symbol: symbolFilter, limit: 200 },
            {
              health,
              rawMemory: allMemory,
              memoryAiReport,
              marketReport: marketResearchReport,
              criticReport,
              strategyReport: strategyResearchReport,
              simulationReport,
            }
          ),
        fallbackLearningReport
      );
      if (!learnRes.ok && learnRes.error) {
        degradedModules.push({ module: "LEARNING_AI", error: learnRes.error });
      }
      const learningReport = learnRes.value;

      const fallbackCouncilReport: AiCouncilReport = {
        generatedAt: new Date().toISOString(),
        retrievalLatencyMs: 0,
        mode: "READ_ONLY_MULTI_AGENT_COUNCIL",
        researchMode: "LIVE_AND_SYNTHETIC",
        demoModeLocked: true,
        databaseConnected: health.databaseConnected,
        autoActivationBlocked: true,
        query: { symbol: symbolFilter, researchMode: "LIVE_AND_SYNTHETIC", syntheticSeed: 9090, limit: 200 },
        consensus: {
          verdict: "INSUFFICIENT_EVIDENCE",
          insufficientEvidenceTriggered: true,
          insufficientEvidenceReasons: ["AI Council temporarily isolated."],
          evidenceWeightedScore: 0,
          consensusUncertaintyScore: 100,
          disagreementScorePct: 0,
          activeModulesCount: 0,
          unavailableModulesCount: 7,
          blindAgreementRiskDetected: false,
          antiConfirmationBiasChecks: [],
          summary: "AI Council temporarily isolated.",
        },
        memberAssessments: [],
        challenges: [],
        disagreements: [],
        unseenSyntheticTests: [],
        researchReport: {
          reportId: "council_isolated_fallback",
          title: "AI Council (Isolated Fallback)",
          generatedAt: new Date().toISOString(),
          autoActivationBlocked: true,
          nonActionableGuardrailPassed: true,
          forbiddenTermsChecked: [],
          executiveSummary: "AI Council temporarily isolated.",
          sections: [],
        },
        epistemicBreakdown: {
          verifiedFactsCount: 0,
          interpretationsCount: 0,
          uncertainHypothesesCount: 0,
          policyNote: "Isolated fallback.",
        },
      };

      const councilRes = await runIsolatedModule(
        "AI_COUNCIL",
        8_000,
        () =>
          runAiCouncilDeliberation(
            { symbol: symbolFilter, limit: 200 },
            {
              health,
              rawMemory: allMemory,
              memoryAiReport: memRes.ok ? memoryAiReport : null,
              marketReport: mktRes.ok ? marketResearchReport : null,
              criticReport: criticRes.ok ? criticReport : null,
              strategyReport: stratRes.ok ? strategyResearchReport : null,
              simulationReport: simRes.ok ? simulationReport : null,
              learningReport: learnRes.ok ? learningReport : null,
            }
          ),
        fallbackCouncilReport
      );
      if (!councilRes.ok && councilRes.error) {
        degradedModules.push({ module: "AI_COUNCIL", error: councilRes.error });
      }
      const councilReport = councilRes.value;

      const fallbackMetaReport: MetaLearningAiReport = {
        generatedAt: new Date().toISOString(),
        retrievalLatencyMs: 0,
        mode: "READ_ONLY_META_LEARNING_RESEARCH",
        researchMode: "LIVE_AND_SYNTHETIC",
        demoModeLocked: true,
        databaseConnected: health.databaseConnected,
        selfModificationBlocked: true,
        autoActivationBlocked: true,
        fabricatedImprovementsBlocked: true,
        query: { symbol: symbolFilter, researchMode: "LIVE_AND_SYNTHETIC", syntheticSeed: 10100, limit: 200 },
        overallMetaAssessment: {
          metaQualityScore: 0,
          uncertaintyScore: 100,
          evaluatedModulesCount: 0,
          unavailableModulesCount: 8,
          previousBaselineAvgScore: 0,
          currentPipelineAvgScore: 0,
          benchmarkDeltaPct: 0,
          regressedOrInsufficientCount: 4,
          summary: "Meta-Learning AI temporarily isolated.",
        },
        integratedFeedback: {
          criticFeedback: "Isolated fallback.",
          simulationFeedback: "Isolated fallback.",
          learningFeedback: "Isolated fallback.",
          councilFeedback: "Isolated fallback.",
        },
        moduleEvaluations: [],
        reasoningErrorsAndBiases: [],
        benchmarkComparison: [],
        outdatedAndIneffectiveMethods: [],
        alternativeMethodologies: {
          seed: 10100,
          scorecards: [],
          unseenDatasetResults: [],
          bestMethodologyId: "EVIDENCE_WEIGHTED_BAYESIAN_AUDIT",
        },
        transparentImprovementReport: {
          reportId: "meta_isolated_fallback",
          title: "Meta-Learning AI (Isolated Fallback)",
          generatedAt: new Date().toISOString(),
          selfModificationBlocked: true,
          autoActivationBlocked: true,
          nonActionableGuardrailPassed: true,
          forbiddenTermsChecked: [],
          executiveSummary: "Meta-Learning AI temporarily isolated.",
          sections: [],
        },
        epistemicBreakdown: {
          verifiedFactsCount: 0,
          interpretationsCount: 0,
          uncertainHypothesesCount: 0,
          policyNote: "Isolated fallback.",
        },
      };

      const metaRes = await runIsolatedModule(
        "META_LEARNING_AI",
        8_000,
        () =>
          runMetaLearningAiAudit(
            { symbol: symbolFilter, limit: 200 },
            {
              health,
              rawMemory: allMemory,
              memoryAiReport: memRes.ok ? memoryAiReport : null,
              marketReport: mktRes.ok ? marketResearchReport : null,
              criticReport: criticRes.ok ? criticReport : null,
              strategyReport: stratRes.ok ? strategyResearchReport : null,
              simulationReport: simRes.ok ? simulationReport : null,
              learningReport: learnRes.ok ? learningReport : null,
              councilReport: councilRes.ok ? councilReport : null,
            }
          ),
        fallbackMetaReport
      );
      if (!metaRes.ok && metaRes.error) {
        degradedModules.push({ module: "META_LEARNING_AI", error: metaRes.error });
      }
      const metaLearningReport = metaRes.value;

      const fallbackValidationReport: IndependentValidationAiReport = {
        generatedAt: new Date().toISOString(),
        retrievalLatencyMs: 0,
        mode: "READ_ONLY_INDEPENDENT_VALIDATION",
        researchMode: "LIVE_AND_SYNTHETIC",
        demoModeLocked: true,
        databaseConnected: health.databaseConnected,
        autoActivationBlocked: true,
        selfModificationBlocked: true,
        independentFromCouncilConsensus: true,
        query: { symbol: symbolFilter, researchMode: "LIVE_AND_SYNTHETIC", syntheticSeed: 11100, limit: 200 },
        overallVerdict: {
          classification: "INSUFFICIENT_EVIDENCE",
          confidenceScore: 0,
          evidenceAccuracyAvg: 0,
          dataIntegrityAvg: 0,
          reasoningConsistencyAvg: 0,
          verifiedModulesCount: 0,
          rejectedModulesCount: 0,
          insufficientModulesCount: 9,
          councilConsensusIgnored: true,
          councilDivergenceNote: "Independent Validation AI temporarily isolated.",
          summary: "Independent Validation AI temporarily isolated.",
        },
        moduleValidations: [],
        anomaliesDetected: [],
        blindValidationTests: [],
        transparentValidationReport: {
          reportId: "val_isolated_fallback",
          title: "Independent Validation AI (Isolated Fallback)",
          generatedAt: new Date().toISOString(),
          autoActivationBlocked: true,
          selfModificationBlocked: true,
          nonActionableGuardrailPassed: true,
          forbiddenTermsChecked: [],
          executiveSummary: "Independent Validation AI temporarily isolated.",
          identifiedLimitations: ["Module temporarily isolated."],
          sections: [],
        },
        epistemicBreakdown: {
          verifiedFactsCount: 0,
          interpretationsCount: 0,
          uncertainHypothesesCount: 0,
          policyNote: "Isolated fallback.",
        },
      };

      const valRes = await runIsolatedModule(
        "INDEPENDENT_VALIDATION_AI",
        8_000,
        () =>
          runIndependentValidationAi(
            { symbol: symbolFilter, limit: 200 },
            {
              health,
              rawMemory: allMemory,
              memoryAiReport: memRes.ok ? memoryAiReport : null,
              marketReport: mktRes.ok ? marketResearchReport : null,
              criticReport: criticRes.ok ? criticReport : null,
              strategyReport: stratRes.ok ? strategyResearchReport : null,
              simulationReport: simRes.ok ? simulationReport : null,
              learningReport: learnRes.ok ? learningReport : null,
              councilReport: councilRes.ok ? councilReport : null,
              metaLearningReport: metaRes.ok ? metaLearningReport : null,
            }
          ),
        fallbackValidationReport
      );
      if (!valRes.ok && valRes.error) {
        degradedModules.push({
          module: "INDEPENDENT_VALIDATION_AI",
          error: valRes.error,
        });
      }
      const validationReport = valRes.value;

      const fallbackKnowledgeBankReport: PermanentKnowledgeBankReport = {
        generatedAt: new Date().toISOString(),
        retrievalLatencyMs: 0,
        mode: "READ_ONLY_EDUCATIONAL_KNOWLEDGE_BANK",
        persistenceBackend: "OFFLINE_MEMORY",
        supabaseWriteMode: "OFFLINE",
        databaseConnected: health.databaseConnected,
        demoModeLocked: true,
        autoActivationBlocked: true,
        selfModificationBlocked: true,
        nonActionableGuardrailPassed: true,
        query: { symbol: symbolFilter, limit: 80 },
        counts: {
          totalEntries: 0,
          verifiedKnowledge: 0,
          unverifiedHypotheses: 0,
          rejectedFindings: 0,
          outdatedInformation: 0,
          totalVersionRecords: 0,
          byCategory: {
            VERIFIED_LESSON: 0,
            DEMO_EXPERIENCE: 0,
            VALIDATED_RESEARCH: 0,
            UNVERIFIED_HYPOTHESIS: 0,
            REJECTED_FINDING: 0,
            OUTDATED_KNOWLEDGE: 0,
          },
        },
        integratedModules: [],
        syncGuardrails: {
          createdCount: 0,
          updatedCount: 0,
          unchangedDeduplicatedCount: 0,
          duplicatesBlockedCount: 0,
          fabricationsBlockedCount: 0,
          overwriteAttemptsBlockedCount: 0,
          corruptedRecordsQuarantinedCount: 0,
          blockedReasons: [],
        },
        integrityAudit: {
          allChecksumsVerified: true,
          verifiedCount: 0,
          corruptedCount: 0,
          antiDeleteTriggersProtected: true,
          backupCompatible: true,
          lastDiskCheckpointAt: null,
          notes: ["Permanent Knowledge Bank temporarily isolated."],
        },
        entries: [],
        recentVersionHistory: [],
      };

      const kbRes = await runIsolatedModule(
        "PERMANENT_KNOWLEDGE_BANK",
        12_000,
        () =>
          runPermanentKnowledgeBank(
            { symbol: symbolFilter, limit: 80 },
            {
              health,
              rawMemory: allMemory,
              memoryAiReport: memRes.ok ? memoryAiReport : null,
              learningReport: learnRes.ok ? learningReport : null,
              metaLearningReport: metaRes.ok ? metaLearningReport : null,
              councilReport: councilRes.ok ? councilReport : null,
              validationReport: valRes.ok ? validationReport : null,
            },
            forceRefresh
          ),
        fallbackKnowledgeBankReport
      );
      if (!kbRes.ok && kbRes.error) {
        degradedModules.push({
          module: "PERMANENT_KNOWLEDGE_BANK",
          error: kbRes.error,
        });
      }
      const knowledgeBankReport = kbRes.value;

      const fallbackTestingLabReport: AiTestingLabReport = {
        generatedAt: new Date().toISOString(),
        retrievalLatencyMs: 0,
        mode: "READ_ONLY_INTELLIGENCE_TESTING_LAB",
        executionMode: "LIVE_AND_OFFLINE",
        databaseConnected: health.databaseConnected,
        demoModeLocked: true,
        autoActivationBlocked: true,
        selfModificationBlocked: true,
        nonActionableGuardrailPassed: true,
        moduleTests: [],
        offlineTests: [],
        performanceMetrics: {
          memoryAccuracyPct: 0,
          reasoningAccuracyPct: 0,
          learningReliabilityPct: 0,
          evidenceVerificationPct: 0,
          knowledgeRetentionPct: 0,
          biasDetectionPct: 0,
          systemStabilityPct: 0,
          overallLabScorePct: 0,
          totalAssertionsPassed: 0,
          totalAssertionsEvaluated: 0,
          metricFormulas: {
            memoryAccuracyPct: { passed: 0, total: 0, formula: "Fallback" },
            reasoningAccuracyPct: { passed: 0, total: 0, formula: "Fallback" },
            learningReliabilityPct: { passed: 0, total: 0, formula: "Fallback" },
            evidenceVerificationPct: { passed: 0, total: 0, formula: "Fallback" },
            knowledgeRetentionPct: { passed: 0, total: 0, formula: "Fallback" },
            biasDetectionPct: { passed: 0, total: 0, formula: "Fallback" },
            systemStabilityPct: { passed: 0, total: 0, formula: "Fallback" },
          },
        },
        systemAudit: {
          auditedAt: new Date().toISOString(),
          overallVerdict: "DEGRADED",
          phasesVerifiedCount: 0,
          totalPhasesTarget: 13,
          databaseConnected: health.databaseConnected,
          protectedTablesCount: 11,
          protectedTablesVerified: true,
          backupsTotal: health.counts.backupsTotal,
          latestBackupVerified: Boolean(health.latestBackup?.verified),
          historicalTradesCount: health.counts.tradeHistoryTotal,
          historicalLessonsCount: health.counts.mkLessonsTotal,
          knowledgeBankEntriesCount: knowledgeBankReport.counts.totalEntries,
          knowledgeBankChecksumsOk: knowledgeBankReport.integrityAudit.allChecksumsVerified,
          deduplicationVerified: false,
          outageFallbackVerified: false,
          demoModeLocked: health.demoModeLocked,
          tradingWorkersUntouched: true,
          findings: [],
          documentedIssuesStatus: [],
          limitations: ["AI Intelligence Testing Lab temporarily isolated."],
        },
        recentManualResults: [],
        testHistory: [],
        honestLimitations: ["AI Intelligence Testing Lab temporarily isolated."],
      };

      const labRes = await runIsolatedModule(
        "AI_TESTING_LAB",
        12_000,
        () =>
          runAiIntelligenceTestingLab(
            { mode: "LIVE_AND_OFFLINE", recordHistory: false, forceRefresh },
            {
              health,
              rawMemory: allMemory,
              memoryAiReport: memRes.ok ? memoryAiReport : null,
              marketReport: mktRes.ok ? marketResearchReport : null,
              criticReport: criticRes.ok ? criticReport : null,
              strategyReport: stratRes.ok ? strategyResearchReport : null,
              simulationReport: simRes.ok ? simulationReport : null,
              learningReport: learnRes.ok ? learningReport : null,
              councilReport: councilRes.ok ? councilReport : null,
              metaLearningReport: metaRes.ok ? metaLearningReport : null,
              validationReport: valRes.ok ? validationReport : null,
              knowledgeBankReport: kbRes.ok ? knowledgeBankReport : null,
            }
          ),
        fallbackTestingLabReport
      );
      if (!labRes.ok && labRes.error) {
        degradedModules.push({
          module: "AI_TESTING_LAB",
          error: labRes.error,
        });
      }
      const testingLabReport = labRes.value;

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
    isStale: false,
    staleReason: null,
    lastSyncedAt: new Date().toISOString(),
    degradedModules,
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
    learningSummary: {
      status: "ACTIVE_READ_ONLY",
      recurringMistakesCount: learningReport.recurringMistakes.length,
      contradictionsCount: learningReport.contradictoryObservations.length,
      outdatedKnowledgeCount: learningReport.outdatedKnowledge.length,
      proposedLessonsCount: learningReport.proposedLessons.length,
      overallEvidenceScore: learningReport.overallAssessment.evidenceScore,
      overallUncertaintyScore: learningReport.overallAssessment.uncertaintyScore,
      unseenSyntheticTestsPassed: learningReport.unseenSyntheticTests.filter(
        (t) => t.passed
      ).length,
      unseenSyntheticTestsTotal: learningReport.unseenSyntheticTests.length,
      autoActivationBlocked: true,
      nonActionableGuardrailPassed:
        learningReport.readOnlyReport.nonActionableGuardrailPassed,
      retrievalLatencyMs: learningReport.retrievalLatencyMs,
    },
    learningReport,
    councilSummary: {
      status: "ACTIVE_READ_ONLY",
      verdict: councilReport.consensus.verdict,
      activeMembersCount: councilReport.consensus.activeModulesCount,
      totalMembersCount: 7,
      evidenceWeightedScore: councilReport.consensus.evidenceWeightedScore,
      consensusUncertaintyScore: councilReport.consensus.consensusUncertaintyScore,
      disagreementScorePct: councilReport.consensus.disagreementScorePct,
      challengesCount: councilReport.challenges.length,
      unseenTestsPassed: councilReport.unseenSyntheticTests.filter((t) => t.passed).length,
      unseenTestsTotal: councilReport.unseenSyntheticTests.length,
      nonActionableGuardrailPassed: councilReport.researchReport.nonActionableGuardrailPassed,
      retrievalLatencyMs: councilReport.retrievalLatencyMs,
    },
    councilReport,
    metaLearningSummary: {
      status: "ACTIVE_READ_ONLY",
      evaluatedModulesCount: metaLearningReport.overallMetaAssessment.evaluatedModulesCount,
      reasoningErrorsCount: metaLearningReport.reasoningErrorsAndBiases.length,
      outdatedOrIneffectiveCount: metaLearningReport.outdatedAndIneffectiveMethods.length,
      overallMetaQualityScore: metaLearningReport.overallMetaAssessment.metaQualityScore,
      overallUncertaintyScore: metaLearningReport.overallMetaAssessment.uncertaintyScore,
      benchmarkDeltaPct: metaLearningReport.overallMetaAssessment.benchmarkDeltaPct,
      unseenMethodologiesTested: metaLearningReport.alternativeMethodologies.scorecards.length,
      bestMethodologyId: metaLearningReport.alternativeMethodologies.bestMethodologyId,
      selfModificationBlocked: true,
      autoActivationBlocked: true,
      nonActionableGuardrailPassed:
        metaLearningReport.transparentImprovementReport.nonActionableGuardrailPassed,
      retrievalLatencyMs: metaLearningReport.retrievalLatencyMs,
    },
    metaLearningReport,
    validationSummary: {
      status: "ACTIVE_READ_ONLY",
      overallClassification: validationReport.overallVerdict.classification,
      overallConfidenceScore: validationReport.overallVerdict.confidenceScore,
      verifiedModulesCount: validationReport.overallVerdict.verifiedModulesCount,
      rejectedModulesCount: validationReport.overallVerdict.rejectedModulesCount,
      insufficientModulesCount: validationReport.overallVerdict.insufficientModulesCount,
      anomaliesCount: validationReport.anomaliesDetected.length,
      blindTestsPassed: validationReport.blindValidationTests.filter((t) => t.passed).length,
      blindTestsTotal: validationReport.blindValidationTests.length,
      independentFromCouncilConsensus: true,
      nonActionableGuardrailPassed:
        validationReport.transparentValidationReport.nonActionableGuardrailPassed,
      retrievalLatencyMs: validationReport.retrievalLatencyMs,
    },
    validationReport,
    knowledgeBankSummary: {
      status: "ACTIVE_READ_ONLY",
      persistenceBackend: knowledgeBankReport.persistenceBackend,
      totalEntries: knowledgeBankReport.counts.totalEntries,
      verifiedCount: knowledgeBankReport.counts.verifiedKnowledge,
      unverifiedHypothesesCount: knowledgeBankReport.counts.unverifiedHypotheses,
      rejectedFindingsCount: knowledgeBankReport.counts.rejectedFindings,
      outdatedInfoCount: knowledgeBankReport.counts.outdatedInformation,
      totalVersionsCount: knowledgeBankReport.counts.totalVersionRecords,
      integrityPassed: knowledgeBankReport.integrityAudit.allChecksumsVerified,
      duplicatesBlocked: knowledgeBankReport.syncGuardrails.duplicatesBlockedCount,
      fabricationsBlocked: knowledgeBankReport.syncGuardrails.fabricationsBlockedCount,
      overwriteAttemptsBlocked:
        knowledgeBankReport.syncGuardrails.overwriteAttemptsBlockedCount,
      demoModeLocked: true,
      autoActivationBlocked: true,
      retrievalLatencyMs: knowledgeBankReport.retrievalLatencyMs,
    },
    knowledgeBankReport,
    testingLabSummary: {
      status: "ACTIVE_READ_ONLY",
      modulesTestedCount: testingLabReport.moduleTests.length,
      modulesPassedCount: testingLabReport.moduleTests.filter(
        (m) => m.verdict === "PASS"
      ).length,
      modulesFailedCount: testingLabReport.moduleTests.filter(
        (m) => m.verdict === "FAIL"
      ).length,
      modulesDegradedCount: testingLabReport.moduleTests.filter(
        (m) => m.verdict === "DEGRADED"
      ).length,
      modulesInsufficientCount: testingLabReport.moduleTests.filter(
        (m) => m.verdict === "INSUFFICIENT_EVIDENCE"
      ).length,
      offlineSuitesPassedCount: testingLabReport.offlineTests.filter(
        (o) => o.verdict === "PASS"
      ).length,
      offlineSuitesTotalCount: testingLabReport.offlineTests.length,
      overallLabScorePct: testingLabReport.performanceMetrics.overallLabScorePct,
      systemAuditStatus: testingLabReport.systemAudit.overallVerdict,
      demoModeLocked: true,
      autoActivationBlocked: true,
      retrievalLatencyMs: testingLabReport.retrievalLatencyMs,
    },
    testingLabReport,
  };
    }
  );
}
