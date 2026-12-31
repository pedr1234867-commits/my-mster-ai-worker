import fs from "fs";
import path from "path";
import assert from "assert";
import ts from "typescript";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const rootDir = process.cwd();

function loadTsModule(relPath, extraStubs = {}) {
  const fullPath = path.join(rootDir, relPath);
  const src = fs.readFileSync(fullPath, "utf8");
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: fullPath,
  });

  const mod = { exports: {} };
  const customRequire = (spec) => {
    if (spec in extraStubs) return extraStubs[spec];
    if (spec === "server-only") return {};
    if (spec.startsWith("@/")) {
      const target = path.join(rootDir, "src", `${spec.slice(2)}.ts`);
      if (fs.existsSync(target)) {
        return loadTsModule(path.relative(rootDir, target), extraStubs);
      }
    }
    return require(spec);
  };

  const fn = new Function("exports", "require", "module", "__filename", "__dirname", outputText);
  fn(mod.exports, customRequire, mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

async function main() {
  let supabaseCallsCount = 0;
  const supabaseFailStub = {
    getMemoryHealthReport: async () => {
      supabaseCallsCount += 1;
      throw new Error("UNEXPECTED_SUPABASE_CALL_IN_OFFLINE_TEST");
    },
    retrieveRelevantMemories: async () => {
      supabaseCallsCount += 1;
      throw new Error("UNEXPECTED_SUPABASE_CALL_IN_OFFLINE_TEST");
    },
  };

  const learningMod = loadTsModule("src/lib/learningAi.ts", {
    "@/lib/cognitiveMemory": supabaseFailStub,
    "@/lib/memoryAi": { runMemoryAiResearch: async () => { throw new Error("UNEXPECTED_CALL"); } },
    "@/lib/marketResearchAi": { runMarketResearchAi: async () => { throw new Error("UNEXPECTED_CALL"); } },
    "@/lib/criticAi": { runCriticAiAudit: async () => { throw new Error("UNEXPECTED_CALL"); } },
  });
  const modulesMod = loadTsModule("src/lib/masterBrainModules.ts");

  // 1. Verify Phase 8 active & Phase 9 AI Council strictly UPCOMING_MODULE
  const learningSlot = modulesMod.MASTER_BRAIN_MODULE_SLOTS.find((s) => s.id === "LEARNING_AI");
  const councilSlot = modulesMod.MASTER_BRAIN_MODULE_SLOTS.find((s) => s.id === "AI_COUNCIL");
  assert.strictEqual(learningSlot.status, "ACTIVE_READ_ONLY");
  assert.strictEqual(councilSlot.status, "UPCOMING_MODULE", "Phase 9 AI Council must NOT be started");

  // 2. Offline Synthetic Only test (zero Supabase calls)
  const offlineReport = await learningMod.runLearningAiResearch({
    researchMode: "OFFLINE_SYNTHETIC_ONLY",
    syntheticSeed: 8080,
  });
  assert.strictEqual(supabaseCallsCount, 0);
  assert.strictEqual(offlineReport.mode, "READ_ONLY_LEARNING_RESEARCH");
  assert.strictEqual(offlineReport.demoModeLocked, true);
  assert.strictEqual(offlineReport.autoActivationBlocked, true);
  assert.strictEqual(offlineReport.readOnlyReport.nonActionableGuardrailPassed, true);
  assert.strictEqual(offlineReport.unseenSyntheticTests.length, 3);
  assert.ok(offlineReport.unseenSyntheticTests.every((t) => t.passed), "All 3 unseen synthetic checks must pass");

  // 3. Injected Full Multi-Module Integration Test (0 extra DB queries)
  const nowMs = Date.now();
  const isoAgo = (days) => new Date(nowMs - days * 86_400_000).toISOString();

  const syntheticExps = [
    ...Array.from({ length: 4 }, (_, i) => ({
      id: `exp-loss-${i}`,
      trade_ticket: 5001 + i,
      symbol: "XAUUSD",
      side: "SELL",
      timeframe: "15m",
      session_tag: "LONDON",
      strategy_name: "EMA_Confluence",
      strategy_version: "v1",
      entry_price: 2650,
      close_price: 2642,
      stop_loss: 2642,
      take_profit: 2666,
      volume: 0.01,
      pnl_usd: -8.0,
      pnl_pct: -0.8,
      outcome: "LOSS",
      original_reasoning: null,
      market_conditions: { observation_status: i === 0 ? "SIGNAL_MATCHED" : "TRADE_AND_LESSON_ONLY" },
      observations: {},
      recorded_by: "MEMORY_AI",
      content_sha256: "a".repeat(64),
      opened_at: isoAgo(5 + i),
      closed_at: isoAgo(5 + i),
      created_at: isoAgo(5 + i),
    })),
    {
      id: "exp-win-1",
      trade_ticket: 5099,
      symbol: "XAUUSD",
      side: "SELL",
      timeframe: "15m",
      session_tag: "LONDON",
      strategy_name: "EMA_Confluence",
      strategy_version: "v1",
      entry_price: 2650,
      close_price: 2665,
      stop_loss: 2642,
      take_profit: 2666,
      volume: 0.01,
      pnl_usd: 15.0,
      pnl_pct: 1.5,
      outcome: "WIN",
      original_reasoning: "Aligned H1/M15 breakdown",
      market_conditions: { observation_status: "SIGNAL_MATCHED" },
      observations: {},
      recorded_by: "MEMORY_AI",
      content_sha256: "b".repeat(64),
      opened_at: isoAgo(0.5),
      closed_at: isoAgo(0.5),
      created_at: isoAgo(0.5),
    },
  ];

  const longTermRules = [
    {
      id: "lt-1",
      memory_key: "rule_xau_win",
      agent_module: "MEMORY_AI",
      category: "WIN_PLAYBOOK",
      symbol: "XAUUSD",
      timeframe: "15m",
      session_tag: "UNSPECIFIED_SESSION",
      strategy_name: "EMA_Confluence",
      title: "XAUUSD Win Playbook",
      rule_or_insight: "Avoid counter-trend fades during NY open",
      evidence: {},
      confidence_score: 78,
      times_observed: 5,
      is_active: true,
      checksum_sha256: "c".repeat(64),
      created_at: isoAgo(10),
      updated_at: isoAgo(10),
    },
  ];

  const bundle = {
    health: {
      checkedAt: new Date().toISOString(),
      databaseConnected: true,
      storageMode: "SUPABASE_CONNECTED",
      writeAccessMode: "SERVICE_ROLE_FULL",
      demoModeLocked: true,
      accountLogin: "Exness Demo #475060612",
      counts: {
        tradeHistoryTotal: 5,
        tradeWins: 1,
        tradeLosses: 4,
        tradeBreakevens: 0,
        mkLessonsTotal: 5,
        mkActiveRules: 1,
        mkJournalTotal: 5,
        openPositionsTotal: 0,
        experiencesTotal: 5,
        signalMatchedExperiences: 2,
        shortTermMemoriesTotal: 1,
        longTermMemoriesTotal: 1,
        backupsTotal: 1,
      },
      integrityChecks: [{ name: "Live DB", passed: true, detail: "OK" }],
      missingDataDiagnostics: [],
      latestBackup: null,
      recentBackups: [],
      recentExperiences: syntheticExps,
      activeAgentModules: [],
    },
    rawMemory: {
      queriedAt: new Date().toISOString(),
      query: {},
      experiences: syntheticExps,
      longTermRules,
      shortTermContext: [
        {
          id: "st-1",
          memory_key: "st_stale_ctx",
          agent_module: "MEMORY_AI",
          symbol: "XAUUSD",
          session_tag: "LONDON",
          summary: "Old context checkpoint",
          content: {},
          importance: 5,
          expires_at: null,
          created_at: isoAgo(6),
          updated_at: isoAgo(6),
        },
      ],
      stats: {
        matchedExperiences: 5,
        wins: 1,
        losses: 4,
        winRatePct: 20,
        netPnlUsd: -17,
        signalMatchedCount: 2,
      },
    },
    memoryAiReport: {
      generatedAt: new Date().toISOString(),
      retrievalLatencyMs: 5,
      mode: "READ_ONLY_RESEARCH",
      demoModeLocked: true,
      databaseConnected: true,
      query: {},
      episodicMemories: [],
      semanticClusters: [],
      workingMemory: { shortTermCheckpoints: [], activeContextSummary: "", focusTicket: null, appliedFilters: [] },
      associativeMatches: { anchorTicket: null, anchorSummary: "", matches: [] },
      qualityAudit: {
        totalCheckedExperiences: 5,
        totalCheckedLongTermRules: 1,
        incompleteCount: 3,
        contradictoryCount: 1,
        outdatedCount: 2,
        unsupportedCount: 0,
        traceabilityCoveragePct: 40,
        issues: [],
      },
      reliabilitySummary: { verifiedFactsCount: 5, aiInterpretationsCount: 1, uncertainHypothesesCount: 1, policyNote: "" },
    },
    marketReport: {
      generatedAt: new Date().toISOString(),
      retrievalLatencyMs: 5,
      mode: "READ_ONLY_RESEARCH",
      demoModeLocked: true,
      databaseConnected: true,
      researchDisclaimer: "",
      query: {},
      totalAnalyzedExperiences: 5,
      evidenceCoveragePct: 40,
      regimeSummaries: [{ regime: "VOLATILE", count: 5, wins: 1, losses: 4, winRatePct: 20, netPnlUsd: -17, avgRMultiple: -0.5, epistemicTag: "INTERPRETATION" }],
      sessionVolatility: [],
      conditionComparisons: [],
      pullbackReversal: { tpHitCount: 1, tpHitNetPnlUsd: 15, trailedSlWinCount: 0, trailedSlWinNetPnlUsd: 0, slHitLossCount: 4, slHitLossNetPnlUsd: -32, circuitBreakerCount: 0, circuitBreakerNetPnlUsd: 0, observedSlSlippageEvents: [], avgWinDurationMin: 30, avgLossDurationMin: 20, intraTradeMfeAvailable: false, uncertaintyNote: "" },
      profitProtectionResearch: {
        descriptiveDisclaimer: "",
        currentPolicyObserved: { activationThresholdUsd: 10, lockRatio: 0.5, totalTrades: 5, reachableTpAtOrAbove10Count: 1, unreachableTpBelow10Count: 4, unreachablePct: 80, bySymbol: [] },
        offlineScenarios: [],
      },
      dataQuality: { incompleteCount: 3, conflictingCount: 1, unreliableCount: 1, issues: [] },
      reliabilitySummary: { verifiedFactsCount: 5, aiInterpretationsCount: 1, uncertainHypothesesCount: 1, policyNote: "" },
      samples: [],
    },
    criticReport: {
      generatedAt: new Date().toISOString(),
      retrievalLatencyMs: 5,
      mode: "READ_ONLY_CRITIC",
      demoModeLocked: true,
      databaseConnected: true,
      criticDisclaimer: "",
      query: {},
      overallResearchConfidence: { score: 56, band: "MODERATE", explanation: "" },
      arithmeticConsistencyPassed: true,
      coverageDistinction: { totalExperiences: 5, baseTradeAndHashCount: 5, baseTradeAndHashPct: 100, fullSignalLinkageCount: 2, fullSignalLinkagePct: 40, fullLessonLinkageCount: 5, fullLessonLinkagePct: 100, fullEndToEndProvenanceCount: 2, fullEndToEndProvenancePct: 40, missingSignalIdTickets: [5002, 5003, 5004], reconciliationNote: "", epistemicTag: "VERIFIED_FACT" },
      statisticalIntervals: [],
      moduleReviews: [],
      findings: [],
      counterevidenceChallenges: [
        {
          challengeId: "ch_1",
          claimSource: "MARKET_RESEARCH_AI",
          claimStatement: "EMA_Confluence underperforms in London session",
          supportingTickets: [5001, 5002],
          counterevidenceTickets: [5099],
          alternativeHypothesis: "Small-N sample reflects volatility spike rather than strategy failure.",
          verdict: "Insufficient sample for permanent conclusion.",
          epistemicTag: "UNCERTAIN_HYPOTHESIS",
        },
      ],
      simulationWeaknesses: [],
      reasoningArchitecture: { ruleBasedChecks: [], statisticalAndReasoningAudits: [], distinctionNote: "" },
      infrastructureSafetyAdvisories: [],
      epistemicBreakdown: { verifiedFactsCount: 5, aiInterpretationsCount: 1, uncertainHypothesesCount: 1, policyNote: "" },
    },
    strategyReport: {
      generatedAt: new Date().toISOString(),
      retrievalLatencyMs: 5,
      mode: "READ_ONLY_EDUCATIONAL_RESEARCH",
      researchMode: "LIVE_AND_SYNTHETIC",
      demoModeLocked: true,
      databaseConnected: true,
      query: {},
      hypotheses: [],
      contradictions: [
        {
          contradictionId: "is_oos_drift",
          hypothesisId: "hyp_1",
          strategyName: "EMA_Confluence",
          contradictionType: "TEMPORAL_DRIFT",
          observationSummary: "Early sample positive; recent 4 trades negative.",
          supportingTickets: [5099],
          contradictingTickets: [5001, 5002],
          alternativeExplanations: ["Temporal drift flagged."],
          evidenceRefs: ["exp-5001"],
          uncertaintyLabel: "HIGH_UNCERTAINTY",
          epistemicTag: "INTERPRETATION",
        },
      ],
      biasAndOverfitFindings: [],
      syntheticMethodologyComparison: { seed: 2026, datasetsTested: 3, evaluations: [], scorecards: [] },
      integratedReviews: {
        memoryAiReview: { available: true, traceabilityCoveragePct: 40, episodicCount: 5, semanticClustersCount: 0, activeLossRulesCount: 1, contradictionsCount: 1, keyNote: "" },
        marketResearchReview: { available: true, analyzedCount: 5, dominantRegime: "VOLATILE", profitLockUnreachablePct: 80, intraTradeMfeAvailable: false, dataQualityIssuesCount: 0, keyNote: "" },
        criticAiReview: { available: true, overallConfidenceScore: 56, confidenceBand: "MODERATE", arithmeticConsistencyPassed: true, uncertainIntervalsCount: 1, criticalFindingsCount: 0, warnFindingsCount: 1, keyNote: "" },
        crossModuleConsensusNote: "",
      },
      researchLimitations: [],
      descriptiveReport: { reportId: "sr", title: "sr", generatedAt: new Date().toISOString(), educationalDisclaimer: "", executiveSummary: "", methodologyNote: "", sections: [], nonActionableGuardrailPassed: true, forbiddenTermsChecked: [] },
      epistemicBreakdown: { verifiedFactsCount: 5, aiInterpretationsCount: 1, uncertainHypothesesCount: 1, policyNote: "" },
    },
    simulationReport: {
      generatedAt: new Date().toISOString(),
      retrievalLatencyMs: 5,
      mode: "OFFLINE_SYNTHETIC_SIMULATION",
      dataOrigin: "SYNTHETIC_SIMULATION",
      databaseContacted: false,
      demoModeLocked: true,
      query: { seed: 2026, tradesPerRegime: 60, monteCarloRuns: 300, focusRegime: "ALL" },
      activityMetrics: { completedSimulationsCount: 4, totalSyntheticTradesSimulated: 240, totalMonteCarloRuns: 1200, stressTestsExecuted: 4, stressTestsSurvived: 3, detectedWeaknessesCount: 1 },
      regimeScenarios: [],
      stressTests: [],
      weaknesses: [
        {
          weaknessId: "tail_dd",
          category: "MONTE_CARLO_TAIL_FRAGILITY",
          severity: "WARN",
          targetScenario: "VOLATILE",
          metricSummary: "2x volatility tail DD",
          detail: "2x volatility increases tail drawdown beyond baseline.",
          dataOrigin: "SYNTHETIC_SIMULATION",
          uncertaintyLevel: "HIGH",
        },
      ],
      integratedModules: {
        memoryAi: { available: true, episodicCount: 5, traceabilityCoveragePct: 40, note: "" },
        marketResearchAi: { available: true, dominantRegime: "VOLATILE", intraTradeMfeAvailable: false, note: "" },
        criticAi: { available: true, confidenceScore: 56, confidenceBand: "MODERATE", findingsCount: 0, note: "" },
        strategyResearchAi: { available: true, hypothesesCount: 0, rigorousMethodologyAccuracyPct: 88, biasFindingsCount: 0, note: "" },
        crossModuleSimulationSynthesis: "",
      },
      reliabilityReport: { reportId: "sim", title: "sim", generatedAt: new Date().toISOString(), overallReliabilityScore: 76, reliabilityBand: "HIGH", historicalFactDistinctionNotice: "", executiveSummary: "", sections: [], nonActionableGuardrailPassed: true, forbiddenTermsChecked: [] },
      epistemicBoundary: { simulatedOutputsCount: 240, verifiedHistoricalFactsUsedCount: 5, distinctionStatement: "" },
    },
  };

  const integrated = await learningMod.runLearningAiResearch({}, bundle);
  assert.strictEqual(supabaseCallsCount, 0, "Injected bundle must make 0 Supabase calls");
  assert.ok(integrated.recurringMistakes.length >= 1);
  assert.ok(integrated.contradictoryObservations.length >= 3);
  assert.ok(integrated.outdatedKnowledge.length >= 4);
  assert.ok(integrated.proposedLessons.length >= 3);
  assert.ok(
    integrated.proposedLessons.every(
      (l) => l.status === "PROPOSED_READ_ONLY_NEVER_ACTIVATED" && l.autoActivationBlocked === true
    )
  );
  assert.strictEqual(integrated.readOnlyReport.nonActionableGuardrailPassed, true);
  assert.ok(integrated.epistemicBreakdown.verifiedFactsCount > 0);
  assert.ok(integrated.epistemicBreakdown.interpretationsCount > 0);
  assert.ok(integrated.epistemicBreakdown.uncertainHypothesesCount > 0);
  assert.ok(integrated.integratedModules.masterBrain.available);
  assert.ok(integrated.integratedModules.memoryAi.available);
  assert.ok(integrated.integratedModules.marketResearchAi.available);
  assert.ok(integrated.integratedModules.criticAi.available);
  assert.ok(integrated.integratedModules.strategyResearchAi.available);
  assert.ok(integrated.integratedModules.simulationAi.available);

  console.log(
    JSON.stringify(
      {
        ok: true,
        phase8Status: learningSlot.status,
        phase9AiCouncilStatus: councilSlot.status,
        supabaseCallsInOfflineTests: supabaseCallsCount,
        offlineUnseenSyntheticPassed: `${offlineReport.unseenSyntheticTests.filter((t) => t.passed).length}/${offlineReport.unseenSyntheticTests.length}`,
        integratedFindings: {
          recurringMistakes: integrated.recurringMistakes.length,
          contradictions: integrated.contradictoryObservations.length,
          outdatedItems: integrated.outdatedKnowledge.length,
          proposedReadOnlyLessons: integrated.proposedLessons.length,
          evidenceScore: integrated.overallAssessment.evidenceScore,
          uncertaintyScore: integrated.overallAssessment.uncertaintyScore,
          autoActivationBlocked: integrated.autoActivationBlocked,
          nonActionableGuardrailPassed: integrated.readOnlyReport.nonActionableGuardrailPassed,
          epistemicBreakdown: integrated.epistemicBreakdown,
        },
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error("PHASE 8 LEARNING AI OFFLINE TEST FAILED:", err);
  process.exit(1);
});
