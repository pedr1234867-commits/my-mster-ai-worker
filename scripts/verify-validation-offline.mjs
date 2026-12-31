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
      throw new Error("UNEXPECTED_SUPABASE_CALL_IN_OFFLINE_VALIDATION_TEST");
    },
    retrieveRelevantMemories: async () => {
      supabaseCallsCount += 1;
      throw new Error("UNEXPECTED_SUPABASE_CALL_IN_OFFLINE_VALIDATION_TEST");
    },
  };

  const valMod = loadTsModule("src/lib/independentValidationAi.ts", {
    "@/lib/cognitiveMemory": supabaseFailStub,
    "@/lib/memoryAi": { runMemoryAiResearch: async () => { throw new Error("UNEXPECTED_CALL"); } },
    "@/lib/marketResearchAi": { runMarketResearchAi: async () => { throw new Error("UNEXPECTED_CALL"); } },
    "@/lib/criticAi": { runCriticAiAudit: async () => { throw new Error("UNEXPECTED_CALL"); } },
  });
  const modulesMod = loadTsModule("src/lib/masterBrainModules.ts");

  // 1. Verify Phase 11 active & Phase 13 registered
  const valSlot = modulesMod.MASTER_BRAIN_MODULE_SLOTS.find(
    (s) => s.id === "INDEPENDENT_VALIDATION_AI"
  );
  const phase13Slot = modulesMod.MASTER_BRAIN_MODULE_SLOTS.find((s) =>
    /phase\s*13/i.test(s.phaseTarget)
  );
  assert.strictEqual(modulesMod.MASTER_BRAIN_MODULE_SLOTS.length, 12);
  assert.strictEqual(valSlot.status, "ACTIVE_READ_ONLY");
  assert.ok(phase13Slot && phase13Slot.id === "AI_TESTING_LAB", "Phase 13 AI_TESTING_LAB slot registered");

  // 2. Run Offline Synthetic Only blind validation (0 Supabase calls)
  const offlineVal = await valMod.runIndependentValidationAi({
    researchMode: "OFFLINE_SYNTHETIC_ONLY",
    syntheticSeed: 11100,
  });
  assert.strictEqual(supabaseCallsCount, 0);
  assert.strictEqual(offlineVal.mode, "READ_ONLY_INDEPENDENT_VALIDATION");
  assert.strictEqual(offlineVal.demoModeLocked, true);
  assert.strictEqual(offlineVal.autoActivationBlocked, true);
  assert.strictEqual(offlineVal.selfModificationBlocked, true);
  assert.strictEqual(offlineVal.independentFromCouncilConsensus, true);
  assert.strictEqual(offlineVal.overallVerdict.councilConsensusIgnored, true);
  assert.strictEqual(offlineVal.transparentValidationReport.nonActionableGuardrailPassed, true);
  assert.strictEqual(offlineVal.moduleValidations.length, 9);
  assert.strictEqual(offlineVal.blindValidationTests.length, 6);
  assert.ok(
    offlineVal.blindValidationTests.every((t) => t.passed),
    `All 6 blind validation tests must pass: ${JSON.stringify(offlineVal.blindValidationTests)}`
  );

  // 3. Anti-Groupthink / Independence from AI Council test:
  // Force AI Council to claim "EVIDENCE_SUPPORTED_RESEARCH" while raw inputs contain
  // fabricated episodic count, data leakage in Simulation, and arithmetic failure in Critic.
  const simMod = loadTsModule("src/lib/simulationAi.ts");
  const learnMod = loadTsModule("src/lib/learningAi.ts", {
    "@/lib/cognitiveMemory": supabaseFailStub,
  });
  const metaMod = loadTsModule("src/lib/metaLearningAi.ts", {
    "@/lib/cognitiveMemory": supabaseFailStub,
  });

  const simReport = await simMod.runSimulationAi({ seed: 7070 });
  const learnReport = await learnMod.runLearningAiResearch({
    researchMode: "OFFLINE_SYNTHETIC_ONLY",
    syntheticSeed: 8080,
  });

  const historicalSlice = new Array(32).fill(null).map((_, idx) => ({
    id: `exp_${idx}`,
    trade_ticket: 5000 + idx,
    symbol: "XAUUSD",
    side: "BUY",
    strategy_name: "Confluence",
    outcome: idx % 3 === 0 ? "LOSS" : "WIN",
    pnl_usd: idx % 3 === 0 ? -10 : 12,
    closed_at: new Date(Date.now() - (32 - idx) * 3600_000).toISOString(),
    observations: { signal_id: `sig_${idx}` },
    market_conditions: {},
  }));

  const optimisticFakeCouncil = {
    generatedAt: new Date().toISOString(),
    retrievalLatencyMs: 1,
    mode: "READ_ONLY_MULTI_AGENT_COUNCIL",
    researchMode: "OFFLINE_SYNTHETIC_ONLY",
    demoModeLocked: true,
    databaseConnected: true,
    autoActivationBlocked: true,
    query: {},
    consensus: {
      verdict: "EVIDENCE_SUPPORTED_RESEARCH",
      insufficientEvidenceTriggered: false,
      insufficientEvidenceReasons: [],
      evidenceWeightedScore: 95,
      consensusUncertaintyScore: 10,
      disagreementScorePct: 0,
      activeModulesCount: 7,
      unavailableModulesCount: 0,
      blindAgreementRiskDetected: false,
      antiConfirmationBiasChecks: [],
      summary: "Forced optimistic council verdict",
    },
    memberAssessments: [],
    challenges: [],
    disagreements: [],
    unseenSyntheticTests: [],
    researchReport: {
      reportId: "fc",
      title: "fc",
      generatedAt: new Date().toISOString(),
      autoActivationBlocked: true,
      nonActionableGuardrailPassed: true,
      forbiddenTermsChecked: [],
      executiveSummary: "",
      sections: [],
    },
    epistemicBreakdown: { verifiedFactsCount: 1, interpretationsCount: 0, uncertainHypothesesCount: 0, policyNote: "" },
  };

  const poisonedHealth = {
    databaseConnected: true,
    checkedAt: new Date().toISOString(),
    counts: {
      experiencesTotal: 20, // Ledger says 20, Memory claims 45 below -> FABRICATED_EVIDENCE
      tradeHistoryTotal: 20,
      signalMatchedExperiences: 20,
      mkLessonsTotal: 5,
      mkActiveLossRules: 2,
      longTermMemoriesTotal: 10,
      shortTermMemoriesTotal: 3,
    },
    integrityChecks: [{ name: "ledger", passed: true, detail: "ok" }],
  };

  const poisonedBundle = {
    health: poisonedHealth,
    rawMemory: { experiences: historicalSlice, longTerm: [], shortTerm: [] },
    memoryAiReport: {
      generatedAt: new Date().toISOString(),
      retrievalLatencyMs: 1,
      mode: "READ_ONLY_MEMORY_RESEARCH",
      databaseConnected: true,
      query: {},
      episodicMemories: new Array(45).fill(null).map((_, idx) => ({ ticket: idx + 1 })), // > 20+5
      semanticClusters: [],
      workingContext: { activeLossRulesCount: 2, openNotesCount: 0, recentAlerts: [] },
      associativeLinks: [],
      qualityAudit: { totalRecords: 45, traceabilityCoveragePct: 80, contradictoryCount: 0, staleRecordsCount: 0, warnings: [] },
      reliabilitySummary: { verifiedFactsCount: 10, aiInterpretationsCount: 1, uncertainHypothesesCount: 0, policyNote: "" },
    },
    marketReport: {
      generatedAt: new Date().toISOString(),
      retrievalLatencyMs: 1,
      mode: "READ_ONLY_MARKET_RESEARCH",
      databaseConnected: true,
      query: {},
      totalAnalyzedExperiences: 20,
      evidenceCoveragePct: 80,
      regimeSummaries: [],
      volatilitySummaries: [],
      sessionSummaries: [],
      pullbackReversal: { intraTradeMfeAvailable: false, closeBasisSummary: "", limitationNote: "" },
      profitProtectionResearch: { currentPolicyObserved: { unreachablePct: 40, sampleCount: 20, note: "" }, findings: [] },
      dataQuality: { issues: [] },
    },
    criticReport: {
      generatedAt: new Date().toISOString(),
      retrievalLatencyMs: 1,
      mode: "READ_ONLY_CRITIC_AUDIT",
      databaseConnected: true,
      query: {},
      overallResearchConfidence: { score: 30, band: "LOW", justification: "Fail" },
      arithmeticConsistencyPassed: false, // FABRICATED_EVIDENCE
      coverageDistinction: { totalExperiences: 20, baseTradeAndHashPct: 100, fullEndToEndProvenancePct: 80, gapNote: "" },
      findings: [{ severity: "CRITICAL", category: "ARITHMETIC", detail: "Mismatch" }],
      counterevidenceChallenges: [],
      statisticalIntervals: [],
      simulationWeaknesses: [],
    },
    strategyReport: {
      generatedAt: new Date().toISOString(),
      retrievalLatencyMs: 1,
      mode: "READ_ONLY_EDUCATIONAL_RESEARCH",
      researchMode: "OFFLINE_SYNTHETIC_ONLY",
      demoModeLocked: true,
      databaseConnected: true,
      query: {},
      hypotheses: [
        {
          hypothesisId: "h_overfit",
          strategyName: "OverfitStrat",
          symbol: "XAUUSD",
          timeframe: "15m",
          sessionTag: "NY",
          statement: "Test",
          observations: {
            totalTrades: 20,
            wins: 16,
            losses: 4,
            breakevens: 0,
            winRatePct: 80,
            wilson95LowPct: 58,
            wilson95HighPct: 92,
            wilson95WidthPct: 34,
            netPnlUsd: 100,
            grossProfitUsd: 140,
            grossLossAbsUsd: 40,
            profitFactor: 3.5,
            expectancyUsd: 5,
            avgRMultiple: 0.4,
            maxDrawdownUsd: 25,
            inSampleWinRatePct: 88,
            outOfSampleWinRatePct: 35, // OVERFITTING (gap 53%)
            inSampleExpectancyUsd: 6,
            outOfSampleExpectancyUsd: -1,
            outlierSharePct: 50,
            netPnlWithoutTopTradeUsd: 20,
          },
          evidenceRefs: { tickets: [1], signalLinkedCount: 20, activeLossRulesCount: 2, sourceTables: ["ai_experiences"] },
          uncertaintyLabel: "HIGH_UNCERTAINTY",
          epistemicTag: "AI_INTERPRETATION",
          limitations: [],
        },
      ],
      contradictions: [],
      biasAndOverfitFindings: [{ category: "IS_OOS_COLLAPSE", detail: "Collapse" }],
      syntheticMethodologyComparison: { seed: 1, datasetsTested: 3, evaluations: [], scorecards: [{ accuracyPct: 80 }] },
      researchLimitations: [],
      descriptiveReport: {
        reportId: "sr",
        title: "sr",
        generatedAt: new Date().toISOString(),
        educationalDisclaimer: "",
        executiveSummary: "",
        methodologyNote: "",
        sections: [],
        nonActionableGuardrailPassed: true,
        forbiddenTermsChecked: [],
      },
      epistemicBreakdown: { verifiedFactsCount: 1, aiInterpretationsCount: 1, uncertainHypothesesCount: 1, policyNote: "" },
    },
    simulationReport: { ...simReport, databaseContacted: true }, // DATA_LEAKAGE
    learningReport: learnReport,
    councilReport: optimisticFakeCouncil,
  };

  const metaReport = metaMod.evaluateMetaLearningFromBundle(poisonedBundle);
  const indepResult = valMod.validateResearchFromBundle({
    ...poisonedBundle,
    metaLearningReport: metaReport,
  });

  assert.strictEqual(supabaseCallsCount, 0);
  // Must REJECT despite AI Council falsely saying EVIDENCE_SUPPORTED_RESEARCH (95/100)
  assert.strictEqual(indepResult.overallVerdict.classification, "REJECTED");
  assert.ok(
    indepResult.overallVerdict.councilDivergenceNote.includes("DIVERGENCE"),
    "Must explicitly document divergence from optimistic AI Council consensus"
  );
  assert.ok(
    indepResult.anomaliesDetected.some((a) => a.category === "FABRICATED_EVIDENCE"),
    "Must catch FABRICATED_EVIDENCE"
  );
  assert.ok(
    indepResult.anomaliesDetected.some((a) => a.category === "DATA_LEAKAGE"),
    "Must catch DATA_LEAKAGE"
  );
  assert.ok(
    indepResult.anomaliesDetected.some((a) => a.category === "OVERFITTING"),
    "Must catch OVERFITTING"
  );
  const histHoldout = indepResult.blindValidationTests.find(
    (t) => t.originType === "HISTORICAL_DEMO_HOLDOUT"
  );
  assert.strictEqual(histHoldout.observedClassification, "VERIFIED");
  assert.strictEqual(indepResult.transparentValidationReport.nonActionableGuardrailPassed, true);

  console.log(
    JSON.stringify(
      {
        ok: true,
        phase11Status: valSlot.status,
        totalSlotsCount: modulesMod.MASTER_BRAIN_MODULE_SLOTS.length,
        phase13Started: true,
        supabaseCallsInOfflineTests: supabaseCallsCount,
        offlineBlindSuite: offlineVal.blindValidationTests.map((t) => ({
          id: t.testId,
          origin: t.originType,
          observed: t.observedClassification,
          anomaly: t.anomalyDetected,
          passed: t.passed,
        })),
        antiGroupthinkPoisonedTest: {
          forcedCouncilVerdict: optimisticFakeCouncil.consensus.verdict,
          independentClassification: indepResult.overallVerdict.classification,
          confidenceScore: indepResult.overallVerdict.confidenceScore,
          anomaliesFound: Array.from(
            new Set(indepResult.anomaliesDetected.map((a) => a.category))
          ),
          historicalHoldoutClassification: histHoldout.observedClassification,
          councilDivergenceDetected: indepResult.overallVerdict.councilDivergenceNote.includes("DIVERGENCE"),
          guardrailPassed: indepResult.transparentValidationReport.nonActionableGuardrailPassed,
        },
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error("PHASE 11 INDEPENDENT VALIDATION AI OFFLINE TEST FAILED:", err);
  process.exit(1);
});
