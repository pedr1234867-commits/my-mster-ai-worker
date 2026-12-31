import fs from "fs";
import os from "os";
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
      throw new Error("Offline suite forbids Supabase calls");
    },
    retrieveRelevantMemories: async () => {
      supabaseCallsCount += 1;
      throw new Error("Offline suite forbids Supabase calls");
    },
  };

  const storeStub = {
    getServerSupabase: () => null,
  };

  const modulesMod = loadTsModule("src/lib/masterBrainModules.ts");
  const kbMod = loadTsModule("src/lib/permanentKnowledgeBank.ts", {
    "@/lib/cognitiveMemory": supabaseFailStub,
    "@/lib/store": storeStub,
  });

  // 1. Verify Phase 12 active & Phase 13 registered
  const kbSlot = modulesMod.MASTER_BRAIN_MODULE_SLOTS.find(
    (s) => s.id === "PERMANENT_KNOWLEDGE_BANK"
  );
  const phase13Slot = modulesMod.MASTER_BRAIN_MODULE_SLOTS.find((s) =>
    /phase\s*13/i.test(s.phaseTarget)
  );
  assert.strictEqual(modulesMod.MASTER_BRAIN_MODULE_SLOTS.length, 12);
  assert.strictEqual(kbSlot.status, "ACTIVE_READ_ONLY");
  assert.ok(phase13Slot && phase13Slot.id === "AI_TESTING_LAB", "Phase 13 AI_TESTING_LAB slot registered");

  // 2. Prepare integrated synthetic data across Memory AI, Learning AI, Meta-Learning AI, AI Council & Independent Validation AI
  const nowIso = new Date().toISOString();
  const experiences = Array.from({ length: 14 }, (_, i) => ({
    id: `exp-${i}`,
    trade_ticket: 91000 + i,
    position_id: 91000 + i,
    symbol: "XAUUSD",
    side: i % 2 === 0 ? "BUY" : "SELL",
    timeframe: "15m",
    session_tag: "NY_OVERLAP",
    strategy_name: "Multi-Timeframe Confluence",
    strategy_version: "v1-8strat-confluence",
    entry_price: 2640 + i * 0.4,
    close_price: i < 10 ? 2648 + i * 0.4 : 2636 + i * 0.4,
    stop_loss: 2635,
    take_profit: 2652,
    volume: 0.05,
    pnl_usd: i < 10 ? 40 : -20,
    pnl_pct: i < 10 ? 0.4 : -0.2,
    outcome: i < 10 ? "WIN" : "LOSS",
    original_reasoning: "H1 EMA trend aligned with M15 RSI structure",
    market_conditions: { observation_status: "SIGNAL_MATCHED", signal_id: `sig-${i}` },
    observations: { signal_id: `sig-${i}` },
    recorded_by: "MEMORY_AI",
    content_sha256: `sha-${i}`,
    opened_at: nowIso,
    closed_at: nowIso,
    created_at: nowIso,
    updated_at: nowIso,
  }));

  const rawMemory = {
    queriedAt: nowIso,
    query: { limit: 200 },
    experiences,
    longTermRules: [
      {
        id: "lt-verified-1",
        memory_key: "xauusd_ny_overlap_trend_rule",
        agent_module: "LEARNING_AI",
        category: "WIN_PLAYBOOK",
        symbol: "XAUUSD",
        timeframe: "15m",
        session_tag: "NY_OVERLAP",
        strategy_name: "Multi-Timeframe Confluence",
        title: "XAUUSD NY Overlap Trend Confluence Edge",
        rule_or_insight: "Historical demo wins cluster during NY Overlap with H1 alignment.",
        evidence: { wins: 10, losses: 4 },
        confidence_score: 82,
        times_observed: 6,
        is_active: true,
        source_lesson_id: "lesson-abc-1234",
        checksum_sha256: "abc",
        updated_at: nowIso,
        created_at: nowIso,
      },
      {
        id: "lt-outdated-1",
        memory_key: "legacy_asian_scalp_rule",
        agent_module: "LEARNING_AI",
        category: "LOSS_RULE",
        symbol: "EURUSD",
        timeframe: "5m",
        session_tag: "ASIAN_SESSION",
        strategy_name: "Legacy Scalp",
        title: "Legacy Asian Scalp Stale Note",
        rule_or_insight: "Old observation superseded by current regime.",
        evidence: { wins: 1, losses: 3 },
        confidence_score: 40,
        times_observed: 3,
        is_active: false,
        source_lesson_id: null,
        checksum_sha256: "def",
        updated_at: nowIso,
        created_at: nowIso,
      },
    ],
    shortTermContext: [],
    stats: {
      matchedExperiences: 14,
      wins: 10,
      losses: 4,
      winRatePct: 71.4,
      netPnlUsd: 320,
      signalMatchedCount: 14,
    },
  };

  const health = {
    checkedAt: nowIso,
    databaseConnected: false,
    storageMode: "SERVER_ENCRYPTED_MEMORY",
    writeAccessMode: "READ_ONLY_ANON",
    demoModeLocked: true,
    accountLogin: "Exness Demo #475060612",
    counts: {
      tradeHistoryTotal: 14,
      tradeWins: 10,
      tradeLosses: 4,
      tradeBreakevens: 0,
      mkLessonsTotal: 2,
      mkActiveRules: 1,
      mkJournalTotal: 0,
      openPositionsTotal: 0,
      experiencesTotal: 14,
      signalMatchedExperiences: 14,
      shortTermMemoriesTotal: 0,
      longTermMemoriesTotal: 2,
      backupsTotal: 0,
    },
    integrityChecks: [],
    missingDataDiagnostics: [],
    latestBackup: null,
    recentBackups: [],
    recentExperiences: experiences.slice(0, 5),
    activeAgentModules: [],
  };

  const memoryAiReport = {
    generatedAt: nowIso,
    retrievalLatencyMs: 5,
    mode: "READ_ONLY_RESEARCH",
    demoModeLocked: true,
    databaseConnected: false,
    query: { limit: 200 },
    episodicMemories: [],
    semanticClusters: [],
    workingMemory: {
      shortTermCheckpoints: [],
      activeContextSummary: "Offline test",
      focusTicket: null,
      appliedFilters: [],
    },
    associativeMatches: { anchorTicket: null, anchorSummary: "Offline test", matches: [] },
    qualityAudit: {
      totalCheckedExperiences: 14,
      totalCheckedLongTermRules: 2,
      incompleteCount: 0,
      contradictoryCount: 1,
      outdatedCount: 1,
      unsupportedCount: 0,
      traceabilityCoveragePct: 100,
      issues: [
        {
          issueId: "mem-contradiction-1",
          category: "CONTRADICTORY",
          severity: "WARN",
          title: "Mixed XAUUSD Rollover Outcomes",
          detail: "Mixed SELL outcomes in volatile rollover windows require review.",
          affectedTickets: [91011],
          affectedMemoryKeys: [],
          epistemicTag: "UNCERTAIN_HYPOTHESIS",
        },
      ],
    },
    reliabilitySummary: {
      verifiedFactsCount: 14,
      aiInterpretationsCount: 2,
      uncertainHypothesesCount: 1,
      policyNote: "Offline test",
    },
  };

  const learningReport = {
    generatedAt: nowIso,
    retrievalLatencyMs: 4,
    mode: "READ_ONLY_LEARNING_RESEARCH",
    researchMode: "OFFLINE_SYNTHETIC_ONLY",
    demoModeLocked: true,
    databaseConnected: false,
    autoActivationBlocked: true,
    query: { limit: 200 },
    recurringMistakes: [],
    contradictoryObservations: [],
    outdatedKnowledge: [
      {
        itemId: "outdated-asian-90d",
        sourceTable: "ai_memory_long_term",
        label: "Stale Asian Session Pattern",
        ageDays: 92,
        staleReason: "AGE_DECAY_STALE",
        lastObservedAt: nowIso,
        uncertaintyScore: 78,
        epistemicCategory: "UNCERTAIN_HYPOTHESIS",
        reviewNote: "Exceeded 45-day staleness horizon without fresh validation.",
      },
    ],
    proposedLessons: [
      {
        lessonId: "learn-prop-1",
        title: "Candidate Rollover Filter Hypothesis",
        category: "CONTRADICTION_AWARENESS",
        targetScope: "XAUUSD",
        status: "PROPOSED_READ_ONLY_NEVER_ACTIVATED",
        autoActivationBlocked: true,
        epistemicCategory: "UNCERTAIN_HYPOTHESIS",
        evidenceAssessment: {
          supportingCount: 4,
          opposingCount: 2,
          evidenceScore: 64,
          uncertaintyScore: 42,
          wilson95WidthPct: 28,
          sampleAdequacy: "LOW_SAMPLE",
        },
        verifiedFactBasis: "Observed in ticket 91012",
        educationalLessonText: "Avoid thin liquidity rollover spreads during educational studies.",
        contradictionsAndLimitations: "Needs independent blind validation.",
      },
    ],
    unseenSyntheticTests: [],
    overallAssessment: {
      evidenceScore: 72,
      uncertaintyScore: 34,
      summary: "Offline test",
    },
    readOnlyReport: {
      reportId: "learn-rpt-1",
      title: "Learning Report",
      generatedAt: nowIso,
      nonActionableGuardrailPassed: true,
      forbiddenTermsChecked: [],
      executiveSummary: "Offline test",
      sections: [],
    },
    epistemicBreakdown: {
      verifiedFactsCount: 4,
      interpretationsCount: 2,
      uncertainHypothesesCount: 1,
      policyNote: "Offline test",
    },
  };

  const councilReport = {
    generatedAt: nowIso,
    retrievalLatencyMs: 5,
    mode: "READ_ONLY_MULTI_AGENT_COUNCIL",
    researchMode: "OFFLINE_SYNTHETIC_ONLY",
    demoModeLocked: true,
    databaseConnected: false,
    autoActivationBlocked: true,
    query: { limit: 200 },
    memberStances: [],
    challenges: [],
    consensus: {
      verdict: "EVIDENCE_SUPPORTED_RESEARCH",
      activeModulesCount: 7,
      evidenceWeightedScore: 81,
      consensusUncertaintyScore: 22,
      disagreementScorePct: 14,
      summary: "Multi-agent deliberation aligns on historical XAUUSD NY Overlap behavior.",
    },
    unseenSyntheticTests: [],
    researchReport: {
      reportId: "council-rpt-1",
      title: "Council Report",
      generatedAt: nowIso,
      nonActionableGuardrailPassed: true,
      forbiddenTermsChecked: [],
      executiveSummary: "Offline test",
      sections: [],
    },
    epistemicBreakdown: {
      verifiedFactsCount: 6,
      interpretationsCount: 2,
      uncertainHypothesesCount: 1,
      policyNote: "Offline test",
    },
  };

  const metaLearningReport = {
    generatedAt: nowIso,
    retrievalLatencyMs: 4,
    mode: "READ_ONLY_META_LEARNING_RESEARCH",
    researchMode: "OFFLINE_SYNTHETIC_ONLY",
    demoModeLocked: true,
    databaseConnected: false,
    selfModificationBlocked: true,
    autoActivationBlocked: true,
    fabricatedImprovementsBlocked: true,
    query: { limit: 200 },
    integratedSignals: {
      criticFeedback: "",
      simulationFeedback: "",
      learningFeedback: "",
      councilFeedback: "",
    },
    moduleEvaluations: [],
    reasoningErrorsAndBiases: [],
    benchmarkComparison: [],
    outdatedAndIneffectiveMethods: [
      {
        auditId: "naive-winrate-method",
        auditType: "INEFFECTIVE_RESEARCH_METHOD",
        sourceModule: "SIMULATION_AI",
        title: "Naive Uncalibrated Win-Rate Maximizer",
        evidenceRef: "meta:10100",
        uncertaintyScore: 76,
        readOnlyReviewNote: "Produced false positives on sparse synthetic datasets.",
        epistemicTag: "VERIFIED_FACT",
      },
    ],
    alternativeMethodologies: {
      seed: 10100,
      scorecards: [],
      unseenDatasetResults: [],
      bestMethodologyId: "EVIDENCE_WEIGHTED_BAYESIAN_AUDIT",
    },
    overallMetaAssessment: {
      evaluatedModulesCount: 8,
      metaQualityScore: 79,
      uncertaintyScore: 24,
      benchmarkDeltaPct: 11,
      regressedOrInsufficientCount: 0,
      bestMethodologyId: "EVIDENCE_WEIGHTED_BAYESIAN_AUDIT",
      summary: "Meta audit passed.",
    },
    transparentImprovementReport: {
      reportId: "meta-rpt-1",
      title: "Meta Report",
      generatedAt: nowIso,
      selfModificationBlocked: true,
      autoActivationBlocked: true,
      nonActionableGuardrailPassed: true,
      forbiddenTermsChecked: [],
      executiveSummary: "Offline test",
      sections: [],
    },
    epistemicBreakdown: {
      verifiedFactsCount: 4,
      interpretationsCount: 2,
      uncertainHypothesesCount: 1,
      policyNote: "Offline test",
    },
  };

  const validationReport = {
    generatedAt: nowIso,
    retrievalLatencyMs: 5,
    mode: "READ_ONLY_INDEPENDENT_VALIDATION",
    researchMode: "OFFLINE_SYNTHETIC_ONLY",
    demoModeLocked: true,
    databaseConnected: false,
    autoActivationBlocked: true,
    selfModificationBlocked: true,
    independentFromCouncilConsensus: true,
    query: { limit: 200 },
    overallVerdict: {
      classification: "VERIFIED",
      confidenceScore: 84,
      evidenceAccuracyAvg: 88,
      dataIntegrityAvg: 92,
      reasoningConsistencyAvg: 85,
      verifiedModulesCount: 8,
      rejectedModulesCount: 1,
      insufficientModulesCount: 0,
      councilConsensusIgnored: true,
      councilDivergenceNote: "Aligned independently.",
      summary: "Independent blind audit verified core evidence.",
    },
    moduleValidations: [
      {
        moduleId: "MEMORY_AI",
        moduleName: "Memory AI",
        phaseLabel: "Phase 3",
        available: true,
        classification: "VERIFIED",
        confidenceScore: 86,
        evidenceAccuracyScore: 90,
        dataIntegrityScore: 92,
        reasoningConsistencyScore: 85,
        independentFromCouncil: true,
        evidenceRefs: ["experiences:14"],
        detectedIssues: [],
        limitations: [],
      },
      {
        moduleId: "AI_COUNCIL",
        moduleName: "AI Council",
        phaseLabel: "Phase 9",
        available: true,
        classification: "VERIFIED",
        confidenceScore: 82,
        evidenceAccuracyScore: 84,
        dataIntegrityScore: 88,
        reasoningConsistencyScore: 82,
        independentFromCouncil: true,
        evidenceRefs: ["council:7"],
        detectedIssues: [],
        limitations: [],
      },
      {
        moduleId: "META_LEARNING_AI",
        moduleName: "Meta-Learning AI",
        phaseLabel: "Phase 10",
        available: true,
        classification: "VERIFIED",
        confidenceScore: 81,
        evidenceAccuracyScore: 85,
        dataIntegrityScore: 88,
        reasoningConsistencyScore: 84,
        independentFromCouncil: true,
        evidenceRefs: ["meta:8"],
        detectedIssues: [],
        limitations: [],
      },
      {
        moduleId: "SIMULATION_AI",
        moduleName: "Simulation AI",
        phaseLabel: "Phase 7",
        available: true,
        classification: "REJECTED",
        confidenceScore: 22,
        evidenceAccuracyScore: 20,
        dataIntegrityScore: 25,
        reasoningConsistencyScore: 30,
        independentFromCouncil: true,
        evidenceRefs: ["sim:leak"],
        detectedIssues: ["Synthetic future-candle leakage detected in stress scenario."],
        limitations: ["Rejected until leakage removed."],
      },
    ],
    anomaliesDetected: [
      {
        anomalyId: "anom-leak-1",
        category: "DATA_LEAKAGE",
        severity: "CRITICAL",
        affectedModules: ["SIMULATION_AI"],
        evidenceRef: "sim:leak",
        detail: "Simulated leakage test anomaly isolated.",
        epistemicTag: "VERIFIED_FACT",
      },
    ],
    blindValidationTests: [
      {
        testId: "blind-1",
        testLabel: "Blind Holdout",
        originType: "HISTORICAL_DEMO_HOLDOUT",
        seed: 1,
        expectedClassification: "VERIFIED",
        observedClassification: "VERIFIED",
        confidenceScore: 85,
        anomalyDetected: "NONE",
        passed: true,
        evidenceRef: "holdout:14",
        summary: "Passed",
      },
    ],
    transparentValidationReport: {
      reportId: "val-rpt-1",
      title: "Validation Report",
      generatedAt: nowIso,
      autoActivationBlocked: true,
      selfModificationBlocked: true,
      nonActionableGuardrailPassed: true,
      forbiddenTermsChecked: [],
      executiveSummary: "Passed",
      identifiedLimitations: ["Read-only validation."],
      sections: [],
    },
    epistemicBreakdown: {
      verifiedFactsCount: 6,
      interpretationsCount: 2,
      uncertainHypothesesCount: 1,
      policyNote: "Offline test",
    },
  };

  // 3. Test persistence across server restarts using an isolated temp checkpoint file
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kb_phase12_test_"));
  const checkpointPath = path.join(tmpDir, "knowledge_bank_checkpoint.json");

  const firstRun = await kbMod.runPermanentKnowledgeBank(
    { mode: "LIVE_PERSISTENT", limit: 100 },
    {
      health,
      rawMemory,
      memoryAiReport,
      learningReport,
      metaLearningReport,
      councilReport,
      validationReport,
      checkpointFilePath: checkpointPath,
      skipSupabaseIo: true,
    },
    true
  );

  assert.strictEqual(supabaseCallsCount, 0);
  assert.strictEqual(firstRun.demoModeLocked, true);
  assert.strictEqual(firstRun.autoActivationBlocked, true);
  assert.strictEqual(firstRun.selfModificationBlocked, true);
  assert.strictEqual(firstRun.nonActionableGuardrailPassed, true);
  assert.strictEqual(firstRun.persistenceBackend, "DISK_FALLBACK");
  assert.ok(fs.existsSync(checkpointPath), "Disk checkpoint must be written");

  // Verify strict separation across all 4 tiers
  assert.ok(firstRun.counts.verifiedKnowledge >= 4, "Should contain VERIFIED_KNOWLEDGE");
  assert.ok(firstRun.counts.unverifiedHypotheses >= 2, "Should contain UNVERIFIED_HYPOTHESIS");
  assert.ok(firstRun.counts.rejectedFindings >= 2, "Should contain REJECTED_FINDING");
  assert.ok(firstRun.counts.outdatedInformation >= 2, "Should contain OUTDATED_INFORMATION");
  assert.strictEqual(firstRun.integrityAudit.allChecksumsVerified, true);
  assert.strictEqual(firstRun.integratedModules.length, 5);
  assert.ok(
    firstRun.integratedModules.every((m) => m.integrated && m.contributedEntriesCount > 0),
    `All 5 integrated modules must contribute entries: ${JSON.stringify(firstRun.integratedModules)}`
  );

  // Simulate restart + re-run identical data -> deduplication must prevent version bumps or duplicates
  const secondRun = await kbMod.runPermanentKnowledgeBank(
    { mode: "LIVE_PERSISTENT", limit: 100 },
    {
      health,
      rawMemory,
      memoryAiReport,
      learningReport,
      metaLearningReport,
      councilReport,
      validationReport,
      checkpointFilePath: checkpointPath,
      skipSupabaseIo: true,
    },
    true
  );
  assert.strictEqual(secondRun.counts.totalEntries, firstRun.counts.totalEntries);
  assert.strictEqual(secondRun.syncGuardrails.createdCount, 0);
  assert.ok(secondRun.syncGuardrails.unchangedDeduplicatedCount >= firstRun.counts.totalEntries);

  // 4. Test Anti-Fabrication, Anti-Duplication, Anti-Overwrite, Versioning, and Anti-Corruption guards directly
  const verifiedEntry = firstRun.entries.find(
    (e) => e.knowledgeKey === "kb_lesson_xauusd_ny_overlap_trend_rule"
  );
  assert.ok(verifiedEntry, "Verified lesson entry must exist");
  assert.strictEqual(verifiedEntry.currentVersion, 1);

  const adversarialMerge = kbMod.mergeCandidatesIntoKnowledgeStore(
    firstRun.entries,
    [
      // A) Fabricated entry with unverified ticket ref claiming VERIFIED_KNOWLEDGE
      {
        knowledgeKey: "kb_fake_claim",
        category: "VERIFIED_LESSON",
        verificationTier: "VERIFIED_KNOWLEDGE",
        title: "Fabricated 99% Win Rate Claim",
        summary: "Claims fake ticket #999999999 never lost.",
        symbol: "XAUUSD",
        sourceModules: ["LEARNING_AI"],
        evidenceReferences: [
          {
            refType: "TRADE_TICKET",
            refId: "999999999",
            label: "Fake #999999999",
            verifiedAgainstCorpus: false,
          },
        ],
        confidenceScore: 99,
        limitations: "Fake",
      },
      // B) Cross-key semantic duplicate of existing verified entry
      {
        knowledgeKey: "kb_duplicate_lesson_alias",
        category: verifiedEntry.category,
        verificationTier: verifiedEntry.verificationTier,
        title: verifiedEntry.title,
        summary: verifiedEntry.summary,
        symbol: verifiedEntry.symbol,
        sourceModules: verifiedEntry.sourceModules,
        evidenceReferences: verifiedEntry.evidenceReferences,
        confidenceScore: verifiedEntry.confidenceScore,
        limitations: verifiedEntry.limitations,
      },
      // C) Unverified overwrite attempt against VERIFIED_KNOWLEDGE
      {
        knowledgeKey: "kb_lesson_xauusd_ny_overlap_trend_rule",
        category: "UNVERIFIED_HYPOTHESIS",
        verificationTier: "UNVERIFIED_HYPOTHESIS",
        title: "Attempted Silent Downgrade",
        summary: "Unverified overwrite should be blocked.",
        symbol: "XAUUSD",
        sourceModules: ["LEARNING_AI"],
        evidenceReferences: [
          {
            refType: "LEARNING_PROPOSAL",
            refId: "weak-1",
            label: "Weak guess",
            verifiedAgainstCorpus: true,
          },
        ],
        confidenceScore: 30,
        limitations: "Weak",
      },
      // D) Legitimate versioned update (v1 -> v2) with higher confidence & additional verified ref
      {
        knowledgeKey: "kb_demo_exp_aggregate_exness",
        category: "DEMO_EXPERIENCE",
        verificationTier: "VERIFIED_KNOWLEDGE",
        title: "Exness Demo Historical Experience Ledger (15 Closed Trades)",
        summary: "Updated verified ledger with 15 closed MT5 trades (11W/4L). Educational baseline only.",
        symbol: null,
        sourceModules: ["MEMORY_AI", "INDEPENDENT_VALIDATION_AI"],
        evidenceReferences: [
          {
            refType: "TRADE_TICKET",
            refId: "91000",
            label: "Ticket #91000",
            verifiedAgainstCorpus: true,
          },
        ],
        confidenceScore: 86,
        limitations: "Historical demo only.",
        changedBy: "MEMORY_AI+INDEPENDENT_VALIDATION_AI",
        changeReason: "Appended newly closed verified demo ticket.",
      },
    ]
  );

  assert.strictEqual(adversarialMerge.stats.fabricationsBlockedCount, 1);
  assert.strictEqual(adversarialMerge.stats.duplicatesBlockedCount, 1);
  assert.strictEqual(adversarialMerge.stats.overwriteAttemptsBlockedCount, 1);
  assert.strictEqual(adversarialMerge.stats.updatedCount, 1);

  const v2Entry = adversarialMerge.entries.find(
    (e) => e.knowledgeKey === "kb_demo_exp_aggregate_exness"
  );
  assert.strictEqual(v2Entry.currentVersion, 2);
  assert.strictEqual(v2Entry.versionHistory.length, 2);
  assert.ok(v2Entry.versionHistory[0].previousSha256, "v2 must record previousSha256");

  // 5. Corruption detection test (tamper summary without updating SHA-256)
  const tamperedEntries = adversarialMerge.entries.map((e, idx) =>
    idx === 0 ? { ...e, summary: "CORRUPTED PAYLOAD WITHOUT HASH UPDATE" } : e
  );
  const corruptionAudit = kbMod.mergeCandidatesIntoKnowledgeStore(tamperedEntries, []);
  assert.strictEqual(corruptionAudit.stats.corruptedRecordsQuarantinedCount, 1);

  // Cleanup temp directory
  fs.rmSync(tmpDir, { recursive: true, force: true });

  console.log(
    JSON.stringify(
      {
        ok: true,
        phase12Status: kbSlot.status,
        totalSlotsCount: modulesMod.MASTER_BRAIN_MODULE_SLOTS.length,
        phase13Started: true,
        supabaseCallsInOfflineTests: supabaseCallsCount,
        tiersVerified: {
          totalEntries: firstRun.counts.totalEntries,
          verifiedKnowledge: firstRun.counts.verifiedKnowledge,
          unverifiedHypotheses: firstRun.counts.unverifiedHypotheses,
          rejectedFindings: firstRun.counts.rejectedFindings,
          outdatedInformation: firstRun.counts.outdatedInformation,
        },
        integratedModulesCount: firstRun.integratedModules.length,
        restartDeduplicationOk:
          secondRun.counts.totalEntries === firstRun.counts.totalEntries &&
          secondRun.syncGuardrails.createdCount === 0,
        adversarialGuards: {
          fabricationsBlocked: adversarialMerge.stats.fabricationsBlockedCount,
          duplicatesBlocked: adversarialMerge.stats.duplicatesBlockedCount,
          overwriteAttemptsBlocked: adversarialMerge.stats.overwriteAttemptsBlockedCount,
          versionIncrementedTo: v2Entry.currentVersion,
          corruptedDetected: corruptionAudit.stats.corruptedRecordsQuarantinedCount,
        },
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error("PHASE 12 PERMANENT KNOWLEDGE BANK OFFLINE TEST FAILED:", err);
  process.exit(1);
});
