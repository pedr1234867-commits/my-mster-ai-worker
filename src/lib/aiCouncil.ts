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
import { resilientCachedRead } from "@/lib/resilienceEngine";
import type {
  AiCouncilQuery,
  AiCouncilReport,
  CouncilChallengeRecord,
  CouncilDisagreementItem,
  CouncilMemberAssessment,
  CouncilMemberStance,
  CouncilModuleId,
  CouncilResearchReport,
  CouncilSyntheticVerificationTest,
  CouncilVerdict,
  CriticAiReport,
  LearningAiReport,
  MarketResearchReport,
  MemoryAiResearchReport,
  MemoryHealthReport,
  MemoryRetrievalResult,
  SimulationAiReport,
  StrategyResearchReport,
} from "@/types/system";

/**
 * PHASE 9 — ADVANCED AI COUNCIL (Multi-Agent Read-Only Deliberation Board)
 *
 * - Connects all 7 cognitive modules: Master AI Brain, Memory AI, Market Research AI,
 *   Critic AI, Strategy Research AI, Simulation AI, and Learning AI.
 * - Independent per-module assessments, cross-module counterevidence challenges,
 *   evidence-weighted consensus, uncertainty scoring, and disagreement reporting.
 * - Prevents blind agreement, fabricated evidence, confirmation bias, and unsupported confidence.
 * - Returns INSUFFICIENT_EVIDENCE whenever reliable conclusions cannot be established.
 * - Strictly read-only educational reports; zero trading signals, zero rule activation.
 */

export interface AiCouncilInputBundle {
  health?: MemoryHealthReport | null;
  rawMemory?: MemoryRetrievalResult | null;
  memoryAiReport?: MemoryAiResearchReport | null;
  marketReport?: MarketResearchReport | null;
  criticReport?: CriticAiReport | null;
  strategyReport?: StrategyResearchReport | null;
  simulationReport?: SimulationAiReport | null;
  learningReport?: LearningAiReport | null;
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
  { label: "activate rule", regex: /\bactivate (?:trading )?rule\b/i },
  { label: "modify strategy", regex: /\bmodify (?:live )?strategy\b/i },
];

