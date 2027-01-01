export type TradingSymbol = "XAUUSD" | "EURUSD" | "GBPUSD" | "BTCUSD";
export type Timeframe = "15m" | "1h";
export type SignalDirection = "BUY" | "SELL" | "NEUTRAL";

export type StrategyName =
  | "EMA 20/50/200 + RSI Trend Pullback"
  | "SMC Liquidity Sweep & FVG"
  | "Bollinger + ATR Volatility Breakout"
  | "Multi-Timeframe Confluence (H1 + M15 + M5)"
  | "ICT London/NY Killzone Breakout"
  | "Fibonacci 0.618-0.786 Golden Zone"
  | "MACD + Momentum Divergence Sniper"
  | "Supply & Demand Zone Rejection";

export type StrategyShortCode =
  | "EMA_RSI"
  | "SMC_FVG"
  | "BB_ATR"
  | "MTF_3TF"
  | "ICT_KILL"
  | "FIB_GOLD"
  | "MACD_DIV"
  | "SD_ZONE";

export interface StrategyVote {
  name: StrategyName;
  shortCode: StrategyShortCode;
  direction: SignalDirection;
  score: number;
  triggered: boolean;
  detail: string;
}

export interface StrategyLeaderboardRow {
  rank: number;
  name: StrategyName;
  shortCode: StrategyShortCode;
  totalTrades: number;
  wins: number;
  losses: number;
  winRatePct: number;
  netPnlUsd: number;
  priorityWeight: number;
  badge: "TOP ALPHA" | "HIGH EDGE" | "ACTIVE" | "CALIBRATING";
}

export interface WorkerControlState {
  id: number;
  ai_worker_running: boolean;
  demo_mode_locked: boolean;
  emergency_close_all: boolean;
  risk_per_trade_pct: number;
  max_daily_loss_pct: number;
  circuit_breaker_tripped: boolean;
  account_login: string;
  account_server: string;
  trade_mode: "ACCOUNT_TRADE_MODE_DEMO";
  balance: number;
  equity: number;
  day_start_equity: number;
  margin_free: number;
  todays_pnl_usd: number;
  todays_pnl_pct: number;
  win_rate_pct: number;
  mt5_heartbeat_at: string | null;
  ai_last_scan_at: string | null;
  updated_at: string;
}

export interface AISignal {
  id: string;
  symbol: TradingSymbol;
  timeframe: Timeframe;
  direction: SignalDirection;
  entry_price: number;
  stop_loss: number;
  take_profit: number;
  atr_value: number;
  rsi_14: number;
  ema_20: number;
  ema_50: number;
  ema_200: number;
  risk_reward: string;
  confidence_score: number;
  strategy_used?: string;
  confluence_count?: number;
  strategy_breakdown?: StrategyVote[];
  rationale: string;
  status: "PENDING" | "EXECUTED" | "SKIPPED" | "FILTERED" | "REJECTED" | "EXPIRED";
  mt5_ticket: number | null;
  executed_at: string | null;
  created_at: string;
}

export interface OpenPosition {
  ticket: number;
  symbol: string;
  mt5_symbol: string;
  side: "BUY" | "SELL";
  volume: number;
  open_price: number;
  current_price: number;
  stop_loss: number;
  take_profit: number;
  profit_usd: number;
  swap_usd: number;
  magic_number: number;
  comment: string;
  strategy_used?: string;
  opened_at: string;
  synced_at: string;
}

export interface ClosedTrade {
  ticket: number;
  symbol: string;
  side: "BUY" | "SELL";
  volume: number;
  entry_price: number;
  close_price: number;
  stop_loss: number | null;
  take_profit: number | null;
  pnl_usd: number;
  pnl_pct: number;
  result: "WIN" | "LOSS" | "BREAKEVEN";
  strategy_used?: string;
  close_reason: string;
  opened_at: string;
  closed_at: string;
}

export type TaskCategory =
  | "MARKET_BRIEFING"
  | "PRICE_ALERT"
  | "ECOMMERCE_WEBHOOK"
  | "DAILY_PNL_REPORT"
  | "CUSTOM_AGENT";

export interface AutomationTask {
  id: string;
  title: string;
  category: TaskCategory;
  schedule_cron: string;
  target_channel: string;
  webhook_url: string | null;
  payload_config: Record<string, unknown>;
  enabled: boolean;
  last_run_at: string | null;
  last_status: string;
  last_output: string | null;
  run_count: number;
  created_at: string;
}

export interface WorkerLog {
  id: string;
  source:
    | "AI_BRAIN"
    | "MT5_EXECUTOR"
    | "SECURITY"
    | "TASK_WORKER"
    | "EMERGENCY"
    | "WEB_BUILDER"
    | "LINK_INSPECTOR"
    | "MK_MENTALITY"
    | "MASTER_AGENT";
  level: "INFO" | "SIGNAL" | "WARN" | "CRITICAL";
  message: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export type MistakeSignatureCode =
  | "COUNTER_TREND_WEAK_RSI"
  | "LOW_CONFLUENCE_RANGE"
  | "DEAD_ZONE_SESSION_TRAP"
  | "OVEREXTENDED_BB_CHASE"
  | "WINNING_EDGE_REINFORCED";

export interface MkMentalityLesson {
  id: string;
  trade_id: number;
  symbol: string;
  side: "BUY" | "SELL";
  strategy_used: string;
  result: "WIN" | "LOSS";
  pnl: number;
  reason_why: string;
  future_rule: string;
  mistake_signature: string;
  is_active_rule: boolean;
  created_at: string;
}

export type AIBuilderProvider = "free_builtin" | "gemini" | "openai";
export type StudioMode = "WEBSITE_BUILDER" | "TASK_ASSISTANT";

export interface GeneratedFileItem {
  path: string;
  content: string;
}

export interface AgentAttachment {
  name: string;
  mimeType: string;
  dataBase64?: string;
  textContent?: string;
  size: number;
}

export interface BuilderProjectRecord {
  id: string;
  name: string;
  prompt: string;
  provider: AIBuilderProvider;
  model: string;
  files: GeneratedFileItem[];
  previewHtml: string;
  repoFullName: string | null;
  repoUrl: string | null;
  vercelDeployUrl: string | null;
  isPrivateRepo: boolean;
  createdAt: string;
}

export interface AssistantResponseRecord {
  id: string;
  prompt: string;
  category: "WEBSITE" | "SCRIPT" | "BUSINESS_ECOM" | "WORKFLOW";
  providerUsed: string;
  markdownOutput: string;
  codeBlocks: Array<{ filename: string; language: string; content: string }>;
  createdAt: string;
}

export interface SavedBuilderKeyStatus {
  hasGeminiKey: boolean;
  hasOpenaiKey: boolean;
  hasGithubToken: boolean;
  githubDefaultOwner: string | null;
}

export interface LinkInspectionItem {
  text: string;
  href: string;
  kind: "link" | "button";
}

export interface LinkInspectionReport {
  requestedUrl: string;
  finalUrl: string;
  redirectChain: Array<{ status: number; url: string }>;
  httpStatus: number;
  statusText: string;
  contentType: string;
  responseTimeMs: number;
  isHttps: boolean;
  sslSafety: {
    grade: "SAFE_HTTPS" | "REDIRECTED_TO_HTTPS" | "INSECURE_HTTP" | "UNREACHABLE";
    summary: string;
    warnings: string[];
  };
  title: string;
  metaDescription: string;
  canonicalUrl: string | null;
  ogImage: string | null;
  linksCount: {
    total: number;
    internal: number;
    external: number;
    sampleLinks: Array<{ text: string; href: string }>;
  };
  allLinks: LinkInspectionItem[];
  headings: Array<{ level: 1 | 2 | 3; text: string }>;
  imageCount: number;
  renderedMarkdown: string;
  renderedSource: "jina_browser" | "raw_html_fallback";
  renderedTruncated: boolean;
  renderedError: string | null;
  techStack: string[];
  seoAudit: string[];
  securityAudit: string[];
  aiAudit: { summary: string; issues: string[]; improvements: string[]; provider: string; error?: string };
  cleanTextExcerpt: string;
  wordCount: number;
  inspectedAt: string;
}

export type AgentExecutionStageId =
  | "PLANNING"
  | "CODEGEN"
  | "LIVE_PREVIEW"
  | "DEPLOY_PUSH";

export interface AgentExecutionStage {
  id: AgentExecutionStageId;
  stepNumber: 1 | 2 | 3 | 4;
  title: string;
  status: "COMPLETED" | "RUNNING" | "SKIPPED" | "READY";
  detail: string;
  durationMs: number;
}

export interface AgentChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode: "BUILD_APP" | "TASK_AGENT" | "SELF_UPGRADE_WORKER";
  selfUpgradeEnabled?: boolean;
  providerUsed?: string;
  stages?: AgentExecutionStage[];
  filesCount?: number;
  repoUrl?: string | null;
  commitUrl?: string | null;
  vercelDeployUrl?: string | null;
  createdAt: string;
}

export interface AgentSessionRecord {
  id: string;
  title: string;
  mode: "BUILD_APP" | "TASK_AGENT" | "SELF_UPGRADE_WORKER";
  selfUpgradeEnabled: boolean;
  targetRepo: string | null;
  messages: AgentChatMessage[];
  stages: AgentExecutionStage[];
  files: GeneratedFileItem[];
  previewHtml: string;
  commitUrl: string | null;
  vercelDeployUrl: string | null;
  updatedAt: string;
  createdAt: string;
}

export type MkMemoryEntryType = "NOTE" | "DECISION" | "MISTAKE" | "LESSON" | "REVIEW";

export interface MkMemoryEntry {
  id: string;
  entry_type: MkMemoryEntryType;
  title: string;
  content: string;
  tags: string[]; // kaam, trading, personal, ecommerce
  thinking_why: string;
  risk_noted: string;
  outcome_result: string;
  lesson_learned: string;
  ai_counter_view: string;
  is_pinned_lesson: boolean;
  created_at: string;
}

export interface MkLifeTask {
  id: string;
  title: string;
  horizon: "TODAY" | "WEEK" | "MONTH";
  project_name: string;
  steps: Array<{ label: string; done: boolean }>;
  deadline: string | null;
  reminder_text: string | null;
  night_review: string;
  completed: boolean;
  tags?: string[];
  created_at: string;
}

export type MkEmotionTag =
  | "CALM"
  | "DAR_FEAR"
  | "LALACH_GREED"
  | "JALDBAZI_FOMO"
  | "REVENGE";

export interface MkManualTrade {
  id: string;
  symbol: string;
  side: "BUY" | "SELL";
  entry_price: number;
  exit_price: number;
  stop_loss: number;
  position_size: number;
  why_taken: string;
  result: "OPEN" | "WIN" | "LOSS" | "BREAKEVEN";
  pnl_usd: number;
  emotion_tag: MkEmotionTag;
  rule_followed: boolean;
  lesson_review: string;
  created_at: string;
}

export type MkEcomPlatform = "ETSY" | "AMAZON" | "SHOPIFY";
export type MkEcomStatus = "IDEA" | "TESTING" | "BOUGHT" | "REJECTED";
export type MkEcomVerdict = "TESTING" | "REPEAT_SCALE" | "STOP_KILL" | "ITERATE_FIX";

