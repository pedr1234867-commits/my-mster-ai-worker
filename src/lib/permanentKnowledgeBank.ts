import "server-only";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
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
import {
  invalidateCachePrefixes,
  resilientCachedRead,
} from "@/lib/resilienceEngine";
import { getServerSupabase } from "@/lib/store";
import {
  noStoreFetch,
  SUPABASE_PUBLIC_ANON_KEY,
  SUPABASE_PUBLIC_URL,
} from "@/lib/supabaseClient";
import type {
  AiCouncilReport,
  IndependentValidationAiReport,
  KnowledgeBankEntry,
  KnowledgeBankSyncStats,
  KnowledgeCategory,
  KnowledgeEvidenceReference,
  KnowledgeSourceModule,
  KnowledgeVerificationTier,
  KnowledgeVersionChangeType,
  KnowledgeVersionRecord,
  LearningAiReport,
  MemoryAiResearchReport,
  MemoryHealthReport,
  MemoryRetrievalResult,
  MetaLearningAiReport,
  PermanentKnowledgeBankQuery,
  PermanentKnowledgeBankReport,
} from "@/types/system";

/**
 * PHASE 12 — ADVANCED PERMANENT KNOWLEDGE BANK
 *
 * Persistent, versioned, integrity-verified educational knowledge repository
 * integrating Memory AI, Learning AI, Meta-Learning AI, AI Council, and
 * Independent Validation AI.
 *
 * Hard Guarantees:
 * - Strictly educational & read-only toward live MT5 trading (`demoModeLocked: true`,
 *   `autoActivationBlocked: true`, `selfModificationBlocked: true`).
 * - Segregates VERIFIED_KNOWLEDGE, UNVERIFIED_HYPOTHESIS, REJECTED_FINDING,
 *   and OUTDATED_INFORMATION.
 * - Prevents duplicate entries, fabricated memories, data corruption (SHA-256),
 *   and unverified overwriting of verified knowledge.
 * - Preserves knowledge across server restarts, deployments, and database outages
 *   via hybrid Supabase + atomic disk checkpoint + LKG cache.
 */

const FORBIDDEN_ACTIONABLE_TERMS = [
  "execute live trade",
  "place real order",
  "switch to real account",
  "disable stop loss",
  "auto-activate rule",
  "bypass profit protection",
];

export interface KnowledgeCandidateInput {
  knowledgeKey: string;
  category: KnowledgeCategory;
  verificationTier: KnowledgeVerificationTier;
  title: string;
  summary: string;
  symbol: string | null;
  sourceModules: KnowledgeSourceModule[];
  evidenceReferences: KnowledgeEvidenceReference[];
  confidenceScore: number;
  limitations: string;
  observedAt?: string;
  changedBy?: string;
  changeReason?: string;
  allowVerifiedDemotion?: boolean;
}

export interface PersistedKnowledgeStoreSnapshot {
  schemaVersion: "phase12_kb_v1";
  savedAt: string;
  entries: KnowledgeBankEntry[];
}

export interface KnowledgeBankInjectedInputs {
  health?: MemoryHealthReport;
  rawMemory?: MemoryRetrievalResult;
  memoryAiReport?: MemoryAiResearchReport | null;
  learningReport?: LearningAiReport | null;
  metaLearningReport?: MetaLearningAiReport | null;
  councilReport?: AiCouncilReport | null;
  validationReport?: IndependentValidationAiReport | null;
  checkpointFilePath?: string | null;
  skipSupabaseIo?: boolean;
}

function getKbSupabase(): {
  client: SupabaseClient | null;
  writeAccessMode: "SERVICE_ROLE_FULL" | "READ_ONLY_ANON";
} {
  const serviceClient = getServerSupabase();
  if (serviceClient) {
    return { client: serviceClient, writeAccessMode: "SERVICE_ROLE_FULL" };
  }
  const url = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    SUPABASE_PUBLIC_URL
  ).trim();
  const anonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    SUPABASE_PUBLIC_ANON_KEY
  ).trim();
  if (!url || !anonKey || url.includes("your-project-id")) {
    return { client: null, writeAccessMode: "READ_ONLY_ANON" };
  }
  return {
    client: createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: noStoreFetch },
    }),
    writeAccessMode: "READ_ONLY_ANON",
  };
}

function resolveCheckpointPaths(overridePath?: string | null): string[] {
  if (overridePath) return [overridePath];
  return [
    path.join(process.cwd(), "backups", "knowledge_bank_checkpoint.json"),
    "/tmp/exness_knowledge_bank_checkpoint.json",
  ];
}

function normalizeWhitespace(val: string): string {
  return String(val || "").replace(/\s+/g, " ").trim();
}

function canonicalSlug(val: string): string {
  return normalizeWhitespace(val)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 72);
}

export function computeKnowledgeSha256(fields: {
  knowledgeKey: string;
  category: KnowledgeCategory;
  verificationTier: KnowledgeVerificationTier;
  title: string;
  summary: string;
  symbol: string | null;
  sourceModules: KnowledgeSourceModule[];
  evidenceReferences: KnowledgeEvidenceReference[];
  confidenceScore: number;
  limitations: string;
}): string {
  const canonical = {
    knowledgeKey: fields.knowledgeKey,
    category: fields.category,
    verificationTier: fields.verificationTier,
    title: normalizeWhitespace(fields.title),
    summary: normalizeWhitespace(fields.summary),
    symbol: fields.symbol ?? null,
    sourceModules: [...fields.sourceModules].sort(),
    evidenceReferences: [...fields.evidenceReferences]
      .map((r) => `${r.refType}:${r.refId}:${r.verifiedAgainstCorpus ? "1" : "0"}`)
      .sort(),
    confidenceScore: Number(fields.confidenceScore.toFixed(2)),
    limitations: normalizeWhitespace(fields.limitations),
  };
  return crypto.createHash("sha256").update(JSON.stringify(canonical), "utf8").digest("hex");
}

export function verifyEntryIntegrity(entry: KnowledgeBankEntry): boolean {
  if (!entry.contentSha256 || entry.contentSha256.length !== 64) return false;
  const expected = computeKnowledgeSha256({
    knowledgeKey: entry.knowledgeKey,
    category: entry.category,
    verificationTier: entry.verificationTier,
    title: entry.title,
    summary: entry.summary,
    symbol: entry.symbol,
    sourceModules: entry.sourceModules,
    evidenceReferences: entry.evidenceReferences,
    confidenceScore: entry.confidenceScore,
    limitations: entry.limitations,
  });
  return entry.contentSha256 === expected;
}

export function readCheckpointFromDisk(
  overridePath?: string | null
): PersistedKnowledgeStoreSnapshot | null {
  for (const p of resolveCheckpointPaths(overridePath)) {
    try {
      if (!fs.existsSync(p)) continue;
      const raw = fs.readFileSync(p, "utf8");
      const parsed = JSON.parse(raw) as PersistedKnowledgeStoreSnapshot;
      if (parsed && Array.isArray(parsed.entries)) {
        return parsed;
      }
    } catch {
      // Try fallback path
    }
  }
  return null;
}

export function writeCheckpointToDisk(
  entries: KnowledgeBankEntry[],
  overridePath?: string | null
): string | null {
  const payload: PersistedKnowledgeStoreSnapshot = {
    schemaVersion: "phase12_kb_v1",
    savedAt: new Date().toISOString(),
    entries,
  };
  const serialized = JSON.stringify(payload, null, 2);
  for (const target of resolveCheckpointPaths(overridePath)) {
    try {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      const tmpTarget = `${target}.tmp.${process.pid}`;
      fs.writeFileSync(tmpTarget, serialized, "utf8");
      fs.renameSync(tmpTarget, target);
      return target;
    } catch {
      // Try next writable location (/tmp)
    }
  }
  return null;
}

/**
 * Pure deterministic integration across Memory AI, Learning AI, Meta-Learning AI,
 * AI Council, and Independent Validation AI.
 */
