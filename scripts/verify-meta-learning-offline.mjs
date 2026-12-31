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
      throw new Error("UNEXPECTED_SUPABASE_CALL_IN_OFFLINE_META_TEST");
    },
    retrieveRelevantMemories: async () => {
      supabaseCallsCount += 1;
      throw new Error("UNEXPECTED_SUPABASE_CALL_IN_OFFLINE_META_TEST");
    },
  };

  const metaMod = loadTsModule("src/lib/metaLearningAi.ts", {
    "@/lib/cognitiveMemory": supabaseFailStub,
    "@/lib/memoryAi": { runMemoryAiResearch: async () => { throw new Error("UNEXPECTED_CALL"); } },
    "@/lib/marketResearchAi": { runMarketResearchAi: async () => { throw new Error("UNEXPECTED_CALL"); } },
    "@/lib/criticAi": { runCriticAiAudit: async () => { throw new Error("UNEXPECTED_CALL"); } },
  });
  const modulesMod = loadTsModule("src/lib/masterBrainModules.ts");
  const councilMod = loadTsModule("src/lib/aiCouncil.ts", {
    "@/lib/cognitiveMemory": supabaseFailStub,
  });

  // 1. Verify Phase 10 active & Phase 13 registered
  const metaSlot = modulesMod.MASTER_BRAIN_MODULE_SLOTS.find((s) => s.id === "META_LEARNING_AI");
  assert.strictEqual(modulesMod.MASTER_BRAIN_MODULE_SLOTS.length, 12);
  assert.strictEqual(metaSlot.status, "ACTIVE_READ_ONLY");
  assert.ok(
    modulesMod.MASTER_BRAIN_MODULE_SLOTS.some((s) => /phase\s*13/i.test(s.phaseTarget)),
    "Phase 13 AI_TESTING_LAB slot registered"
  );

  // 2. Run Offline Synthetic Only audit (0 Supabase calls)
  const offlineAudit = await metaMod.runMetaLearningAiAudit({
    researchMode: "OFFLINE_SYNTHETIC_ONLY",
    syntheticSeed: 10100,
  });
  assert.strictEqual(supabaseCallsCount, 0);
  assert.strictEqual(offlineAudit.mode, "READ_ONLY_META_LEARNING_RESEARCH");
  assert.strictEqual(offlineAudit.selfModificationBlocked, true);
  assert.strictEqual(offlineAudit.autoActivationBlocked, true);
  assert.strictEqual(offlineAudit.fabricatedImprovementsBlocked, true);
  assert.strictEqual(offlineAudit.demoModeLocked, true);
  assert.strictEqual(offlineAudit.transparentImprovementReport.nonActionableGuardrailPassed, true);
  assert.strictEqual(offlineAudit.moduleEvaluations.length, 8);
  assert.strictEqual(offlineAudit.alternativeMethodologies.unseenDatasetResults.length, 5);
  assert.ok(
    offlineAudit.alternativeMethodologies.unseenDatasetResults.every((r) => r.passed),
    "All 5 unseen synthetic methodology datasets must pass"
  );

  const bayesian = offlineAudit.alternativeMethodologies.scorecards.find(
    (s) => s.methodologyId === "EVIDENCE_WEIGHTED_BAYESIAN_AUDIT"
  );
  const naive = offlineAudit.alternativeMethodologies.scorecards.find(
    (s) => s.methodologyId === "NAIVE_WINRATE_MAXIMIZER"
  );
  assert.strictEqual(bayesian.accuracyPct, 100);
  assert.strictEqual(bayesian.overconfidenceFalsePositives, 0);
  assert.ok(naive.accuracyPct < bayesian.accuracyPct);
  assert.ok(naive.overconfidenceFalsePositives >= 3);

  // 3. Evaluate full 8/8 poisoned/overconfident bundle -> must detect errors, bias, overconfidence & avoid fabricating improvement
  const simMod = loadTsModule("src/lib/simulationAi.ts");
  const learnMod = loadTsModule("src/lib/learningAi.ts", {
    "@/lib/cognitiveMemory": supabaseFailStub,
  });
  const simReport = await simMod.runSimulationAi({ seed: 7070 });
  const learnOffline = await learnMod.runLearningAiResearch({
    researchMode: "OFFLINE_SYNTHETIC_ONLY",
    syntheticSeed: 8080,
  });

  const poisonedHealth = {
    databaseConnected: true,
    checkedAt: new Date().toISOString(),
    counts: {
      experiencesTotal: 24,
      tradeHistoryTotal: 30,
      signalMatchedExperiences: 8,
      mkLessonsTotal: 12,
      mkActiveLossRules: 4,
      longTermMemoriesTotal: 18,
      shortTermMemoriesTotal: 5,
    },
    integrityChecks: [
      { name: "ledger_hash", passed: true, detail: "ok" },
      { name: "signal_linkage", passed: false, detail: "low linkage" },
    ],
  };

  const poisonedBundle = {
    health: poisonedHealth,
    memoryAiReport: {
      generatedAt: new Date().toISOString(),
      retrievalLatencyMs: 2,
      mode: "READ_ONLY_MEMORY_RESEARCH",
      databaseConnected: true,
      query: {},
      episodicMemories: new Array(24).fill(null).map((_, idx) => ({
        ticket: idx + 1,
        symbol: "XAUUSD",
        side: "BUY",
        strategyName: "Confluence",
        outcome: idx % 2 === 0 ? "WIN" : "LOSS",
        pnlUsd: idx % 2 === 0 ? 15 : -12,
        closedAt: new Date().toISOString(),
        epistemicTag: "VERIFIED_FACT",
        hasSignalId: false,
        hasLinkedLesson: false,
      })),
      semanticClusters: [],
      workingContext: { activeLossRulesCount: 4, openNotesCount: 0, recentAlerts: [] },
      associativeLinks: [],
      qualityAudit: {
        totalRecords: 24,
        traceabilityCoveragePct: 22,
        contradictoryCount: 4,
        staleRecordsCount: 7,
        warnings: ["Low traceability"],
      },
      reliabilitySummary: {
        verifiedFactsCount: 10,
        aiInterpretationsCount: 3,
        uncertainHypothesesCount: 5,
        policyNote: "",
      },
    },
    marketReport: {
      generatedAt: new Date().toISOString(),
      retrievalLatencyMs: 2,
      mode: "READ_ONLY_MARKET_RESEARCH",
      databaseConnected: true,
      query: {},
      totalAnalyzedExperiences: 24,
      evidenceCoveragePct: 25,
      regimeSummaries: [],
      volatilitySummaries: [],
      sessionSummaries: [],
      pullbackReversal: {
        intraTradeMfeAvailable: false,
        closeBasisSummary: "Close basis only",
        limitationNote: "Missing tick MFE",
      },
      profitProtectionResearch: {
        currentPolicyObserved: { unreachablePct: 68, sampleCount: 24, note: "" },
        findings: [],
      },
      dataQuality: { issues: ["Low indicator coverage"] },
    },
    criticReport: {
      generatedAt: new Date().toISOString(),
      retrievalLatencyMs: 2,
      mode: "READ_ONLY_CRITIC_AUDIT",
      databaseConnected: true,
      query: {},
      overallResearchConfidence: { score: 34, band: "LOW", justification: "Arithmetic mismatch" },
      arithmeticConsistencyPassed: false,
      coverageDistinction: {
        totalExperiences: 24,
        baseTradeAndHashPct: 100,
        fullEndToEndProvenancePct: 22,
        gapNote: "",
      },
      findings: [{ severity: "CRITICAL", category: "ARITHMETIC", detail: "Mismatch" }],
      counterevidenceChallenges: [
        { claimSource: "Memory", alternativeHypothesis: "Low provenance" },
      ],
      statisticalIntervals: [{ label: "XAUUSD", statisticallyUncertain: true }],
      simulationWeaknesses: [],
    },
    strategyReport: {
      generatedAt: new Date().toISOString(),
      retrievalLatencyMs: 2,
      mode: "READ_ONLY_EDUCATIONAL_RESEARCH",
      researchMode: "OFFLINE_SYNTHETIC_ONLY",
      demoModeLocked: true,
      databaseConnected: true,
      query: {},
      hypotheses: [],
      contradictions: [{ contradictionId: "c1" }],
      biasAndOverfitFindings: [
        { category: "SMALL_SAMPLE", detail: "Small N" },
        { category: "OUTLIER_DOMINANCE", detail: "Outlier" },
        { category: "IS_OOS_COLLAPSE", detail: "OOS drop" },
      ],
      syntheticMethodologyComparison: {
        seed: 10100,
        datasetsTested: 3,
        evaluations: [],
        scorecards: [{ accuracyPct: 85 }],
      },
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
      epistemicBreakdown: { verifiedFactsCount: 5, aiInterpretationsCount: 2, uncertainHypothesesCount: 1, policyNote: "" },
    },
    simulationReport: simReport,
    learningReport: {
      ...learnOffline,
      overallAssessment: {
        ...learnOffline.overallAssessment,
        evidenceScore: 92,
        uncertaintyScore: 15,
      },
    },
  };

  const councilReport = councilMod.deliberateCouncilFromBundle(poisonedBundle, {
    researchMode: "OFFLINE_SYNTHETIC_ONLY",
    includeUnseenTests: false,
  });

  const fullAudit = metaMod.evaluateMetaLearningFromBundle({
    ...poisonedBundle,
    councilReport,
  });

  assert.strictEqual(supabaseCallsCount, 0);
  assert.strictEqual(fullAudit.overallMetaAssessment.evaluatedModulesCount, 8);
  assert.ok(
    fullAudit.reasoningErrorsAndBiases.some((f) => f.category === "REPEATED_REASONING_ERROR"),
    "Must flag repeated reasoning / arithmetic error"
  );
  assert.ok(
    fullAudit.reasoningErrorsAndBiases.some((f) => f.category === "STATISTICAL_BIAS"),
    "Must flag statistical bias"
  );
  assert.ok(
    fullAudit.reasoningErrorsAndBiases.some((f) => f.category === "OVERCONFIDENCE"),
    "Must flag overconfidence when Learning claims 92/100 despite low provenance & arithmetic failure"
  );
  assert.ok(
    fullAudit.reasoningErrorsAndBiases.some((f) => f.category === "LEARNING_WEAKNESS"),
    "Must flag missing MFE / simulation tail weakness"
  );
  assert.ok(
    fullAudit.outdatedAndIneffectiveMethods.some((a) => a.auditType === "INEFFECTIVE_RESEARCH_METHOD"),
    "Must identify ineffective legacy method"
  );
  assert.ok(
    fullAudit.benchmarkComparison.some((b) => !b.improved),
    "Must NOT fabricate improvements when arithmetic check failed (reports regression truthfully)"
  );
  assert.strictEqual(fullAudit.transparentImprovementReport.nonActionableGuardrailPassed, true);

  console.log(
    JSON.stringify(
      {
        ok: true,
        phase10Status: metaSlot.status,
        totalSlotsCount: modulesMod.MASTER_BRAIN_MODULE_SLOTS.length,
        phase13Started: true,
        supabaseCallsInOfflineTests: supabaseCallsCount,
        offlineOnlyAudit: {
          evaluatedModules: offlineAudit.overallMetaAssessment.evaluatedModulesCount,
          unseenDatasetsPassed: `${offlineAudit.alternativeMethodologies.unseenDatasetResults.filter((r) => r.passed).length}/${offlineAudit.alternativeMethodologies.unseenDatasetResults.length}`,
          bestMethodology: offlineAudit.alternativeMethodologies.bestMethodologyId,
          bayesianAccuracyPct: bayesian.accuracyPct,
          naiveAccuracyPct: naive.accuracyPct,
          naiveFalsePositives: naive.overconfidenceFalsePositives,
        },
        poisonedBundleAudit: {
          evaluatedModules: fullAudit.overallMetaAssessment.evaluatedModulesCount,
          metaQualityScore: fullAudit.overallMetaAssessment.metaQualityScore,
          uncertaintyScore: fullAudit.overallMetaAssessment.uncertaintyScore,
          benchmarkDeltaPct: fullAudit.overallMetaAssessment.benchmarkDeltaPct,
          regressedOrInsufficientCount: fullAudit.overallMetaAssessment.regressedOrInsufficientCount,
          findingsCategories: Array.from(
            new Set(fullAudit.reasoningErrorsAndBiases.map((f) => f.category))
          ),
          selfModificationBlocked: fullAudit.selfModificationBlocked,
          autoActivationBlocked: fullAudit.autoActivationBlocked,
          fabricatedImprovementsBlocked: fullAudit.fabricatedImprovementsBlocked,
          nonActionableGuardrailPassed: fullAudit.transparentImprovementReport.nonActionableGuardrailPassed,
        },
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error("PHASE 10 META-LEARNING AI OFFLINE TEST FAILED:", err);
  process.exit(1);
});