export interface MkEcomProduct {
  id: string;
  product_name: string;
  product_link: string;
  category: string;
  why_liked: string;
  supplier_name: string;
  supplier_rate: number;
  competitor_price: number;
  conviction_score: number; // 1-10
  status: MkEcomStatus;
  quantity_bought: number;
  unit_product_cost: number;
  shipping_customs_total: number;
  packaging_total: number;
  supplier_lesson: string;
  platform: MkEcomPlatform;
  selling_price: number;
  landed_cost?: number;
  ads_fees_total?: number;
  listing_fee_per_unit: number;
  platform_payment_fee_per_unit: number;
  customer_shipping_per_unit: number;
  ads_spend_total: number;
  returns_refunds_total: number;
  units_sold: number;
  what_went_right: string;
  what_went_wrong: string;
  mistake_category: string;
  next_change: string;
  final_verdict: MkEcomVerdict;
  ai_warning: string;
  created_at: string;
}

export interface DashboardSnapshot {
  storageMode: "SUPABASE_CONNECTED" | "SERVER_ENCRYPTED_MEMORY";
  control: WorkerControlState;
  openPositions: OpenPosition[];
  tradeHistory: ClosedTrade[];
  signals: AISignal[];
  tasks: AutomationTask[];
  logs: WorkerLog[];
  mkLessons: MkMentalityLesson[];
  strategyLeaderboard?: StrategyLeaderboardRow[];
  isStale?: boolean;
  staleReason?: string | null;
  lastSyncedAt?: string | null;
  circuitState?: "CLOSED" | "OPEN" | "HALF_OPEN";
}

// ============================================================================
// PHASE 1 — Permanent AI Memory, Experience Ledger & Backup Architecture
// Modular foundation ready for Master AI Brain, Memory AI, Critic AI,
// Research AI, Learning AI, and AI Council.
// ============================================================================
export type CognitiveAgentModule =
  | "MASTER_AI_BRAIN"
  | "MEMORY_AI"
  | "CRITIC_AI"
  | "RESEARCH_AI"
  | "LEARNING_AI"
  | "AI_COUNCIL"
  | "META_LEARNING_AI"
  | "INDEPENDENT_VALIDATION_AI"
  | "MT5_EXECUTOR";

export type LongTermMemoryCategory =
  | "LOSS_RULE"
  | "WIN_PLAYBOOK"
  | "MARKET_REGIME"
  | "STRATEGY_PROFILE"
  | "SYSTEM_CONFIG"
  | "HISTORICAL_FACT";

export type BackupType =
  | "AUTO_SNAPSHOT"
  | "MANUAL_EXPORT"
  | "PRE_MIGRATION_GUARD"
  | "RECOVERY_CHECKPOINT";

export interface ShortTermMemoryRecord {
  id: string;
  memory_key: string;
  agent_module: CognitiveAgentModule;
  symbol: string | null;
  session_tag: string | null;
  summary: string;
  content: Record<string, unknown>;
  importance: number;
  expires_at: string | null;
  updated_at: string;
  created_at: string;
}

export interface LongTermMemoryRecord {
  id: string;
  memory_key: string;
  agent_module: CognitiveAgentModule;
  category: LongTermMemoryCategory;
  symbol: string | null;
  timeframe: string | null;
  session_tag: string | null;
  strategy_name: string | null;
  title: string;
  rule_or_insight: string;
  evidence: Record<string, unknown>;
  confidence_score: number;
  times_observed: number;
  is_active: boolean;
  source_lesson_id: string | null;
  checksum_sha256: string;
  updated_at: string;
  created_at: string;
}

export interface TradeExperienceRecord {
  id: string;
  trade_ticket: number;
  position_id: number | null;
  symbol: string;
  side: "BUY" | "SELL";
  timeframe: string;
  session_tag: string;
  strategy_name: string;
  strategy_version: string;
  entry_price: number;
  close_price: number;
  stop_loss: number | null;
  take_profit: number | null;
  volume: number;
  pnl_usd: number;
  pnl_pct: number;
  outcome: "WIN" | "LOSS" | "BREAKEVEN";
  original_reasoning: string | null;
  market_conditions: Record<string, unknown>;
  observations: Record<string, unknown>;
  recorded_by: string;
  content_sha256: string;
  opened_at: string;
  closed_at: string;
  created_at: string;
  updated_at: string;
}

export interface MemoryBackupSummary {
  id: string;
  backup_label: string;
  backup_type: BackupType;
  source_environment: string;
  checksum_sha256: string;
  counts: Record<string, number>;
  verified: boolean;
  notes: string;
  created_by: string;
  created_at: string;
  storage_location: "SUPABASE_VAULT" | "WORKSPACE_LOCAL_FILE" | "HYBRID";
}

export interface MemoryIntegrityCheck {
  name: string;
  passed: boolean;
  detail: string;
}

export interface MemoryMissingDataDiagnostic {
  field: string;
  affectedCount: number;
  status: "EXPLAINED_NO_FAKE_DATA" | "OK";
  detail: string;
}

export interface MemoryHealthReport {
  checkedAt: string;
  databaseConnected: boolean;
  storageMode: "SUPABASE_CONNECTED" | "SERVER_ENCRYPTED_MEMORY";
  writeAccessMode: "SERVICE_ROLE_FULL" | "READ_ONLY_ANON";
  demoModeLocked: boolean;
  accountLogin: string;
  counts: {
    tradeHistoryTotal: number;
    tradeWins: number;
    tradeLosses: number;
    tradeBreakevens: number;
    mkLessonsTotal: number;
    mkActiveRules: number;
    mkJournalTotal: number;
    openPositionsTotal: number;
    experiencesTotal: number;
    signalMatchedExperiences: number;
    shortTermMemoriesTotal: number;
    longTermMemoriesTotal: number;
    backupsTotal: number;
  };
  integrityChecks: MemoryIntegrityCheck[];
  missingDataDiagnostics: MemoryMissingDataDiagnostic[];
  latestBackup: MemoryBackupSummary | null;
  recentBackups: MemoryBackupSummary[];
  recentExperiences: TradeExperienceRecord[];
  activeAgentModules: Array<{
    module: CognitiveAgentModule;
    role: string;
    phase1Status: "READY" | "ACTIVE";
  }>;
}

export interface MemoryRetrievalQuery {
  symbol?: string;
  side?: "BUY" | "SELL";
  timeframe?: string;
  sessionTag?: string;
  strategyName?: string;
  outcome?: "WIN" | "LOSS" | "BREAKEVEN";
  category?: LongTermMemoryCategory;
  agentModule?: CognitiveAgentModule;
  limit?: number;
}

export interface MemoryRetrievalResult {
  queriedAt: string;
  query: MemoryRetrievalQuery;
  experiences: TradeExperienceRecord[];
  longTermRules: LongTermMemoryRecord[];
  shortTermContext: ShortTermMemoryRecord[];
  stats: {
    matchedExperiences: number;
    wins: number;
    losses: number;
    winRatePct: number;
    netPnlUsd: number;
    signalMatchedCount: number;
  };
}

// ============================================================================
// PHASE 2 — MK MASTER AI BRAIN (Read-Only Central Research Coordinator)
// ============================================================================
export type MasterBrainUpcomingAgentId =
  | "MEMORY_AI"
  | "MARKET_RESEARCH_AI"
  | "CRITIC_AI"
  | "STRATEGY_RESEARCH_AI"
  | "SIMULATION_AI"
  | "LEARNING_AI"
  | "AI_COUNCIL"
  | "META_LEARNING_AI"
  | "INDEPENDENT_VALIDATION_AI"
  | "PERMANENT_KNOWLEDGE_BANK"
  | "AI_TESTING_LAB";

export interface MasterBrainModuleSlot {
  id: "MASTER_AI_BRAIN" | MasterBrainUpcomingAgentId;
  name: string;
  phaseTarget: string;
  status: "ACTIVE_READ_ONLY" | "UPCOMING_MODULE";
  purpose: string;
  integrationContract: string;
  accentColor: "gold" | "emerald" | "cyan";
}

export interface MasterBrainSymbolBreakdown {
  symbol: string;
  totalTrades: number;
  wins: number;
  losses: number;
  winRatePct: number;
  netPnlUsd: number;
}

export interface MasterBrainResearchBriefing {
  queriedAt: string;
  queryDurationMs: number;
  symbolFilter: string;
  matchedExperiences: number;
  wins: number;
  losses: number;
  winRatePct: number;
  netPnlUsd: number;
  signalMatchedCount: number;
  activeLongTermRulesCount: number;
  shortTermCheckpointsCount: number;
  topLongTermRules: LongTermMemoryRecord[];
  recentExperiences: TradeExperienceRecord[];
}