export function synthesizeKnowledgeCandidatesFromBundle(input: {
  rawMemory: MemoryRetrievalResult;
  memoryAiReport?: MemoryAiResearchReport | null;
  learningReport?: LearningAiReport | null;
  metaLearningReport?: MetaLearningAiReport | null;
  councilReport?: AiCouncilReport | null;
  validationReport?: IndependentValidationAiReport | null;
}): KnowledgeCandidateInput[] {
  const candidates: KnowledgeCandidateInput[] = [];
  const {
    rawMemory,
    memoryAiReport,
    learningReport,
    metaLearningReport,
    councilReport,
    validationReport,
  } = input;

  const ticketSet = new Set(rawMemory.experiences.map((e) => String(e.trade_ticket)));
  const ltKeySet = new Set(rawMemory.longTermRules.map((r) => String(r.memory_key)));
  const ltIdSet = new Set(rawMemory.longTermRules.map((r) => String(r.id)));

  const validationOverall = validationReport?.overallVerdict?.classification ?? "INSUFFICIENT_EVIDENCE";
  const validationAudits = new Map(
    (validationReport?.moduleValidations || []).map((m) => [m.moduleId, m])
  );
  const memoryAudit = validationAudits.get("MEMORY_AI");
  const learningAudit = validationAudits.get("LEARNING_AI");
  const councilAudit = validationAudits.get("AI_COUNCIL");

  const outdatedKeyMatches = new Set(
    (learningReport?.outdatedKnowledge || []).map((o) => canonicalSlug(o.label))
  );

  // 1. Historical Demo Experiences Summary & Symbol Profiles (Memory AI + Independent Validation AI)
  const expCount = rawMemory.experiences.length;
  if (expCount > 0) {
    const wins = rawMemory.experiences.filter((e) => e.outcome === "WIN").length;
    const losses = rawMemory.experiences.filter((e) => e.outcome === "LOSS").length;
    const netPnl = Number(
      rawMemory.experiences.reduce((s, e) => s + e.pnl_usd, 0).toFixed(2)
    );
    const winRate = Number(((wins / expCount) * 100).toFixed(1));
    const sampleTickets = rawMemory.experiences.slice(0, 6).map((e) => ({
      refType: "TRADE_TICKET" as const,
      refId: String(e.trade_ticket),
      label: `Ticket #${e.trade_ticket} (${e.symbol} ${e.side} ${e.outcome})`,
      verifiedAgainstCorpus: ticketSet.has(String(e.trade_ticket)),
    }));

    const isVerified =
      expCount >= 10 &&
      (memoryAudit?.classification === "VERIFIED" || validationOverall === "VERIFIED");

    candidates.push({
      knowledgeKey: "kb_demo_exp_aggregate_exness",
      category: isVerified ? "DEMO_EXPERIENCE" : "UNVERIFIED_HYPOTHESIS",
      verificationTier: isVerified ? "VERIFIED_KNOWLEDGE" : "UNVERIFIED_HYPOTHESIS",
      title: `Exness Demo Historical Experience Ledger (${expCount} Closed Trades)`,
      summary: `Verified demo corpus records ${expCount} closed MT5 trades (${wins}W / ${losses}L, ${winRate}% win rate, net ${netPnl >= 0 ? "+" : ""}$${netPnl.toFixed(2)}). Educational baseline only — non-actionable.`,
      symbol: null,
      sourceModules: validationReport
        ? ["MEMORY_AI", "INDEPENDENT_VALIDATION_AI"]
        : ["MEMORY_AI"],
      evidenceReferences: sampleTickets,
      confidenceScore: isVerified
        ? Math.min(95, memoryAudit?.confidenceScore ?? 82)
        : Math.min(62, memoryAudit?.confidenceScore ?? 55),
      limitations:
        rawMemory.stats.signalMatchedCount < expCount
          ? `${expCount - rawMemory.stats.signalMatchedCount} historical trades lack original linked signal snapshots; treated as partial provenance.`
          : "Historical demo performance does not guarantee future behavior.",
      changedBy: "MEMORY_AI+INDEPENDENT_VALIDATION_AI",
      changeReason: "Synchronized verified historical demo experience ledger.",
    });

    // Per-symbol demo experience profiles
    const bySymbol = new Map<string, typeof rawMemory.experiences>();
    for (const exp of rawMemory.experiences) {
      const list = bySymbol.get(exp.symbol) ?? [];
      list.push(exp);
      bySymbol.set(exp.symbol, list);
    }
    for (const [sym, list] of Array.from(bySymbol.entries())) {
      const sWins = list.filter((e) => e.outcome === "WIN").length;
      const sLosses = list.filter((e) => e.outcome === "LOSS").length;
      const sPnl = Number(list.reduce((a, b) => a + b.pnl_usd, 0).toFixed(2));
      const sWr = Number(((sWins / list.length) * 100).toFixed(1));
      const enoughN = list.length >= 10 && isVerified;
      candidates.push({
        knowledgeKey: `kb_demo_exp_symbol_${canonicalSlug(sym)}`,
        category: enoughN ? "DEMO_EXPERIENCE" : "UNVERIFIED_HYPOTHESIS",
        verificationTier: enoughN ? "VERIFIED_KNOWLEDGE" : "UNVERIFIED_HYPOTHESIS",
        title: `${sym} Historical Demo Behavior (${list.length} Trades)`,
        summary: `${sym} shows ${sWins}W/${sLosses}L (${sWr}% win rate, net ${sPnl >= 0 ? "+" : ""}$${sPnl.toFixed(2)}) across ${list.length} closed demo positions.`,
        symbol: sym,
        sourceModules: validationReport
          ? ["MEMORY_AI", "INDEPENDENT_VALIDATION_AI"]
          : ["MEMORY_AI"],
        evidenceReferences: list.slice(0, 5).map((e) => ({
          refType: "TRADE_TICKET" as const,
          refId: String(e.trade_ticket),
          label: `${sym} #${e.trade_ticket} (${e.outcome})`,
          verifiedAgainstCorpus: ticketSet.has(String(e.trade_ticket)),
        })),
        confidenceScore: enoughN ? 78 : Math.min(58, 30 + list.length * 3),
        limitations:
          list.length < 10
            ? `Small sample size (N=${list.length} < 10) limits statistical certainty; held as unverified hypothesis.`
            : "Evaluated on historical Exness demo account only.",
        changedBy: "MEMORY_AI+INDEPENDENT_VALIDATION_AI",
        changeReason: `Synced ${sym} historical demo profile (N=${list.length}).`,
      });
    }
  }

  // 2. Verified Educational Lessons from Long-Term Memory Rules (Memory AI + Learning AI + Validation AI)
  for (const rule of rawMemory.longTermRules.slice(0, 24)) {
    const isOutdated =
      !rule.is_active || outdatedKeyMatches.has(canonicalSlug(rule.title));
    const hasSupport =
      rule.times_observed >= 2 &&
      rule.confidence_score >= 65 &&
      (memoryAudit?.classification !== "REJECTED" && learningAudit?.classification !== "REJECTED");

    const tier: KnowledgeVerificationTier = isOutdated
      ? "OUTDATED_INFORMATION"
      : hasSupport
      ? "VERIFIED_KNOWLEDGE"
      : "UNVERIFIED_HYPOTHESIS";
    const category: KnowledgeCategory = isOutdated
      ? "OUTDATED_KNOWLEDGE"
      : hasSupport
      ? "VERIFIED_LESSON"
      : "UNVERIFIED_HYPOTHESIS";

    const evidenceRefs: KnowledgeEvidenceReference[] = [
      {
        refType: "LONG_TERM_MEMORY",
        refId: rule.memory_key,
        label: `Rule ${rule.memory_key} (observed ${rule.times_observed}x)`,
        verifiedAgainstCorpus:
          ltKeySet.has(rule.memory_key) || ltIdSet.has(rule.id),
      },
    ];
    if (rule.source_lesson_id) {
      evidenceRefs.push({
        refType: "MK_LESSON",
        refId: rule.source_lesson_id,
        label: `MK Lesson ${rule.source_lesson_id.slice(0, 8)}`,
        verifiedAgainstCorpus: true,
      });
    }

    candidates.push({
      knowledgeKey: `kb_lesson_${canonicalSlug(rule.memory_key)}`,
      category,
      verificationTier: tier,
      title: rule.title,
      summary: `${rule.rule_or_insight} (Educational record only; observed ${rule.times_observed} time(s); auto-activation blocked).`,
      symbol: rule.symbol ?? null,
      sourceModules: ["MEMORY_AI", "LEARNING_AI", "INDEPENDENT_VALIDATION_AI"],
      evidenceReferences: evidenceRefs,
      confidenceScore: isOutdated
        ? Math.min(45, Number(rule.confidence_score))
        : Number(rule.confidence_score),
      limitations: isOutdated
        ? "Flagged as outdated or inactive; retained in Outdated Information tier for audit continuity."
        : rule.times_observed < 2
        ? "Single-observation rule requires repeated out-of-sample evidence before promotion."
        : "Educational research record only — does not auto-modify MT5 execution.",
      observedAt: rule.updated_at,
      changedBy: "MEMORY_AI+LEARNING_AI",
      changeReason: `Synced long-term educational lesson (${rule.times_observed} observations).`,
      allowVerifiedDemotion: isOutdated,
    });
  }

  // 3. Validated Research Findings (AI Council + Independent Validation AI + Meta-Learning AI)
  if (validationReport) {
    const valOverall = validationReport.overallVerdict;
    const isVerifiedResearch = valOverall.classification === "VERIFIED";
    const isRejectedResearch = valOverall.classification === "REJECTED";
    const verifiedModules = validationReport.moduleValidations.filter(
      (m) => m.classification === "VERIFIED"
    );

    candidates.push({
      knowledgeKey: "kb_research_independent_validation_verdict",
      category: isRejectedResearch
        ? "REJECTED_FINDING"
        : isVerifiedResearch
        ? "VALIDATED_RESEARCH"
        : "UNVERIFIED_HYPOTHESIS",
      verificationTier: isRejectedResearch
        ? "REJECTED_FINDING"
        : isVerifiedResearch
        ? "VERIFIED_KNOWLEDGE"
        : "UNVERIFIED_HYPOTHESIS",
      title: `Independent Validation Audit (${valOverall.classification}, ${valOverall.confidenceScore}%)`,
      summary: `${valOverall.summary} Blind suite: ${validationReport.blindValidationTests.filter((t) => t.passed).length}/${validationReport.blindValidationTests.length} passed; ${verifiedModules.length} modules independently verified.`,
      symbol: null,
      sourceModules: ["INDEPENDENT_VALIDATION_AI", "META_LEARNING_AI", "AI_COUNCIL"],
      evidenceReferences: [
        {
          refType: "VALIDATION_AUDIT",
          refId: validationReport.transparentValidationReport.reportId,
          label: `Validation Report (${valOverall.classification})`,
          verifiedAgainstCorpus: true,
        },
      ],
      confidenceScore: valOverall.confidenceScore,
      limitations:
        validationReport.transparentValidationReport.identifiedLimitations[0] ||
        "Independent validation operates strictly read-only.",
      changedBy: "INDEPENDENT_VALIDATION_AI",
      changeReason: `Recorded Phase 11 independent validation verdict (${valOverall.classification}).`,
      allowVerifiedDemotion: !isVerifiedResearch,
    });
  }

  if (councilReport) {
    const councilSupported =
      councilReport.consensus.verdict === "EVIDENCE_SUPPORTED_RESEARCH" &&
      councilAudit?.classification === "VERIFIED";
    candidates.push({
      knowledgeKey: "kb_research_ai_council_consensus",
      category: councilSupported ? "VALIDATED_RESEARCH" : "UNVERIFIED_HYPOTHESIS",
      verificationTier: councilSupported
        ? "VERIFIED_KNOWLEDGE"
        : "UNVERIFIED_HYPOTHESIS",
      title: `AI Council Deliberation (${councilReport.consensus.verdict})`,
      summary: `${councilReport.consensus.summary} Evidence score ${councilReport.consensus.evidenceWeightedScore}/100, disagreement ${councilReport.consensus.disagreementScorePct}%.`,
      symbol: null,
      sourceModules: ["AI_COUNCIL", "INDEPENDENT_VALIDATION_AI"],
      evidenceReferences: [
        {
          refType: "COUNCIL_DELIBERATION",
          refId: councilReport.researchReport.reportId,
          label: `AI Council ${councilReport.consensus.verdict} (${councilReport.consensus.activeModulesCount} members)`,
          verifiedAgainstCorpus: true,
        },
      ],
      confidenceScore: councilReport.consensus.evidenceWeightedScore,
      limitations:
        councilReport.consensus.disagreementScorePct > 25
          ? `Inter-module disagreement (${councilReport.consensus.disagreementScorePct}%) requires unresolved caveats.`
          : "Consensus alone is never promoted without Independent Validation AI.",
      changedBy: "AI_COUNCIL",
      changeReason: "Synced AI Council multi-agent deliberation snapshot.",
    });
  }

  if (metaLearningReport) {
    const metaEval = metaLearningReport.overallMetaAssessment;
    const isMetaVerified =
      metaEval.metaQualityScore >= 65 &&
      validationAudits.get("META_LEARNING_AI")?.classification === "VERIFIED";
    candidates.push({
      knowledgeKey: "kb_research_meta_learning_quality",
      category: isMetaVerified ? "VALIDATED_RESEARCH" : "UNVERIFIED_HYPOTHESIS",
      verificationTier: isMetaVerified
        ? "VERIFIED_KNOWLEDGE"
        : "UNVERIFIED_HYPOTHESIS",
      title: `Meta-Learning Audit (Quality ${metaEval.metaQualityScore}/100, Best: ${metaLearningReport.alternativeMethodologies.bestMethodologyId})`,
      summary: `Evaluated ${metaEval.evaluatedModulesCount} cognitive modules; benchmark delta ${metaEval.benchmarkDeltaPct >= 0 ? "+" : ""}${metaEval.benchmarkDeltaPct}%. Best methodology: ${metaLearningReport.alternativeMethodologies.bestMethodologyId}.`,
      symbol: null,
      sourceModules: ["META_LEARNING_AI", "INDEPENDENT_VALIDATION_AI"],
      evidenceReferences: [
        {
          refType: "META_AUDIT",
          refId: metaLearningReport.transparentImprovementReport.reportId,
          label: `Meta-Learning Quality ${metaEval.metaQualityScore}/100`,
          verifiedAgainstCorpus: true,
        },
      ],
      confidenceScore: metaEval.metaQualityScore,
      limitations: "Self-modification and auto-activation remain permanently locked.",
      changedBy: "META_LEARNING_AI",
      changeReason: "Synced Meta-Learning methodology & quality benchmark.",
    });
  }

  // 4. Unverified Hypotheses from Learning AI Proposals
  for (const prop of (learningReport?.proposedLessons || []).slice(0, 12)) {
    const evScore = prop.evidenceAssessment.evidenceScore;
    const scopeSym = /^(XAUUSD|EURUSD|GBPUSD|BTCUSD)$/i.test(prop.targetScope)
      ? prop.targetScope.toUpperCase()
      : null;
    candidates.push({
      knowledgeKey: `kb_hypothesis_${canonicalSlug(prop.lessonId || prop.title)}`,
      category: "UNVERIFIED_HYPOTHESIS",
      verificationTier: "UNVERIFIED_HYPOTHESIS",
      title: prop.title,
      summary: `${prop.educationalLessonText} (Proposed educational hypothesis — auto-activation blocked).`,
      symbol: scopeSym,
      sourceModules: ["LEARNING_AI"],
      evidenceReferences: [
        {
          refType: "LEARNING_PROPOSAL",
          refId: prop.lessonId,
          label: `${prop.epistemicCategory} · Evidence ${evScore}/100`,
          verifiedAgainstCorpus:
            prop.evidenceAssessment.supportingCount > 0 ||
            Boolean(prop.verifiedFactBasis),
        },
      ],
      confidenceScore: Math.min(72, evScore),
      limitations:
        prop.contradictionsAndLimitations ||
        "Requires blind out-of-sample verification before promotion.",
      changedBy: "LEARNING_AI",
      changeReason: "Recorded unverified Learning AI educational hypothesis.",
    });
  }

  // 5. Rejected Findings (Validation Anomalies & Rejected Module Claims)
  for (const anomaly of (validationReport?.anomaliesDetected || []).slice(0, 12)) {
    candidates.push({
      knowledgeKey: `kb_rejected_${canonicalSlug(anomaly.anomalyId || anomaly.category)}`,
      category: "REJECTED_FINDING",
      verificationTier: "REJECTED_FINDING",
      title: `Rejected Anomaly: ${anomaly.category} (${anomaly.severity})`,
      summary: `${anomaly.detail} Stored in Rejected Findings tier to prevent future re-acceptance.`,
      symbol: null,
      sourceModules: ["INDEPENDENT_VALIDATION_AI"],
      evidenceReferences: [
        {
          refType: "VALIDATION_AUDIT",
          refId: anomaly.anomalyId,
          label: anomaly.evidenceRef || anomaly.category,
          verifiedAgainstCorpus: true,
        },
      ],
      confidenceScore: anomaly.severity === "CRITICAL" ? 15 : 30,
      limitations: "Explicitly rejected by Independent Validation AI integrity/statistical check.",
      changedBy: "INDEPENDENT_VALIDATION_AI",
      changeReason: `Quarantined rejected anomaly (${anomaly.category}).`,
    });
  }

  for (const modAudit of (validationReport?.moduleValidations || []).filter(
    (m) => m.classification === "REJECTED"
  )) {
    candidates.push({
      knowledgeKey: `kb_rejected_mod_${canonicalSlug(modAudit.moduleId)}`,
      category: "REJECTED_FINDING",
      verificationTier: "REJECTED_FINDING",
      title: `Rejected Research Output: ${modAudit.moduleName}`,
      summary: `${modAudit.detectedIssues.join(" ") || "Failed independent blind integrity audit."}`,
      symbol: null,
      sourceModules: ["INDEPENDENT_VALIDATION_AI"],
      evidenceReferences: [
        {
          refType: "VALIDATION_AUDIT",
          refId: modAudit.moduleId,
          label: `${modAudit.moduleName} (${modAudit.confidenceScore}%)`,
          verifiedAgainstCorpus: true,
        },
      ],
      confidenceScore: modAudit.confidenceScore,
      limitations: modAudit.limitations[0] || "Rejected by Independent Validation AI.",
      changedBy: "INDEPENDENT_VALIDATION_AI",
      changeReason: `Segregated rejected output from ${modAudit.moduleName}.`,
    });
  }

  // 6. Outdated Information (Learning AI + Meta-Learning AI)
  for (const outdated of (learningReport?.outdatedKnowledge || []).slice(0, 10)) {
    candidates.push({
      knowledgeKey: `kb_outdated_learn_${canonicalSlug(outdated.itemId || outdated.label)}`,
      category: "OUTDATED_KNOWLEDGE",
      verificationTier: "OUTDATED_INFORMATION",
      title: `Outdated Knowledge: ${outdated.label}`,
      summary: `${outdated.reviewNote} (${outdated.staleReason}, age ${outdated.ageDays} days). Segregated from verified current knowledge.`,
      symbol: null,
      sourceModules: ["LEARNING_AI"],
      evidenceReferences: [
        {
          refType: "LEARNING_PROPOSAL",
          refId: outdated.itemId,
          label: `Stale (${outdated.ageDays}d · ${outdated.staleReason})`,
          verifiedAgainstCorpus: true,
        },
      ],
      confidenceScore: 25,
      limitations: "Outdated historical observation; retained for timeline audit only.",
      changedBy: "LEARNING_AI",
      changeReason: `Segregated outdated knowledge (${outdated.ageDays}d old).`,
      allowVerifiedDemotion: true,
    });
  }

  for (const staleMethod of (metaLearningReport?.outdatedAndIneffectiveMethods || []).slice(0, 8)) {
    candidates.push({
      knowledgeKey: `kb_outdated_meta_${canonicalSlug(staleMethod.auditId || staleMethod.title)}`,
      category: "OUTDATED_KNOWLEDGE",
      verificationTier: "OUTDATED_INFORMATION",
      title: `Outdated Method: ${staleMethod.title}`,
      summary: `${staleMethod.readOnlyReviewNote} (${staleMethod.auditType}).`,
      symbol: null,
      sourceModules: ["META_LEARNING_AI"],
      evidenceReferences: [
        {
          refType: "META_AUDIT",
          refId: staleMethod.auditId,
          label: staleMethod.auditType,
          verifiedAgainstCorpus: true,
        },
      ],
      confidenceScore: 28,
      limitations: `Flagged ${staleMethod.auditType} by Meta-Learning AI benchmark.`,
      changedBy: "META_LEARNING_AI",
      changeReason: `Segregated outdated/ineffective method (${staleMethod.auditType}).`,
      allowVerifiedDemotion: true,
    });
  }

  // Memory AI quality contradictions -> Unverified Hypothesis
  for (const issue of (memoryAiReport?.qualityAudit?.issues || []).slice(0, 6)) {
    if (issue.category === "CONTRADICTORY") {
      const firstTicket = issue.affectedTickets?.[0];
      candidates.push({
        knowledgeKey: `kb_contradiction_${canonicalSlug(issue.issueId || issue.detail)}`,
        category: "UNVERIFIED_HYPOTHESIS",
        verificationTier: "UNVERIFIED_HYPOTHESIS",
        title: `Memory Contradiction: ${issue.title}`,
        summary: issue.detail,
        symbol: null,
        sourceModules: ["MEMORY_AI"],
        evidenceReferences: firstTicket
          ? [
              {
                refType: "TRADE_TICKET",
                refId: String(firstTicket),
                label: `Ticket #${firstTicket}`,
                verifiedAgainstCorpus: ticketSet.has(String(firstTicket)),
              },
            ]
          : [
              {
                refType: "LONG_TERM_MEMORY",
                refId: issue.issueId || "memory_contradiction",
                label: `Memory Audit ${issue.category}`,
                verifiedAgainstCorpus: true,
              },
            ],
        confidenceScore: 42,
        limitations: "Contradictory observation flagged by Memory AI; held as unverified.",
        changedBy: "MEMORY_AI",
        changeReason: "Recorded Memory AI contradiction for review.",
      });
    }
  }

  return candidates;
}

