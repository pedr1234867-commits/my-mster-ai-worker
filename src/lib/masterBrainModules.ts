import type { MasterBrainModuleSlot } from "@/types/system";

/**
 * Shared modular slot registry for Phase 2 MK Master AI Brain.
 * Clearly distinguishes the active read-only Phase 2 Coordinator from
 * upcoming Phase 3-6 cognitive modules (not yet implemented).
 */
export const MASTER_BRAIN_MODULE_SLOTS: MasterBrainModuleSlot[] = [
  {
    id: "MASTER_AI_BRAIN",
    name: "MK Master AI Brain",
    phaseTarget: "Phase 2 (Active)",
    status: "ACTIVE_READ_ONLY",
    purpose:
      "Central read-only cognitive research coordinator reading verified Phase 1 historical memory and backend health.",
    integrationContract: "GET /api/brain/master -> getMasterBrainOverview()",
    accentColor: "gold",
  },
  {
    id: "MEMORY_AI",
    name: "Memory AI",
    phaseTarget: "Phase 3 (Active)",
    status: "ACTIVE_READ_ONLY",
    purpose:
      "Episodic, semantic, working & associative historical recall with evidence traceability and memory quality auditing.",
    integrationContract: "GET /api/brain/memory-ai -> runMemoryAiResearch()",
    accentColor: "emerald",
  },
  {
    id: "MARKET_RESEARCH_AI",
    name: "Market Research AI",
    phaseTarget: "Phase 4 (Active)",
    status: "ACTIVE_READ_ONLY",
    purpose:
      "Read-only historical market regime, volatility, session, pullback/reversal, and offline profit-protection research analyst.",
    integrationContract: "GET /api/brain/market-research -> runMarketResearchAi()",
    accentColor: "cyan",
  },
  {
    id: "CRITIC_AI",
    name: "Critic AI",
    phaseTarget: "Phase 5 (Active)",
    status: "ACTIVE_READ_ONLY",
    purpose:
      "Independent read-only skeptic auditing Master Brain, Memory AI, Market Research AI, and offline simulations for bias, contradictions, and evidence gaps.",
    integrationContract: "GET /api/brain/critic -> runCriticAiAudit()",
    accentColor: "gold",
  },
  {
    id: "STRATEGY_RESEARCH_AI",
    name: "Strategy Research AI",
    phaseTarget: "Phase 6 (Active)",
    status: "ACTIVE_READ_ONLY",
    purpose:
      "Educational historical strategy researcher organizing hypotheses, contradictory evidence, bias/overfitting checks, synthetic methodology comparisons, and non-actionable descriptive reports.",
    integrationContract:
      "GET /api/brain/strategy-research -> runStrategyResearchAi()",
    accentColor: "cyan",
  },
  {
    id: "SIMULATION_AI",
    name: "Simulation AI",
    phaseTarget: "Phase 7 (Active)",
    status: "ACTIVE_READ_ONLY",
    purpose:
      "Offline synthetic research simulator running Monte Carlo experiments across trending, ranging, volatile, and uncertain conditions plus perturbation stress tests.",
    integrationContract: "GET /api/brain/simulation -> runSimulationAi()",
    accentColor: "emerald",
  },
  {
    id: "LEARNING_AI",
    name: "Learning AI",
    phaseTarget: "Phase 8 (Active)",
    status: "ACTIVE_READ_ONLY",
    purpose:
      "Read-only evidence-based learning evaluator detecting recurring mistakes, contradictory observations, outdated knowledge, and unseen synthetic generalization without activating rules.",
    integrationContract: "GET /api/brain/learning -> runLearningAiResearch()",
    accentColor: "emerald",
  },
  {
    id: "AI_COUNCIL",
    name: "AI Council",
    phaseTarget: "Phase 9 (Active)",
    status: "ACTIVE_READ_ONLY",
    purpose:
      "Multi-agent read-only deliberation board integrating Phases 2–8 with independent module stances, counterevidence challenges, evidence-weighted consensus, disagreement reporting, and INSUFFICIENT EVIDENCE gating.",
    integrationContract: "GET /api/brain/council -> runAiCouncilDeliberation()",
    accentColor: "gold",
  },
  {
    id: "META_LEARNING_AI",
    name: "Meta-Learning AI",
    phaseTarget: "Phase 10 (Active)",
    status: "ACTIVE_READ_ONLY",
    purpose:
      "Read-only research meta-auditor evaluating how all Phase 2–9 AI modules learn and reason, detecting statistical biases/overconfidence, benchmarking previous vs current research quality offline, and comparing alternative learning methods without self-modification.",
    integrationContract:
      "GET /api/brain/meta-learning -> runMetaLearningAiAudit()",
    accentColor: "cyan",
  },
  {
    id: "INDEPENDENT_VALIDATION_AI",
    name: "Independent Validation AI",
    phaseTarget: "Phase 11 (Active)",
    status: "ACTIVE_READ_ONLY",
    purpose:
      "Independent read-only blind validator verifying evidence accuracy, data integrity, and reasoning consistency across Phases 2–10 without relying on AI Council consensus, detecting fabricated evidence, data leakage, overfitting, and classifying claims as VERIFIED, REJECTED, or INSUFFICIENT EVIDENCE.",
    integrationContract:
      "GET /api/brain/validation -> runIndependentValidationAi()",
    accentColor: "emerald",
  },
  {
    id: "PERMANENT_KNOWLEDGE_BANK",
    name: "Permanent Knowledge Bank",
    phaseTarget: "Phase 12 (Active)",
    status: "ACTIVE_READ_ONLY",
    purpose:
      "Persistent, versioned, SHA-256 integrity-checked educational knowledge repository integrating Memory AI, Learning AI, Meta-Learning AI, AI Council, and Independent Validation AI while strictly separating VERIFIED_KNOWLEDGE, UNVERIFIED_HYPOTHESIS, REJECTED_FINDING, and OUTDATED_INFORMATION.",
    integrationContract:
      "GET/POST /api/brain/knowledge-bank -> runPermanentKnowledgeBank()",
    accentColor: "gold",
  },
  {
    id: "AI_TESTING_LAB",
    name: "AI Intelligence Testing Lab",
    phaseTarget: "Phase 13 (Active)",
    status: "ACTIVE_READ_ONLY",
    purpose:
      "Interactive read-only Intelligence Testing Laboratory executing manual custom research tests, independent module checks (Phases 2–12), 7 offline stress/hallucination/replay suites, genuine assertion-computed performance scoring, and full Phase 1–13 system auditing.",
    integrationContract:
      "GET/POST /api/brain/testing-lab -> runAiIntelligenceTestingLab()",
    accentColor: "cyan",
  },
];