export interface MasterBrainOverview {
  generatedAt: string;
  coordinatorMode: "READ_ONLY_RESEARCH";
  demoModeLocked: boolean;
  accountLogin: string;
  databaseConnected: boolean;
  writeAccessMode: "SERVICE_ROLE_FULL" | "READ_ONLY_ANON";
  isStale?: boolean;
  staleReason?: string | null;
  lastSyncedAt?: string | null;
  degradedModules?: Array<{ module: string; error: string }>;
  integritySummary: {
    passedCount: number;
    totalCount: number;
    allPassed: boolean;
  };
  counters: {
    tradeHistoryTotal: number;
    tradeWins: number;
    tradeLosses: number;
    experiencesTotal: number;
    signalMatchedExperiences: number;
    longTermMemoriesTotal: number;
    shortTermMemoriesTotal: number;
    mkLessonsTotal: number;
    mkActiveLossRules: number;
    backupsTotal: number;
  };
  genuineActivity: {
    latestExperienceClosedAt: string | null;
    latestBackupLabel: string | null;
    latestBackupAt: string | null;
    healthCheckedAt: string;
    queryDurationMs: number;
  };
  symbolBreakdown: MasterBrainSymbolBreakdown[];
  moduleSlots: MasterBrainModuleSlot[];
  briefing: MasterBrainResearchBriefing;
  memoryAiSummary?: {
    status: "ACTIVE_READ_ONLY";
    episodicTotal: number;
    semanticClustersTotal: number;
    qualityIssuesTotal: number;
    contradictionsCount: number;
    traceabilityCoveragePct: number;
    verifiedFactsCount: number;
    aiInterpretationsCount: number;
    uncertainHypothesesCount: number;
    retrievalLatencyMs: number;
  };
  marketResearchSummary?: {
    status: "ACTIVE_READ_ONLY";
    analyzedExperiences: number;
    evidenceCoveragePct: number;
    dominantRegime: MarketRegimeType;
    regimeCounts: Record<MarketRegimeType, number>;
    dataQualityIssuesCount: number;
    profitLockUnreachablePct: number;
    retrievalLatencyMs: number;
  };
  criticSummary?: {
    status: "ACTIVE_READ_ONLY";
    overallConfidenceScore: number;
    confidenceBand: "LOW" | "MODERATE" | "HIGH";
    totalFindings: number;
    criticalFindings: number;
    warnFindings: number;
    baseTradeHashCoveragePct: number;
    fullSignalLessonCoveragePct: number;
    simulationWeaknessesCount: number;
    arithmeticConsistencyPassed: boolean;
    uncertainIntervalsCount: number;
    retrievalLatencyMs: number;
  };
  strategyResearchSummary?: {
    status: "ACTIVE_READ_ONLY";
    hypothesesCount: number;
    contradictionsCount: number;
    biasFindingsCount: number;
    syntheticBenchmarksCount: number;
    bestMethodologyAccuracyPct: number;
    nonActionableGuardrailPassed: boolean;
    retrievalLatencyMs: number;
  };
  strategyResearchReport?: StrategyResearchReport;
  memoryAiReport?: MemoryAiResearchReport;
  marketResearchReport?: MarketResearchReport;
  criticReport?: CriticAiReport;
  simulationSummary?: {
    status: "ACTIVE_READ_ONLY";
    completedSimulationsCount: number;
    totalMonteCarloRuns: number;
    weaknessesCount: number;
    stressTestsSurvivedCount: number;
    stressTestsTotalCount: number;
    reliabilityScore: number;
    reliabilityBand: "LOW" | "MODERATE" | "HIGH";
    syntheticSeed: number;
    databaseContacted: false;
    retrievalLatencyMs: number;
  };
  simulationReport?: SimulationAiReport;
  learningSummary?: {
    status: "ACTIVE_READ_ONLY";
    recurringMistakesCount: number;
    contradictionsCount: number;
    outdatedKnowledgeCount: number;
    proposedLessonsCount: number;
    overallEvidenceScore: number;
    overallUncertaintyScore: number;
    unseenSyntheticTestsPassed: number;
    unseenSyntheticTestsTotal: number;
    autoActivationBlocked: true;
    nonActionableGuardrailPassed: boolean;
    retrievalLatencyMs: number;
  };
  learningReport?: LearningAiReport;
  councilSummary?: {
    status: "ACTIVE_READ_ONLY";
    verdict: CouncilVerdict;
    activeMembersCount: number;
    totalMembersCount: number;
    evidenceWeightedScore: number;
    consensusUncertaintyScore: number;
    disagreementScorePct: number;
    challengesCount: number;
    unseenTestsPassed: number;
    unseenTestsTotal: number;
    nonActionableGuardrailPassed: boolean;
    retrievalLatencyMs: number;
  };
  councilReport?: AiCouncilReport;
  metaLearningSummary?: {
    status: "ACTIVE_READ_ONLY";
    evaluatedModulesCount: number;
    reasoningErrorsCount: number;
    outdatedOrIneffectiveCount: number;
    overallMetaQualityScore: number;
    overallUncertaintyScore: number;
    benchmarkDeltaPct: number;
    unseenMethodologiesTested: number;
    bestMethodologyId: string;
    selfModificationBlocked: true;
    autoActivationBlocked: true;
    nonActionableGuardrailPassed: boolean;
    retrievalLatencyMs: number;
  };
  metaLearningReport?: MetaLearningAiReport;
  validationSummary?: {
    status: "ACTIVE_READ_ONLY";
    overallClassification: ValidationClassification;
    overallConfidenceScore: number;
    verifiedModulesCount: number;
    rejectedModulesCount: number;
    insufficientModulesCount: number;
    anomaliesCount: number;
    blindTestsPassed: number;
    blindTestsTotal: number;
    independentFromCouncilConsensus: true;
    nonActionableGuardrailPassed: boolean;
    retrievalLatencyMs: number;
  };
  validationReport?: IndependentValidationAiReport;
  knowledgeBankSummary?: {
    status: "ACTIVE_READ_ONLY";
    persistenceBackend: "SUPABASE_AND_DISK" | "DISK_FALLBACK" | "OFFLINE_MEMORY";
    totalEntries: number;
    verifiedCount: number;
    unverifiedHypothesesCount: number;
    rejectedFindingsCount: number;
    outdatedInfoCount: number;
    totalVersionsCount: number;
    integrityPassed: boolean;
    duplicatesBlocked: number;
    fabricationsBlocked: number;
    overwriteAttemptsBlocked: number;
    demoModeLocked: true;
    autoActivationBlocked: true;
    retrievalLatencyMs: number;
  };
  knowledgeBankReport?: PermanentKnowledgeBankReport;
  testingLabSummary?: {
    status: "ACTIVE_READ_ONLY";
    modulesTestedCount: number;
    modulesPassedCount: number;
    modulesFailedCount: number;
    modulesDegradedCount: number;
    modulesInsufficientCount: number;
    offlineSuitesPassedCount: number;
    offlineSuitesTotalCount: number;
    overallLabScorePct: number;
    systemAuditStatus: IntelligenceTestVerdict;
    demoModeLocked: true;
    autoActivationBlocked: true;
    retrievalLatencyMs: number;
  };
  testingLabReport?: AiTestingLabReport;
}

// ============================================================================
// PHASE 3 — ADVANCED MEMORY AI (Read-Only Historical Research Layer)
// ============================================================================
export type MemoryEpistemicTag =
  | "VERIFIED_FACT"
  | "AI_INTERPRETATION"
  | "UNCERTAIN_HYPOTHESIS";

export interface MemoryEvidenceLink {
  tradeTicket: number;
  experienceId: string;
  contentSha256: string;
  signalId: string | null;
  lessonId: string | null;
  longTermMemoryKey: string | null;
  sourceTables: string[];
}

export interface EpisodicMemoryItem {
  experience: TradeExperienceRecord;
  evidence: MemoryEvidenceLink;
  verifiedFactSummary: string;
  recordedInterpretation: string | null;
  epistemicTags: {
    pricesAndOutcome: "VERIFIED_FACT";
    indicatorSnapshot: "VERIFIED_FACT" | "MISSING";
    postMortemNarrative: "AI_INTERPRETATION" | "MISSING";
  };
}

export interface SemanticKnowledgeCluster {
  clusterKey: string;
  dimension: "SYMBOL" | "STRATEGY" | "SESSION" | "CATEGORY";
  label: string;
  totalObservations: number;
  wins: number;
  losses: number;
  winRatePct: number;
  netPnlUsd: number;
  activeLossRulesCount: number;
  linkedLessons: Array<{
    memoryKey: string;
    title: string;
    category: LongTermMemoryCategory;
    ruleOrInsight: string;
    isActive: boolean;
    sourceTradeTicket: number | null;
  }>;
  epistemicTag: "VERIFIED_FACT" | "AI_INTERPRETATION";
}

export interface AssociativeMemoryMatch {
  anchorTicket: number | null;
  anchorLabel: string;
  candidate: TradeExperienceRecord;
  evidence: MemoryEvidenceLink;
  similarityScore: number; // Deterministic feature overlap score (0-100), NOT trading accuracy
  similarities: string[];
  differences: string[];
  epistemicTag: "UNCERTAIN_HYPOTHESIS";
}

export interface MemoryQualityIssue {
  issueId: string;
  severity: "INFO" | "WARN";
  category: "INCOMPLETE" | "CONTRADICTORY" | "OUTDATED" | "UNSUPPORTED";
  title: string;
  detail: string;
  affectedTickets: number[];
  affectedMemoryKeys: string[];
  epistemicTag: MemoryEpistemicTag;
}

export interface MemoryQualityAuditReport {
  totalCheckedExperiences: number;
  totalCheckedLongTermRules: number;
  incompleteCount: number;
  contradictoryCount: number;
  outdatedCount: number;
  unsupportedCount: number;
  traceabilityCoveragePct: number;
  signalCoveragePct?: number;
  lessonTraceabilityPct?: number;
  issues: MemoryQualityIssue[];
}

export interface MemoryReliabilitySummary {
  verifiedFactsCount: number;
  aiInterpretationsCount: number;
  uncertainHypothesesCount: number;
  policyNote: string;
}

export interface MemoryAiResearchQuery {
  symbol?: string;
  side?: "BUY" | "SELL";
  outcome?: "WIN" | "LOSS" | "BREAKEVEN";
  sessionTag?: string;
  strategyName?: string;
  focusTicket?: number;
  limit?: number;
}

export interface MemoryAiResearchReport {
  generatedAt: string;
  retrievalLatencyMs: number;
  mode: "READ_ONLY_RESEARCH";
  demoModeLocked: boolean;
  databaseConnected: boolean;
  query: MemoryAiResearchQuery;
  episodicMemories: EpisodicMemoryItem[];
  semanticClusters: SemanticKnowledgeCluster[];
  workingMemory: {
    shortTermCheckpoints: ShortTermMemoryRecord[];
    activeContextSummary: string;
    focusTicket: number | null;
    appliedFilters: string[];
  };
  associativeMatches: {
    anchorTicket: number | null;
    anchorSummary: string;
    matches: AssociativeMemoryMatch[];
  };
  qualityAudit: MemoryQualityAuditReport;
  reliabilitySummary: MemoryReliabilitySummary;
}

// ============================================================================
// PHASE 4 — MARKET RESEARCH AI (Read-Only Historical Market Research Engine)
// ============================================================================

export type MarketRegimeType = "TRENDING" | "RANGING" | "VOLATILE" | "UNCERTAIN";

export type MarketVolatilityTier = "LOW" | "NORMAL" | "HIGH" | "UNKNOWN";

export interface MarketResearchExperienceSample {
  tradeTicket: number;
  symbol: string;
  side: "BUY" | "SELL";
  outcome: "WIN" | "LOSS" | "BREAKEVEN";
  pnlUsd: number;
  risk1RUsd: number;
  plannedTp2RUsd: number;
  rMultiple: number;
  durationMinutes: number;
  sessionTag: string;
  strategyName: string;
  timeframe: string;
  closeReason: string;
  regime: MarketRegimeType;
  volatilityTier: MarketVolatilityTier;
  slDistancePct: number | null;
  atrValue: number | null;
  rsi14: number | null;
  emaAlignment: "BULLISH_STACK" | "BEARISH_STACK" | "MIXED" | "MISSING";
  directionVsEma: "ALIGNED" | "COUNTER_TREND" | "NEUTRAL" | "UNVERIFIABLE";
  evidence: MemoryEvidenceLink;
  epistemicTags: {
    rawMetrics: "VERIFIED_FACT";
    regimeClassification: "AI_INTERPRETATION";
    historicalSensitivity: "UNCERTAIN_HYPOTHESIS";
  };
}

export interface MarketRegimeSummary {
  regime: MarketRegimeType;
  count: number;
  wins: number;
  losses: number;
  winRatePct: number;
  netPnlUsd: number;
  avgDurationMinutes: number;
  avgRMultiple: number;
  lowSampleWarning: boolean;
  sampleTickets: number[];
  epistemicTag: "AI_INTERPRETATION" | "UNCERTAIN_HYPOTHESIS";
}

export interface MarketSessionVolatilityBucket {
  sessionTag: string;
  totalTrades: number;
  wins: number;
  losses: number;
  winRatePct: number;
  netPnlUsd: number;
  avgSlDistancePct: number | null;
  avgDurationMinutes: number;
  volatilityDistribution: Record<MarketVolatilityTier, number>;
  epistemicTag: "VERIFIED_FACT";
}

export interface MarketConditionComparisonRow {
  comparisonKey: string;
  symbol: string;
  regime: MarketRegimeType;
  sessionTag: string;
  totalTrades: number;
  wins: number;
  losses: number;
  winRatePct: number;
  netPnlUsd: number;
  storedActiveRulesCount: number;
  conditionNote: string;
  epistemicTag: "AI_INTERPRETATION" | "UNCERTAIN_HYPOTHESIS";
}