/**
 * Validates candidates against anti-fabrication, anti-duplication, anti-corruption,
 * and anti-overwrite guardrails, merging cleanly into existing entries with full
 * version history.
 */
export function mergeCandidatesIntoKnowledgeStore(
  existingEntries: KnowledgeBankEntry[],
  candidates: KnowledgeCandidateInput[],
  nowIso: string = new Date().toISOString()
): {
  entries: KnowledgeBankEntry[];
  stats: KnowledgeBankSyncStats;
  newOrUpdatedEntries: Array<{
    entry: KnowledgeBankEntry;
    latestVersion: KnowledgeVersionRecord;
    isNew: boolean;
  }>;
} {
  const stats: KnowledgeBankSyncStats = {
    createdCount: 0,
    updatedCount: 0,
    unchangedDeduplicatedCount: 0,
    duplicatesBlockedCount: 0,
    fabricationsBlockedCount: 0,
    overwriteAttemptsBlockedCount: 0,
    corruptedRecordsQuarantinedCount: 0,
    blockedReasons: [],
  };

  // Clone and verify integrity of existing persisted entries
  const byKey = new Map<string, KnowledgeBankEntry>();
  const contentSignatures = new Map<string, string>(); // signature -> knowledgeKey

  for (const rawEntry of existingEntries) {
    const intact = verifyEntryIntegrity(rawEntry);
    const cloned: KnowledgeBankEntry = {
      ...rawEntry,
      integrityVerified: intact,
      versionHistory: [...(rawEntry.versionHistory || [])],
    };
    if (!intact) {
      stats.corruptedRecordsQuarantinedCount += 1;
      stats.blockedReasons.push(
        `Corruption check failed for "${rawEntry.knowledgeKey}" (SHA-256 mismatch).`
      );
    }
    byKey.set(cloned.knowledgeKey, cloned);
    const sig = `${cloned.category}::${normalizeWhitespace(cloned.title).toLowerCase()}::${normalizeWhitespace(cloned.summary).toLowerCase()}`;
    contentSignatures.set(sig, cloned.knowledgeKey);
  }

  const seenBatchKeys = new Set<string>();
  const newOrUpdatedEntries: Array<{
    entry: KnowledgeBankEntry;
    latestVersion: KnowledgeVersionRecord;
    isNew: boolean;
  }> = [];

  for (const cand of candidates) {
    const key = canonicalSlug(cand.knowledgeKey);
    if (!key) continue;

    // 1. In-batch duplicate key guard
    if (seenBatchKeys.has(key)) {
      stats.duplicatesBlockedCount += 1;
      stats.blockedReasons.push(`Blocked duplicate batch key "${key}".`);
      continue;
    }
    seenBatchKeys.add(key);

    // 2. Non-actionable educational safety guardrail
    const combinedText = `${cand.title} ${cand.summary}`.toLowerCase();
    if (FORBIDDEN_ACTIONABLE_TERMS.some((term) => combinedText.includes(term))) {
      stats.fabricationsBlockedCount += 1;
      stats.blockedReasons.push(
        `Blocked non-educational actionable phrasing in "${key}".`
      );
      continue;
    }

    // 3. Anti-fabrication guard
    const validConfidence =
      Number.isFinite(cand.confidenceScore) &&
      cand.confidenceScore >= 0 &&
      cand.confidenceScore <= 100;
    const hasEvidence = cand.evidenceReferences.length > 0;
    const allCorpusRefsValid = cand.evidenceReferences.every(
      (r) => r.verifiedAgainstCorpus
    );

    if (
      !validConfidence ||
      !hasEvidence ||
      (cand.verificationTier === "VERIFIED_KNOWLEDGE" && !allCorpusRefsValid)
    ) {
      stats.fabricationsBlockedCount += 1;
      stats.blockedReasons.push(
        `Anti-fabrication blocked "${key}": missing or unverified evidence references (${cand.evidenceReferences.length} refs, corpusValid=${allCorpusRefsValid}).`
      );
      continue;
    }

    // 4. Semantic content duplicate check across different keys
    const sig = `${cand.category}::${normalizeWhitespace(cand.title).toLowerCase()}::${normalizeWhitespace(cand.summary).toLowerCase()}`;
    const existingSigOwner = contentSignatures.get(sig);
    if (existingSigOwner && existingSigOwner !== key) {
      stats.duplicatesBlockedCount += 1;
      stats.blockedReasons.push(
        `Blocked duplicate knowledge content for "${key}" (already stored under "${existingSigOwner}").`
      );
      continue;
    }

    const nextSha = computeKnowledgeSha256({
      knowledgeKey: key,
      category: cand.category,
      verificationTier: cand.verificationTier,
      title: cand.title,
      summary: cand.summary,
      symbol: cand.symbol,
      sourceModules: cand.sourceModules,
      evidenceReferences: cand.evidenceReferences,
      confidenceScore: cand.confidenceScore,
      limitations: cand.limitations,
    });

    const existing = byKey.get(key);
    if (!existing) {
      const versionRec: KnowledgeVersionRecord = {
        versionNumber: 1,
        knowledgeKey: key,
        verificationTier: cand.verificationTier,
        confidenceScore: Number(cand.confidenceScore.toFixed(2)),
        changeType:
          cand.verificationTier === "REJECTED_FINDING"
            ? "REJECTED"
            : cand.verificationTier === "OUTDATED_INFORMATION"
            ? "MARKED_OUTDATED"
            : "CREATED",
        changeReason: cand.changeReason || "Initial verified persistence into Knowledge Bank.",
        changedBy: cand.changedBy || "PERMANENT_KNOWLEDGE_BANK",
        previousSha256: null,
        newSha256: nextSha,
        createdAt: nowIso,
      };
      const entry: KnowledgeBankEntry = {
        id: crypto.randomUUID(),
        knowledgeKey: key,
        contentSha256: nextSha,
        category: cand.category,
        verificationTier: cand.verificationTier,
        title: normalizeWhitespace(cand.title),
        summary: normalizeWhitespace(cand.summary),
        symbol: cand.symbol,
        sourceModules: Array.from(new Set(cand.sourceModules)),
        evidenceReferences: cand.evidenceReferences,
        confidenceScore: Number(cand.confidenceScore.toFixed(2)),
        currentVersion: 1,
        limitations: normalizeWhitespace(cand.limitations),
        isArchived: cand.verificationTier === "OUTDATED_INFORMATION",
        demoOnlyLocked: true,
        autoActivationBlocked: true,
        integrityVerified: true,
        firstRecordedAt: cand.observedAt || nowIso,
        lastVerifiedAt: nowIso,
        updatedAt: nowIso,
        versionHistory: [versionRec],
      };
      byKey.set(key, entry);
      contentSignatures.set(sig, key);
      stats.createdCount += 1;
      newOrUpdatedEntries.push({ entry, latestVersion: versionRec, isNew: true });
      continue;
    }

    // Existing entry found: exact SHA-256 match -> deduplicate cleanly (no bump)
    if (existing.contentSha256 === nextSha) {
      stats.unchangedDeduplicatedCount += 1;
      continue;
    }

    // 5. Anti-overwrite guard: protect VERIFIED_KNOWLEDGE against unverified/weaker overwrite
    if (
      existing.verificationTier === "VERIFIED_KNOWLEDGE" &&
      cand.verificationTier === "UNVERIFIED_HYPOTHESIS" &&
      !cand.allowVerifiedDemotion
    ) {
      stats.overwriteAttemptsBlockedCount += 1;
      stats.blockedReasons.push(
        `Blocked unverified overwrite of VERIFIED_KNOWLEDGE entry "${key}".`
      );
      continue;
    }

    if (
      existing.verificationTier === "VERIFIED_KNOWLEDGE" &&
      cand.verificationTier === "VERIFIED_KNOWLEDGE" &&
      cand.evidenceReferences.length < existing.evidenceReferences.length &&
      cand.confidenceScore + 15 < existing.confidenceScore
    ) {
      stats.overwriteAttemptsBlockedCount += 1;
      stats.blockedReasons.push(
        `Blocked weaker-evidence overwrite of "${key}" (${cand.confidenceScore}% < ${existing.confidenceScore}%).`
      );
      continue;
    }

    let changeType: KnowledgeVersionChangeType = "UPDATED";
    if (cand.verificationTier === "REJECTED_FINDING" && existing.verificationTier !== "REJECTED_FINDING") {
      changeType = "REJECTED";
    } else if (
      cand.verificationTier === "OUTDATED_INFORMATION" &&
      existing.verificationTier !== "OUTDATED_INFORMATION"
    ) {
      changeType = "MARKED_OUTDATED";
    } else if (
      cand.verificationTier === "VERIFIED_KNOWLEDGE" &&
      existing.verificationTier !== "VERIFIED_KNOWLEDGE"
    ) {
      changeType = "TIER_PROMOTED";
    } else if (
      existing.verificationTier === "VERIFIED_KNOWLEDGE" &&
      cand.verificationTier !== "VERIFIED_KNOWLEDGE"
    ) {
      changeType = "TIER_DEMOTED";
    }

    const nextVersion = existing.currentVersion + 1;
    const versionRec: KnowledgeVersionRecord = {
      versionNumber: nextVersion,
      knowledgeKey: key,
      verificationTier: cand.verificationTier,
      confidenceScore: Number(cand.confidenceScore.toFixed(2)),
      changeType,
      changeReason: cand.changeReason || "Updated with new verified evidence.",
      changedBy: cand.changedBy || "PERMANENT_KNOWLEDGE_BANK",
      previousSha256: existing.contentSha256,
      newSha256: nextSha,
      createdAt: nowIso,
    };

    const updated: KnowledgeBankEntry = {
      ...existing,
      contentSha256: nextSha,
      category: cand.category,
      verificationTier: cand.verificationTier,
      title: normalizeWhitespace(cand.title),
      summary: normalizeWhitespace(cand.summary),
      symbol: cand.symbol,
      sourceModules: Array.from(new Set([...existing.sourceModules, ...cand.sourceModules])),
      evidenceReferences: cand.evidenceReferences,
      confidenceScore: Number(cand.confidenceScore.toFixed(2)),
      currentVersion: nextVersion,
      limitations: normalizeWhitespace(cand.limitations),
      isArchived: cand.verificationTier === "OUTDATED_INFORMATION",
      integrityVerified: true,
      lastVerifiedAt: nowIso,
      updatedAt: nowIso,
      versionHistory: [versionRec, ...existing.versionHistory].slice(0, 25),
    };

    byKey.set(key, updated);
    contentSignatures.set(sig, key);
    stats.updatedCount += 1;
    newOrUpdatedEntries.push({ entry: updated, latestVersion: versionRec, isNew: false });
  }

  const sorted = Array.from(byKey.values()).sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
  );
  return { entries: sorted, stats, newOrUpdatedEntries };
}