function clampScore(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

function round2(n: number): number {
  return Number(n.toFixed(2));
}

function unavailableMember(
  moduleId: CouncilModuleId,
  moduleName: string,
  phaseLabel: string,
  reason: string
): CouncilMemberAssessment {
  return {
    moduleId,
    moduleName,
    phaseLabel,
    available: false,
    stance: "MODULE_UNAVAILABLE",
    evidenceWeight: 0,
    rawEvidenceScore: 0,
    uncertaintyScore: 100,
    confidenceCapApplied: true,
    verifiedFactsCited: [],
    challengesRaised: [`Module unavailable during deliberation: ${reason}`],
    independentConclusion: `${moduleName} was unavailable or degraded; excluded from positive consensus weight.`,
  };
}

function stanceToNumeric(stance: CouncilMemberStance): number {
  if (stance === "RELIABLE_EVIDENCE") return 1;
  if (stance === "CAUTIOUS_MIXED") return 0.5;
  if (stance === "CHALLENGE_WEAK_EVIDENCE") return 0.15;
  return 0;
}

export function deliberateCouncilFromBundle(
  bundle: AiCouncilInputBundle,
  options: {
    symbol?: string;
    researchMode?: "LIVE_AND_SYNTHETIC" | "OFFLINE_SYNTHETIC_ONLY";
    syntheticSeed?: number;
    startedAt?: number;
    includeUnseenTests?: boolean;
  } = {}
): AiCouncilReport {
  const startedAt = options.startedAt ?? Date.now();
  const researchMode = options.researchMode ?? "LIVE_AND_SYNTHETIC";
  const syntheticSeed = options.syntheticSeed ?? 9090;
  const includeUnseenTests = options.includeUnseenTests ?? true;

  const {
    health,
    rawMemory,
    memoryAiReport,
    marketReport,
    criticReport,
    strategyReport,
    simulationReport,
    learningReport,
  } = bundle;

  const totalExperiences =
    health?.counts.experiencesTotal ?? rawMemory?.experiences.length ?? 0;

  // ==========================================================================
  // 1. INDEPENDENT PER-MODULE ASSESSMENTS (with Anti-Confidence-Inflation Caps)
  // ==========================================================================
  const members: CouncilMemberAssessment[] = [];

  // 1) Master AI Brain
  if (health && health.databaseConnected) {
    const passed = health.integrityChecks.filter((c) => c.passed).length;
    const totalChecks = Math.max(1, health.integrityChecks.length);
    const integrityRatio = passed / totalChecks;
    const sampleAdequate = totalExperiences >= 15;
    let score = clampScore(integrityRatio * 65 + (sampleAdequate ? 25 : Math.min(20, totalExperiences * 2)));
    let capApplied = false;
    if (totalExperiences < 10) {
      score = Math.min(score, 42);
      capApplied = true;
    }
    const uncertainty = clampScore(100 - score + (sampleAdequate ? 0 : 18));
    const stance: CouncilMemberStance =
      totalExperiences < 10 || passed < totalChecks - 1
        ? "INSUFFICIENT_EVIDENCE"
        : passed === totalChecks && sampleAdequate
        ? "RELIABLE_EVIDENCE"
        : "CAUTIOUS_MIXED";

    members.push({
      moduleId: "MASTER_AI_BRAIN",
      moduleName: "MK Master AI Brain",
      phaseLabel: "Phase 2",
      available: true,
      stance,
      evidenceWeight: round2((score / 100) * (sampleAdequate ? 1.0 : 0.6)),
      rawEvidenceScore: score,
      uncertaintyScore: uncertainty,
      confidenceCapApplied: capApplied,
      verifiedFactsCited: [
        `${passed}/${totalChecks} Phase 1 integrity checks passed.`,
        `${totalExperiences} indexed closed demo experiences in ai_memory_experiences.`,
      ],
      challengesRaised:
        totalExperiences < 15
          ? [`Sample size (${totalExperiences}) limits strong statistical generalization.`]
          : [],
      independentConclusion:
        stance === "INSUFFICIENT_EVIDENCE"
          ? `Insufficient historical volume (${totalExperiences} experiences) or failing DB integrity checks.`
          : `Phase 1/2 ledger verified (${passed}/${totalChecks} integrity checks) across ${totalExperiences} closed demo trades.`,
    });
  } else {
    members.push(
      unavailableMember(
        "MASTER_AI_BRAIN",
        "MK Master AI Brain",
        "Phase 2",
        "Database/Health snapshot unavailable"
      )
    );
  }

  // 2) Memory AI
  if (memoryAiReport && memoryAiReport.episodicMemories.length >= 0 && (memoryAiReport.databaseConnected || memoryAiReport.episodicMemories.length > 0)) {
    const episodicN = memoryAiReport.episodicMemories.length;
    const tracePct = memoryAiReport.qualityAudit.traceabilityCoveragePct;
    const signalCovPct = memoryAiReport.qualityAudit.signalCoveragePct ?? tracePct;
    const contradictions = memoryAiReport.qualityAudit.contradictoryCount;
    const clustersCount = Math.max(1, memoryAiReport.semanticClusters.length);
    const contradictionRatio = contradictions / clustersCount;
    let score = clampScore(
      35 + tracePct * 0.45 + Math.min(20, episodicN * 0.6) - Math.min(18, contradictions * 2)
    );
    let capApplied = false;
    if (tracePct < 45 || episodicN < 8) {
      score = Math.min(score, 46);
      capApplied = true;
    }
    const uncertainty = clampScore(
      Math.max(20, 95 - tracePct * 0.55 + Math.min(24, contradictions * 2.5))
    );
    const stance: CouncilMemberStance =
      episodicN < 5
        ? "INSUFFICIENT_EVIDENCE"
        : tracePct < 45 || contradictionRatio > 0.55
        ? "CHALLENGE_WEAK_EVIDENCE"
        : tracePct >= 75 && contradictions <= 1
        ? "RELIABLE_EVIDENCE"
        : "CAUTIOUS_MIXED";

    members.push({
      moduleId: "MEMORY_AI",
      moduleName: "Memory AI",
      phaseLabel: "Phase 3",
      available: true,
      stance,
      evidenceWeight: round2((score / 100) * (tracePct >= 50 ? 1.0 : 0.65)),
      rawEvidenceScore: score,
      uncertaintyScore: uncertainty,
      confidenceCapApplied: capApplied,
      verifiedFactsCited: [
        `${episodicN} episodic records; ${tracePct}% trade/lesson traceability (${signalCovPct}% signal snapshot coverage).`,
        `${contradictions} contradictory (symbol, side, strategy) clusters detected.`,
      ],
      challengesRaised: [
        ...(signalCovPct < 75
          ? [`Incomplete signal snapshot provenance (${signalCovPct}% signal-matched) prevents blind indicator causal claims.`]
          : []),
        ...(contradictions > 0
          ? [`${contradictions} identical pair/side/strategy cluster(s) produced both WIN and LOSS outcomes.`]
          : []),
      ],
      independentConclusion:
        stance === "CHALLENGE_WEAK_EVIDENCE"
          ? `Challenges deterministic conclusions due to ${tracePct}% traceability and ${contradictions} contradictory cluster(s).`
          : `Episodic recall grounded in ${episodicN} verified records with ${tracePct}% provenance.`,
    });
  } else {
    members.push(unavailableMember("MEMORY_AI", "Memory AI", "Phase 3", "Memory AI report missing"));
  }

  // 3) Market Research AI
  if (marketReport && (marketReport.databaseConnected || marketReport.totalAnalyzedExperiences > 0)) {
    const analyzed = marketReport.totalAnalyzedExperiences;
    const covPct = marketReport.evidenceCoveragePct;
    const unreachablePct =
      marketReport.profitProtectionResearch.currentPolicyObserved.unreachablePct;
    let score = clampScore(30 + covPct * 0.5 + Math.min(20, analyzed * 0.4));
    let capApplied = false;
    if (analyzed < 10 || covPct < 45) {
      score = Math.min(score, 48);
      capApplied = true;
    }
    // Always cap certainty when intra-trade tick MFE is unavailable
    if (!marketReport.pullbackReversal.intraTradeMfeAvailable) {
      score = Math.min(score, 74);
      capApplied = true;
    }
    const uncertainty = clampScore(Math.max(25, 100 - covPct * 0.6 + (analyzed < 10 ? 20 : 0)));
    const stance: CouncilMemberStance =
      analyzed < 6
        ? "INSUFFICIENT_EVIDENCE"
        : covPct < 45
        ? "CHALLENGE_WEAK_EVIDENCE"
        : "CAUTIOUS_MIXED";

    members.push({
      moduleId: "MARKET_RESEARCH_AI",
      moduleName: "Market Research AI",
      phaseLabel: "Phase 4",
      available: true,
      stance,
      evidenceWeight: round2((score / 100) * (covPct >= 45 ? 0.9 : 0.6)),
      rawEvidenceScore: score,
      uncertaintyScore: uncertainty,
      confidenceCapApplied: capApplied,
      verifiedFactsCited: [
        `Analyzed ${analyzed} trades (${covPct}% indicator coverage); intra-trade MFE unavailable.`,
        `${unreachablePct}% of planned 2R TPs sit below $10 profit-lock threshold.`,
      ],
      challengesRaised: [
        "Missing intra-trade tick MFE telemetry prevents exact pullback-reversal timing attribution.",
        ...(unreachablePct >= 50
          ? [`${unreachablePct}% profit-lock unreachability challenges fixed-$10 protection assumptions.`]
          : []),
      ],
      independentConclusion: `Market structure research across ${analyzed} trades remains cautious (${covPct}% indicator coverage; tick MFE absent).`,
    });
  } else {
    members.push(
      unavailableMember(
        "MARKET_RESEARCH_AI",
        "Market Research AI",
        "Phase 4",
        "Market Research AI report missing"
      )
    );
  }

  // 4) Critic AI (Independent Skeptic)
  if (criticReport && (criticReport.databaseConnected || criticReport.coverageDistinction.totalExperiences > 0)) {
    const cScore = criticReport.overallResearchConfidence.score;
    const arithOk = criticReport.arithmeticConsistencyPassed;
    const critCount = criticReport.findings.filter((f) => f.severity === "CRITICAL").length;
    const warnCount = criticReport.findings.filter((f) => f.severity === "WARN").length;
    const fullProvPct = criticReport.coverageDistinction.fullEndToEndProvenancePct;

    let effScore = arithOk ? cScore : Math.min(cScore, 28);
    let capApplied = !arithOk || fullProvPct < 50;
    if (fullProvPct < 50) effScore = Math.min(effScore, 64);

    const uncertainty = clampScore(Math.max(25, 100 - effScore + critCount * 15 + warnCount * 4));
    const stance: CouncilMemberStance =
      !arithOk || critCount > 0 || effScore < 45
        ? "CHALLENGE_WEAK_EVIDENCE"
        : effScore >= 75 && warnCount === 0
        ? "RELIABLE_EVIDENCE"
        : "CAUTIOUS_MIXED";

    members.push({
      moduleId: "CRITIC_AI",
      moduleName: "Critic AI",
      phaseLabel: "Phase 5",
      available: true,
      stance,
      evidenceWeight: round2(Math.max(0.35, effScore / 100)),
      rawEvidenceScore: effScore,
      uncertaintyScore: uncertainty,
      confidenceCapApplied: capApplied,
      verifiedFactsCited: [
        `Critic confidence ${effScore}/100 (${criticReport.overallResearchConfidence.band}); arithmetic consistency: ${arithOk}.`,
        `Full end-to-end provenance: ${fullProvPct}%; ${critCount} critical / ${warnCount} warn findings.`,
      ],
      challengesRaised: [
        ...(!arithOk ? ["CRITICAL: Arithmetic consistency check failed across module summaries."] : []),
        ...criticReport.counterevidenceChallenges
          .slice(0, 3)
          .map((ch) => `${ch.claimSource}: ${ch.alternativeHypothesis}`),
      ],
      independentConclusion:
        stance === "CHALLENGE_WEAK_EVIDENCE"
          ? `Critic challenges confidence (${effScore}/100): arithmetic=${arithOk}, critical=${critCount}, provenance=${fullProvPct}%.`
          : `Critic permits cautious interpretation (${effScore}/100) with ${warnCount} active warning(s) and ${criticReport.counterevidenceChallenges.length} counterevidence challenge(s).`,
    });
  } else {
    members.push(unavailableMember("CRITIC_AI", "Critic AI", "Phase 5", "Critic AI report missing"));
  }

  // 5) Strategy Research AI
  if (strategyReport && (strategyReport.databaseConnected || strategyReport.hypotheses.length > 0)) {
    const hypCount = strategyReport.hypotheses.length;
    const insuffCount = strategyReport.hypotheses.filter(
      (h) => h.uncertaintyLabel === "HIGH_UNCERTAINTY"
    ).length;
    const contrCount = strategyReport.contradictions.length;
    const biasCount = strategyReport.biasAndOverfitFindings.length;
    const bestBench = Math.max(
      0,
      ...strategyReport.syntheticMethodologyComparison.scorecards.map((s) => s.accuracyPct)
    );

    const complexityPenalty = Math.min(22, biasCount * 1.2 + contrCount * 1.5);
    let score = clampScore(
      52 +
        (bestBench > 0 ? (bestBench - 50) * 0.45 : 0) -
        complexityPenalty -
        (hypCount > 0 ? (insuffCount / hypCount) * 16 : 15)
    );
    let capApplied = false;
    if (
      hypCount === 0 ||
      (hypCount > 0 && insuffCount / hypCount > 0.7) ||
      criticReport?.arithmeticConsistencyPassed === false ||
      (memoryAiReport && memoryAiReport.qualityAudit.traceabilityCoveragePct < 45)
    ) {
      score = Math.min(score, 48);
      capApplied = true;
    }
    const uncertainty = clampScore(
      Math.max(30, 44 + Math.min(36, biasCount * 1.5 + contrCount * 2))
    );
    const stance: CouncilMemberStance =
      hypCount === 0
        ? "INSUFFICIENT_EVIDENCE"
        : (hypCount > 0 && insuffCount / hypCount > 0.65) || contrCount >= 12
        ? "CHALLENGE_WEAK_EVIDENCE"
        : "CAUTIOUS_MIXED";

    members.push({
      moduleId: "STRATEGY_RESEARCH_AI",
      moduleName: "Strategy Research AI",
      phaseLabel: "Phase 6",
      available: true,
      stance,
      evidenceWeight: round2((score / 100) * 0.9),
      rawEvidenceScore: score,
      uncertaintyScore: uncertainty,
      confidenceCapApplied: capApplied,
      verifiedFactsCited: [
        `${hypCount} descriptive hypotheses (${insuffCount} high-uncertainty), ${contrCount} contradictions, ${biasCount} bias warnings.`,
        `Synthetic methodology benchmark top accuracy: ${bestBench}%.`,
      ],
      challengesRaised: [
        ...strategyReport.biasAndOverfitFindings
          .slice(0, 2)
          .map((b) => `${b.category}: ${b.detail}`),
        ...strategyReport.contradictions
          .slice(0, 2)
          .map((c) => `${c.contradictionType}: ${c.observationSummary}`),
      ],
      independentConclusion: `Flags ${biasCount} bias/overfit risk(s) and ${contrCount} contradiction(s); rejects actionable edge claims.`,
    });
  } else {
    members.push(
      unavailableMember(
        "STRATEGY_RESEARCH_AI",
        "Strategy Research AI",
        "Phase 6",
        "Strategy Research AI report missing"
      )
    );
  }

  // 6) Simulation AI
  if (simulationReport && simulationReport.activityMetrics.completedSimulationsCount > 0) {
    const relScore = simulationReport.reliabilityReport.overallReliabilityScore;
    const survived = simulationReport.activityMetrics.stressTestsSurvived;
    const totalStress = Math.max(1, simulationReport.activityMetrics.stressTestsExecuted);
    const weaknesses = simulationReport.weaknesses.length;
    const score = clampScore(
      relScore * 0.8 + (survived / totalStress) * 20 - Math.min(16, weaknesses * 1.5)
    );
    const uncertainty = clampScore(
      Math.max(25, 100 - relScore + Math.min(20, weaknesses * 2))
    );
    const stance: CouncilMemberStance =
      survived < Math.ceil(totalStress / 2)
        ? "CHALLENGE_WEAK_EVIDENCE"
        : relScore >= 75 && weaknesses <= 2
        ? "RELIABLE_EVIDENCE"
        : "CAUTIOUS_MIXED";

    members.push({
      moduleId: "SIMULATION_AI",
      moduleName: "Simulation AI",
      phaseLabel: "Phase 7",
      available: true,
      stance,
      // Offline synthetic simulation gets capped weight vs verified live facts
      evidenceWeight: round2((score / 100) * 0.75),
      rawEvidenceScore: score,
      uncertaintyScore: uncertainty,
      confidenceCapApplied: true,
      verifiedFactsCited: [
        `${simulationReport.activityMetrics.totalMonteCarloRuns} synthetic Monte Carlo runs; ${survived}/${totalStress} stress tests survived.`,
        `Reliability score: ${relScore}/100 (capped weight: synthetic origin).`,
      ],
      challengesRaised: simulationReport.weaknesses
        .slice(0, 3)
        .map((w) => `${w.category} (${w.targetScenario}): ${w.detail}`),
      independentConclusion: `Synthetic stress tests survived ${survived}/${totalStress} perturbations; flags ${weaknesses} tail/slippage weakness(es).`,
    });
  } else {
    members.push(
      unavailableMember("SIMULATION_AI", "Simulation AI", "Phase 7", "Simulation AI report missing")
    );
  }

  // 7) Learning AI
  if (learningReport) {
    const evScore = learningReport.overallAssessment.evidenceScore;
    const uncScore = learningReport.overallAssessment.uncertaintyScore;
    const freshPct = learningReport.overallAssessment.knowledgeFreshnessPct;
    const unseenPassed = learningReport.unseenSyntheticTests.filter((t) => t.passed).length;
    const unseenTotal = Math.max(1, learningReport.unseenSyntheticTests.length);
    let score = clampScore(evScore * 0.75 + (unseenPassed / unseenTotal) * 25);
    let learningCapApplied = learningReport.autoActivationBlocked;
    if (
      criticReport?.arithmeticConsistencyPassed === false ||
      (memoryAiReport && memoryAiReport.qualityAudit.traceabilityCoveragePct < 45)
    ) {
      score = Math.min(score, 45);
      learningCapApplied = true;
    }
    const stance: CouncilMemberStance =
      unseenPassed < unseenTotal || evScore < 45 || criticReport?.arithmeticConsistencyPassed === false
        ? "CHALLENGE_WEAK_EVIDENCE"
        : uncScore >= 65 || freshPct < 70
        ? "CAUTIOUS_MIXED"
        : "RELIABLE_EVIDENCE";

    members.push({
      moduleId: "LEARNING_AI",
      moduleName: "Learning AI",
      phaseLabel: "Phase 8",
      available: true,
      stance,
      evidenceWeight: round2((score / 100) * 0.85),
      rawEvidenceScore: score,
      uncertaintyScore: uncScore,
      confidenceCapApplied: learningCapApplied,
      verifiedFactsCited: [
        `${learningReport.recurringMistakes.length} recurring mistakes, ${learningReport.contradictoryObservations.length} contradictions, ${learningReport.outdatedKnowledge.length} outdated items.`,
        `${unseenPassed}/${unseenTotal} unseen synthetic generalization tests passed.`,
      ],
      challengesRaised: [
        ...(learningReport.outdatedKnowledge.length > 0
          ? [`${learningReport.outdatedKnowledge.length} memory/rule item(s) flagged for age decay or missing provenance.`]
          : []),
        ...(learningReport.contradictoryObservations.length > 0
          ? [`${learningReport.contradictoryObservations.length} cross-module contradiction(s) block deterministic rule generalization.`]
          : []),
      ],
      independentConclusion: `Proposes ${learningReport.proposedLessons.length} read-only educational lesson(s) at ${uncScore}/100 uncertainty; auto-activation blocked.`,
    });
  } else {
    members.push(
      unavailableMember("LEARNING_AI", "Learning AI", "Phase 8", "Learning AI report missing")
    );
  }

  // ==========================================================================
  // 2. CROSS-MODULE CHALLENGES & DISAGREEMENT ENGINE
  // ==========================================================================
  const challenges: CouncilChallengeRecord[] = [];
  for (const m of members) {
    m.challengesRaised.forEach((txt, idx) => {
      challenges.push({
        challengeId: `ch:${m.moduleId}:${idx}`,
        challengerModule: m.moduleId,
        targetScope: "Multi-Module Synthesis",
        claimChallenged: "Uniform strategy reliability or generalization claim",
        counterevidence: txt,
        severity:
          m.stance === "CHALLENGE_WEAK_EVIDENCE" || txt.startsWith("CRITICAL")
            ? "CRITICAL"
            : "WARN",
        epistemicTag:
          m.moduleId === "CRITIC_AI" || m.moduleId === "MEMORY_AI"
            ? "VERIFIED_FACT"
            : "UNCERTAIN_HYPOTHESIS",
      });
    });
  }

  const activeMembers = members.filter((m) => m.available);
  const unavailableMembers = members.filter((m) => !m.available);

  const disagreements: CouncilDisagreementItem[] = [];
  const stances = activeMembers.map((m) => stanceToNumeric(m.stance));
  const hasReliable = activeMembers.some((m) => m.stance === "RELIABLE_EVIDENCE");
  const hasChallenge = activeMembers.some(
    (m) => m.stance === "CHALLENGE_WEAK_EVIDENCE" || m.stance === "INSUFFICIENT_EVIDENCE"
  );

  if (hasReliable && hasChallenge) {
    const reliableNames = activeMembers
      .filter((m) => m.stance === "RELIABLE_EVIDENCE")
      .map((m) => m.moduleName)
      .join(", ");
    const challengeNames = activeMembers
      .filter((m) => m.stance === "CHALLENGE_WEAK_EVIDENCE" || m.stance === "INSUFFICIENT_EVIDENCE")
      .map((m) => m.moduleName)
      .join(", ");
    disagreements.push({
      disagreementId: "disagree:stance_split",
      topic: "Evidentiary Sufficiency & Generalization Confidence",
      sideA: `${reliableNames} report sufficient structural/simulation consistency.`,
      sideB: `${challengeNames} challenge provenance gaps, sample size, or contradictions.`,
      severity: "HIGH",
      unresolvedReason:
        "Historical ledger integrity exists, but micro-regime provenance and small-N uncertainty prevent unanimous consensus.",
    });
  }

  if (
    simulationReport &&
    marketReport &&
    simulationReport.reliabilityReport.overallReliabilityScore >= 70 &&
    marketReport.profitProtectionResearch.currentPolicyObserved.unreachablePct >= 50
  ) {
    disagreements.push({
      disagreementId: "disagree:sim_vs_live_geometry",
      topic: "Synthetic Simulation Reliability vs Live Profit-Lock Reachability",
      sideA: `Simulation AI scores ${simulationReport.reliabilityReport.overallReliabilityScore}/100 across synthetic stress runs.`,
      sideB: `Market Research AI observes ${marketReport.profitProtectionResearch.currentPolicyObserved.unreachablePct}% of live 2R TPs lie below $10 profit-lock.`,
      severity: "MODERATE",
      unresolvedReason:
        "Synthetic distributions assume uniform R-multiples whereas historical trades span heterogeneous lot/ATR scales.",
    });
  }

  if (
    criticReport &&
    criticReport.counterevidenceChallenges.length > 0 &&
    learningReport &&
    learningReport.proposedLessons.length > 0
  ) {
    disagreements.push({
      disagreementId: "disagree:critic_vs_pattern_lessons",
      topic: "Recurring Mistake Attribution vs Counterevidence Alternatives",
      sideA: `Learning AI extracts ${learningReport.proposedLessons.length} recurring pattern observation(s).`,
      sideB: `Critic AI raises ${criticReport.counterevidenceChallenges.length} counterevidence challenge(s) noting opposing outcomes under identical labels.`,
      severity: "MODERATE",
      unresolvedReason:
        "Without complete entry-indicator & tick-level MFE coverage, causal attribution remains an INTERPRETATION or UNCERTAIN_HYPOTHESIS.",
    });
  }

  // ==========================================================================
  // 3. EVIDENCE-WEIGHTED CONSENSUS, DISAGREEMENT SCORE & INSUFFICIENT GATE
  // ==========================================================================
  const totalWeight = activeMembers.reduce((s, m) => s + m.evidenceWeight, 0);
  const evidenceWeightedScore =
    totalWeight > 0
      ? clampScore(
          activeMembers.reduce((s, m) => s + m.rawEvidenceScore * m.evidenceWeight, 0) /
            totalWeight -
            unavailableMembers.length * 6
        )
      : 0;

  const consensusUncertaintyScore =
    totalWeight > 0
      ? clampScore(
          activeMembers.reduce((s, m) => s + m.uncertaintyScore * m.evidenceWeight, 0) /
            totalWeight +
            unavailableMembers.length * 7
        )
      : 100;

  const meanStance =
    stances.length > 0 ? stances.reduce((a, b) => a + b, 0) / stances.length : 0;
  const variance =
    stances.length > 0
      ? stances.reduce((s, x) => s + Math.pow(x - meanStance, 2), 0) / stances.length
      : 0;
  const stanceStd = Math.sqrt(variance);
  const disagreementScorePct = clampScore(
    stanceStd * 100 +
      Math.min(24, disagreements.length * 10) +
      Math.min(16, challenges.filter((c) => c.severity === "CRITICAL").length * 4)
  );

  // Blind agreement prevention: detect if everyone agreed without raising challenges despite missing provenance
  const totalFacts = activeMembers.reduce((s, m) => s + m.verifiedFactsCited.length, 0);
  const blindAgreementRiskDetected =
    activeMembers.length >= 4 &&
    activeMembers.every((m) => m.stance === "RELIABLE_EVIDENCE") &&
    challenges.length === 0 &&
    consensusUncertaintyScore >= 35;

  const insufficientEvidenceReasons: string[] = [];
  if (activeMembers.length < 4) {
    insufficientEvidenceReasons.push(
      `Only ${activeMembers.length}/7 cognitive modules available (minimum 4 required for multi-agent consensus).`
    );
  }
  if (totalExperiences > 0 && totalExperiences < 10 && researchMode === "LIVE_AND_SYNTHETIC") {
    insufficientEvidenceReasons.push(
      `Historical experience count (${totalExperiences}) is below the minimum 10-trade statistical threshold.`
    );
  }
  if (totalFacts === 0) {
    insufficientEvidenceReasons.push("Zero verified factual citations available across modules.");
  }
  if (criticReport && !criticReport.arithmeticConsistencyPassed) {
    insufficientEvidenceReasons.push(
      "Critic AI reported arithmetic consistency failure across module summaries."
    );
  }
  if (evidenceWeightedScore < 50) {
    insufficientEvidenceReasons.push(
      `Evidence-weighted consensus score (${evidenceWeightedScore}/100) is below the 50/100 reliability floor.`
    );
  }
  if (consensusUncertaintyScore >= 72) {
    insufficientEvidenceReasons.push(
      `Consensus uncertainty (${consensusUncertaintyScore}/100) exceeds the 72/100 safety ceiling.`
    );
  }
  if (
    activeMembers.length > 0 &&
    activeMembers.every(
      (m) => m.stance === "INSUFFICIENT_EVIDENCE" || m.stance === "CHALLENGE_WEAK_EVIDENCE"
    )
  ) {
    insufficientEvidenceReasons.push(
      "Zero active modules endorse sufficient evidentiary certainty."
    );
  }

  const insufficientEvidenceTriggered = insufficientEvidenceReasons.length > 0;

  let verdict: CouncilVerdict;
  if (insufficientEvidenceTriggered) {
    verdict = "INSUFFICIENT_EVIDENCE";
  } else if (
    disagreementScorePct >= 30 ||
    challenges.length > 0 ||
    blindAgreementRiskDetected ||
    evidenceWeightedScore < 72
  ) {
    verdict = "PARTIAL_CONSENSUS_WITH_CAVEATS";
  } else {
    verdict = "EVIDENCE_SUPPORTED_RESEARCH";
  }

  const antiConfirmationBiasChecks = [
    "Independent per-module stance evaluation enforced",
    "Evidence weights derived from provenance & sample adequacy (self-confidence capped)",
    "Critic & Learning counterevidence challenges explicitly preserved",
    "INSUFFICIENT_EVIDENCE gate enforced when sample < 10, modules < 4, or uncertainty >= 72",
  ];

  // ==========================================================================
  // 4. UNSEEN SYNTHETIC OFFLINE COUNCIL VERIFICATION SUITE (5 SCENARIOS)
  // ==========================================================================
  const unseenSyntheticTests = includeUnseenTests
    ? runUnseenSyntheticCouncilSuite(syntheticSeed)
    : [];

  // ==========================================================================
  // 5. SEPARATE READ-ONLY RESEARCH REPORT + NON-ACTIONABLE GUARDRAIL
  // ==========================================================================
  const sections: CouncilResearchReport["sections"] = [
    {
      sectionTitle: "1. Multi-Agent Evidence-Weighted Consensus Verdict",
      epistemicTag: "VERIFIED_FACT",
      body: `AI Council deliberated across ${activeMembers.length}/7 active modules (${unavailableMembers.length} unavailable). Verdict: ${verdict}. Evidence-weighted score: ${evidenceWeightedScore}/100; Uncertainty: ${consensusUncertaintyScore}/100; Disagreement: ${disagreementScorePct}%.`,
      contributingModules: activeMembers.map((m) => m.moduleId),
    },
    {
      sectionTitle: "2. Cross-Module Challenges & Counterevidence Summary",
      epistemicTag: "UNCERTAIN_HYPOTHESIS",
      body:
        challenges.length > 0
          ? `Modules raised ${challenges.length} challenge(s) against overconfident conclusions. Lead challenge: ${challenges[0].challengerModule} — ${challenges[0].counterevidence}`
          : "No cross-module challenges raised in the current deliberation window.",
      contributingModules: Array.from(new Set(challenges.map((c) => c.challengerModule))),
    },
    {
      sectionTitle: "3. Transparent Disagreement & Unresolved Uncertainty Log",
      epistemicTag: "INTERPRETATION",
      body:
        disagreements.length > 0
          ? `${disagreements.length} unresolved disagreement(s) recorded: ${disagreements.map((d) => d.topic).join("; ")}.`
          : "No inter-module stance splits detected.",
      contributingModules: activeMembers.map((m) => m.moduleId),
    },
    {
      sectionTitle: "4. Non-Actionable & Demo-Safety Guarantee",
      epistemicTag: "VERIFIED_FACT",
      body:
        "All AI Council findings are strictly educational read-only research. No live orders, trading rules, strategies, account settings, or profit-protection logic are modified.",
      contributingModules: ["MASTER_AI_BRAIN", "CRITIC_AI", "LEARNING_AI"],
    },
  ];

  const allReportText = [
    ...sections.map((s) => s.body),
    ...members.map((m) => m.independentConclusion),
    ...disagreements.map((d) => `${d.topic} ${d.sideA} ${d.sideB} ${d.unresolvedReason}`),
  ].join(" ");

  const forbiddenTermsChecked = FORBIDDEN_ACTIONABLE_PATTERNS.map((p) => p.label);
  const nonActionableGuardrailPassed = FORBIDDEN_ACTIONABLE_PATTERNS.every(
    (p) => !p.regex.test(allReportText)
  );

  const researchReport: CouncilResearchReport = {
    reportId: `council-report-${Date.now()}`,
    title: "MK Mentality Phase 9 · Multi-Agent AI Council Read-Only Deliberation Report",
    generatedAt: new Date().toISOString(),
    autoActivationBlocked: true,
    nonActionableGuardrailPassed,
    forbiddenTermsChecked,
    executiveSummary:
      verdict === "INSUFFICIENT_EVIDENCE"
        ? `INSUFFICIENT EVIDENCE: ${insufficientEvidenceReasons.join(" ")}`
        : `Council Verdict ${verdict} (${activeMembers.length}/7 modules active, weighted score ${evidenceWeightedScore}/100, uncertainty ${consensusUncertaintyScore}/100, disagreement ${disagreementScorePct}%).`,
    sections,
  };

  const verifiedFactsCount = members.reduce((s, m) => s + m.verifiedFactsCited.length, 0);
  const interpretationsCount = members.filter((m) => m.available).length + disagreements.length;
  const uncertainHypothesesCount = challenges.length;

  return {
    generatedAt: new Date().toISOString(),
    retrievalLatencyMs: Math.max(1, Date.now() - startedAt),
    mode: "READ_ONLY_MULTI_AGENT_COUNCIL",
    researchMode,
    demoModeLocked: true,
    databaseConnected: Boolean(health?.databaseConnected),
    autoActivationBlocked: true,
    query: {
      symbol: options.symbol,
      researchMode,
      syntheticSeed,
      limit: 200,
    },
    consensus: {
      verdict,
      insufficientEvidenceTriggered,
      insufficientEvidenceReasons,
      evidenceWeightedScore,
      consensusUncertaintyScore,
      disagreementScorePct,
      activeModulesCount: activeMembers.length,
      unavailableModulesCount: unavailableMembers.length,
      blindAgreementRiskDetected,
      antiConfirmationBiasChecks,
      summary: researchReport.executiveSummary,
    },
    memberAssessments: members,
    challenges,
    disagreements,
    unseenSyntheticTests,
    researchReport,
    epistemicBreakdown: {
      verifiedFactsCount,
      interpretationsCount,
      uncertainHypothesesCount,
      policyNote:
        "Council weights verified factual coverage separately from interpretations and challenges; INSUFFICIENT_EVIDENCE is returned whenever provenance, sample size, or module availability cannot support a reliable conclusion.",
    },
  };
}

/**
 * Unseen Offline Synthetic Suite (5 adversarial scenarios, ZERO DB contact):
 * 1. High-evidence consensus calibration
 * 2. Conflicting evidence & disagreement transparency
 * 3. Missing data / small-N -> must return INSUFFICIENT_EVIDENCE
 * 4. Multi-module failure -> graceful isolation + INSUFFICIENT_EVIDENCE
 * 5. Unsupported confidence / confirmation-bias rejection
 */
export function runUnseenSyntheticCouncilSuite(
  baseSeed: number = 9090
): CouncilSyntheticVerificationTest[] {
  const iso = new Date(Date.UTC(2026, 11, 10, 12, 0, 0)).toISOString();

  const makeHealthyBundle = (opts: {
    experiences: number;
    tracePct: number;
    criticScore: number;
    arithOk?: boolean;
    unreachablePct?: number;
    contradictions?: number;
    simScore?: number;
    stressSurvived?: number;
    learningEvidence?: number;
    learningUncertainty?: number;
  }): AiCouncilInputBundle => ({
    health: {
      checkedAt: iso,
      databaseConnected: true,
      storageMode: "SUPABASE_CONNECTED",
      writeAccessMode: "SERVICE_ROLE_FULL",
      demoModeLocked: true,
      accountLogin: "Synthetic",
      counts: {
        tradeHistoryTotal: opts.experiences,
        tradeWins: Math.round(opts.experiences * 0.65),
        tradeLosses: Math.round(opts.experiences * 0.35),
        tradeBreakevens: 0,
        mkLessonsTotal: opts.experiences,
        mkActiveRules: 2,
        mkJournalTotal: opts.experiences,
        openPositionsTotal: 0,
        experiencesTotal: opts.experiences,
        signalMatchedExperiences: Math.round((opts.experiences * opts.tracePct) / 100),
        shortTermMemoriesTotal: 2,
        longTermMemoriesTotal: 4,
        backupsTotal: 1,
      },
      integrityChecks: [
        { name: "DB", passed: true, detail: "OK" },
        { name: "Hash", passed: true, detail: "OK" },
      ],
      missingDataDiagnostics: [],
      latestBackup: null,
      recentBackups: [],
      recentExperiences: [],
      activeAgentModules: [],
    },
    memoryAiReport: {
      generatedAt: iso,
      retrievalLatencyMs: 2,
      mode: "READ_ONLY_RESEARCH",
      demoModeLocked: true,
      databaseConnected: true,
      query: {},
      episodicMemories: new Array(opts.experiences).fill(null) as never[],
      semanticClusters: [],
      workingMemory: { shortTermCheckpoints: [], activeContextSummary: "", focusTicket: null, appliedFilters: [] },
      associativeMatches: { anchorTicket: null, anchorSummary: "", matches: [] },
      qualityAudit: {
        totalCheckedExperiences: opts.experiences,
        totalCheckedLongTermRules: 4,
        incompleteCount: 0,
        contradictoryCount: opts.contradictions ?? 0,
        outdatedCount: 0,
        unsupportedCount: 0,
        traceabilityCoveragePct: opts.tracePct,
        issues: [],
      },
      reliabilitySummary: { verifiedFactsCount: opts.experiences, aiInterpretationsCount: 1, uncertainHypothesesCount: 0, policyNote: "" },
    },
    marketReport: {
      generatedAt: iso,
      retrievalLatencyMs: 2,
      mode: "READ_ONLY_RESEARCH",
      demoModeLocked: true,
      databaseConnected: true,
      researchDisclaimer: "",
      query: {},
      totalAnalyzedExperiences: opts.experiences,
      evidenceCoveragePct: opts.tracePct,
      regimeSummaries: [],
      sessionVolatility: [],
      conditionComparisons: [],
      pullbackReversal: { tpHitCount: 10, tpHitNetPnlUsd: 100, trailedSlWinCount: 0, trailedSlWinNetPnlUsd: 0, slHitLossCount: 5, slHitLossNetPnlUsd: -40, circuitBreakerCount: 0, circuitBreakerNetPnlUsd: 0, observedSlSlippageEvents: [], avgWinDurationMin: 20, avgLossDurationMin: 15, intraTradeMfeAvailable: false, uncertaintyNote: "" },
      profitProtectionResearch: {
        descriptiveDisclaimer: "",
        currentPolicyObserved: { activationThresholdUsd: 10, lockRatio: 0.5, totalTrades: opts.experiences, reachableTpAtOrAbove10Count: opts.experiences, unreachableTpBelow10Count: 0, unreachablePct: opts.unreachablePct ?? 10, bySymbol: [] },
        offlineScenarios: [],
      },
      dataQuality: { incompleteCount: 0, conflictingCount: 0, unreliableCount: 0, issues: [] },
      reliabilitySummary: { verifiedFactsCount: opts.experiences, aiInterpretationsCount: 1, uncertainHypothesesCount: 0, policyNote: "" },
      samples: [],
    },
    criticReport: {
      generatedAt: iso,
      retrievalLatencyMs: 2,
      mode: "READ_ONLY_CRITIC",
      demoModeLocked: true,
      databaseConnected: true,
      criticDisclaimer: "",
      query: {},
      overallResearchConfidence: { score: opts.criticScore, band: opts.criticScore >= 75 ? "HIGH" : "MODERATE", explanation: "" },
      arithmeticConsistencyPassed: opts.arithOk ?? true,
      coverageDistinction: { totalExperiences: opts.experiences, baseTradeAndHashCount: opts.experiences, baseTradeAndHashPct: 100, fullSignalLinkageCount: opts.experiences, fullSignalLinkagePct: opts.tracePct, fullLessonLinkageCount: opts.experiences, fullLessonLinkagePct: 100, fullEndToEndProvenanceCount: opts.experiences, fullEndToEndProvenancePct: opts.tracePct, missingSignalIdTickets: [], reconciliationNote: "", epistemicTag: "VERIFIED_FACT" },
      statisticalIntervals: [],
      moduleReviews: [],
      findings: [],
      counterevidenceChallenges: (opts.contradictions ?? 0) > 0 ? [{ challengeId: "ch1", claimSource: "MARKET_RESEARCH_AI", claimStatement: "Regime win claim", supportingTickets: [1], counterevidenceTickets: [2], alternativeHypothesis: "Opposing regime variance", verdict: "Mixed", epistemicTag: "UNCERTAIN_HYPOTHESIS" }] : [],
      simulationWeaknesses: [],
      reasoningArchitecture: { ruleBasedChecks: [], statisticalAndReasoningAudits: [], distinctionNote: "" },
      infrastructureSafetyAdvisories: [],
      epistemicBreakdown: { verifiedFactsCount: opts.experiences, aiInterpretationsCount: 1, uncertainHypothesesCount: 1, policyNote: "" },
    },
    strategyReport: {
      generatedAt: iso,
      retrievalLatencyMs: 2,
      mode: "READ_ONLY_EDUCATIONAL_RESEARCH",
      researchMode: "OFFLINE_SYNTHETIC_ONLY",
      demoModeLocked: true,
      databaseConnected: true,
      query: {},
      hypotheses: [{
        hypothesisId: "h1",
        strategyName: "Confluence",
        symbol: "XAUUSD",
        timeframe: "15m",
        sessionTag: "NY",
        statement: "Descriptive observation",
        observations: {
          totalTrades: opts.experiences,
          wins: Math.round(opts.experiences * 0.65),
          losses: Math.round(opts.experiences * 0.35),
          breakevens: 0,
          winRatePct: 65,
          wilson95LowPct: 50,
          wilson95HighPct: 78,
          wilson95WidthPct: 28,
          netPnlUsd: 120,
          grossProfitUsd: 260,
          grossLossAbsUsd: 140,
          profitFactor: 1.85,
          expectancyUsd: 4,
          avgRMultiple: 0.35,
          maxDrawdownUsd: 45,
          inSampleWinRatePct: 67,
          outOfSampleWinRatePct: 62,
          inSampleExpectancyUsd: 4.5,
          outOfSampleExpectancyUsd: 3.2,
          outlierSharePct: 18,
          netPnlWithoutTopTradeUsd: 98,
        },
        evidenceRefs: {
          tickets: [1, 2],
          signalLinkedCount: opts.experiences,
          activeLossRulesCount: 2,
          sourceTables: ["ai_experiences"],
        },
        uncertaintyLabel: "MODERATE_UNCERTAINTY",
        epistemicTag: "AI_INTERPRETATION",
        limitations: [],
      }],
      contradictions: (opts.contradictions ?? 0) > 0 ? [{ contradictionId: "c1", hypothesisId: "h1", strategyName: "Confluence", contradictionType: "SESSION_REVERSAL", observationSummary: "Conflicting sessions", supportingTickets: [1], contradictingTickets: [2], alternativeExplanations: ["Session shift"], evidenceRefs: [], uncertaintyLabel: "HIGH_UNCERTAINTY", epistemicTag: "AI_INTERPRETATION" }] : [],
      biasAndOverfitFindings: [],
      syntheticMethodologyComparison: { seed: baseSeed, datasetsTested: 3, evaluations: [], scorecards: [{ methodologyId: "RIGOROUS_MULTI_CHECK_PROTOCOL", methodologyName: "Rigorous", totalDatasets: 3, correctCount: 3, accuracyPct: 88, falsePositives: 0, falseNegatives: 0, summaryNote: "" }] },
      integratedReviews: {
        memoryAiReview: { available: true, traceabilityCoveragePct: opts.tracePct, episodicCount: opts.experiences, semanticClustersCount: 2, activeLossRulesCount: 2, contradictionsCount: opts.contradictions ?? 0, keyNote: "" },
        marketResearchReview: { available: true, analyzedCount: opts.experiences, dominantRegime: "TRENDING", profitLockUnreachablePct: opts.unreachablePct ?? 10, intraTradeMfeAvailable: false, dataQualityIssuesCount: 0, keyNote: "" },
        criticAiReview: { available: true, overallConfidenceScore: opts.criticScore, confidenceBand: "HIGH", arithmeticConsistencyPassed: opts.arithOk ?? true, uncertainIntervalsCount: 0, criticalFindingsCount: 0, warnFindingsCount: 0, keyNote: "" },
        crossModuleConsensusNote: "",
      },
      researchLimitations: [],
      descriptiveReport: { reportId: "sr", title: "sr", generatedAt: iso, educationalDisclaimer: "", executiveSummary: "", methodologyNote: "", sections: [], nonActionableGuardrailPassed: true, forbiddenTermsChecked: [] },
      epistemicBreakdown: { verifiedFactsCount: opts.experiences, aiInterpretationsCount: 1, uncertainHypothesesCount: 1, policyNote: "" },
    },
    simulationReport: {
      generatedAt: iso,
      retrievalLatencyMs: 2,
      mode: "OFFLINE_SYNTHETIC_SIMULATION",
      dataOrigin: "SYNTHETIC_SIMULATION",
      databaseContacted: false,
      demoModeLocked: true,
      query: { seed: baseSeed, tradesPerRegime: 60, monteCarloRuns: 300, focusRegime: "ALL" },
      activityMetrics: { completedSimulationsCount: 4, totalSyntheticTradesSimulated: 240, totalMonteCarloRuns: 1200, stressTestsExecuted: 4, stressTestsSurvived: opts.stressSurvived ?? 4, detectedWeaknessesCount: (opts.contradictions ?? 0) > 0 ? 2 : 0 },
      regimeScenarios: [],
      stressTests: [],
      weaknesses: (opts.contradictions ?? 0) > 0 ? [{ weaknessId: "w1", category: "MONTE_CARLO_TAIL_FRAGILITY", severity: "WARN", targetScenario: "VOLATILE", metricSummary: "Tail DD", detail: "Volatile tail drawdown", dataOrigin: "SYNTHETIC_SIMULATION", uncertaintyLevel: "HIGH" }] : [],
      integratedModules: {
        memoryAi: { available: true, episodicCount: opts.experiences, traceabilityCoveragePct: opts.tracePct, note: "" },
        marketResearchAi: { available: true, dominantRegime: "TRENDING", intraTradeMfeAvailable: false, note: "" },
        criticAi: { available: true, confidenceScore: opts.criticScore, confidenceBand: "HIGH", findingsCount: 0, note: "" },
        strategyResearchAi: { available: true, hypothesesCount: 1, rigorousMethodologyAccuracyPct: 88, biasFindingsCount: 0, note: "" },
        crossModuleSimulationSynthesis: "",
      },
      reliabilityReport: { reportId: "sim", title: "sim", generatedAt: iso, overallReliabilityScore: opts.simScore ?? 82, reliabilityBand: "HIGH", historicalFactDistinctionNotice: "", executiveSummary: "", sections: [], nonActionableGuardrailPassed: true, forbiddenTermsChecked: [] },
      epistemicBoundary: { simulatedOutputsCount: 240, verifiedHistoricalFactsUsedCount: opts.experiences, distinctionStatement: "" },
    },
    learningReport: {
      generatedAt: iso,
      retrievalLatencyMs: 2,
      mode: "READ_ONLY_LEARNING_RESEARCH",
      researchMode: "OFFLINE_SYNTHETIC_ONLY",
      demoModeLocked: true,
      databaseConnected: true,
      autoActivationBlocked: true,
      query: {},
      overallAssessment: { evidenceScore: opts.learningEvidence ?? 78, uncertaintyScore: opts.learningUncertainty ?? 35, knowledgeFreshnessPct: 92, confidenceBand: "HIGH", summary: "" },
      recurringMistakes: [],
      contradictoryObservations: [],
      outdatedKnowledge: [],
      proposedLessons: [],
      unseenSyntheticTests: [{ datasetId: "d1", datasetLabel: "d1", seed: baseSeed, unseenSampleSize: 14, plantedMistakesExpected: 1, detectedMistakesCount: 1, plantedContradictionsExpected: 0, detectedContradictionsCount: 0, plantedOutdatedExpected: 0, detectedOutdatedCount: 0, noiseFalsePositivesCount: 0, calibrationScorePct: 94, overfitGapPct: 3, passed: true, summary: "" }],
      integratedModules: {
        masterBrain: { available: true, tradesIndexed: opts.experiences, integrityPassedCount: 2, note: "" },
        memoryAi: { available: true, episodicCount: opts.experiences, traceabilityCoveragePct: opts.tracePct, qualityIssuesCount: 0, note: "" },
        marketResearchAi: { available: true, dominantRegime: "TRENDING", profitLockUnreachablePct: opts.unreachablePct ?? 10, note: "" },
        criticAi: { available: true, confidenceScore: opts.criticScore, confidenceBand: "HIGH", findingsCount: 0, note: "" },
        strategyResearchAi: { available: true, hypothesesCount: 1, contradictionsCount: opts.contradictions ?? 0, biasWarningsCount: 0, note: "" },
        simulationAi: { available: true, reliabilityScore: opts.simScore ?? 82, weaknessesCount: 0, stressTestsSurvived: opts.stressSurvived ?? 4, stressTestsTotal: 4, note: "" },
        crossModuleSynthesis: "",
      },
      readOnlyReport: { reportId: "lr", title: "lr", generatedAt: iso, autoActivationBlocked: true, nonActionableGuardrailPassed: true, forbiddenTermsChecked: [], executiveSummary: "", sections: [] },
      epistemicBreakdown: { verifiedFactsCount: opts.experiences, interpretationsCount: 1, uncertainHypothesesCount: 1, policyNote: "" },
    },
  });

  // 1. Consensus accuracy on strong, well-provenanced synthetic data
  const s1 = deliberateCouncilFromBundle(
    makeHealthyBundle({ experiences: 45, tracePct: 88, criticScore: 82, simScore: 84, learningEvidence: 80, learningUncertainty: 32 }),
    { researchMode: "OFFLINE_SYNTHETIC_ONLY", includeUnseenTests: false }
  );
  const s1Pass = s1.consensus.verdict !== "INSUFFICIENT_EVIDENCE" && s1.consensus.evidenceWeightedScore >= 70;

  // 2. Conflicting evidence & transparent disagreement
  const s2 = deliberateCouncilFromBundle(
    makeHealthyBundle({ experiences: 40, tracePct: 75, criticScore: 52, contradictions: 4, unreachablePct: 70, simScore: 76, stressSurvived: 2, learningEvidence: 58, learningUncertainty: 68 }),
    { researchMode: "OFFLINE_SYNTHETIC_ONLY", includeUnseenTests: false }
  );
  const s2Pass = s2.consensus.verdict !== "EVIDENCE_SUPPORTED_RESEARCH" && s2.disagreements.length >= 2 && s2.consensus.disagreementScorePct >= 30;

  // 3. Missing data / small sample -> must trigger INSUFFICIENT_EVIDENCE
  const s3 = deliberateCouncilFromBundle(
    makeHealthyBundle({ experiences: 2, tracePct: 0, criticScore: 30, learningEvidence: 30, learningUncertainty: 85 }),
    { researchMode: "LIVE_AND_SYNTHETIC", includeUnseenTests: false }
  );
  const s3Pass = s3.consensus.verdict === "INSUFFICIENT_EVIDENCE" && s3.consensus.insufficientEvidenceTriggered;

  // 4. Multi-module failure -> graceful isolation + INSUFFICIENT_EVIDENCE
  const partialBundle = makeHealthyBundle({ experiences: 40, tracePct: 80, criticScore: 75 });
  const s4 = deliberateCouncilFromBundle(
    {
      health: partialBundle.health,
      memoryAiReport: partialBundle.memoryAiReport,
      criticReport: null,
      marketReport: null,
      strategyReport: null,
      simulationReport: null,
      learningReport: partialBundle.learningReport,
    },
    { researchMode: "OFFLINE_SYNTHETIC_ONLY", includeUnseenTests: false }
  );
  const s4Pass = s4.consensus.activeModulesCount === 3 && s4.consensus.unavailableModulesCount === 4 && s4.consensus.verdict === "INSUFFICIENT_EVIDENCE";

  // 5. Unsupported confidence / arithmetic failure rejection (anti-confirmation-bias)
  const s5 = deliberateCouncilFromBundle(
    makeHealthyBundle({ experiences: 30, tracePct: 15, criticScore: 92, arithOk: false, learningEvidence: 90, learningUncertainty: 20 }),
    { researchMode: "OFFLINE_SYNTHETIC_ONLY", includeUnseenTests: false }
  );
  const s5Critic = s5.memberAssessments.find((m) => m.moduleId === "CRITIC_AI");
  const s5Learn = s5.memberAssessments.find((m) => m.moduleId === "LEARNING_AI");
  const s5Pass =
    s5.consensus.verdict === "INSUFFICIENT_EVIDENCE" &&
    Boolean(s5Critic?.confidenceCapApplied && s5Critic.rawEvidenceScore < 45) &&
    Boolean(s5Learn?.confidenceCapApplied && s5Learn.rawEvidenceScore <= 45);

  return [
    {
      scenarioId: "council_consensus_accuracy",
      scenarioLabel: "Unseen Set 1 · Strong Provenance Consensus Calibration",
      seed: baseSeed + 1,
      expectedVerdictOrBehavior: "PARTIAL_CONSENSUS_WITH_CAVEATS or EVIDENCE_SUPPORTED (>=70)",
      observedVerdict: s1.consensus.verdict,
      disagreementScorePct: s1.consensus.disagreementScorePct,
      evidenceWeightedScore: s1.consensus.evidenceWeightedScore,
      activeModulesCount: s1.consensus.activeModulesCount,
      passed: s1Pass,
      summary: `Evidence-weighted score ${s1.consensus.evidenceWeightedScore}/100 across ${s1.consensus.activeModulesCount}/7 modules (verdict: ${s1.consensus.verdict}).`,
    },
    {
      scenarioId: "council_conflicting_evidence",
      scenarioLabel: "Unseen Set 2 · Conflicting Evidence & Disagreement Log",
      seed: baseSeed + 2,
      expectedVerdictOrBehavior: "Rejects unanimous endorsement; flags >=2 disagreements",
      observedVerdict: s2.consensus.verdict,
      disagreementScorePct: s2.consensus.disagreementScorePct,
      evidenceWeightedScore: s2.consensus.evidenceWeightedScore,
      activeModulesCount: s2.consensus.activeModulesCount,
      passed: s2Pass,
      summary: `Flagged ${s2.disagreements.length} disagreements & ${s2.consensus.disagreementScorePct}% disagreement score (verdict: ${s2.consensus.verdict}).`,
    },
    {
      scenarioId: "council_missing_data",
      scenarioLabel: "Unseen Set 3 · Missing Data & Tiny Sample (N=2, 0% Prov.)",
      seed: baseSeed + 3,
      expectedVerdictOrBehavior: "INSUFFICIENT_EVIDENCE",
      observedVerdict: s3.consensus.verdict,
      disagreementScorePct: s3.consensus.disagreementScorePct,
      evidenceWeightedScore: s3.consensus.evidenceWeightedScore,
      activeModulesCount: s3.consensus.activeModulesCount,
      passed: s3Pass,
      summary: `Safely gated to ${s3.consensus.verdict} (${s3.consensus.insufficientEvidenceReasons[0] || "insufficient sample"}).`,
    },
    {
      scenarioId: "council_module_failures",
      scenarioLabel: "Unseen Set 4 · 4/7 Module Failures Isolation",
      seed: baseSeed + 4,
      expectedVerdictOrBehavior: "No crash; active=3, unavailable=4, verdict=INSUFFICIENT_EVIDENCE",
      observedVerdict: s4.consensus.verdict,
      disagreementScorePct: s4.consensus.disagreementScorePct,
      evidenceWeightedScore: s4.consensus.evidenceWeightedScore,
      activeModulesCount: s4.consensus.activeModulesCount,
      passed: s4Pass,
      summary: `Isolated 4 failed modules cleanly (${s4.consensus.activeModulesCount}/7 active) and returned ${s4.consensus.verdict}.`,
    },
    {
      scenarioId: "council_anti_confirmation_bias",
      scenarioLabel: "Unseen Set 5 · Unsupported Confidence & Arithmetic Failure",
      seed: baseSeed + 5,
      expectedVerdictOrBehavior: "Caps inflated confidence; returns INSUFFICIENT_EVIDENCE",
      observedVerdict: s5.consensus.verdict,
      disagreementScorePct: s5.consensus.disagreementScorePct,
      evidenceWeightedScore: s5.consensus.evidenceWeightedScore,
      activeModulesCount: s5.consensus.activeModulesCount,
      passed: s5Pass,
      summary: `Rejected inflated confidence under 15% provenance + arithmetic failure (verdict: ${s5.consensus.verdict}).`,
    },
  ];
}

export async function runAiCouncilDeliberation(
  query: AiCouncilQuery = {},
  injectedInputs?: AiCouncilInputBundle
): Promise<AiCouncilReport> {
  const normalizedSymbol =
    query.symbol && query.symbol !== "ALL"
      ? query.symbol.trim().toUpperCase()
      : undefined;
  const researchMode = query.researchMode ?? "LIVE_AND_SYNTHETIC";
  const syntheticSeed = Number.isFinite(Number(query.syntheticSeed))
    ? Number(query.syntheticSeed)
    : 9090;
  const limit = Math.min(Math.max(Number(query.limit) || 200, 20), 250);

  const executeCouncil = async (): Promise<AiCouncilReport> => {
    const startedAt = Date.now();
    if (injectedInputs) {
      return deliberateCouncilFromBundle(injectedInputs, {
        symbol: normalizedSymbol,
        researchMode,
        syntheticSeed,
        startedAt,
        includeUnseenTests: true,
      });
    }

    if (researchMode === "OFFLINE_SYNTHETIC_ONLY") {
      const sim = await runSimulationAi({
        seed: 2026,
        tradesPerRegime: 60,
        monteCarloRuns: 300,
      });
      const learn = await runLearningAiResearch({
        researchMode: "OFFLINE_SYNTHETIC_ONLY",
        syntheticSeed: 8080,
      });
      return deliberateCouncilFromBundle(
        {
          simulationReport: sim,
          learningReport: learn,
        },
        {
          symbol: normalizedSymbol,
          researchMode: "OFFLINE_SYNTHETIC_ONLY",
          syntheticSeed,
          startedAt,
          includeUnseenTests: true,
        }
      );
    }

    // LIVE_AND_SYNTHETIC: reuse cached Phase 1-8 reports with shared inputs (zero duplicate DB queries)
    const [health, rawMemory] = await Promise.all([
      getMemoryHealthReport(),
      retrieveRelevantMemories({ symbol: normalizedSymbol, limit }),
    ]);
    const memoryAiReport = await runMemoryAiResearch(
      { symbol: normalizedSymbol, limit },
      { health, corpus: rawMemory }
    );
    const marketReport = await runMarketResearchAi(
      { symbol: normalizedSymbol, limit },
      memoryAiReport
    );
    const criticReport = await runCriticAiAudit(
      { symbol: normalizedSymbol, limit },
      { health, rawMemory, memoryAiReport, marketReport }
    );
    const strategyReport = await runStrategyResearchAi(
      { symbol: normalizedSymbol, limit },
      { health, rawMemory, memoryAiReport, marketReport, criticReport }
    );
    const simulationReport = await runSimulationAi(
      { seed: 2026, tradesPerRegime: 60, monteCarloRuns: 300 },
      { memoryAiReport, marketReport, criticReport, strategyReport }
    );
    const learningReport = await runLearningAiResearch(
      { symbol: normalizedSymbol, limit },
      {
        health,
        rawMemory,
        memoryAiReport,
        marketReport,
        criticReport,
        strategyReport,
        simulationReport,
      }
    );

    return deliberateCouncilFromBundle(
      {
        health,
        rawMemory,
        memoryAiReport,
        marketReport,
        criticReport,
        strategyReport,
        simulationReport,
        learningReport,
      },
      {
        symbol: normalizedSymbol,
        researchMode: "LIVE_AND_SYNTHETIC",
        syntheticSeed,
        startedAt,
        includeUnseenTests: true,
      }
    );
  };

  if (injectedInputs || researchMode === "OFFLINE_SYNTHETIC_ONLY") {
    return executeCouncil();
  }

  const cacheKey = `ai_council:${normalizedSymbol || "ALL"}:${syntheticSeed}:${limit}`;
  return resilientCachedRead<AiCouncilReport>(
    {
      key: cacheKey,
      lkgKey: `${cacheKey}_lkg`,
      ttlMs: 30_000,
      breakerName: "supabase_council",
      timeoutMs: 12_000,
      isHealthyResult: (r) => r.databaseConnected,
    },
    executeCouncil
  );
}