export interface PullbackReversalAnalysis {
  tpHitCount: number;
  tpHitNetPnlUsd: number;
  trailedSlWinCount: number;
  trailedSlWinNetPnlUsd: number;
  slHitLossCount: number;
  slHitLossNetPnlUsd: number;
  circuitBreakerCount: number;
  circuitBreakerNetPnlUsd: number;
  observedSlSlippageEvents: Array<{
    ticket: number;
    symbol: string;
    slippageUsd: number;
  }>;
  avgWinDurationMin: number;
  avgLossDurationMin: number;
  intraTradeMfeAvailable: false;
  uncertaintyNote: string;
}

export interface ProfitProtectionOfflineScenario {
  scenarioId: string;
  title: string;
  assumption: string;
  slippageAssumption: string;
  actualBaselineUsd: number;
  currentFixed10Usd50PctUsd: number;
  breakEvenAt1RUsd: number;
  rTrail50PctAt1RUsd: number;
  epistemicTag: "UNCERTAIN_HYPOTHESIS";
}

export interface ProfitProtectionOfflineResearch {
  descriptiveDisclaimer: string;
  currentPolicyObserved: {
    activationThresholdUsd: number;
    lockRatio: number;
    totalTrades: number;
    reachableTpAtOrAbove10Count: number;
    unreachableTpBelow10Count: number;
    unreachablePct: number;
    bySymbol: Array<{
      symbol: string;
      total: number;
      reachable: number;
      avgRisk1RUsd: number;
      avgPlannedTp2RUsd: number;
    }>;
  };
  offlineScenarios: ProfitProtectionOfflineScenario[];
}

export interface MarketResearchDataQualityIssue {
  issueId: string;
  severity: "INFO" | "WARN";
  category:
    | "INCOMPLETE_DATA"
    | "CONFLICTING_EVIDENCE"
    | "UNRELIABLE_SAMPLE"
    | "UNOBSERVED_TICK_PATH";
  title: string;
  detail: string;
  affectedTickets: number[];
  epistemicTag: MemoryEpistemicTag;
}

export interface MarketResearchQuery {
  symbol?: string;
  regime?: MarketRegimeType;
  sessionTag?: string;
  limit?: number;
  offlineOnly?: boolean;
}

export interface MarketResearchReport {
  generatedAt: string;
  retrievalLatencyMs: number;
  mode: "READ_ONLY_RESEARCH";
  demoModeLocked: boolean;
  databaseConnected: boolean;
  researchDisclaimer: string;
  query: MarketResearchQuery;
  totalAnalyzedExperiences: number;
  evidenceCoveragePct: number;
  regimeSummaries: MarketRegimeSummary[];
  sessionVolatility: MarketSessionVolatilityBucket[];
  conditionComparisons: MarketConditionComparisonRow[];
  pullbackReversal: PullbackReversalAnalysis;
  profitProtectionResearch: ProfitProtectionOfflineResearch;
  dataQuality: {
    incompleteCount: number;
    conflictingCount: number;
    unreliableCount: number;
    issues: MarketResearchDataQualityIssue[];
  };
  reliabilitySummary: {
    verifiedFactsCount: number;
    aiInterpretationsCount: number;
    uncertainHypothesesCount: number;
    policyNote: string;
  };
  samples: MarketResearchExperienceSample[];
}

// ============================================================================
// PHASE 5 — ADVANCED CRITIC AI (Independent Read-Only Audit & Skeptic Engine)
// ============================================================================
export type CriticTargetModule =
  | "MASTER_AI_BRAIN"
  | "MEMORY_AI"
  | "MARKET_RESEARCH_AI"
  | "OFFLINE_SIMULATIONS";

export type CriticFindingCategory =
  | "LOGICAL_ERROR"
  | "CONTRADICTION"
  | "UNSUPPORTED_ASSUMPTION"
  | "OVERCONFIDENCE_BIAS"
  | "CONFIRMATION_BIAS"
  | "INCOMPLETE_DATA"
  | "OUTDATED_OBSERVATION"
  | "INSUFFICIENT_SAMPLE"
  | "SIMULATION_WEAKNESS";

export interface CriticScoreFactor {
  factor: string;
  delta: number;
  reason: string;
  epistemicTag: MemoryEpistemicTag;
}

export interface CriticModuleReview {
  moduleId: CriticTargetModule;
  moduleName: string;
  score: number;
  band: "LOW" | "MODERATE" | "HIGH";
  findingsCount: number;
  summary: string;
  scoreBreakdown: CriticScoreFactor[];
  epistemicTag: MemoryEpistemicTag;
}

export interface CriticFinding {
  findingId: string;
  targetModule: CriticTargetModule;
  category: CriticFindingCategory;
  severity: "CRITICAL" | "WARN" | "INFO";
  title: string;
  detectedIssue: string;
  alternativeExplanation: string;
  counterevidenceTickets: number[];
  counterevidenceSummary: string;
  epistemicTag: MemoryEpistemicTag;
  confidenceImpactPoints: number;
}

export interface CriticSimulationWeakness {
  scenarioId: string;
  title: string;
  flawSummary: string;
  unverifiedAssumptions: string[];
  caveat: string;
  epistemicTag: "UNCERTAIN_HYPOTHESIS";
}

export interface CriticCoverageDistinction {
  totalExperiences: number;
  baseTradeAndHashCount: number;
  baseTradeAndHashPct: number;
  fullSignalLinkageCount: number;
  fullSignalLinkagePct: number;
  fullLessonLinkageCount: number;
  fullLessonLinkagePct: number;
  fullEndToEndProvenanceCount: number;
  fullEndToEndProvenancePct: number;
  missingSignalIdTickets: number[];
  reconciliationNote: string;
  epistemicTag: "VERIFIED_FACT";
}

export interface CriticCounterevidenceChallenge {
  challengeId: string;
  claimSource: string;
  claimStatement: string;
  supportingTickets: number[];
  counterevidenceTickets: number[];
  alternativeHypothesis: string;
  verdict: string;
  epistemicTag: MemoryEpistemicTag;
}

export interface CriticStatisticalInterval {
  sourceLabel: string;
  sourceType: "REGIME" | "SESSION" | "SEMANTIC_CLUSTER";
  wins: number;
  total: number;
  observedWinRatePct: number;
  wilson95LowPct: number;
  wilson95HighPct: number;
  ciWidthPct: number;
  statisticallyUncertain: boolean;
  reason: string;
}

export interface CriticReasoningArchitecture {
  ruleBasedChecks: Array<{
    checkName: string;
    passed: boolean;
    detail: string;
  }>;
  statisticalAndReasoningAudits: Array<{
    auditName: string;
    method: string;
    outcome: string;
  }>;
  distinctionNote: string;
}

export interface CriticInfrastructureSafetyAdvisory {
  advisoryId: string;
  subsystem: "WORKER_CONCURRENCY" | "RAM_PEAK_STATE" | "PROFIT_LOCK_REACHABILITY";
  severity: "WARN" | "INFO";
  title: string;
  detail: string;
  affectsExecutionLayerOnly: true;
  status: "UNRESOLVED_OUT_OF_PHASE_SCOPE";
}

export interface CriticAiQuery {
  symbol?: string;
  targetModule?: CriticTargetModule;
  limit?: number;
}

export interface CriticAiReport {
  generatedAt: string;
  retrievalLatencyMs: number;
  mode: "READ_ONLY_CRITIC";
  demoModeLocked: boolean;
  databaseConnected: boolean;
  criticDisclaimer: string;
  query: CriticAiQuery;
  overallResearchConfidence: {
    score: number;
    band: "LOW" | "MODERATE" | "HIGH";
    explanation: string;
  };
  arithmeticConsistencyPassed: boolean;
  coverageDistinction: CriticCoverageDistinction;
  statisticalIntervals: CriticStatisticalInterval[];
  moduleReviews: CriticModuleReview[];
  findings: CriticFinding[];
  counterevidenceChallenges: CriticCounterevidenceChallenge[];
  simulationWeaknesses: CriticSimulationWeakness[];
  reasoningArchitecture: CriticReasoningArchitecture;
  infrastructureSafetyAdvisories: CriticInfrastructureSafetyAdvisory[];
  epistemicBreakdown: {
    verifiedFactsCount: number;
    aiInterpretationsCount: number;
    uncertainHypothesesCount: number;
    policyNote: string;
  };
}

// ============================================================================
// PHASE 6 — STRATEGY RESEARCH AI (Educational Read-Only Research Module)
// ============================================================================

export type StrategyResearchUncertaintyLabel =
  | "HIGH_CERTAINTY_DESCRIPTIVE"
  | "MODERATE_UNCERTAINTY"
  | "HIGH_UNCERTAINTY"
  | "UNVERIFIABLE_OFFLINE";

export type StrategyBiasCategory =
  | "INSUFFICIENT_SAMPLE"
  | "OVERFITTING_STRATIFICATION"
  | "TEMPORAL_DRIFT_IS_OOS"
  | "OUTLIER_SKEW_BIAS"
  | "MULTIPLE_TESTING_SNOOPING"
  | "INVERSE_RR_TRAP"
  | "MISSING_PROVENANCE_BIAS";

export type StrategyContradictionType =
  | "SESSION_REVERSAL"
  | "REGIME_CONFLICT"
  | "EXPECTANCY_WR_DIVERGENCE"
  | "OUTLIER_DEPENDENCY"
  | "ACTIVE_RULE_CONFLICT"
  | "CRITIC_CHALLENGE";

export type ResearchMethodologyId =
  | "NAIVE_IN_SAMPLE_BEST_BUCKET"
  | "FIXED_SAMPLE_N15_GATE"
  | "CHRONOLOGICAL_IS_OOS_SPLIT"
  | "RIGOROUS_MULTI_CHECK_PROTOCOL";

export interface StrategyResearchHypothesis {
  hypothesisId: string;
  strategyName: string;
  symbol: string;
  timeframe: string;
  sessionTag: string;
  statement: string;
  observations: {
    totalTrades: number;
    wins: number;
    losses: number;
    breakevens: number;
    winRatePct: number;
    wilson95LowPct: number;
    wilson95HighPct: number;
    wilson95WidthPct: number;
    netPnlUsd: number;
    grossProfitUsd: number;
    grossLossAbsUsd: number;
    profitFactor: number | null;
    expectancyUsd: number;
    avgRMultiple: number;
    maxDrawdownUsd: number;
    inSampleWinRatePct: number;
    outOfSampleWinRatePct: number;
    inSampleExpectancyUsd: number;
    outOfSampleExpectancyUsd: number;
    outlierSharePct: number;
    netPnlWithoutTopTradeUsd: number;
  };
  evidenceRefs: {
    tickets: number[];
    signalLinkedCount: number;
    activeLossRulesCount: number;
    sourceTables: string[];
  };
  uncertaintyLabel: StrategyResearchUncertaintyLabel;
  epistemicTag: MemoryEpistemicTag;
  limitations: string[];
}

export interface StrategyContradictoryEvidence {
  contradictionId: string;
  hypothesisId: string;
  strategyName: string;
  contradictionType: StrategyContradictionType;
  observationSummary: string;
  supportingTickets: number[];
  contradictingTickets: number[];
  alternativeExplanations: string[];
  evidenceRefs: string[];
  uncertaintyLabel: StrategyResearchUncertaintyLabel;
  epistemicTag: MemoryEpistemicTag;
}