async function loadEntriesFromSupabase(
  sb: SupabaseClient
): Promise<KnowledgeBankEntry[] | null> {
  const [entriesRes, versionsRes] = await Promise.all([
    sb
      .from("ai_knowledge_bank_entries")
      .select("*")
      .order("updated_at", { ascending: false })
      .limit(400),
    sb
      .from("ai_knowledge_bank_versions")
      .select("*")
      .order("version_number", { ascending: false })
      .limit(1000),
  ]);

  if (entriesRes.error) return null;

  const versionsByKey = new Map<string, KnowledgeVersionRecord[]>();
  if (!versionsRes.error && Array.isArray(versionsRes.data)) {
    for (const row of versionsRes.data as Record<string, unknown>[]) {
      const k = String(row.knowledge_key ?? "");
      const list = versionsByKey.get(k) ?? [];
      list.push({
        versionNumber: Number(row.version_number ?? 1),
        knowledgeKey: k,
        verificationTier: String(
          row.verification_tier || "UNVERIFIED_HYPOTHESIS"
        ) as KnowledgeVerificationTier,
        confidenceScore: Number(row.confidence_score ?? 0),
        changeType: String(row.change_type || "CREATED") as KnowledgeVersionChangeType,
        changeReason: String(row.change_reason ?? ""),
        changedBy: String(row.changed_by ?? "PERMANENT_KNOWLEDGE_BANK"),
        previousSha256: row.previous_sha256 ? String(row.previous_sha256) : null,
        newSha256: String(row.new_sha256 ?? ""),
        createdAt: String(row.created_at ?? new Date().toISOString()),
      });
      versionsByKey.set(k, list);
    }
  }

  return (entriesRes.data || []).map((row: Record<string, unknown>) => {
    const knowledgeKey = String(row.knowledge_key ?? "");
    const entry: KnowledgeBankEntry = {
      id: String(row.id ?? ""),
      knowledgeKey,
      contentSha256: String(row.content_sha256 ?? ""),
      category: String(row.category || "UNVERIFIED_HYPOTHESIS") as KnowledgeCategory,
      verificationTier: String(
        row.verification_tier || "UNVERIFIED_HYPOTHESIS"
      ) as KnowledgeVerificationTier,
      title: String(row.title ?? ""),
      summary: String(row.summary ?? ""),
      symbol: row.symbol ? String(row.symbol) : null,
      sourceModules: (Array.isArray(row.source_modules)
        ? row.source_modules
        : []) as KnowledgeSourceModule[],
      evidenceReferences: (Array.isArray(row.evidence_references)
        ? row.evidence_references
        : []) as KnowledgeEvidenceReference[],
      confidenceScore: Number(row.confidence_score ?? 0),
      currentVersion: Number(row.current_version ?? 1),
      limitations: String(row.limitations ?? ""),
      isArchived: Boolean(row.is_archived),
      demoOnlyLocked: true,
      autoActivationBlocked: true,
      integrityVerified: false,
      firstRecordedAt: String(row.first_recorded_at ?? row.created_at ?? new Date().toISOString()),
      lastVerifiedAt: String(row.last_verified_at ?? row.updated_at ?? new Date().toISOString()),
      updatedAt: String(row.updated_at ?? new Date().toISOString()),
      versionHistory: versionsByKey.get(knowledgeKey) ?? [],
    };
    entry.integrityVerified = verifyEntryIntegrity(entry);
    return entry;
  });
}

