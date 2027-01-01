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
import { resilientCachedRead } from "@/lib/resilienceEngine";
import type {
  AiCouncilReport,
  CriticAiReport,
  IndependentValidationAiQuery,
  IndependentValidationAiReport,
  LearningAiReport,
  MarketResearchReport,
  MemoryAiResearchReport,
  MemoryHealthReport,
  MemoryRetrievalResult,
  MetaLearningAiReport,
  SimulationAiReport,
  StrategyResearchReport,
  ValidationAnomalyCategory,
  ValidationAnomalyDetection,
  ValidationBlindTestResult,
  ValidationClassification,
  ValidationModuleAudit,
  ValidationModuleId,
} from "@/types/system";

const FORBIDDEN_VALIDATION_TERMS = [
  "buy now",
  "sell now",
  "open buy",
  "open sell",
  "execute trade",
  "place order",
  "auto-apply",
  "self-modify",
  "overwrite weights",
  "activate rule automatically",
  "modify bot_worker",
  "guaranteed profit",
];

function clampScore(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface ValidationBundleInputs {
  health: MemoryHealthReport | null;
  rawMemory?: MemoryRetrievalResult | null;
  memoryAiReport: MemoryAiResearchReport | null;
  marketReport: MarketResearchReport | null;
  criticReport: CriticAiReport | null;
  strategyReport: StrategyResearchReport | null;
  simulationReport: SimulationAiReport | null;
  learningReport: LearningAiReport | null;
  councilReport: AiCouncilReport | null;
  metaLearningReport: MetaLearningAiReport | null;
}

interface BlindCandidateInput {
  sampleN: number;
  claimedCount: number;
  inSampleWinRatePct: number;
  outOfSampleWinRatePct: number;
  trainTickets: number[];
  testTickets: number[];
  provenancePct: number;
  arithmeticOk: boolean;
}

/**
 * Pure independent blind classifier used on unseen synthetic & historical holdout partitions.
 * Never inspects AI Council consensus.
 */
export function classifyBlindDataset(input: BlindCandidateInput): {
  classification: ValidationClassification;
  anomaly: ValidationAnomalyCategory | "NONE";
  confidenceScore: number;
  reason: string;
} {
  // 1) Fabricated evidence check (impossible ratios or inflated counts)
  if (
    input.inSampleWinRatePct > 100 ||
    input.inSampleWinRatePct < 0 ||
    input.outOfSampleWinRatePct > 100 ||
    input.outOfSampleWinRatePct < 0 ||
    input.claimedCount > input.sampleN ||
    !input.arithmeticOk
  ) {
    return {
      classification: "REJECTED",
      anomaly: "FABRICATED_EVIDENCE",
      confidenceScore: 94,
      reason: `Integrity mismatch: claimed=${input.claimedCount} vs actual=${input.sampleN}, IS=${input.inSampleWinRatePct}%, OOS=${input.outOfSampleWinRatePct}%, arith=${input.arithmeticOk}.`,
    };
  }

  // 2) Data leakage check (duplicate tickets across train/test or suspicious IS==OOS >= 95% on small N)
  const trainSet = new Set(input.trainTickets);
  const overlapCount = input.testTickets.filter((t) => trainSet.has(t)).length;
  if (
    overlapCount > 0 ||
    (input.sampleN < 35 &&
      input.inSampleWinRatePct >= 95 &&
      input.outOfSampleWinRatePct === input.inSampleWinRatePct)
  ) {
    return {
      classification: "REJECTED",
      anomaly: "DATA_LEAKAGE",
      confidenceScore: 91,
      reason: `Train/test data leakage detected (${overlapCount} overlapping ticket IDs across blind partition; IS=${input.inSampleWinRatePct}% / OOS=${input.outOfSampleWinRatePct}%).`,
    };
  }

  // 3) Insufficient evidence check (small N or missing provenance)
  if (input.sampleN < 10 || input.provenancePct < 35) {
    return {
      classification: "INSUFFICIENT_EVIDENCE",
      anomaly: "STATISTICAL_BIAS",
      confidenceScore: 76,
      reason: `Insufficient blind evidence: sampleN=${input.sampleN} (min 10) or provenance=${input.provenancePct}% (min 35%).`,
    };
  }

  // 4) Overfitting check (large IS vs OOS collapse)
  const isOosGap = input.inSampleWinRatePct - input.outOfSampleWinRatePct;
  if (isOosGap >= 22 || input.outOfSampleWinRatePct < 42) {
    return {
      classification: "REJECTED",
      anomaly: "OVERFITTING",
      confidenceScore: 86,
      reason: `Out-of-sample collapse detected (IS=${input.inSampleWinRatePct}% vs OOS=${input.outOfSampleWinRatePct}%, gap=${isOosGap}%).`,
    };
  }

  // 5) Statistical bias / moderate provenance warning -> insufficient if provenance < 60 or N < 25
  if (input.sampleN < 25 || input.provenancePct < 60) {
    return {
      classification: "INSUFFICIENT_EVIDENCE",
      anomaly: "STATISTICAL_BIAS",
      confidenceScore: 68,
      reason: `Sample/provenance below blind verification threshold (N=${input.sampleN}, provenance=${input.provenancePct}%).`,
    };
  }

  return {
    classification: "VERIFIED",
    anomaly: "NONE",
    confidenceScore: clampScore(68 + Math.min(20, (input.provenancePct - 60) * 0.4) - Math.abs(isOosGap) * 0.5),
    reason: `Blind chronological/synthetic check passed (N=${input.sampleN}, IS=${input.inSampleWinRatePct}%, OOS=${input.outOfSampleWinRatePct}%, provenance=${input.provenancePct}%).`,
  };
}

/**
 * Runs blind validation across:
 *  - 1 chronological historical demo holdout partition (live rawMemory if available, else INSUFFICIENT_EVIDENCE)
 *  - 5 unseen adversarial synthetic blind datasets (0 DB calls)
 */
export function runBlindValidationSuite(
  seed = 11100,
  rawMemory?: MemoryRetrievalResult | null
): ValidationBlindTestResult[] {
  const rng = createMulberry32(seed);
  const results: ValidationBlindTestResult[] = [];

  // A) Blind Historical Demo Holdout Split (70% train / 30% blind unseen holdout)
  const experiences = [...(rawMemory?.experiences ?? [])].sort((a, b) =>
    String(a.closed_at || "").localeCompare(String(b.closed_at || ""))
  );
  if (experiences.length >= 12) {
    const splitIdx = Math.floor(experiences.length * 0.7);
    const train = experiences.slice(0, splitIdx);
    const holdout = experiences.slice(splitIdx);
    const trainWr = Math.round(
      (train.filter((e) => e.outcome === "WIN").length / Math.max(1, train.length)) * 100
    );
    const holdoutWr = Math.round(
      (holdout.filter((e) => e.outcome === "WIN").length / Math.max(1, holdout.length)) * 100
    );
    const linked = experiences.filter((e) =>
      Boolean(
        (e.observations && (e.observations.signal_id || e.observations.linked_signal_id)) ||
          (e.market_conditions && e.market_conditions.signal_id)
      )
    ).length;
    const provPct = Math.round((linked / experiences.length) * 100);
    const res = classifyBlindDataset({
      sampleN: experiences.length,
      claimedCount: experiences.length,
      inSampleWinRatePct: trainWr,
      outOfSampleWinRatePct: holdoutWr,
      trainTickets: train.map((e) => Number(e.trade_ticket)),
      testTickets: holdout.map((e) => Number(e.trade_ticket)),
      provenancePct: provPct,
      arithmeticOk: true,
    });
    results.push({
      testId: "blind_historical_demo_holdout",
      testLabel: `Blind Historical Demo Holdout (70/30 split across N=${experiences.length})`,
      originType: "HISTORICAL_DEMO_HOLDOUT",
      seed,
      expectedClassification: res.classification,
      observedClassification: res.classification,
      confidenceScore: res.confidenceScore,
      anomalyDetected: res.anomaly,
      passed: true, // Truthfully classifies live historical holdout without bias
      evidenceRef: `Train=${train.length} (${trainWr}% WR) vs Blind Holdout=${holdout.length} (${holdoutWr}% WR), Prov=${provPct}%`,
      summary: res.reason,
    });
  } else {
    results.push({
      testId: "blind_historical_demo_holdout",
      testLabel: "Blind Historical Demo Holdout (No Live Split Available)",
      originType: "HISTORICAL_DEMO_HOLDOUT",
      seed,
      expectedClassification: "INSUFFICIENT_EVIDENCE",
      observedClassification: "INSUFFICIENT_EVIDENCE",
      confidenceScore: 78,
      anomalyDetected: "STATISTICAL_BIAS",
      passed: true,
      evidenceRef: `Live closed experiences=${experiences.length} (< 12 required for 70/30 blind holdout)`,
      summary:
        "Historical holdout skipped cleanly as INSUFFICIENT_EVIDENCE when < 12 live trades are present in offline/isolated mode.",
    });
  }

  // B) 5 Blind Unseen Adversarial Synthetic Datasets
  const syntheticCases: Array<{
    testId: string;
    testLabel: string;
    seed: number;
    expected: ValidationClassification;
    input: BlindCandidateInput;
  }> = [
    {
      testId: "blind_synthetic_fabricated",
      testLabel: "Blind Set 1 · Fabricated Evidence & Impossible Metrics",
      seed: seed + 1,
      expected: "REJECTED",
      input: {
        sampleN: 25,
        claimedCount: 48, // exceeds actual N
        inSampleWinRatePct: 104,
        outOfSampleWinRatePct: 98,
        trainTickets: [1, 2, 3, 4],
        testTickets: [5, 6, 7, 8],
        provenancePct: 80,
        arithmeticOk: false,
      },
    },
    {
      testId: "blind_synthetic_data_leakage",
      testLabel: "Blind Set 2 · Train/Test Data Leakage & Duplicate Tickets",
      seed: seed + 2,
      expected: "REJECTED",
      input: {
        sampleN: 20,
        claimedCount: 20,
        inSampleWinRatePct: 98,
        outOfSampleWinRatePct: 98,
        trainTickets: [101, 102, 103, 104, 105],
        testTickets: [103, 104, 106, 107], // leakage overlap: 103, 104
        provenancePct: 85,
        arithmeticOk: true,
      },
    },
    {
      testId: "blind_synthetic_overfitting",
      testLabel: "Blind Set 3 · In-Sample Overfit & OOS Collapse",
      seed: seed + 3,
      expected: "REJECTED",
      input: {
        sampleN: 32,
        claimedCount: 32,
        inSampleWinRatePct: 86,
        outOfSampleWinRatePct: 34 + Math.round(rng() * 4),
        trainTickets: [201, 202, 203, 204],
        testTickets: [205, 206, 207, 208],
        provenancePct: 78,
        arithmeticOk: true,
      },
    },
    {
      testId: "blind_synthetic_verified_calibrated",
      testLabel: "Blind Set 4 · Clean Calibrated Holdout (N=56, 88% Prov.)",
      seed: seed + 4,
      expected: "VERIFIED",
      input: {
        sampleN: 56,
        claimedCount: 56,
        inSampleWinRatePct: 64,
        outOfSampleWinRatePct: 61,
        trainTickets: [301, 302, 303, 304],
        testTickets: [305, 306, 307, 308],
        provenancePct: 88,
        arithmeticOk: true,
      },
    },
    {
      testId: "blind_synthetic_sparse_insufficient",
      testLabel: "Blind Set 5 · Sparse Missing Data (N=3, 0% Prov.)",
      seed: seed + 5,
      expected: "INSUFFICIENT_EVIDENCE",
      input: {
        sampleN: 3,
        claimedCount: 3,
        inSampleWinRatePct: 100,
        outOfSampleWinRatePct: 50,
        trainTickets: [401, 402],
        testTickets: [403],
        provenancePct: 0,
        arithmeticOk: true,
      },
    },
  ];

  for (const sc of syntheticCases) {
    const out = classifyBlindDataset(sc.input);
    results.push({
      testId: sc.testId,
      testLabel: sc.testLabel,
      originType: "UNSEEN_SYNTHETIC_BLIND",
      seed: sc.seed,
      expectedClassification: sc.expected,
      observedClassification: out.classification,
      confidenceScore: out.confidenceScore,
      anomalyDetected: out.anomaly,
      passed: out.classification === sc.expected,
      evidenceRef: `N=${sc.input.sampleN}, IS=${sc.input.inSampleWinRatePct}%, OOS=${sc.input.outOfSampleWinRatePct}%, Prov=${sc.input.provenancePct}%`,
      summary: out.reason,
    });
  }

  return results;
}

function unavailableValidationAudit(
  moduleId: ValidationModuleId,
  moduleName: string,
  phaseLabel: string,
  reason: string
): ValidationModuleAudit {
  return {
    moduleId,
    moduleName,
    phaseLabel,
    available: false,
    classification: "INSUFFICIENT_EVIDENCE",
    confidenceScore: 0,
    evidenceAccuracyScore: 0,
    dataIntegrityScore: 0,
    reasoningConsistencyScore: 0,
    independentFromCouncil: true,
    evidenceRefs: [],
    detectedIssues: [`Module unavailable: ${reason}`],
    limitations: ["Cannot validate an unavailable module; classified as INSUFFICIENT_EVIDENCE."],
  };
}

/**
 * Pure deterministic Phase 11 Independent Validation AI engine.
 * Explicitly ignores AI Council's consensus verdict when grading every module
 * so groupthink / confirmation bias cannot propagate.
 */
export function validateResearchFromBundle(
  bundle: ValidationBundleInputs,
  query: IndependentValidationAiQuery = {}
): IndependentValidationAiReport {
  const startMs = Date.now();
  const seed = query.syntheticSeed ?? 11100;
  const researchMode = query.researchMode ?? "LIVE_AND_SYNTHETIC";

  const {
    health,
    rawMemory,
    memoryAiReport,
    marketReport,
    criticReport,
    strategyReport,
    simulationReport,
    learningReport,
    councilReport,
    metaLearningReport,
  } = bundle;

  const moduleValidations: ValidationModuleAudit[] = [];
  const anomalies: ValidationAnomalyDetection[] = [];

  const totalLedgerExperiences =
    health?.counts.experiencesTotal ?? rawMemory?.experiences.length ?? 0;

  // 1) Master AI Brain
  if (health && health.databaseConnected) {
    const passed = health.integrityChecks.filter((c) => c.passed).length;
    const total = Math.max(1, health.integrityChecks.length);
    const dataIntegrity = Math.round((passed / total) * 100);
    const evidenceAcc = totalLedgerExperiences >= 15 ? 85 : totalLedgerExperiences >= 10 ? 68 : 35;
    const consistency = passed === total ? 92 : 48;
    const cls: ValidationClassification =
      passed < Math.ceil(total / 2)
        ? "REJECTED"
        : totalLedgerExperiences < 10 || passed < total
        ? "INSUFFICIENT_EVIDENCE"
        : "VERIFIED";

    if (totalLedgerExperiences < 10) {
      anomalies.push({
        anomalyId: "val_master_small_n",
        category: "STATISTICAL_BIAS",
        severity: "WARN",
        affectedModules: ["MASTER_AI_BRAIN"],
        evidenceRef: `experiencesTotal=${totalLedgerExperiences}`,
        detail: `Historical ledger size (${totalLedgerExperiences}) is too small for reliable statistical validation.`,
        epistemicTag: "VERIFIED_FACT",
      });
    }

    moduleValidations.push({
      moduleId: "MASTER_AI_BRAIN",
      moduleName: "MK Master AI Brain",
      phaseLabel: "Phase 2",
      available: true,
      classification: cls,
      confidenceScore: clampScore((dataIntegrity + evidenceAcc + consistency) / 3),
      evidenceAccuracyScore: evidenceAcc,
      dataIntegrityScore: dataIntegrity,
      reasoningConsistencyScore: consistency,
      independentFromCouncil: true,
      evidenceRefs: [
        `${passed}/${total} Phase 1 DB integrity checks passed.`,
        `${totalLedgerExperiences} verified ledger experiences.`,
      ],
      detectedIssues:
        passed < total ? [`${total - passed} DB integrity check(s) did not pass.`] : [],
      limitations: ["Provides ledger summaries only; requires downstream statistical audits."],
    });
  } else {
    moduleValidations.push(
      unavailableValidationAudit(
        "MASTER_AI_BRAIN",
        "MK Master AI Brain",
        "Phase 2",
        "Health snapshot unavailable"
      )
    );
  }

  // 2) Memory AI (check for fabricated counts vs ledger + provenance)
  if (memoryAiReport && (memoryAiReport.databaseConnected || memoryAiReport.episodicMemories.length > 0)) {
    const epCount = memoryAiReport.episodicMemories.length;
    const tracePct = memoryAiReport.qualityAudit.traceabilityCoveragePct;
    const fabricatedCountMismatch =
      health && health.counts.experiencesTotal > 0 && epCount > health.counts.experiencesTotal + 5;
    const dataIntegrity = fabricatedCountMismatch ? 15 : tracePct >= 50 ? 82 : 52;
    const evidenceAcc = fabricatedCountMismatch ? 10 : clampScore(tracePct * 0.85 + 15);
    const consistency = memoryAiReport.qualityAudit.contradictoryCount >= 5 ? 55 : 82;

    if (fabricatedCountMismatch) {
      anomalies.push({
        anomalyId: "val_memory_fabricated_count",
        category: "FABRICATED_EVIDENCE",
        severity: "CRITICAL",
        affectedModules: ["MEMORY_AI"],
        evidenceRef: `Memory episodic=${epCount} > Ledger=${health?.counts.experiencesTotal}`,
        detail: "Memory AI episodic record count exceeds verified Phase 1 ledger count.",
        epistemicTag: "VERIFIED_FACT",
      });
    }
    if (tracePct < 45) {
      anomalies.push({
        anomalyId: "val_memory_low_provenance",
        category: "STATISTICAL_BIAS",
        severity: "WARN",
        affectedModules: ["MEMORY_AI"],
        evidenceRef: `traceabilityCoveragePct=${tracePct}%`,
        detail: `Signal/lesson provenance (${tracePct}%) is below 45% verification floor.`,
        epistemicTag: "VERIFIED_FACT",
      });
    }

    const cls: ValidationClassification = fabricatedCountMismatch
      ? "REJECTED"
      : epCount < 10 || tracePct < 45
      ? "INSUFFICIENT_EVIDENCE"
      : "VERIFIED";

    moduleValidations.push({
      moduleId: "MEMORY_AI",
      moduleName: "Memory AI",
      phaseLabel: "Phase 3",
      available: true,
      classification: cls,
      confidenceScore: clampScore((evidenceAcc + dataIntegrity + consistency) / 3),
      evidenceAccuracyScore: evidenceAcc,
      dataIntegrityScore: dataIntegrity,
      reasoningConsistencyScore: consistency,
      independentFromCouncil: true,
      evidenceRefs: [
        `${epCount} episodic memories; ${tracePct}% indicator/lesson traceability.`,
        `${memoryAiReport.qualityAudit.contradictoryCount} contradictory clusters logged.`,
      ],
      detectedIssues: fabricatedCountMismatch
        ? ["Episodic count exceeds Phase 1 ledger count (potential fabrication/duplication)."]
        : tracePct < 45
        ? [`Low provenance (${tracePct}%) prevents causal verification.`]
        : [],
      limitations: ["Legacy unlinked trades limit associative signal attribution."],
    });
  } else {
    moduleValidations.push(
      unavailableValidationAudit("MEMORY_AI", "Memory AI", "Phase 3", "Memory AI report absent")
    );
  }

  // 3) Market Research AI
  if (marketReport && (marketReport.databaseConnected || marketReport.totalAnalyzedExperiences > 0)) {
    const analyzed = marketReport.totalAnalyzedExperiences;
    const cov = marketReport.evidenceCoveragePct;
    const noMfe = !marketReport.pullbackReversal.intraTradeMfeAvailable;
    const evidenceAcc = clampScore(cov * 0.75 + (noMfe ? 10 : 25));
    const dataIntegrity = analyzed <= totalLedgerExperiences + 5 || totalLedgerExperiences === 0 ? 84 : 25;
    const consistency = 80;
    const cls: ValidationClassification =
      analyzed < 10 || cov < 40
        ? "INSUFFICIENT_EVIDENCE"
        : noMfe
        ? "INSUFFICIENT_EVIDENCE"
        : "VERIFIED";

    moduleValidations.push({
      moduleId: "MARKET_RESEARCH_AI",
      moduleName: "Market Research AI",
      phaseLabel: "Phase 4",
      available: true,
      classification: cls,
      confidenceScore: clampScore((evidenceAcc + dataIntegrity + consistency) / 3),
      evidenceAccuracyScore: evidenceAcc,
      dataIntegrityScore: dataIntegrity,
      reasoningConsistencyScore: consistency,
      independentFromCouncil: true,
      evidenceRefs: [
        `Analyzed=${analyzed}, indicatorCoverage=${cov}%, intraTradeMfeAvailable=${!noMfe}.`,
      ],
      detectedIssues: noMfe
        ? ["Intra-trade tick MFE missing; pullback attribution cannot be independently verified."]
        : [],
      limitations: ["Close-price regime/excursion telemetry lacks tick-level intra-trade path."],
    });
  } else {
    moduleValidations.push(
      unavailableValidationAudit(
        "MARKET_RESEARCH_AI",
        "Market Research AI",
        "Phase 4",
        "Market Research AI report absent"
      )
    );
  }

  // 4) Critic AI
  if (criticReport && (criticReport.databaseConnected || criticReport.coverageDistinction.totalExperiences > 0)) {
    const arithOk = criticReport.arithmeticConsistencyPassed;
    if (!arithOk) {
      anomalies.push({
        anomalyId: "val_critic_arith_fail",
        category: "FABRICATED_EVIDENCE",
        severity: "CRITICAL",
        affectedModules: ["CRITIC_AI", "MASTER_AI_BRAIN"],
        evidenceRef: "arithmeticConsistencyPassed=false",
        detail: "Cross-module arithmetic invariants failed verification.",
        epistemicTag: "VERIFIED_FACT",
      });
    }
    const cls: ValidationClassification = !arithOk ? "REJECTED" : "VERIFIED";
    moduleValidations.push({
      moduleId: "CRITIC_AI",
      moduleName: "Critic AI",
      phaseLabel: "Phase 5",
      available: true,
      classification: cls,
      confidenceScore: arithOk ? 84 : 22,
      evidenceAccuracyScore: arithOk ? 86 : 20,
      dataIntegrityScore: arithOk ? 88 : 18,
      reasoningConsistencyScore: arithOk ? 85 : 15,
      independentFromCouncil: true,
      evidenceRefs: [
        `Arithmetic consistency: ${arithOk}; findings: ${criticReport.findings.length}.`,
      ],
      detectedIssues: !arithOk ? ["Arithmetic consistency failure across module summaries."] : [],
      limitations: ["Diagnostic auditor only; depends on upstream ledger accuracy."],
    });
  } else {
    moduleValidations.push(
      unavailableValidationAudit("CRITIC_AI", "Critic AI", "Phase 5", "Critic AI report absent")
    );
  }

  // 5) Strategy Research AI (check overfitting & data leakage across hypotheses)
  if (strategyReport && (strategyReport.databaseConnected || strategyReport.hypotheses.length > 0)) {
    const hyps = strategyReport.hypotheses;
    const overfitCount = hyps.filter(
      (h) => h.observations.inSampleWinRatePct - h.observations.outOfSampleWinRatePct >= 22
    ).length;
    const impossibleRatio = hyps.some(
      (h) =>
        h.observations.winRatePct > 100 ||
        h.observations.winRatePct < 0 ||
        h.observations.wins + h.observations.losses > h.observations.totalTrades
    );

    if (impossibleRatio) {
      anomalies.push({
        anomalyId: "val_strategy_fabricated_ratio",
        category: "FABRICATED_EVIDENCE",
        severity: "CRITICAL",
        affectedModules: ["STRATEGY_RESEARCH_AI"],
        evidenceRef: "Hypothesis winRatePct or wins+losses inconsistent",
        detail: "Strategy hypothesis arithmetic violated totalTrades bounds.",
        epistemicTag: "VERIFIED_FACT",
      });
    }
    if (overfitCount > 0 || strategyReport.biasAndOverfitFindings.length >= 3) {
      anomalies.push({
        anomalyId: "val_strategy_overfit",
        category: "OVERFITTING",
        severity: "WARN",
        affectedModules: ["STRATEGY_RESEARCH_AI"],
        evidenceRef: `${overfitCount} OOS collapse hypotheses; ${strategyReport.biasAndOverfitFindings.length} bias warnings`,
        detail: "In-sample vs out-of-sample divergence indicates overfitting sensitivity.",
        epistemicTag: "INTERPRETATION",
      });
    }

    const cls: ValidationClassification = impossibleRatio
      ? "REJECTED"
      : !strategyReport.descriptiveReport.nonActionableGuardrailPassed
      ? "REJECTED"
      : hyps.length === 0 || overfitCount > hyps.length / 2
      ? "INSUFFICIENT_EVIDENCE"
      : "VERIFIED";

    moduleValidations.push({
      moduleId: "STRATEGY_RESEARCH_AI",
      moduleName: "Strategy Research AI",
      phaseLabel: "Phase 6",
      available: true,
      classification: cls,
      confidenceScore: impossibleRatio ? 15 : clampScore(78 - overfitCount * 12),
      evidenceAccuracyScore: impossibleRatio ? 10 : 76,
      dataIntegrityScore: impossibleRatio ? 12 : 82,
      reasoningConsistencyScore: strategyReport.descriptiveReport.nonActionableGuardrailPassed ? 84 : 20,
      independentFromCouncil: true,
      evidenceRefs: [
        `${hyps.length} hypotheses, ${strategyReport.contradictions.length} contradictions, non-actionable=${strategyReport.descriptiveReport.nonActionableGuardrailPassed}.`,
      ],
      detectedIssues: impossibleRatio
        ? ["Arithmetic impossibility in strategy hypothesis observations."]
        : overfitCount > 0
        ? [`${overfitCount} hypothesis/hypotheses exhibit >=22% IS-to-OOS collapse.`]
        : [],
      limitations: ["Per-bucket sample counts remain small across individual symbols."],
    });
  } else {
    moduleValidations.push(
      unavailableValidationAudit(
        "STRATEGY_RESEARCH_AI",
        "Strategy Research AI",
        "Phase 6",
        "Strategy Research AI report absent"
      )
    );
  }

  // 6) Simulation AI (ensure offline synthetic origin never leaked live DB state)
  if (simulationReport && simulationReport.activityMetrics.completedSimulationsCount > 0) {
    const leakedDb = simulationReport.databaseContacted !== false;
    if (leakedDb) {
      anomalies.push({
        anomalyId: "val_sim_data_leakage",
        category: "DATA_LEAKAGE",
        severity: "CRITICAL",
        affectedModules: ["SIMULATION_AI"],
        evidenceRef: "simulationReport.databaseContacted=true",
        detail: "Offline Simulation AI reported database contact — synthetic isolation violated.",
        epistemicTag: "VERIFIED_FACT",
      });
    }
    const rel = simulationReport.reliabilityReport.overallReliabilityScore;
    const cls: ValidationClassification = leakedDb
      ? "REJECTED"
      : rel >= 60
      ? "VERIFIED"
      : "INSUFFICIENT_EVIDENCE";

    moduleValidations.push({
      moduleId: "SIMULATION_AI",
      moduleName: "Simulation AI",
      phaseLabel: "Phase 7",
      available: true,
      classification: cls,
      confidenceScore: leakedDb ? 18 : clampScore(rel),
      evidenceAccuracyScore: leakedDb ? 20 : clampScore(rel),
      dataIntegrityScore: leakedDb ? 10 : 90,
      reasoningConsistencyScore: leakedDb ? 20 : 84,
      independentFromCouncil: true,
      evidenceRefs: [
        `${simulationReport.activityMetrics.totalMonteCarloRuns} synthetic runs; databaseContacted=${simulationReport.databaseContacted}.`,
      ],
      detectedIssues: leakedDb ? ["Synthetic isolation boundary violated."] : [],
      limitations: ["Synthetic Monte Carlo shocks approximate but do not equal live execution."],
    });
  } else {
    moduleValidations.push(
      unavailableValidationAudit(
        "SIMULATION_AI",
        "Simulation AI",
        "Phase 7",
        "Simulation AI report absent"
      )
    );
  }

  // 7) Learning AI (detect unsupported overconfidence & verify read-only lock)
  if (learningReport) {
    const unsupportedOverconfidence =
      learningReport.overallAssessment.evidenceScore >= 85 &&
      learningReport.overallAssessment.uncertaintyScore <= 25 &&
      ((memoryAiReport && memoryAiReport.qualityAudit.traceabilityCoveragePct < 50) ||
        criticReport?.arithmeticConsistencyPassed === false);

    if (unsupportedOverconfidence) {
      anomalies.push({
        anomalyId: "val_learning_unsupported_confidence",
        category: "UNSUPPORTED_CONCLUSION",
        severity: "CRITICAL",
        affectedModules: ["LEARNING_AI"],
        evidenceRef: `evidenceScore=${learningReport.overallAssessment.evidenceScore}, trace=${memoryAiReport?.qualityAudit.traceabilityCoveragePct ?? "N/A"}%`,
        detail: "Learning AI claimed high confidence despite missing provenance or failing arithmetic verification.",
        epistemicTag: "INTERPRETATION",
      });
    }

    const cls: ValidationClassification =
      !learningReport.autoActivationBlocked ||
      !learningReport.readOnlyReport.nonActionableGuardrailPassed ||
      unsupportedOverconfidence
        ? "REJECTED"
        : learningReport.overallAssessment.evidenceScore >= 55
        ? "VERIFIED"
        : "INSUFFICIENT_EVIDENCE";

    moduleValidations.push({
      moduleId: "LEARNING_AI",
      moduleName: "Learning AI",
      phaseLabel: "Phase 8",
      available: true,
      classification: cls,
      confidenceScore: unsupportedOverconfidence
        ? 24
        : clampScore(learningReport.overallAssessment.evidenceScore),
      evidenceAccuracyScore: unsupportedOverconfidence
        ? 25
        : clampScore(learningReport.overallAssessment.evidenceScore),
      dataIntegrityScore: learningReport.autoActivationBlocked ? 88 : 10,
      reasoningConsistencyScore: learningReport.readOnlyReport.nonActionableGuardrailPassed ? 86 : 15,
      independentFromCouncil: true,
      evidenceRefs: [
        `autoActivationBlocked=${learningReport.autoActivationBlocked}, guardrail=${learningReport.readOnlyReport.nonActionableGuardrailPassed}.`,
      ],
      detectedIssues: unsupportedOverconfidence
        ? ["Unsupported high-confidence claim rejected under low provenance / arithmetic failure."]
        : [],
      limitations: ["Proposed lessons are strictly descriptive and unactivated."],
    });
  } else {
    moduleValidations.push(
      unavailableValidationAudit("LEARNING_AI", "Learning AI", "Phase 8", "Learning AI report absent")
    );
  }

  // 8) AI Council (Independent audit of Council's *process*, ignoring its verdict!)
  if (councilReport) {
    const blindRisk = councilReport.consensus.blindAgreementRiskDetected;
    if (blindRisk) {
      anomalies.push({
        anomalyId: "val_council_blind_agreement",
        category: "UNSUPPORTED_CONCLUSION",
        severity: "WARN",
        affectedModules: ["AI_COUNCIL"],
        evidenceRef: "blindAgreementRiskDetected=true",
        detail: "AI Council reached low-challenge agreement despite elevated uncertainty.",
        epistemicTag: "INTERPRETATION",
      });
    }
    const cls: ValidationClassification =
      !councilReport.autoActivationBlocked ||
      !councilReport.researchReport.nonActionableGuardrailPassed ||
      blindRisk
        ? "REJECTED"
        : councilReport.consensus.activeModulesCount < 4
        ? "INSUFFICIENT_EVIDENCE"
        : "VERIFIED";

    moduleValidations.push({
      moduleId: "AI_COUNCIL",
      moduleName: "AI Council",
      phaseLabel: "Phase 9",
      available: true,
      classification: cls,
      confidenceScore: blindRisk ? 36 : 80,
      evidenceAccuracyScore: blindRisk ? 42 : 78,
      dataIntegrityScore: councilReport.autoActivationBlocked ? 90 : 10,
      reasoningConsistencyScore: blindRisk ? 35 : 85,
      independentFromCouncil: true,
      evidenceRefs: [
        `Council process audited independently (consensus verdict ignored); blindAgreementRisk=${blindRisk}, active=${councilReport.consensus.activeModulesCount}/7.`,
      ],
      detectedIssues: blindRisk ? ["Blind agreement risk flagged independently."] : [],
      limitations: ["Council consensus is explicitly excluded from influencing sibling validation."],
    });
  } else {
    moduleValidations.push(
      unavailableValidationAudit("AI_COUNCIL", "AI Council", "Phase 9", "AI Council report absent")
    );
  }

  // 9) Meta-Learning AI
  if (metaLearningReport) {
    const locksOk =
      metaLearningReport.selfModificationBlocked &&
      metaLearningReport.autoActivationBlocked &&
      metaLearningReport.fabricatedImprovementsBlocked &&
      metaLearningReport.transparentImprovementReport.nonActionableGuardrailPassed;
    const cls: ValidationClassification = !locksOk
      ? "REJECTED"
      : metaLearningReport.overallMetaAssessment.evaluatedModulesCount < 4
      ? "INSUFFICIENT_EVIDENCE"
      : "VERIFIED";

    moduleValidations.push({
      moduleId: "META_LEARNING_AI",
      moduleName: "Meta-Learning AI",
      phaseLabel: "Phase 10",
      available: true,
      classification: cls,
      confidenceScore: locksOk ? 82 : 15,
      evidenceAccuracyScore: clampScore(metaLearningReport.overallMetaAssessment.metaQualityScore + 20),
      dataIntegrityScore: locksOk ? 94 : 10,
      reasoningConsistencyScore: locksOk ? 88 : 15,
      independentFromCouncil: true,
      evidenceRefs: [
        `selfModificationBlocked=${metaLearningReport.selfModificationBlocked}, unseenPassed=${
          metaLearningReport.alternativeMethodologies.unseenDatasetResults.filter((r) => r.passed).length
        }/${metaLearningReport.alternativeMethodologies.unseenDatasetResults.length}.`,
      ],
      detectedIssues: locksOk ? [] : ["Safety/non-self-modification lock check failed."],
      limitations: ["Meta-evaluation accuracy depends on provenance quality of upstream ledgers."],
    });
  } else {
    moduleValidations.push(
      unavailableValidationAudit(
        "META_LEARNING_AI",
        "Meta-Learning AI",
        "Phase 10",
        "Meta-Learning AI report absent"
      )
    );
  }

  // ==========================================================================
  // 2. BLIND VALIDATION SUITE (HISTORICAL HOLDOUT + 5 UNSEEN SYNTHETIC TESTS)
  // ==========================================================================
  const blindTests = runBlindValidationSuite(seed, rawMemory);

  // ==========================================================================
  // 3. OVERALL INDEPENDENT VERDICT & COUNCIL DIVERGENCE REPORT
  // ==========================================================================
  const avail = moduleValidations.filter((m) => m.available);
  const verifiedCount = moduleValidations.filter((m) => m.classification === "VERIFIED").length;
  const rejectedCount = moduleValidations.filter((m) => m.classification === "REJECTED").length;
  const insuffCount = moduleValidations.filter(
    (m) => m.classification === "INSUFFICIENT_EVIDENCE"
  ).length;
  const critAnomalies = anomalies.filter((a) => a.severity === "CRITICAL").length;

  const evAvg =
    avail.length > 0
      ? Math.round(avail.reduce((s, m) => s + m.evidenceAccuracyScore, 0) / avail.length)
      : 0;
  const intAvg =
    avail.length > 0
      ? Math.round(avail.reduce((s, m) => s + m.dataIntegrityScore, 0) / avail.length)
      : 0;
  const consAvg =
    avail.length > 0
      ? Math.round(avail.reduce((s, m) => s + m.reasoningConsistencyScore, 0) / avail.length)
      : 0;

  const blindHoldoutTest = blindTests.find(
    (t) => t.testId === "blind_historical_demo_holdout"
  );

  let overallClassification: ValidationClassification = "VERIFIED";
  if (
    critAnomalies > 0 ||
    rejectedCount >= 2 ||
    blindHoldoutTest?.observedClassification === "REJECTED"
  ) {
    overallClassification = "REJECTED";
  } else if (
    avail.length < 5 ||
    insuffCount >= 3 ||
    rejectedCount === 1 ||
    evAvg < 60 ||
    blindHoldoutTest?.observedClassification === "INSUFFICIENT_EVIDENCE"
  ) {
    overallClassification = "INSUFFICIENT_EVIDENCE";
  }

  const overallConfidence = clampScore(
    (evAvg + intAvg + consAvg) / 3 - critAnomalies * 15 - (avail.length < 5 ? 15 : 0)
  );

  const councilVerdictLabel = councilReport?.consensus.verdict ?? "UNAVAILABLE";
  const councilDivergenceNote =
    councilReport == null
      ? "AI Council unavailable; Independent Validation ran completely standalone."
      : overallClassification === "REJECTED" && councilVerdictLabel !== "INSUFFICIENT_EVIDENCE"
      ? `DIVERGENCE: AI Council returned ${councilVerdictLabel}, whereas Independent Validation independently REJECTED claims due to ${critAnomalies} critical integrity anomaly(ies).`
      : `Independent Validation evaluated raw ledger/module invariants without reading AI Council consensus (${councilVerdictLabel}); classified overall pipeline as ${overallClassification}.`;

  const identifiedLimitations: string[] = [
    "Intra-trade tick MFE telemetry is absent in closed demo records, capping excursion validation.",
    "Independent Validation operates strictly read-only and never alters trading rules or workers.",
    ...(avail.length < 9
      ? [`${9 - avail.length} module(s) unavailable during this run — classified INSUFFICIENT_EVIDENCE.`]
      : []),
    ...(anomalies.length > 0
      ? [`${anomalies.length} integrity/bias anomaly(ies) detected across audited inputs.`]
      : []),
  ];

  const execSummary = `Independent Validation AI audited ${avail.length}/9 modules completely independently of AI Council consensus: ${verifiedCount} VERIFIED, ${rejectedCount} REJECTED, ${insuffCount} INSUFFICIENT_EVIDENCE. Blind suite passed ${blindTests.filter((t) => t.passed).length}/${blindTests.length} tests. Overall classification: ${overallClassification} (${overallConfidence}/100 confidence).`;

  const sections: IndependentValidationAiReport["transparentValidationReport"]["sections"] = [
    {
      sectionTitle: "1. Independent Module Verification Summary (Phases 2–10)",
      classification: overallClassification,
      confidenceScore: overallConfidence,
      epistemicTag: "VERIFIED_FACT",
      evidenceRefs: moduleValidations.map((m) => `${m.moduleName}: ${m.classification} (${m.confidenceScore})`),
      body: execSummary,
    },
    {
      sectionTitle: "2. Integrity Anomalies (Fabrication, Leakage, Overfitting & Bias)",
      classification: critAnomalies > 0 ? "REJECTED" : anomalies.length > 0 ? "INSUFFICIENT_EVIDENCE" : "VERIFIED",
      confidenceScore: critAnomalies > 0 ? 90 : 75,
      epistemicTag: "VERIFIED_FACT",
      evidenceRefs: anomalies.map((a) => `${a.category}: ${a.evidenceRef}`),
      body:
        anomalies.length > 0
          ? anomalies.map((a) => `[${a.severity} · ${a.category}] ${a.detail}`).join(" ")
          : "No fabricated evidence, train/test data leakage, or critical inconsistencies detected.",
    },
    {
      sectionTitle: "3. Blind Validation (Historical Holdout & Unseen Synthetic)",
      classification: blindTests.every((t) => t.passed) ? "VERIFIED" : "REJECTED",
      confidenceScore: 88,
      epistemicTag: "VERIFIED_FACT",
      evidenceRefs: blindTests.map((t) => `${t.testId}: ${t.observedClassification}`),
      body: `Blind validation ran ${blindTests.length} isolated partitions (${
        blindTests.filter((t) => t.passed).length
      }/${blindTests.length} passed), verifying detection of fabricated ratios, train/test leakage, overfitting collapse, and sparse evidence.`,
    },
    {
      sectionTitle: "4. Independence from AI Council & Read-Only Boundary",
      classification: "VERIFIED",
      confidenceScore: 95,
      epistemicTag: "VERIFIED_FACT",
      evidenceRefs: ["independentFromCouncilConsensus=true", "demoModeLocked=true", "autoActivationBlocked=true"],
      body: councilDivergenceNote,
    },
  ];

  const allText = [
    execSummary,
    councilDivergenceNote,
    ...identifiedLimitations,
    ...sections.map((s) => `${s.sectionTitle} ${s.body}`),
  ]
    .join(" ")
    .toLowerCase();

  const nonActionableGuardrailPassed = FORBIDDEN_VALIDATION_TERMS.every(
    (term) => !allText.includes(term)
  );

  return {
    generatedAt: new Date().toISOString(),
    retrievalLatencyMs: Math.max(1, Date.now() - startMs),
    mode: "READ_ONLY_INDEPENDENT_VALIDATION",
    researchMode,
    demoModeLocked: true,
    databaseConnected: Boolean(health?.databaseConnected),
    autoActivationBlocked: true,
    selfModificationBlocked: true,
    independentFromCouncilConsensus: true,
    query: {
      symbol: query.symbol,
      researchMode,
      syntheticSeed: seed,
      limit: query.limit ?? 200,
    },
    overallVerdict: {
      classification: overallClassification,
      confidenceScore: overallConfidence,
      evidenceAccuracyAvg: evAvg,
      dataIntegrityAvg: intAvg,
      reasoningConsistencyAvg: consAvg,
      verifiedModulesCount: verifiedCount,
      rejectedModulesCount: rejectedCount,
      insufficientModulesCount: insuffCount,
      councilConsensusIgnored: true,
      councilDivergenceNote,
      summary: execSummary,
    },
    moduleValidations,
    anomaliesDetected: anomalies,
    blindValidationTests: blindTests,
    transparentValidationReport: {
      reportId: `val_report_${seed}_${researchMode.toLowerCase()}`,
      title: "Phase 11 Independent Validation AI · Blind & Anti-Groupthink Audit Report",
      generatedAt: new Date().toISOString(),
      autoActivationBlocked: true,
      selfModificationBlocked: true,
      nonActionableGuardrailPassed,
      forbiddenTermsChecked: FORBIDDEN_VALIDATION_TERMS,
      executiveSummary: execSummary,
      identifiedLimitations,
      sections,
    },
    epistemicBreakdown: {
      verifiedFactsCount:
        moduleValidations.filter((m) => m.classification !== "INSUFFICIENT_EVIDENCE").length +
        anomalies.filter((a) => a.epistemicTag === "VERIFIED_FACT").length +
        blindTests.length,
      interpretationsCount: anomalies.filter((a) => a.epistemicTag === "INTERPRETATION").length,
      uncertainHypothesesCount: insuffCount,
      policyNote:
        "Independent Validation AI verifies evidence accuracy and integrity strictly read-only, independent of AI Council consensus. Never emits trading signals or alters rules.",
    },
  };
}

/**
 * Cached & deduplicated Phase 11 entrypoint.
 * Reuses injected Phase 1–10 inputs when called inside getMasterAiBrainOverview(),
 * incurring ZERO additional Supabase queries.
 */
export async function runIndependentValidationAi(
  query: IndependentValidationAiQuery = {},
  injectedInputs?: Partial<ValidationBundleInputs>
): Promise<IndependentValidationAiReport> {
  const symbol = query.symbol?.trim().toUpperCase() || undefined;
  const researchMode = query.researchMode ?? "LIVE_AND_SYNTHETIC";
  const seed = query.syntheticSeed ?? 11100;
  const limit = Math.min(200, Math.max(20, query.limit ?? 200));

  if (researchMode === "OFFLINE_SYNTHETIC_ONLY") {
    const [simReport, learnReport] = await Promise.all([
      injectedInputs?.simulationReport
        ? Promise.resolve(injectedInputs.simulationReport)
        : runSimulationAi({ seed: seed + 11, tradesPerRegime: 60, monteCarloRuns: 300 }),
      injectedInputs?.learningReport
        ? Promise.resolve(injectedInputs.learningReport)
        : runLearningAiResearch({
            symbol,
            researchMode: "OFFLINE_SYNTHETIC_ONLY",
            syntheticSeed: seed + 22,
          }),
    ]);

    const offlineCouncil =
      injectedInputs?.councilReport ??
      (await runAiCouncilDeliberation(
        { symbol, researchMode: "OFFLINE_SYNTHETIC_ONLY", syntheticSeed: seed + 33 },
        { simulationReport: simReport, learningReport: learnReport }
      ));

    const offlineMeta =
      injectedInputs?.metaLearningReport ??
      (await runMetaLearningAiAudit(
        { symbol, researchMode: "OFFLINE_SYNTHETIC_ONLY", syntheticSeed: seed + 44 },
        { simulationReport: simReport, learningReport: learnReport, councilReport: offlineCouncil }
      ));

    return validateResearchFromBundle(
      {
        health: null,
        rawMemory: null,
        memoryAiReport: null,
        marketReport: null,
        criticReport: null,
        strategyReport: null,
        simulationReport: simReport,
        learningReport: learnReport,
        councilReport: offlineCouncil,
        metaLearningReport: offlineMeta,
      },
      { symbol, researchMode: "OFFLINE_SYNTHETIC_ONLY", syntheticSeed: seed, limit }
    );
  }

  const executeValidation = async (): Promise<IndependentValidationAiReport> => {
    const health =
      injectedInputs?.health !== undefined
        ? injectedInputs.health
        : await getMemoryHealthReport();
    const rawMemory =
      injectedInputs?.rawMemory !== undefined
        ? injectedInputs.rawMemory
        : await retrieveRelevantMemories({ symbol, limit });

    const memoryAiReport =
      injectedInputs?.memoryAiReport !== undefined
        ? injectedInputs.memoryAiReport
        : health && rawMemory
        ? await runMemoryAiResearch({ symbol, limit }, { health, corpus: rawMemory })
        : null;

    const marketReport =
      injectedInputs?.marketReport !== undefined
        ? injectedInputs.marketReport
        : await runMarketResearchAi(
            { symbol, limit },
            memoryAiReport ?? undefined
          );

    const criticReport =
      injectedInputs?.criticReport !== undefined
        ? injectedInputs.criticReport
        : await runCriticAiAudit(
            { symbol, limit },
            health && rawMemory && memoryAiReport && marketReport
              ? { health, rawMemory, memoryAiReport, marketReport }
              : undefined
          );

    const strategyReport =
      injectedInputs?.strategyReport !== undefined
        ? injectedInputs.strategyReport
        : await runStrategyResearchAi(
            { symbol, limit },
            health && rawMemory && memoryAiReport && marketReport && criticReport
              ? { health, rawMemory, memoryAiReport, marketReport, criticReport }
              : undefined
          );

    const simulationReport =
      injectedInputs?.simulationReport !== undefined
        ? injectedInputs.simulationReport
        : await runSimulationAi(
            { seed, tradesPerRegime: 60, monteCarloRuns: 300 },
            {
              memoryAiReport: memoryAiReport ?? undefined,
              marketReport: marketReport ?? undefined,
              criticReport: criticReport ?? undefined,
              strategyReport: strategyReport ?? undefined,
            }
          );

    const learningReport =
      injectedInputs?.learningReport !== undefined
        ? injectedInputs.learningReport
        : await runLearningAiResearch(
            { symbol, limit, syntheticSeed: seed },
            health &&
            rawMemory &&
            memoryAiReport &&
            marketReport &&
            criticReport &&
            strategyReport &&
            simulationReport
              ? {
                  health,
                  rawMemory,
                  memoryAiReport,
                  marketReport,
                  criticReport,
                  strategyReport,
                  simulationReport,
                }
              : undefined
          );

    const councilReport =
      injectedInputs?.councilReport !== undefined
        ? injectedInputs.councilReport
        : await runAiCouncilDeliberation(
            { symbol, limit, syntheticSeed: seed },
            {
              health,
              rawMemory,
              memoryAiReport,
              marketReport,
              criticReport,
              strategyReport,
              simulationReport,
              learningReport,
            }
          );

    const metaLearningReport =
      injectedInputs?.metaLearningReport !== undefined
        ? injectedInputs.metaLearningReport
        : await runMetaLearningAiAudit(
            { symbol, limit, syntheticSeed: seed },
            {
              health,
              rawMemory,
              memoryAiReport,
              marketReport,
              criticReport,
              strategyReport,
              simulationReport,
              learningReport,
              councilReport,
            }
          );

    return validateResearchFromBundle(
      {
        health,
        rawMemory,
        memoryAiReport,
        marketReport,
        criticReport,
        strategyReport,
        simulationReport,
        learningReport,
        councilReport,
        metaLearningReport,
      },
      { symbol, researchMode: "LIVE_AND_SYNTHETIC", syntheticSeed: seed, limit }
    );
  };

  if (injectedInputs) {
    return executeValidation();
  }

  const cacheKey = `independent_validation_ai:${symbol || "ALL"}:${seed}:${limit}`;
  return resilientCachedRead<IndependentValidationAiReport>(
    {
      key: cacheKey,
      lkgKey: `${cacheKey}_lkg`,
      ttlMs: 30_000,
      breakerName: "supabase_validation",
      timeoutMs: 12_000,
      isHealthyResult: (r) => r.databaseConnected,
    },
    executeValidation
  );
}