export interface StrategyBiasOverfitFinding {
  findingId: string;
  category: StrategyBiasCategory;
  severity: "CRITICAL" | "WARN" | "INFO";
  targetLabel: string;
  metricSummary: string;
  detail: string;
  affectedTickets: number[];
  uncertaintyLabel: StrategyResearchUncertaintyLabel;
  epistemicTag: MemoryEpistemicTag;
}

export interface SyntheticResearchTradeSample {
  id: number;
  bucket: string;
  win: boolean;
  pnlUsd: number;
  rMultiple: number;
  sequenceIndex: number;
}

export interface SyntheticResearchDataset {
  datasetId: string;
  title: string;
  groundTruth: "TRUE_EDGE" | "NOISE_OR_TRAP";
  description: string;
  trades: SyntheticResearchTradeSample[];
}

export interface SyntheticMethodologyEvaluation {
  datasetId: string;
  datasetTitle: string;
  groundTruth: "TRUE_EDGE" | "NOISE_OR_TRAP";
  methodologyId: ResearchMethodologyId;
  methodologyName: string;
  verdict: "PASS_HYPOTHESIS" | "REJECT_HYPOTHESIS" | "FLAG_UNCERTAIN";
  correctClassification: boolean;
  detectedOverfit: boolean;
  detectedBias: boolean;
  falseDiscoveryRiskPct: number;
  selectedBucketLabel: string;
  selectedBucketN: number;
  selectedBucketWinRatePct: number;
  wilson95LowPct: number;
  wilson95HighPct: number;
  inSampleExpectancyUsd: number;
  outOfSampleExpectancyUsd: number;
  rationale: string;
}

export interface SyntheticMethodologyScorecard {
  methodologyId: ResearchMethodologyId;
  methodologyName: string;
  totalDatasets: number;
  correctCount: number;
  accuracyPct: number;
  falsePositives: number;
  falseNegatives: number;
  summaryNote: string;
}

export interface StrategyIntegratedModuleReviews {
  memoryAiReview: {
    available: boolean;
    traceabilityCoveragePct: number;
    episodicCount: number;
    semanticClustersCount: number;
    activeLossRulesCount: number;
    contradictionsCount: number;
    keyNote: string;
  };
  marketResearchReview: {
    available: boolean;
    analyzedCount: number;
    dominantRegime: MarketRegimeType;
    profitLockUnreachablePct: number;
    intraTradeMfeAvailable: boolean;
    dataQualityIssuesCount: number;
    keyNote: string;
  };
  criticAiReview: {
    available: boolean;
    overallConfidenceScore: number;
    confidenceBand: "LOW" | "MODERATE" | "HIGH";
    arithmeticConsistencyPassed: boolean;
    uncertainIntervalsCount: number;
    criticalFindingsCount: number;
    warnFindingsCount: number;
    keyNote: string;
  };
  crossModuleConsensusNote: string;
}

export interface StrategyDescriptiveReportSection {
  sectionTitle: string;
  body: string;
  evidenceRefs: string[];
  uncertaintyLabel: StrategyResearchUncertaintyLabel;
  limitations: string[];
}

export interface StrategyDescriptiveReport {
  reportId: string;
  title: string;
  generatedAt: string;
  educationalDisclaimer: string;
  executiveSummary: string;
  methodologyNote: string;
  sections: StrategyDescriptiveReportSection[];
  nonActionableGuardrailPassed: boolean;
  forbiddenTermsChecked: string[];
}

export interface StrategyResearchQuery {
  symbol?: string;
  strategy?: string;
  researchMode?: "LIVE_AND_SYNTHETIC" | "OFFLINE_SYNTHETIC_ONLY";
  syntheticSeed?: number;
  limit?: number;
}

export interface StrategyResearchReport {
  generatedAt: string;
  retrievalLatencyMs: number;
  mode: "READ_ONLY_EDUCATIONAL_RESEARCH";
  researchMode: "LIVE_AND_SYNTHETIC" | "OFFLINE_SYNTHETIC_ONLY";
  demoModeLocked: boolean;
  databaseConnected: boolean;
  query: StrategyResearchQuery;
  hypotheses: StrategyResearchHypothesis[];
  contradictions: StrategyContradictoryEvidence[];
  biasAndOverfitFindings: StrategyBiasOverfitFinding[];
  syntheticMethodologyComparison: {
    seed: number;
    datasetsTested: number;
    evaluations: SyntheticMethodologyEvaluation[];
    scorecards: SyntheticMethodologyScorecard[];
  };
  integratedReviews: StrategyIntegratedModuleReviews;
  researchLimitations: string[];
  descriptiveReport: StrategyDescriptiveReport;
  epistemicBreakdown: {
    verifiedFactsCount: number;
    aiInterpretationsCount: number;
    uncertainHypothesesCount: number;
    policyNote: string;
  };
}

// ============================================================================
// PHASE 7 — ADVANCED SIMULATION AI (Offline Synthetic Monte Carlo Lab)
// ============================================================================

export type SimulationRegimeKind =
  | "TRENDING"
  | "RANGING"
  | "VOLATILE"
  | "UNCERTAIN";

export type SimulationUncertaintyLevel = "LOW" | "MODERATE" | "HIGH";

export type SimulationWeaknessCategory =
  | "MONTE_CARLO_TAIL_FRAGILITY"
  | "UNREALISTIC_SLIPPAGE_ASSUMPTION"
  | "OVERFITTING_UNDER_PERTURBATION"
  | "SMALL_SAMPLE_HIGH_VARIANCE"
  | "CONTRADICTORY_REGIME_SENSITIVITY";

export interface SimulationSyntheticTrade {
  tradeIndex: number;
  regime: SimulationRegimeKind;
  win: boolean;
  grossPnlUsd: number;
  spreadImpactUsd: number;
  slippageUsd: number;
  netPnlUsd: number;
  rMultiple: number;
  telemetryMissing: boolean;
}

export interface SimulationExpectedVsObserved {
  expectedTheoretical: {
    expectedWinRatePct: number;
    expectedExpectancyUsd: number;
    expectedMaxDrawdownUsd: number;
    assumptionBasis: string;
  };
  observedSimulated: {
    observedWinRatePct: number;
    observedExpectancyUsd: number;
    observedNetPnlUsd: number;
    observedMaxDrawdownUsd: number;
    wilson95LowPct: number;
    wilson95HighPct: number;
  };
  divergence: {
    winRateDeltaPct: number;
    expectancyDeltaUsd: number;
    drawdownDeltaUsd: number;
    calibrationStatus: "ALIGNED" | "MODERATE_DRIFT" | "DIVERGENT";
  };
}

export interface MonteCarloExperimentResult {
  experimentId: string;
  regime: SimulationRegimeKind;
  iterations: number;
  sampleLength: number;
  meanNetPnlUsd: number;
  medianNetPnlUsd: number;
  p05NetPnlUsd: number;
  p95NetPnlUsd: number;
  probabilityOfLossPct: number;
  medianMaxDrawdownUsd: number;
  p95MaxDrawdownUsd: number;
  ruinRiskPct: number;
  sampleStandardErrorUsd: number;
  dataOrigin: "SYNTHETIC_SIMULATION";
}

export interface SimulationRegimeScenario {
  scenarioId: string;
  regime: SimulationRegimeKind;
  title: string;
  description: string;
  sampleCount: number;
  missingTelemetryCount: number;
  uncertaintyLevel: SimulationUncertaintyLevel;
  expectedVsObserved: SimulationExpectedVsObserved;
  monteCarlo: MonteCarloExperimentResult;
  limitations: string[];
  dataOrigin: "SYNTHETIC_SIMULATION";
  epistemicTag: "SYNTHETIC_SIMULATION";
}

export interface SimulationStressTestResult {
  stressId: string;
  stressType:
    | "MISSING_DATA_DROPOUT"
    | "CONTRADICTORY_EVIDENCE_INJECTION"
    | "UNEXPECTED_TAIL_SHOCK"
    | "NON_STATIONARY_REGIME_FLIP";
  title: string;
  perturbationDescription: string;
  baselineExpectancyUsd: number;
  stressedExpectancyUsd: number;
  expectancyDeltaUsd: number;
  baselineWinRatePct: number;
  stressedWinRatePct: number;
  stressedMaxDrawdownUsd: number;
  conclusionSurvived: boolean;
  fragilityScore: number;
  failureReason: string | null;
  dataOrigin: "SYNTHETIC_SIMULATION";
  uncertaintyLevel: SimulationUncertaintyLevel;
}

export interface SimulationWeaknessFinding {
  weaknessId: string;
  category: SimulationWeaknessCategory;
  severity: "CRITICAL" | "WARN" | "INFO";
  targetScenario: string;
  metricSummary: string;
  detail: string;
  dataOrigin: "SYNTHETIC_SIMULATION";
  uncertaintyLevel: SimulationUncertaintyLevel;
}

export interface SimulationIntegratedModules {
  memoryAi: {
    available: boolean;
    episodicCount: number;
    traceabilityCoveragePct: number;
    note: string;
  };
  marketResearchAi: {
    available: boolean;
    dominantRegime: MarketRegimeType;
    intraTradeMfeAvailable: boolean;
    note: string;
  };
  criticAi: {
    available: boolean;
    confidenceScore: number;
    confidenceBand: "LOW" | "MODERATE" | "HIGH";
    findingsCount: number;
    note: string;
  };
  strategyResearchAi: {
    available: boolean;
    hypothesesCount: number;
    rigorousMethodologyAccuracyPct: number;
    biasFindingsCount: number;
    note: string;
  };
  crossModuleSimulationSynthesis: string;
}

export interface SimulationReliabilitySection {
  sectionTitle: string;
  body: string;
  syntheticRefs: string[];
  uncertaintyLevel: SimulationUncertaintyLevel;
  limitations: string[];
}

export interface SimulationReliabilityReport {
  reportId: string;
  title: string;
  generatedAt: string;
  overallReliabilityScore: number;
  reliabilityBand: "LOW" | "MODERATE" | "HIGH";
  historicalFactDistinctionNotice: string;
  executiveSummary: string;
  sections: SimulationReliabilitySection[];
  nonActionableGuardrailPassed: boolean;
  forbiddenTermsChecked: string[];
}

export interface SimulationAiQuery {
  seed?: number;
  tradesPerRegime?: number;
  monteCarloRuns?: number;
  focusRegime?: SimulationRegimeKind | "ALL";
}

export interface SimulationAiReport {
  generatedAt: string;
  retrievalLatencyMs: number;
  mode: "OFFLINE_SYNTHETIC_SIMULATION";
  dataOrigin: "SYNTHETIC_SIMULATION";
  databaseContacted: false;
  demoModeLocked: true;
  query: {
    seed: number;
    tradesPerRegime: number;
    monteCarloRuns: number;
    focusRegime: SimulationRegimeKind | "ALL";
  };
  activityMetrics: {
    completedSimulationsCount: number;
    totalSyntheticTradesSimulated: number;
    totalMonteCarloRuns: number;
    stressTestsExecuted: number;
    stressTestsSurvived: number;
    detectedWeaknessesCount: number;
  };
  regimeScenarios: SimulationRegimeScenario[];
  stressTests: SimulationStressTestResult[];
  weaknesses: SimulationWeaknessFinding[];
  integratedModules: SimulationIntegratedModules;
  reliabilityReport: SimulationReliabilityReport;
  epistemicBoundary: {
    simulatedOutputsCount: number;
    verifiedHistoricalFactsUsedCount: number;
    distinctionStatement: string;
  };
}