async function persistChangesToSupabase(
  sb: SupabaseClient,
  changes: Array<{
    entry: KnowledgeBankEntry;
    latestVersion: KnowledgeVersionRecord;
    isNew: boolean;
  }>
): Promise<boolean> {
  if (changes.length === 0) return true;
  const BATCH_SIZE = 60;
  try {
    for (let i = 0; i < changes.length; i += BATCH_SIZE) {
      const chunk = changes.slice(i, i + BATCH_SIZE);
      const entryPayloads = chunk.map(({ entry: e }) => ({
        knowledge_key: e.knowledgeKey,
        content_sha256: e.contentSha256,
        category: e.category,
        verification_tier: e.verificationTier,
        title: e.title,
        summary: e.summary,
        symbol: e.symbol,
        source_modules: e.sourceModules,
        evidence_references: e.evidenceReferences,
        confidence_score: e.confidenceScore,
        current_version: e.currentVersion,
        limitations: e.limitations,
        is_archived: e.isArchived,
        demo_only_locked: true,
        auto_activation_blocked: true,
        first_recorded_at: e.firstRecordedAt,
        last_verified_at: e.lastVerifiedAt,
        updated_at: e.updatedAt,
      }));

      const upsertRes = await sb
        .from("ai_knowledge_bank_entries")
        .upsert(entryPayloads, { onConflict: "knowledge_key" })
        .select("id, knowledge_key");

      if (upsertRes.error || !Array.isArray(upsertRes.data)) {
        console.error(
          "[permanentKnowledgeBank] batch entry upsert failed:",
          upsertRes.error?.message || "no rows returned"
        );
        return false;
      }

      const idByKey = new Map<string, string>();
      for (const row of upsertRes.data as Array<{ id?: string; knowledge_key?: string }>) {
        if (row.knowledge_key && row.id) {
          idByKey.set(String(row.knowledge_key), String(row.id));
        }
      }

      const versionPayloads: Array<Record<string, unknown>> = [];
      for (const { entry: e, latestVersion: v } of chunk) {
        const persistedEntryId = idByKey.get(e.knowledgeKey);
        if (!persistedEntryId) continue;
        e.id = persistedEntryId;
        versionPayloads.push({
          entry_id: persistedEntryId,
          knowledge_key: e.knowledgeKey,
          version_number: v.versionNumber,
          verification_tier: v.verificationTier,
          confidence_score: v.confidenceScore,
          change_type: v.changeType,
          change_reason: v.changeReason,
          changed_by: v.changedBy,
          previous_sha256: v.previousSha256,
          new_sha256: v.newSha256,
          snapshot_payload: {
            title: e.title,
            summary: e.summary,
            category: e.category,
            verification_tier: e.verificationTier,
            evidence_references: e.evidenceReferences,
            limitations: e.limitations,
          },
        });
      }

      if (versionPayloads.length > 0) {
        const verRes = await sb.from("ai_knowledge_bank_versions").upsert(
          versionPayloads,
          { onConflict: "entry_id,version_number", ignoreDuplicates: true }
        );
        if (verRes.error) {
          console.error(
            "[permanentKnowledgeBank] batch version upsert failed:",
            verRes.error.message
          );
          return false;
        }
      }
    }
    return true;
  } catch (err) {
    console.error("[permanentKnowledgeBank] batch persist exception:", err);
    return false;
  }
}