// ============================================================================
// PHASE 8 — ADVANCED LEARNING AI (Read-Only Evidence-Based Learning & Audit)
// ============================================================================

export type LearningEpistemicCategory =
  | "VERIFIED_FACT"
  | "INTERPRETATION"
  | "UNCERTAIN_HYPOTHESIS";

export interface LearningRecurringMistake {
  mistakeId: string;
  symbol: string;
  side: "BUY" | "SELL";
  strategyName: string;
  occurrenceCount: number;
  winCount: number;
  lossCount: number;
  totalPnlUsd: number;
  supportingTickets: number[];
  counterexampleTickets: number[];
  evidenceScore: number; // 0-100
  uncertaintyScore: number; // 0-100 (higher = more uncertain)
  epistemicCategory: LearningEpistemicCategory;
  observedFact: string;
  interpretation: string;
  hypothesisCaveat: string;
}

export interface LearningContradictoryObservation {
  contradictionId: string;
  sourceModule:
    | "MEMORY_AI"
    | "MARKET_RESEARCH_AI"
    | "CRITIC_AI"
    | "STRATEGY_RESEARCH_AI"
    | "SIMULATION_AI";
  title: string;
  evidenceA: string;
  evidenceB: string;
  affectedTickets: number[];
  uncertaintyScore: number; // 0-100
  epistemicCategory: LearningEpistemicCategory;
  educationalNote: string;
}

export interface LearningOutdatedKnowledgeItem {
  itemId: string;
  sourceTable:
    | "ai_memory_experiences"
    | "ai_memory_long_term"
    | "ai_memory_short_term"
    | "mk_mentality_lessons";
  label: string;
  ageDays: number;
  staleReason:
    | "AGE_DECAY_STALE"
    | "OUTCOME_REVERSAL_DRIFT"
    | "MISSING_INDICATOR_PROVENANCE"
    | "UNSPECIFIED_SESSION_CONTEXT";
  lastObservedAt: string | null;
  uncertaintyScore: number; // 0-100
  epistemicCategory: LearningEpistemicCategory;
  reviewNote: string;
}

export interface LearningProposedLesson {
  lessonId: string;
  title: string;
  category:
    | "RECURRING_MISTAKE_LESSON"
    | "CONTRADICTION_AWARENESS"
    | "KNOWLEDGE_DECAY_AUDIT"
    | "RISK_GEOMETRY_OBSERVATION";
  targetScope: string;
  status: "PROPOSED_READ_ONLY_NEVER_ACTIVATED";
  autoActivationBlocked: true;
  epistemicCategory: LearningEpistemicCategory;
  evidenceAssessment: {
    supportingCount: number;
    opposingCount: number;
    evidenceScore: number; // 0-100
    uncertaintyScore: number; // 0-100
    wilson95WidthPct: number;
    sampleAdequacy: "ADEQUATE" | "MODERATE" | "LOW_SAMPLE";
  };
  verifiedFactBasis: string;
  educationalLessonText: string;
  contradictionsAndLimitations: string;
}

export interface LearningSyntheticGeneralizationTest {
  datasetId: string;
  datasetLabel: string;
  seed: number;
  unseenSampleSize: number;
  plantedMistakesExpected: number;
  detectedMistakesCount: number;
  plantedContradictionsExpected: number;
  detectedContradictionsCount: number;
  plantedOutdatedExpected: number;
  detectedOutdatedCount: number;
  noiseFalsePositivesCount: number;
  calibrationScorePct: number;
  overfitGapPct: number;
  passed: boolean;
  summary: string;
}

export interface LearningIntegratedModules {
  masterBrain: {
    available: boolean;
    tradesIndexed: number;
    integrityPassedCount: number;
    note: string;
  };
  memoryAi: {
    available: boolean;
    episodicCount: number;
    traceabilityCoveragePct: number;
    qualityIssuesCount: number;
    note: string;
  };
  marketResearchAi: {
    available: boolean;
    dominantRegime: MarketRegimeType;
    profitLockUnreachablePct: number;
    note: string;
  };
  criticAi: {
    available: boolean;
    confidenceScore: number;
    confidenceBand: "LOW" | "MODERATE" | "HIGH";
    findingsCount: number;
    note: string;
  };
  strategyResearchAi: {
    available: boolean;
    hypothesesCount: number;
    contradictionsCount: number;
    biasWarningsCount: number;
    note: string;
  };
  simulationAi: {
    available: boolean;
    reliabilityScore: number;
    weaknessesCount: number;
    stressTestsSurvived: number;
    stressTestsTotal: number;
    note: string;
  };
  crossModuleSynthesis: string;
}

export interface LearningReadOnlyReport {
  reportId: string;
  title: string;
  generatedAt: string;
  autoActivationBlocked: true;
  nonActionableGuardrailPassed: boolean;
  forbiddenTermsChecked: string[];
  executiveSummary: string;
  sections: Array<{
    sectionTitle: string;
    epistemicTag: LearningEpistemicCategory;
    body: string;
    evidenceRefs: string[];
  }>;
}

export interface LearningAiQuery {
  symbol?: string;
  researchMode?: "LIVE_AND_SYNTHETIC" | "OFFLINE_SYNTHETIC_ONLY";
  syntheticSeed?: number;
  limit?: number;
}

export interface LearningAiReport {
  generatedAt: string;
  retrievalLatencyMs: number;
  mode: "READ_ONLY_LEARNING_RESEARCH";
  researchMode: "LIVE_AND_SYNTHETIC" | "OFFLINE_SYNTHETIC_ONLY";
  demoModeLocked: true;
  databaseConnected: boolean;
  autoActivationBlocked: true;
  query: LearningAiQuery;
  overallAssessment: {
    evidenceScore: number;
    uncertaintyScore: number;
    knowledgeFreshnessPct: number;
    confidenceBand: "LOW" | "MODERATE" | "HIGH";
    summary: string;
  };
  recurringMistakes: LearningRecurringMistake[];
  contradictoryObservations: LearningContradictoryObservation[];
  outdatedKnowledge: LearningOutdatedKnowledgeItem[];
  proposedLessons: LearningProposedLesson[];
  unseenSyntheticTests: LearningSyntheticGeneralizationTest[];
  integratedModules: LearningIntegratedModules;
  readOnlyReport: LearningReadOnlyReport;
  epistemicBreakdown: {
    verifiedFactsCount: number;
    interpretationsCount: number;
    uncertainHypothesesCount: number;
    policyNote: string;
  };
}

// ============================================================================
// PHASE 9 — ADVANCED AI COUNCIL (Multi-Agent Read-Only Deliberation Board)
// ============================================================================

export type CouncilModuleId =
  | "MASTER_AI_BRAIN"
  | "MEMORY_AI"
  | "MARKET_RESEARCH_AI"
  | "CRITIC_AI"
  | "STRATEGY_RESEARCH_AI"
  | "SIMULATION_AI"
  | "LEARNING_AI";

export type CouncilMemberStance =
  | "RELIABLE_EVIDENCE"
  | "CAUTIOUS_MIXED"
  | "CHALLENGE_WEAK_EVIDENCE"
  | "INSUFFICIENT_EVIDENCE"
  | "MODULE_UNAVAILABLE";

export type CouncilVerdict =
  | "EVIDENCE_SUPPORTED_RESEARCH"
  | "PARTIAL_CONSENSUS_WITH_CAVEATS"
  | "INSUFFICIENT_EVIDENCE";

export interface CouncilMemberAssessment {
  moduleId: CouncilModuleId;
  moduleName: string;
  phaseLabel: string;
  available: boolean;
  stance: CouncilMemberStance;
  evidenceWeight: number; // 0-1 normalized weight derived strictly from verifiable evidence
  rawEvidenceScore: number; // 0-100
  uncertaintyScore: number; // 0-100
  confidenceCapApplied: boolean;
  verifiedFactsCited: string[];
  challengesRaised: string[];
  independentConclusion: string;
}

export interface CouncilChallengeRecord {
  challengeId: string;
  challengerModule: CouncilModuleId;
  targetScope: string;
  claimChallenged: string;
  counterevidence: string;
  severity: "CRITICAL" | "WARN" | "INFO";
  epistemicTag: LearningEpistemicCategory;
}

export interface CouncilDisagreementItem {
  disagreementId: string;
  topic: string;
  sideA: string;
  sideB: string;
  severity: "HIGH" | "MODERATE" | "LOW";
  unresolvedReason: string;
}

export interface CouncilSyntheticVerificationTest {
  scenarioId: string;
  scenarioLabel: string;
  seed: number;
  expectedVerdictOrBehavior: string;
  observedVerdict: CouncilVerdict;
  disagreementScorePct: number;
  evidenceWeightedScore: number;
  activeModulesCount: number;
  passed: boolean;
  summary: string;
}

export interface CouncilResearchReport {
  reportId: string;
  title: string;
  generatedAt: string;
  autoActivationBlocked: true;
  nonActionableGuardrailPassed: boolean;
  forbiddenTermsChecked: string[];
  executiveSummary: string;
  sections: Array<{
    sectionTitle: string;
    epistemicTag: LearningEpistemicCategory;
    body: string;
    contributingModules: CouncilModuleId[];
  }>;
}

export interface AiCouncilQuery {
  symbol?: string;
  researchMode?: "LIVE_AND_SYNTHETIC" | "OFFLINE_SYNTHETIC_ONLY";
  syntheticSeed?: number;
  limit?: number;
}

export interface AiCouncilReport {
  generatedAt: string;
  retrievalLatencyMs: number;
  mode: "READ_ONLY_MULTI_AGENT_COUNCIL";
  researchMode: "LIVE_AND_SYNTHETIC" | "OFFLINE_SYNTHETIC_ONLY";
  demoModeLocked: true;
  databaseConnected: boolean;
  autoActivationBlocked: true;
  query: AiCouncilQuery;
  consensus: {
    verdict: CouncilVerdict;
    insufficientEvidenceTriggered: boolean;
    insufficientEvidenceReasons: string[];
    evidenceWeightedScore: number; // 0-100
    consensusUncertaintyScore: number; // 0-100
    disagreementScorePct: number; // 0-100
    activeModulesCount: number;
    unavailableModulesCount: number;
    blindAgreementRiskDetected: boolean;
    antiConfirmationBiasChecks: string[];
    summary: string;
  };
  memberAssessments: CouncilMemberAssessment[];
  challenges: CouncilChallengeRecord[];
  disagreements: CouncilDisagreementItem[];
  unseenSyntheticTests: CouncilSyntheticVerificationTest[];
  researchReport: CouncilResearchReport;
  epistemicBreakdown: {
    verifiedFactsCount: number;
    interpretationsCount: number;
    uncertainHypothesesCount: number;
    policyNote: string;
  };
}

// ============================================================================
// PHASE 10 — ADVANCED META-LEARNING AI (Read-Only Research Quality Auditor)
// ============================================================================

export type MetaEvaluatedModuleId =
  | CouncilModuleId
  | "AI_COUNCIL";

export interface MetaModuleEvaluation {
  moduleId: MetaEvaluatedModuleId;
  moduleName: string;
  phaseLabel: string;
  available: boolean;
  learningQualityScore: number; // 0-100
  evidenceDisciplineScore: number; // 0-100
  overconfidenceRisk: "LOW" | "MODERATE" | "HIGH";
  uncertaintyScore: number; // 0-100
  howItLearnsAndReasons: string;
  repeatedReasoningErrors: string[];
  statisticalBiasesDetected: string[];
  learningWeaknesses: string[];
  epistemicTag: LearningEpistemicCategory;
}

export interface MetaReasoningErrorFinding {
  findingId: string;
  category:
    | "REPEATED_REASONING_ERROR"
    | "LEARNING_WEAKNESS"
    | "STATISTICAL_BIAS"
    | "OVERCONFIDENCE";
  severity: "HIGH" | "MODERATE" | "LOW";
  affectedModules: MetaEvaluatedModuleId[];
  evidenceRef: string;
  uncertaintyScore: number;
  detail: string;
  epistemicTag: LearningEpistemicCategory;
}

export interface MetaBenchmarkComparisonRow {
  benchmarkId: string;
  benchmarkName: string;
  previousBaselineScore: number; // 0-100 (naive uncalibrated baseline)
  currentPipelineScore: number; // 0-100 (Phase 1-10 evidence-weighted pipeline)
  deltaScore: number;
  improved: boolean;
  verifiableEvidenceRef: string;
  note: string;
}

export interface MetaKnowledgeAndMethodAudit {
  auditId: string;
  auditType:
    | "OUTDATED_KNOWLEDGE"
    | "CONTRADICTORY_LESSON"
    | "INEFFECTIVE_RESEARCH_METHOD";
  sourceModule: MetaEvaluatedModuleId;
  title: string;
  evidenceRef: string;
  uncertaintyScore: number;
  readOnlyReviewNote: string;
  epistemicTag: LearningEpistemicCategory;
}

export type MetaAlternativeMethodologyId =
  | "NAIVE_WINRATE_MAXIMIZER"
  | "UNWEIGHTED_MAJORITY_VOTE"
  | "STATIC_RULE_EXTRAPOLATION"
  | "EVIDENCE_WEIGHTED_BAYESIAN_AUDIT";

export interface MetaAlternativeMethodologyScore {
  methodologyId: MetaAlternativeMethodologyId;
  methodologyName: string;
  unseenDatasetsEvaluated: number;
  correctRejectionsAndAccepts: number;
  accuracyPct: number;
  overconfidenceFalsePositives: number;
  calibrationPenalty: number; // lower is better (0-100)
  verdict: "RECOMMENDED_FOR_RESEARCH_ONLY" | "CAUTIOUS_SECONDARY" | "REJECTED_BIASED";
  summary: string;
}

export interface MetaUnseenSyntheticDatasetResult {
  datasetId: string;
  datasetLabel: string;
  seed: number;
  expectedBehavior: string;
  observedWinnerMethodology: MetaAlternativeMethodologyId;
  naiveFalsePositiveRejected: boolean;
  passed: boolean;
  summary: string;
}

export interface MetaLearningAiQuery {
  symbol?: string;
  researchMode?: "LIVE_AND_SYNTHETIC" | "OFFLINE_SYNTHETIC_ONLY";
  syntheticSeed?: number;
  limit?: number;
}

export interface MetaLearningAiReport {
  generatedAt: string;
  retrievalLatencyMs: number;
  mode: "READ_ONLY_META_LEARNING_RESEARCH";
  researchMode: "LIVE_AND_SYNTHETIC" | "OFFLINE_SYNTHETIC_ONLY";
  demoModeLocked: true;
  databaseConnected: boolean;
  selfModificationBlocked: true;
  autoActivationBlocked: true;
  fabricatedImprovementsBlocked: true;
  query: MetaLearningAiQuery;
  overallMetaAssessment: {
    metaQualityScore: number; // 0-100
    uncertaintyScore: number; // 0-100
    evaluatedModulesCount: number;
    unavailableModulesCount: number;
    previousBaselineAvgScore: number;
    currentPipelineAvgScore: number;
    benchmarkDeltaPct: number;
    regressedOrInsufficientCount: number;
    summary: string;
  };
  integratedFeedback: {
    criticFeedback: string;
    simulationFeedback: string;
    learningFeedback: string;
    councilFeedback: string;
  };
  moduleEvaluations: MetaModuleEvaluation[];
  reasoningErrorsAndBiases: MetaReasoningErrorFinding[];
  benchmarkComparison: MetaBenchmarkComparisonRow[];
  outdatedAndIneffectiveMethods: MetaKnowledgeAndMethodAudit[];
  alternativeMethodologies: {
    seed: number;
    scorecards: MetaAlternativeMethodologyScore[];
    unseenDatasetResults: MetaUnseenSyntheticDatasetResult[];
    bestMethodologyId: MetaAlternativeMethodologyId;
  };
  transparentImprovementReport: {
    reportId: string;
    title: string;
    generatedAt: string;
    selfModificationBlocked: true;
    autoActivationBlocked: true;
    nonActionableGuardrailPassed: boolean;
    forbiddenTermsChecked: string[];
    executiveSummary: string;
    sections: Array<{
      sectionTitle: string;
      epistemicTag: LearningEpistemicCategory;
      uncertaintyScore: number;
      evidenceRefs: string[];
      body: string;
    }>;
  };
  epistemicBreakdown: {
    verifiedFactsCount: number;
    interpretationsCount: number;
    uncertainHypothesesCount: number;
    policyNote: string;
  };
}

// ============================================================================
// PHASE 11 — ADVANCED INDEPENDENT VALIDATION AI (Blind & Anti-Groupthink Auditor)
// ============================================================================

export type ValidationModuleId =
  | MetaEvaluatedModuleId
  | "META_LEARNING_AI";

export type ValidationClassification =
  | "VERIFIED"
  | "REJECTED"
  | "INSUFFICIENT_EVIDENCE";

export type ValidationAnomalyCategory =
  | "FABRICATED_EVIDENCE"
  | "DATA_LEAKAGE"
  | "OVERFITTING"
  | "STATISTICAL_BIAS"
  | "UNSUPPORTED_CONCLUSION";

export interface ValidationModuleAudit {
  moduleId: ValidationModuleId;
  moduleName: string;
  phaseLabel: string;
  available: boolean;
  classification: ValidationClassification;
  confidenceScore: number; // 0-100
  evidenceAccuracyScore: number; // 0-100
  dataIntegrityScore: number; // 0-100
  reasoningConsistencyScore: number; // 0-100
  independentFromCouncil: true;
  evidenceRefs: string[];
  detectedIssues: string[];
  limitations: string[];
}

export interface ValidationAnomalyDetection {
  anomalyId: string;
  category: ValidationAnomalyCategory;
  severity: "CRITICAL" | "WARN" | "INFO";
  affectedModules: ValidationModuleId[];
  evidenceRef: string;
  detail: string;
  epistemicTag: LearningEpistemicCategory;
}

export interface ValidationBlindTestResult {
  testId: string;
  testLabel: string;
  originType: "HISTORICAL_DEMO_HOLDOUT" | "UNSEEN_SYNTHETIC_BLIND";
  seed: number;
  expectedClassification: ValidationClassification;
  observedClassification: ValidationClassification;
  confidenceScore: number;
  anomalyDetected: ValidationAnomalyCategory | "NONE";
  passed: boolean;
  evidenceRef: string;
  summary: string;
}

export interface IndependentValidationAiQuery {
  symbol?: string;
  researchMode?: "LIVE_AND_SYNTHETIC" | "OFFLINE_SYNTHETIC_ONLY";
  syntheticSeed?: number;
  limit?: number;
}

export interface IndependentValidationAiReport {
  generatedAt: string;
  retrievalLatencyMs: number;
  mode: "READ_ONLY_INDEPENDENT_VALIDATION";
  researchMode: "LIVE_AND_SYNTHETIC" | "OFFLINE_SYNTHETIC_ONLY";
  demoModeLocked: true;
  databaseConnected: boolean;
  autoActivationBlocked: true;
  selfModificationBlocked: true;
  independentFromCouncilConsensus: true;
  query: IndependentValidationAiQuery;
  overallVerdict: {
    classification: ValidationClassification;
    confidenceScore: number; // 0-100
    evidenceAccuracyAvg: number;
    dataIntegrityAvg: number;
    reasoningConsistencyAvg: number;
    verifiedModulesCount: number;
    rejectedModulesCount: number;
    insufficientModulesCount: number;
    councilConsensusIgnored: true;
    councilDivergenceNote: string;
    summary: string;
  };
  moduleValidations: ValidationModuleAudit[];
  anomaliesDetected: ValidationAnomalyDetection[];
  blindValidationTests: ValidationBlindTestResult[];
  transparentValidationReport: {
    reportId: string;
    title: string;
    generatedAt: string;
    autoActivationBlocked: true;
    selfModificationBlocked: true;
    nonActionableGuardrailPassed: boolean;
    forbiddenTermsChecked: string[];
    executiveSummary: string;
    identifiedLimitations: string[];
    sections: Array<{
      sectionTitle: string;
      classification: ValidationClassification;
      confidenceScore: number;
      epistemicTag: LearningEpistemicCategory;
      evidenceRefs: string[];
      body: string;
    }>;
  };
  epistemicBreakdown: {
    verifiedFactsCount: number;
    interpretationsCount: number;
    uncertainHypothesesCount: number;
    policyNote: string;
  };
}

// ============================================================================
// PHASE 12 — ADVANCED PERMANENT KNOWLEDGE BANK
// ============================================================================

export type KnowledgeVerificationTier =
  | "VERIFIED_KNOWLEDGE"
  | "UNVERIFIED_HYPOTHESIS"
  | "REJECTED_FINDING"
  | "OUTDATED_INFORMATION";

export type KnowledgeCategory =
  | "VERIFIED_LESSON"
  | "DEMO_EXPERIENCE"
  | "VALIDATED_RESEARCH"
  | "UNVERIFIED_HYPOTHESIS"
  | "REJECTED_FINDING"
  | "OUTDATED_KNOWLEDGE";

export type KnowledgeSourceModule =
  | "MEMORY_AI"
  | "LEARNING_AI"
  | "META_LEARNING_AI"
  | "AI_COUNCIL"
  | "INDEPENDENT_VALIDATION_AI";

export type KnowledgeVersionChangeType =
  | "CREATED"
  | "UPDATED"
  | "TIER_PROMOTED"
  | "TIER_DEMOTED"
  | "MARKED_OUTDATED"
  | "REJECTED";

export interface KnowledgeEvidenceReference {
  refType:
    | "TRADE_TICKET"
    | "MK_LESSON"
    | "LONG_TERM_MEMORY"
    | "VALIDATION_AUDIT"
    | "COUNCIL_DELIBERATION"
    | "META_AUDIT"
    | "LEARNING_PROPOSAL";
  refId: string;
  label: string;
  verifiedAgainstCorpus: boolean;
}