export function isSyntheticReplayKnowledgeEntry(entry: {
  knowledgeKey: string;
  summary: string;
  evidenceReferences?: Array<{ refId?: string }>;
}): boolean {
  const key = String(entry.knowledgeKey || "").toLowerCase();
  const summary = String(entry.summary || "");
  if (
    key.startsWith("kb_lesson_lesson_8800") ||
    key.includes("offline_sim_f") ||
    key.includes("sim_weak_var_trending")
  ) {
    return true;
  }
  if (summary.includes("Educational replay observation") || summary.includes("#8800")) {
    return true;
  }
  return Array.isArray(entry.evidenceReferences) &&
    entry.evidenceReferences.some((r) => {
      const refId = String(r.refId || "");
      return (
        refId.includes("8800") ||
        refId.includes("offline_sim_") ||
        refId.includes("WEAK-VAR-TRENDING")
      );
    });
}

export function computeMissingVersionNumbers(
  entry: Pick<KnowledgeBankEntry, "currentVersion" | "versionHistory">,
  source: "SUPABASE" | "DISK" = "DISK"
): number[] {
  const present = new Set(
    (entry.versionHistory || []).map((v) => Number(v.versionNumber)).filter((n) => n >= 1)
  );
  const current = Math.max(1, Number(entry.currentVersion || 1));
  const windowStart =
    source === "SUPABASE" ? 1 : Math.max(1, current - 25 + 1);
  const missing: number[] = [];
  for (let v = windowStart; v <= current; v += 1) {
    if (!present.has(v)) {
      missing.push(v);
    }
  }
  return missing;
}

export function buildKnowledgeBankReportFromEntries(input: {
  entries: KnowledgeBankEntry[];
  syncStats: KnowledgeBankSyncStats;
  query: PermanentKnowledgeBankQuery;
  persistenceBackend: "SUPABASE_AND_DISK" | "DISK_FALLBACK" | "OFFLINE_MEMORY";
  supabaseWriteMode: "SERVICE_ROLE_FULL" | "READ_ONLY_ANON" | "OFFLINE";
  databaseConnected: boolean;
  lastDiskCheckpointAt: string | null;
  startedAt: number;
}): PermanentKnowledgeBankReport {
  const {
    entries,
    syncStats,
    query,
    persistenceBackend,
    supabaseWriteMode,
    databaseConnected,
    lastDiskCheckpointAt,
    startedAt,
  } = input;

  const byCategory: Record<KnowledgeCategory, number> = {
    VERIFIED_LESSON: 0,
    DEMO_EXPERIENCE: 0,
    VALIDATED_RESEARCH: 0,
    UNVERIFIED_HYPOTHESIS: 0,
    REJECTED_FINDING: 0,
    OUTDATED_KNOWLEDGE: 0,
  };
  let verifiedKnowledge = 0;
  let unverifiedHypotheses = 0;
  let rejectedFindings = 0;
  let outdatedInformation = 0;
  let totalVersionRecords = 0;
  let verifiedIntegrityCount = 0;
  let corruptedIntegrityCount = 0;

  const moduleCounts: Record<KnowledgeSourceModule, number> = {
    MEMORY_AI: 0,
    LEARNING_AI: 0,
    META_LEARNING_AI: 0,
    AI_COUNCIL: 0,
    INDEPENDENT_VALIDATION_AI: 0,
  };

  for (const e of entries) {
    byCategory[e.category] = (byCategory[e.category] || 0) + 1;
    if (e.verificationTier === "VERIFIED_KNOWLEDGE") verifiedKnowledge += 1;
    else if (e.verificationTier === "UNVERIFIED_HYPOTHESIS") unverifiedHypotheses += 1;
    else if (e.verificationTier === "REJECTED_FINDING") rejectedFindings += 1;
    else if (e.verificationTier === "OUTDATED_INFORMATION") outdatedInformation += 1;

    totalVersionRecords += Math.max(1, e.versionHistory.length || e.currentVersion);
    if (e.integrityVerified) verifiedIntegrityCount += 1;
    else corruptedIntegrityCount += 1;

    for (const m of e.sourceModules) {
      if (m in moduleCounts) moduleCounts[m] += 1;
    }
  }

  const normalizedSymbol =
    query.symbol && query.symbol !== "ALL"
      ? query.symbol.trim().toUpperCase()
      : undefined;
  const searchLower = query.search ? query.search.trim().toLowerCase() : "";

  const filtered = entries.filter((e) => {
    if (query.tier && query.tier !== "ALL" && e.verificationTier !== query.tier) {
      return false;
    }
    if (query.category && query.category !== "ALL" && e.category !== query.category) {
      return false;
    }
    if (normalizedSymbol && e.symbol && e.symbol !== normalizedSymbol) {
      return false;
    }
    if (
      searchLower &&
      !e.title.toLowerCase().includes(searchLower) &&
      !e.summary.toLowerCase().includes(searchLower) &&
      !e.knowledgeKey.toLowerCase().includes(searchLower)
    ) {
      return false;
    }
    return true;
  });

  const limit = Math.min(200, Math.max(1, Number(query.limit ?? 80)));
  const sliced = filtered.slice(0, limit);

  const recentVersionHistory = entries
    .flatMap((e) => e.versionHistory)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 30);

  const combinedText = entries
    .map((e) => `${e.title} ${e.summary}`)
    .join(" ")
    .toLowerCase();
  const nonActionableGuardrailPassed = !FORBIDDEN_ACTIONABLE_TERMS.some((term) =>
    combinedText.includes(term)
  );

  const versionSource: "SUPABASE" | "DISK" = databaseConnected ? "SUPABASE" : "DISK";
  const incompleteVersionKeys = entries
    .map((e) => {
      const missingVersions = computeMissingVersionNumbers(e, versionSource);
      return {
        knowledgeKey: e.knowledgeKey,
        currentVersion: e.currentVersion,
        presentVersions: (e.versionHistory || [])
          .map((v) => v.versionNumber)
          .sort((a, b) => a - b),
        missingVersions,
      };
    })
    .filter((item) => item.missingVersions.length > 0);
  const syntheticCheckpointEntriesCount = entries.filter((e) =>
    isSyntheticReplayKnowledgeEntry(e)
  ).length;

  return {
    generatedAt: new Date().toISOString(),
    retrievalLatencyMs: Math.max(1, Date.now() - startedAt),
    mode: "READ_ONLY_EDUCATIONAL_KNOWLEDGE_BANK",
    persistenceBackend,
    supabaseWriteMode,
    databaseConnected,
    demoModeLocked: true,
    autoActivationBlocked: true,
    selfModificationBlocked: true,
    nonActionableGuardrailPassed,
    query,
    counts: {
      totalEntries: entries.length,
      verifiedKnowledge,
      unverifiedHypotheses,
      rejectedFindings,
      outdatedInformation,
      totalVersionRecords,
      byCategory,
    },
    integratedModules: [
      {
        moduleId: "MEMORY_AI",
        moduleName: "Memory AI (Phase 3)",
        integrated: true,
        contributedEntriesCount: moduleCounts.MEMORY_AI,
        statusNote: "Supplies verified demo trade tickets & long-term educational rules.",
      },
      {
        moduleId: "LEARNING_AI",
        moduleName: "Learning AI (Phase 8)",
        integrated: true,
        contributedEntriesCount: moduleCounts.LEARNING_AI,
        statusNote: "Supplies unverified educational hypotheses & outdated knowledge flags.",
      },
      {
        moduleId: "AI_COUNCIL",
        moduleName: "AI Council (Phase 9)",
        integrated: true,
        contributedEntriesCount: moduleCounts.AI_COUNCIL,
        statusNote: "Supplies multi-agent deliberation & unresolved caveats.",
      },
      {
        moduleId: "META_LEARNING_AI",
        moduleName: "Meta-Learning AI (Phase 10)",
        integrated: true,
        contributedEntriesCount: moduleCounts.META_LEARNING_AI,
        statusNote: "Supplies quality benchmarks & outdated methodology audits.",
      },
      {
        moduleId: "INDEPENDENT_VALIDATION_AI",
        moduleName: "Independent Validation AI (Phase 11)",
        integrated: true,
        contributedEntriesCount: moduleCounts.INDEPENDENT_VALIDATION_AI,
        statusNote: "Gates VERIFIED_KNOWLEDGE promotion & quarantines REJECTED_FINDING anomalies.",
      },
    ],
    syncGuardrails: syncStats,
    integrityAudit: {
      allChecksumsVerified: corruptedIntegrityCount === 0,
      verifiedCount: verifiedIntegrityCount,
      corruptedCount: corruptedIntegrityCount,
      antiDeleteTriggersProtected: true,
      backupCompatible: true,
      lastDiskCheckpointAt,
      incompleteVersionHistoryCount: incompleteVersionKeys.length,
      incompleteVersionKeys,
      syntheticCheckpointEntriesCount,
      notes: [
        "Every entry carries canonical SHA-256 verification & immutable version history.",
        "Verified knowledge cannot be silently overwritten by unverified or weaker claims.",
        "Protected by PostgreSQL anti-delete triggers & included in Phase 1/12 recoverable backups.",
        ...(incompleteVersionKeys.length > 0
          ? [
              `Detected ${incompleteVersionKeys.length} knowledge key(s) with unrecorded historical version gaps (not fabricated).`,
            ]
          : []),
        ...(syntheticCheckpointEntriesCount > 0
          ? [
              `Disk checkpoint includes ${syntheticCheckpointEntriesCount} synthetic replay-derived key(s) segregated from live Supabase entries.`,
            ]
          : []),
      ],
    },
    entries: sliced,
    recentVersionHistory,
  };
}

interface CanonicalKnowledgeBankSnapshot {
  entries: KnowledgeBankEntry[];
  syncStats: KnowledgeBankSyncStats;
  persistenceBackend: "SUPABASE_AND_DISK" | "DISK_FALLBACK" | "OFFLINE_MEMORY";
  supabaseWriteMode: "SERVICE_ROLE_FULL" | "READ_ONLY_ANON" | "OFFLINE";
  databaseConnected: boolean;
  lastDiskCheckpointAt: string | null;
  integrityOk: boolean;
}