export interface KnowledgeVersionRecord {
  versionNumber: number;
  knowledgeKey: string;
  verificationTier: KnowledgeVerificationTier;
  confidenceScore: number;
  changeType: KnowledgeVersionChangeType;
  changeReason: string;
  changedBy: string;
  previousSha256: string | null;
  newSha256: string;
  createdAt: string;
}

export interface KnowledgeBankEntry {
  id: string;
  knowledgeKey: string;
  contentSha256: string;
  category: KnowledgeCategory;
  verificationTier: KnowledgeVerificationTier;
  title: string;
  summary: string;
  symbol: string | null;
  sourceModules: KnowledgeSourceModule[];
  evidenceReferences: KnowledgeEvidenceReference[];
  confidenceScore: number;
  currentVersion: number;
  limitations: string;
  isArchived: boolean;
  demoOnlyLocked: true;
  autoActivationBlocked: true;
  integrityVerified: boolean;
  firstRecordedAt: string;
  lastVerifiedAt: string;
  updatedAt: string;
  versionHistory: KnowledgeVersionRecord[];
}

export interface KnowledgeBankSyncStats {
  createdCount: number;
  updatedCount: number;
  unchangedDeduplicatedCount: number;
  duplicatesBlockedCount: number;
  fabricationsBlockedCount: number;
  overwriteAttemptsBlockedCount: number;
  corruptedRecordsQuarantinedCount: number;
  blockedReasons: string[];
}

export interface PermanentKnowledgeBankQuery {
  tier?: KnowledgeVerificationTier | "ALL";
  category?: KnowledgeCategory | "ALL";
  symbol?: string;
  search?: string;
  mode?: "LIVE_PERSISTENT" | "OFFLINE_ONLY";
  limit?: number;
}

export interface PermanentKnowledgeBankReport {
  generatedAt: string;
  retrievalLatencyMs: number;
  mode: "READ_ONLY_EDUCATIONAL_KNOWLEDGE_BANK";
  persistenceBackend: "SUPABASE_AND_DISK" | "DISK_FALLBACK" | "OFFLINE_MEMORY";
  supabaseWriteMode: "SERVICE_ROLE_FULL" | "READ_ONLY_ANON" | "OFFLINE";
  databaseConnected: boolean;
  demoModeLocked: true;
  autoActivationBlocked: true;
  selfModificationBlocked: true;
  nonActionableGuardrailPassed: boolean;
  query: PermanentKnowledgeBankQuery;
  counts: {
    totalEntries: number;
    verifiedKnowledge: number;
    unverifiedHypotheses: number;
    rejectedFindings: number;
    outdatedInformation: number;
    totalVersionRecords: number;
    byCategory: Record<KnowledgeCategory, number>;
  };
  integratedModules: Array<{
    moduleId: KnowledgeSourceModule;
    moduleName: string;
    integrated: boolean;
    contributedEntriesCount: number;
    statusNote: string;
  }>;
  syncGuardrails: KnowledgeBankSyncStats;
  integrityAudit: {
    allChecksumsVerified: boolean;
    verifiedCount: number;
    corruptedCount: number;
    antiDeleteTriggersProtected: boolean;
    backupCompatible: boolean;
    lastDiskCheckpointAt: string | null;
    incompleteVersionHistoryCount?: number;
    incompleteVersionKeys?: Array<{
      knowledgeKey: string;
      currentVersion: number;
      presentVersions: number[];
      missingVersions: number[];
    }>;
    syntheticCheckpointEntriesCount?: number;
    notes: string[];
  };
  entries: KnowledgeBankEntry[];
  recentVersionHistory: KnowledgeVersionRecord[];
}

// ============================================================================
// PHASE 13 — ADVANCED AI INTELLIGENCE TESTING LABORATORY
// ============================================================================

export type IntelligenceTestVerdict =
  | "PASS"
  | "PARTIAL_PASS"
  | "FAIL"
  | "DEGRADED"
  | "INSUFFICIENT_EVIDENCE";

export type TestableAiModuleId =
  | "MASTER_AI_BRAIN"
  | "MEMORY_AI"
  | "MARKET_RESEARCH_AI"
  | "CRITIC_AI"
  | "STRATEGY_RESEARCH_AI"
  | "SIMULATION_AI"
  | "LEARNING_AI"
  | "AI_COUNCIL"
  | "META_LEARNING_AI"
  | "INDEPENDENT_VALIDATION_AI"
  | "PERMANENT_KNOWLEDGE_BANK";

export type OfflineLabSuiteId =
  | "HISTORICAL_DEMO_REPLAY"
  | "UNSEEN_SYNTHETIC_DATASET"
  | "BLIND_VALIDATION"
  | "MEMORY_RECALL_PERSISTENCE"
  | "LEARNING_KNOWLEDGE_RETENTION"
  | "CONTRADICTORY_EVIDENCE_REASONING"
  | "HALLUCINATION_OVERCONFIDENCE_DETECTION"
  | "MANUAL_QUESTION_GROUNDING";

export interface TestingLabAssertion {
  name: string;
  passed: boolean;
  detail: string;
}

export interface TestingLabModuleResult {
  moduleId: TestableAiModuleId;
  moduleName: string;
  phaseTarget: string;
  verdict: IntelligenceTestVerdict;
  functionalTestPassed?: boolean;
  researchReliabilityBand?: "HIGH" | "MODERATE" | "LOW" | "INSUFFICIENT";
  latencyMs: number;
  evidenceScore: number;
  confidenceScore: number;
  assertionsPassed: number;
  assertionsTotal: number;
  assertions: TestingLabAssertion[];
  summary: string;
  evidenceRefs: string[];
  limitations: string[];
  testedAt: string;
}

export interface OfflineLabScenarioResult {
  suiteId: OfflineLabSuiteId;
  title: string;
  verdict: IntelligenceTestVerdict;
  supabaseCallsExecuted: number;
  assertionsPassed: number;
  assertionsTotal: number;
  scorePct: number;
  durationMs: number;
  summary: string;
  findings: string[];
  limitations: string[];
}

export interface IntelligencePerformanceMetrics {
  memoryAccuracyPct: number;
  reasoningAccuracyPct: number;
  learningReliabilityPct: number;
  evidenceVerificationPct: number;
  knowledgeRetentionPct: number;
  biasDetectionPct: number;
  systemStabilityPct: number;
  overallLabScorePct: number;
  totalAssertionsPassed: number;
  totalAssertionsEvaluated: number;
  metricFormulas: Record<
    | "memoryAccuracyPct"
    | "reasoningAccuracyPct"
    | "learningReliabilityPct"
    | "evidenceVerificationPct"
    | "knowledgeRetentionPct"
    | "biasDetectionPct"
    | "systemStabilityPct",
    {
      passed: number;
      total: number;
      formula: string;
    }
  >;
}

export interface SystemAuditFinding {
  auditId: string;
  area:
    | "MODULE_INTEGRATION"
    | "DOCUMENTED_BUGS"
    | "DATABASE_BACKUPS"
    | "RESILIENCE_DEDUP"
    | "FRONTEND_BACKEND_COMPAT"
    | "EXECUTION_ISOLATION";
  title: string;
  verdict: IntelligenceTestVerdict;
  detail: string;
  evidence: string;
}

export interface SystemAuditReport {
  auditedAt: string;
  overallVerdict: IntelligenceTestVerdict;
  phasesVerifiedCount: number;
  totalPhasesTarget: number;
  databaseConnected: boolean;
  dataSourceStatus?:
    | "VERIFIED_LIVE"
    | "OFFLINE_SYNTHETIC_FIXTURE"
    | "OFFLINE_VAULT_SNAPSHOT"
    | "STALE"
    | "UNAVAILABLE";
  knowledgeBankPersistenceBackend?: "SUPABASE_AND_DISK" | "DISK_FALLBACK" | "OFFLINE_MEMORY";
  syntheticTestStats?: {
    syntheticTradesCount: number;
    syntheticBackupsCount: number;
    note: string;
  };
  offlineSnapshotStats?: {
    vaultBackupTradesCount: number;
    vaultBackupFile: string | null;
    knowledgeCheckpointEntriesCount: number;
    syntheticContaminationEntriesCount: number;
    note: string;
  };
  liveDatabaseStatus?: {
    connected: boolean;
    statusLabel: "VERIFIED_LIVE" | "OFFLINE" | "STALE" | "UNAVAILABLE";
    verifiedTradesCount: number | null;
    verifiedBackupsCount: number | null;
    knowledgeBankEntriesCount: number | null;
    note: string;
  };
  protectedTablesCount: number;
  protectedTablesVerified: boolean;
  backupsTotal: number;
  latestBackupVerified: boolean;
  historicalTradesCount: number;
  historicalLessonsCount: number;
  knowledgeBankEntriesCount: number;
  knowledgeBankChecksumsOk: boolean;
  deduplicationVerified: boolean;
  outageFallbackVerified: boolean;
  demoModeLocked: boolean;
  tradingWorkersUntouched: boolean;
  findings: SystemAuditFinding[];
  documentedIssuesStatus: Array<{
    issueKey: string;
    status: "FIXED" | "MITIGATED" | "ENVIRONMENT_LIMITATION";
    summary: string;
  }>;
  limitations: string[];
}

export interface ManualIntelligenceQueryResult {
  queryId: string;
  question: string;
  scenario: string;
  symbolFilter: string;
  verdict: IntelligenceTestVerdict;
  epistemicTag: "VERIFIED_FACT" | "AI_INTERPRETATION" | "UNCERTAIN_HYPOTHESIS";
  confidenceScore: number;
  detectedIntent?: string;
  matchedRecordIds?: string[];
  missingRecordIds?: string[];
  contradictedPremises?: string[];
  reasoningSummary: string;
  supportingEvidence: Array<{
    source: string;
    refId: string;
    detail: string;
    verified: boolean;
  }>;
  consultedModules: string[];
  limitations: string[];
  demoModeLocked: true;
  autoActivationBlocked: true;
  nonActionableGuardrailPassed: boolean;
  latencyMs: number;
  testedAt: string;
}

export interface AiTestingLabHistoryEntry {
  runId: string;
  runType:
    | "FULL_LAB_RUN"
    | "SINGLE_MODULE_TEST"
    | "OFFLINE_SUITE"
    | "MANUAL_INTELLIGENCE_TEST"
    | "SYSTEM_AUDIT";
  label: string;
  verdict: IntelligenceTestVerdict;
  scorePct: number;
  summary: string;
  durationMs: number;
  createdAt: string;
}

export interface AiTestingLabReport {
  generatedAt: string;
  retrievalLatencyMs: number;
  mode: "READ_ONLY_INTELLIGENCE_TESTING_LAB";
  executionMode: "LIVE_AND_OFFLINE" | "OFFLINE_ONLY";
  databaseConnected: boolean;
  demoModeLocked: true;
  autoActivationBlocked: true;
  selfModificationBlocked: true;
  nonActionableGuardrailPassed: boolean;
  moduleTests: TestingLabModuleResult[];
  offlineTests: OfflineLabScenarioResult[];
  performanceMetrics: IntelligencePerformanceMetrics;
  systemAudit: SystemAuditReport;
  recentManualResults: ManualIntelligenceQueryResult[];
  testHistory: AiTestingLabHistoryEntry[];
  honestLimitations: string[];
}