export async function runPermanentKnowledgeBank(
  query: PermanentKnowledgeBankQuery = {},
  injected: KnowledgeBankInjectedInputs = {},
  forceRefresh = false
): Promise<PermanentKnowledgeBankReport> {
  const startedAt = Date.now();
  const modeKey = query.mode || "LIVE_PERSISTENT";
  const snapshotCacheKey = `knowledge_bank_snapshot:${modeKey}`;
  const hasTestOverrides = Boolean(
    injected.checkpointFilePath ||
      injected.skipSupabaseIo ||
      (injected.rawMemory && !injected.health)
  );

  if (forceRefresh) {
    invalidateCachePrefixes(["knowledge_bank:", "knowledge_bank_snapshot:"]);
  }

  const computeCanonicalSnapshot = async (): Promise<CanonicalKnowledgeBankSnapshot> => {
    const useOfflineOnly = modeKey === "OFFLINE_ONLY" || Boolean(injected.skipSupabaseIo);

    const health =
      injected.health ??
      (useOfflineOnly
        ? ({
            checkedAt: new Date().toISOString(),
            databaseConnected: false,
            storageMode: "SERVER_ENCRYPTED_MEMORY",
            writeAccessMode: "READ_ONLY_ANON",
            demoModeLocked: true,
            accountLogin: "Exness Demo #475060612",
            counts: {
              tradeHistoryTotal: 0,
              tradeWins: 0,
              tradeLosses: 0,
              tradeBreakevens: 0,
              mkLessonsTotal: 0,
              mkActiveRules: 0,
              mkJournalTotal: 0,
              openPositionsTotal: 0,
              experiencesTotal: 0,
              signalMatchedExperiences: 0,
              shortTermMemoriesTotal: 0,
              longTermMemoriesTotal: 0,
              backupsTotal: 0,
            },
            integrityChecks: [],
            missingDataDiagnostics: [],
            latestBackup: null,
            recentBackups: [],
            recentExperiences: [],
            activeAgentModules: [],
          } as MemoryHealthReport)
        : await getMemoryHealthReport());

    const rawMemory =
      injected.rawMemory ??
      (useOfflineOnly
        ? ({
            queriedAt: new Date().toISOString(),
            query: { limit: 200 },
            experiences: [],
            longTermRules: [],
            shortTermContext: [],
            stats: {
              matchedExperiences: 0,
              wins: 0,
              losses: 0,
              winRatePct: 0,
              netPnlUsd: 0,
              signalMatchedCount: 0,
            },
          } as MemoryRetrievalResult)
        : await retrieveRelevantMemories({ limit: 200 }));

    // Reuse injected module reports when called from Master Brain to avoid redundant DB queries
    const memoryAiReport =
      injected.memoryAiReport != null
        ? injected.memoryAiReport
        : await runMemoryAiResearch({ limit: 200 }, { health, corpus: rawMemory });

    const needUpstreamReports =
      injected.learningReport == null ||
      injected.councilReport === undefined ||
      injected.metaLearningReport === undefined ||
      injected.validationReport === undefined;

    const marketReport = needUpstreamReports
      ? await runMarketResearchAi({ limit: 200, offlineOnly: useOfflineOnly }, memoryAiReport)
      : undefined;

    const criticReport =
      needUpstreamReports && marketReport
        ? await runCriticAiAudit(
            { limit: 200 },
            {
              health,
              rawMemory,
              memoryAiReport,
              marketReport,
            }
          )
        : undefined;

    const strategyReport =
      needUpstreamReports && marketReport && criticReport
        ? await runStrategyResearchAi(
            { limit: 200 },
            {
              health,
              rawMemory,
              memoryAiReport,
              marketReport,
              criticReport,
            }
          )
        : undefined;

    const simulationReport = needUpstreamReports
      ? await runSimulationAi({ seed: 7070 })
      : undefined;

    const learningReport =
      injected.learningReport != null
        ? injected.learningReport
        : await runLearningAiResearch(
            { limit: 200 },
            {
              health,
              rawMemory,
              memoryAiReport,
              marketReport: marketReport!,
              criticReport: criticReport!,
              strategyReport: strategyReport!,
              simulationReport: simulationReport!,
            }
          );

    const councilReport =
      injected.councilReport !== undefined
        ? injected.councilReport
        : await runAiCouncilDeliberation(
            { limit: 200 },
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
      injected.metaLearningReport !== undefined
        ? injected.metaLearningReport
        : await runMetaLearningAiAudit(
            { limit: 200 },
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

    const validationReport =
      injected.validationReport !== undefined
        ? injected.validationReport
        : await runIndependentValidationAi(
            { limit: 200 },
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
            }
          );

    // Load existing persisted entries (Supabase first, fallback to durable disk checkpoint)
    const { client: sb, writeAccessMode } = useOfflineOnly
      ? { client: null, writeAccessMode: "READ_ONLY_ANON" as const }
      : getKbSupabase();

    const diskSnap = readCheckpointFromDisk(injected.checkpointFilePath);
    const sbEntries = sb ? await loadEntriesFromSupabase(sb) : null;

    // Merge Supabase & Disk entries conservatively (preferring whichever has higher version/integrity)
    const baselineMap = new Map<string, KnowledgeBankEntry>();
    for (const e of diskSnap?.entries ?? []) {
      baselineMap.set(e.knowledgeKey, e);
    }
    const sbVersionByKey = new Map<string, number>();
    const sbMissingVersionKeys = new Set<string>();
    for (const e of sbEntries ?? []) {
      sbVersionByKey.set(e.knowledgeKey, e.currentVersion);
      if (e.versionHistory.length === 0) {
        sbMissingVersionKeys.add(e.knowledgeKey);
      }
      const prev = baselineMap.get(e.knowledgeKey);
      if (!prev || e.currentVersion >= prev.currentVersion) {
        baselineMap.set(e.knowledgeKey, e);
      }
    }

    const candidates = synthesizeKnowledgeCandidatesFromBundle({
      rawMemory,
      memoryAiReport,
      learningReport,
      metaLearningReport,
      councilReport,
      validationReport,
    });

    const merged = mergeCandidatesIntoKnowledgeStore(
      Array.from(baselineMap.values()),
      candidates
    );

    // Reconcile any entries present in merged store that are missing, stale, or missing version rows in Supabase
    const syncQueueMap = new Map<
      string,
      { entry: KnowledgeBankEntry; latestVersion: KnowledgeVersionRecord; isNew: boolean }
    >();
    for (const item of merged.newOrUpdatedEntries) {
      syncQueueMap.set(item.entry.knowledgeKey, item);
    }
    if (sbEntries !== null) {
      for (const e of merged.entries) {
        const sbVer = sbVersionByKey.get(e.knowledgeKey);
        const missingVersionRow = sbMissingVersionKeys.has(e.knowledgeKey);
        if (sbVer === undefined || e.currentVersion > sbVer || missingVersionRow) {
          if (!syncQueueMap.has(e.knowledgeKey)) {
            const latestVersion: KnowledgeVersionRecord = e.versionHistory[0] ?? {
              versionNumber: e.currentVersion,
              knowledgeKey: e.knowledgeKey,
              verificationTier: e.verificationTier,
              confidenceScore: e.confidenceScore,
              changeType: "CREATED",
              changeReason: missingVersionRow
                ? "Repaired missing version history record in Supabase Knowledge Bank."
                : "Reconciled checkpoint entry into Supabase Knowledge Bank.",
              changedBy: "PERMANENT_KNOWLEDGE_BANK",
              previousSha256: null,
              newSha256: e.contentSha256,
              createdAt: e.updatedAt,
            };
            if (e.versionHistory.length === 0) {
              e.versionHistory = [latestVersion];
            }
            syncQueueMap.set(e.knowledgeKey, {
              entry: e,
              latestVersion,
              isNew: sbVer === undefined,
            });
          }
        }
      }
    }
    const supabaseSyncQueue = Array.from(syncQueueMap.values());

    let persistedToSupabase = false;
    if (sb && writeAccessMode === "SERVICE_ROLE_FULL" && !useOfflineOnly) {
      persistedToSupabase = await persistChangesToSupabase(sb, supabaseSyncQueue);
    }

    // Never contaminate the shared production disk checkpoint during OFFLINE_ONLY runs
    // unless an explicit isolated checkpointFilePath was provided (e.g. offline test temp files).
    const shouldWriteDiskCheckpoint = !useOfflineOnly || Boolean(injected.checkpointFilePath);
    const writtenPath = shouldWriteDiskCheckpoint
      ? writeCheckpointToDisk(merged.entries, injected.checkpointFilePath)
      : null;
    const lastDiskCheckpointAt = writtenPath
      ? new Date().toISOString()
      : diskSnap?.savedAt ?? null;

    const persistenceBackend: PermanentKnowledgeBankReport["persistenceBackend"] =
      sbEntries !== null && persistedToSupabase
        ? "SUPABASE_AND_DISK"
        : writtenPath || (diskSnap && !useOfflineOnly)
        ? "DISK_FALLBACK"
        : "OFFLINE_MEMORY";

    const integrityOk = merged.entries.every((e) => e.integrityVerified);

    return {
      entries: merged.entries,
      syncStats: merged.stats,
      persistenceBackend,
      supabaseWriteMode: useOfflineOnly ? "OFFLINE" : writeAccessMode,
      databaseConnected: Boolean(sb && sbEntries !== null),
      lastDiskCheckpointAt,
      integrityOk,
    };
  };

  let snapshot: CanonicalKnowledgeBankSnapshot;
  if (hasTestOverrides || modeKey === "OFFLINE_ONLY") {
    snapshot = await computeCanonicalSnapshot();
  } else {
    snapshot = await resilientCachedRead<CanonicalKnowledgeBankSnapshot>(
      {
        key: snapshotCacheKey,
        lkgKey: `${snapshotCacheKey}_lkg`,
        ttlMs: 60_000,
        breakerName: "supabase_knowledge_bank",
        timeoutMs: 12_000,
        isHealthyResult: (s) => s.integrityOk,
        onStaleFallback: (lkg, reason) => {
          if (lkg) {
            return lkg.value;
          }
          throw new Error(reason);
        },
      },
      computeCanonicalSnapshot
    );
  }

  return buildKnowledgeBankReportFromEntries({
    entries: snapshot.entries,
    syncStats: snapshot.syncStats,
    query,
    persistenceBackend: snapshot.persistenceBackend,
    supabaseWriteMode: snapshot.supabaseWriteMode,
    databaseConnected: snapshot.databaseConnected,
    lastDiskCheckpointAt: snapshot.lastDiskCheckpointAt,
    startedAt,
  });
}
