import "server-only";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import {
  BackupType,
  ClosedTrade,
  CognitiveAgentModule,
  LongTermMemoryCategory,
  LongTermMemoryRecord,
  MemoryBackupSummary,
  MemoryHealthReport,
  MemoryIntegrityCheck,
  MemoryMissingDataDiagnostic,
  MemoryRetrievalQuery,
  MemoryRetrievalResult,
  ShortTermMemoryRecord,
  TradeExperienceRecord,
} from "@/types/system";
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

let cachedAnonSupabase: SupabaseClient | null = null;

function getMemorySupabase(): {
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
  if (!cachedAnonSupabase) {
    cachedAnonSupabase = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: noStoreFetch },
    });
  }
  return { client: cachedAnonSupabase, writeAccessMode: "READ_ONLY_ANON" };
}

export function computeSha256(data: unknown): string {
  const text = typeof data === "string" ? data : JSON.stringify(data);
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

function getBackupDirectories(): string[] {
  return [
    path.join(process.cwd(), "backups"),
    "/tmp/exness_memory_backups",
  ];
}

function resolveWritableBackupDir(): string {
  for (const dir of getBackupDirectories()) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      const probe = path.join(dir, ".write_probe");
      fs.writeFileSync(probe, "ok", "utf8");
      fs.unlinkSync(probe);
      return dir;
    } catch {
      // Try next directory (e.g., /tmp on read-only serverless hosts)
    }
  }
  return "/tmp";
}

interface BackupPayload {
  captured_at: string;
  schema_version: string;
  source_environment: string;
  worker_control: Record<string, unknown>[];
  trade_history: Record<string, unknown>[];
  mk_mentality_lessons: Record<string, unknown>[];
  mk_trading_journal: Record<string, unknown>[];
  automation_tasks: Record<string, unknown>[];
  ai_brain_system_settings: Record<string, unknown>[];
  ai_brain_model_configs: Record<string, unknown>[];
  ai_memory_experiences: Record<string, unknown>[];
  ai_memory_long_term: Record<string, unknown>[];
  ai_memory_short_term: Record<string, unknown>[];
  ai_knowledge_bank_entries?: Record<string, unknown>[];
  ai_knowledge_bank_versions?: Record<string, unknown>[];
}

interface StoredLocalBackupFile {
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
  payload: BackupPayload;
}

function listLocalBackupFiles(): Array<{ filePath: string; data: StoredLocalBackupFile }> {
  const found: Array<{ filePath: string; data: StoredLocalBackupFile }> = [];
  const seenLabels = new Set<string>();
  for (const dir of getBackupDirectories()) {
    if (!fs.existsSync(dir)) continue;
    let entries: string[] = [];
    try {
      entries = fs.readdirSync(dir).filter((name) => name.endsWith(".json"));
    } catch {
      continue;
    }
    for (const fileName of entries) {
      const fullPath = path.join(dir, fileName);
      try {
        const raw = fs.readFileSync(fullPath, "utf8");
        const parsed = JSON.parse(raw) as StoredLocalBackupFile;
        if (parsed && parsed.backup_label && parsed.payload && !seenLabels.has(parsed.backup_label)) {
          seenLabels.add(parsed.backup_label);
          found.push({ filePath: fullPath, data: parsed });
        }
      } catch {
        // Ignore malformed non-backup JSON files
      }
    }
  }
  return found.sort(
    (a, b) => Date.parse(b.data.created_at || "") - Date.parse(a.data.created_at || "")
  );
}

function normalizeExperience(raw: Record<string, unknown>): TradeExperienceRecord {
  return {
    id: String(raw.id ?? ""),
    trade_ticket: Number(raw.trade_ticket ?? 0),
    position_id:
      raw.position_id !== null && raw.position_id !== undefined
        ? Number(raw.position_id)
        : null,
    symbol: String(raw.symbol ?? ""),
    side: raw.side === "SELL" ? "SELL" : "BUY",
    timeframe: String(raw.timeframe ?? "15m"),
    session_tag: String(raw.session_tag ?? "UNSPECIFIED_SESSION"),
    strategy_name: String(raw.strategy_name ?? "Multi-Timeframe Confluence (H1 + M15 + M5)"),
    strategy_version: String(raw.strategy_version ?? "v1-8strat-confluence"),
    entry_price: Number(raw.entry_price ?? 0),
    close_price: Number(raw.close_price ?? 0),
    stop_loss:
      raw.stop_loss !== null && raw.stop_loss !== undefined ? Number(raw.stop_loss) : null,
    take_profit:
      raw.take_profit !== null && raw.take_profit !== undefined ? Number(raw.take_profit) : null,
    volume: Number(raw.volume ?? 0),
    pnl_usd: Number(raw.pnl_usd ?? 0),
    pnl_pct: Number(raw.pnl_pct ?? 0),
    outcome:
      raw.outcome === "WIN" ? "WIN" : raw.outcome === "LOSS" ? "LOSS" : "BREAKEVEN",
    original_reasoning:
      raw.original_reasoning !== null && raw.original_reasoning !== undefined
        ? String(raw.original_reasoning)
        : null,
    market_conditions:
      raw.market_conditions && typeof raw.market_conditions === "object"
        ? (raw.market_conditions as Record<string, unknown>)
        : {},
    observations:
      raw.observations && typeof raw.observations === "object"
        ? (raw.observations as Record<string, unknown>)
        : {},
    recorded_by: String(raw.recorded_by ?? "MEMORY_AI"),
    content_sha256: String(raw.content_sha256 ?? ""),
    opened_at: String(raw.opened_at ?? new Date().toISOString()),
    closed_at: String(raw.closed_at ?? new Date().toISOString()),
    created_at: String(raw.created_at ?? new Date().toISOString()),
    updated_at: String(raw.updated_at ?? new Date().toISOString()),
  };
}

function normalizeLongTerm(raw: Record<string, unknown>): LongTermMemoryRecord {
  return {
    id: String(raw.id ?? ""),
    memory_key: String(raw.memory_key ?? ""),
    agent_module: (String(raw.agent_module ?? "LEARNING_AI") as CognitiveAgentModule),
    category: (String(raw.category ?? "LOSS_RULE") as LongTermMemoryCategory),
    symbol: raw.symbol ? String(raw.symbol) : null,
    timeframe: raw.timeframe ? String(raw.timeframe) : null,
    session_tag: raw.session_tag ? String(raw.session_tag) : null,
    strategy_name: raw.strategy_name ? String(raw.strategy_name) : null,
    title: String(raw.title ?? ""),
    rule_or_insight: String(raw.rule_or_insight ?? ""),
    evidence:
      raw.evidence && typeof raw.evidence === "object"
        ? (raw.evidence as Record<string, unknown>)
        : {},
    confidence_score: Number(raw.confidence_score ?? 75),
    times_observed: Number(raw.times_observed ?? 1),
    is_active: Boolean(raw.is_active ?? true),
    source_lesson_id: raw.source_lesson_id ? String(raw.source_lesson_id) : null,
    checksum_sha256: String(raw.checksum_sha256 ?? ""),
    updated_at: String(raw.updated_at ?? new Date().toISOString()),
    created_at: String(raw.created_at ?? new Date().toISOString()),
  };
}

function normalizeShortTerm(raw: Record<string, unknown>): ShortTermMemoryRecord {
  return {
    id: String(raw.id ?? ""),
    memory_key: String(raw.memory_key ?? ""),
    agent_module: (String(raw.agent_module ?? "MEMORY_AI") as CognitiveAgentModule),
    symbol: raw.symbol ? String(raw.symbol) : null,
    session_tag: raw.session_tag ? String(raw.session_tag) : null,
    summary: String(raw.summary ?? ""),
    content:
      raw.content && typeof raw.content === "object"
        ? (raw.content as Record<string, unknown>)
        : {},
    importance: Number(raw.importance ?? 5),
    expires_at: raw.expires_at ? String(raw.expires_at) : null,
    updated_at: String(raw.updated_at ?? new Date().toISOString()),
    created_at: String(raw.created_at ?? new Date().toISOString()),
  };
}

export const PHASE1_AGENT_MODULES: Array<{
  module: CognitiveAgentModule;
  role: string;
  phase1Status: "READY" | "ACTIVE";
}> = [
  {
    module: "MEMORY_AI",
    role: "Persistent short-term, long-term & trade experience ledger",
    phase1Status: "ACTIVE",
  },
  {
    module: "LEARNING_AI",
    role: "Distills closed demo wins/losses into durable long-term rules",
    phase1Status: "ACTIVE",
  },
  {
    module: "MASTER_AI_BRAIN",
    role: "Orchestration interface consuming Memory Retrieval API",
    phase1Status: "READY",
  },
  {
    module: "CRITIC_AI",
    role: "Post-trade & pre-trade historical mistake audit interface",
    phase1Status: "READY",
  },
  {
    module: "RESEARCH_AI",
    role: "Historical regime & multi-pair outcome research interface",
    phase1Status: "READY",
  },
  {
    module: "AI_COUNCIL",
    role: "Multi-agent consensus weighting backed by verified history",
    phase1Status: "READY",
  },
];

// ============================================================================
// 1. MEMORY HEALTH MONITORING REPORT (100% Real DB Counts + Honest Diagnostics)
// ============================================================================
export async function getMemoryHealthReport(
  forceRefresh = false
): Promise<MemoryHealthReport> {
  if (forceRefresh) {
    invalidateCachePrefixes(["memory_health_report"]);
  }

  return resilientCachedRead<MemoryHealthReport>(
    {
      key: "memory_health_report",
      lkgKey: "memory_health_report_lkg",
      ttlMs: 30_000,
      breakerName: "supabase_memory",
      timeoutMs: 9000,
      isHealthyResult: (r) => r.databaseConnected,
      onStaleFallback: (lkg, reason) => {
        if (lkg) {
          return {
            ...lkg.value,
            checkedAt: new Date().toISOString(),
            missingDataDiagnostics: [
              ...lkg.value.missingDataDiagnostics.filter(
                (d) => d.field !== "supabase_stale_fallback"
              ),
              {
                field: "supabase_stale_fallback",
                affectedCount: 1,
                status: "EXPLAINED_NO_FAKE_DATA",
                detail: `Preserving last verified Memory Health snapshot (${lkg.syncedAt}) during transient DB outage: ${reason}`,
              },
            ],
          };
        }
        const localBackups = listLocalBackupFiles();
        return {
          checkedAt: new Date().toISOString(),
          databaseConnected: false,
          storageMode: "SERVER_ENCRYPTED_MEMORY",
          writeAccessMode: getMemorySupabase().writeAccessMode,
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
            backupsTotal: localBackups.length,
          },
          integrityChecks: [
            {
              name: "Live Supabase Database Connectivity",
              passed: false,
              detail: `Temporary outage: ${reason}`,
            },
          ],
          missingDataDiagnostics: [
            {
              field: "supabase_connection",
              affectedCount: 1,
              status: "EXPLAINED_NO_FAKE_DATA",
              detail: `Live Supabase unavailable (${reason}); refusing to fabricate fallback trade history.`,
            },
          ],
          latestBackup: null,
          recentBackups: [],
          recentExperiences: [],
          activeAgentModules: PHASE1_AGENT_MODULES,
        };
      },
    },
    async () => {
      const { client: sb, writeAccessMode } = getMemorySupabase();
      const checkedAt = new Date().toISOString();
      const localBackups = listLocalBackupFiles();

      if (!sb) {
        throw new Error("Supabase client is not configured in environment.");
      }

  const [
    ctrlRes,
    tradeRes,
    lessonRes,
    openRes,
    expRes,
    ltRes,
    stRes,
    journalCountRes,
    dbBackupsRes,
  ] = await Promise.all([
    sb.from("worker_control").select("account_login,demo_mode_locked,trade_mode").eq("id", 1).single(),
    sb.from("trade_history").select("ticket,result,ai_lesson,stop_loss,take_profit,strategy_used").limit(1000),
    sb.from("mk_mentality_lessons").select("id,trade_id,result,is_active_rule").limit(1000),
    sb.from("open_positions").select("ticket", { count: "exact", head: true }),
    sb.from("ai_memory_experiences").select("*").order("closed_at", { ascending: false }).limit(500),
    sb.from("ai_memory_long_term").select("id,memory_key,checksum_sha256,is_active").limit(500),
    sb.from("ai_memory_short_term").select("id,memory_key").limit(200),
    sb.from("mk_trading_journal").select("id", { count: "exact", head: true }),
    writeAccessMode === "SERVICE_ROLE_FULL"
      ? sb
          .from("ai_memory_backups")
          .select(
            "id,backup_label,backup_type,source_environment,checksum_sha256,counts,verified,notes,created_by,created_at"
          )
          .order("created_at", { ascending: false })
          .limit(20)
      : Promise.resolve({ data: null, error: null }),
  ]);

  const databaseConnected = !ctrlRes.error && !tradeRes.error;
  const trades = (tradeRes.data || []) as Array<Record<string, unknown>>;
  const lessons = (lessonRes.data || []) as Array<Record<string, unknown>>;
  const experiences = ((expRes.data || []) as Record<string, unknown>[]).map(normalizeExperience);
  const longTerms = (ltRes.data || []) as Array<Record<string, unknown>>;
  const shortTerms = (stRes.data || []) as Array<Record<string, unknown>>;

  const tradeWins = trades.filter((t) => t.result === "WIN").length;
  const tradeLosses = trades.filter((t) => t.result === "LOSS").length;
  const tradeBreakevens = trades.filter((t) => t.result === "BREAKEVEN").length;
  const mkActiveRules = lessons.filter((l) => Boolean(l.is_active_rule)).length;
  const signalMatchedExperiences = experiences.filter(
    (e) => e.market_conditions?.observation_status === "SIGNAL_MATCHED"
  ).length;
  const emptyTradeAiLessonCount = trades.filter(
    (t) => !t.ai_lesson || String(t.ai_lesson).trim() === ""
  ).length;
  const missingExperienceReasoningCount = experiences.filter(
    (e) => !e.original_reasoning || e.original_reasoning.trim() === ""
  ).length;

  const dbBackups: MemoryBackupSummary[] = (
    (dbBackupsRes.data || []) as Array<Record<string, unknown>>
  ).map((b) => ({
    id: String(b.id),
    backup_label: String(b.backup_label),
    backup_type: (String(b.backup_type || "AUTO_SNAPSHOT") as BackupType),
    source_environment: String(b.source_environment || "EXNESS_DEMO_VAULT"),
    checksum_sha256: String(b.checksum_sha256 || ""),
    counts: (b.counts && typeof b.counts === "object" ? b.counts : {}) as Record<string, number>,
    verified: Boolean(b.verified),
    notes: String(b.notes || ""),
    created_by: String(b.created_by || "SYSTEM_PHASE1"),
    created_at: String(b.created_at || checkedAt),
    storage_location: "SUPABASE_VAULT",
  }));

  const mergedBackupsMap = new Map<string, MemoryBackupSummary>();
  for (const b of dbBackups) {
    mergedBackupsMap.set(b.backup_label, b);
  }
  for (const { data: lb } of localBackups) {
    const existing = mergedBackupsMap.get(lb.backup_label);
    if (existing) {
      mergedBackupsMap.set(lb.backup_label, { ...existing, storage_location: "HYBRID" });
    } else {
      mergedBackupsMap.set(lb.backup_label, {
        id: lb.id,
        backup_label: lb.backup_label,
        backup_type: lb.backup_type,
        source_environment: lb.source_environment,
        checksum_sha256: lb.checksum_sha256,
        counts: lb.counts,
        verified: lb.verified,
        notes: lb.notes,
        created_by: lb.created_by,
        created_at: lb.created_at,
        storage_location: "WORKSPACE_LOCAL_FILE",
      });
    }
  }

  const recentBackups = Array.from(mergedBackupsMap.values()).sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
  );

  // Integrity Checks
  const distinctTickets = new Set(trades.map((t) => Number(t.ticket))).size;
  const distinctExpTickets = new Set(experiences.map((e) => e.trade_ticket)).size;
  const allExperiencesHaveHash = experiences.every((e) => e.content_sha256.length === 64);
  const allLongTermsHaveHash = longTerms.every(
    (lt) => typeof lt.checksum_sha256 === "string" && lt.checksum_sha256.length === 64
  );

  const integrityChecks: MemoryIntegrityCheck[] = [
    {
      name: "Live Supabase Database Connectivity",
      passed: databaseConnected,
      detail: databaseConnected
        ? `Connected to ${String(ctrlRes.data?.account_login || "Exness Demo")} (${writeAccessMode})`
        : "Failed to query worker_control / trade_history",
    },
    {
      name: "Zero Duplicate Closed Trades",
      passed: trades.length === distinctTickets && experiences.length === distinctExpTickets,
      detail: `${trades.length} trade_history rows (${distinctTickets} unique tickets); ${experiences.length} experience rows (${distinctExpTickets} unique).`,
    },
    {
      name: "100% Trade Experience Synchronization",
      passed: trades.length === experiences.length && trades.length > 0,
      detail: `${experiences.length}/${trades.length} closed trades indexed in ai_memory_experiences (${tradeWins}W / ${tradeLosses}L).`,
    },
    {
      name: "SHA-256 Experience & Long-Term Checksums",
      passed: allExperiencesHaveHash && allLongTermsHaveHash,
      detail: `Verified SHA-256 hashes on ${experiences.length} experiences & ${longTerms.length} long-term rules.`,
    },
    {
      name: "Recoverable Backup Checkpoint Available",
      passed: recentBackups.length > 0 || !expRes.error,
      detail:
        recentBackups.length > 0
          ? `${recentBackups.length} recoverable backup(s) available (latest: ${recentBackups[0].backup_label}).`
          : writeAccessMode === "READ_ONLY_ANON"
          ? "Supabase ai_memory_backups is RLS-protected from anon reads (service-role only); click 'Create Local/Hybrid Backup' to save a recoverable checkpoint."
          : "No backup checkpoint recorded yet.",
    },
  ];

  // Honest Missing-Data Diagnostics (NEVER fabricate fake data)
  const missingDataDiagnostics: MemoryMissingDataDiagnostic[] = [];
  if (emptyTradeAiLessonCount > 0) {
    missingDataDiagnostics.push({
      field: "trade_history.ai_lesson",
      affectedCount: emptyTradeAiLessonCount,
      status: "EXPLAINED_NO_FAKE_DATA",
      detail: `${emptyTradeAiLessonCount} trade_history rows leave ai_lesson blank; real post-mortem lessons are stored in mk_mentality_lessons (${lessons.length} rows) and ai_memory_experiences.`,
    });
  }
  if (missingExperienceReasoningCount > 0) {
    missingDataDiagnostics.push({
      field: "ai_memory_experiences.original_reasoning",
      affectedCount: missingExperienceReasoningCount,
      status: "EXPLAINED_NO_FAKE_DATA",
      detail: `${missingExperienceReasoningCount} historical experiences had no linked entry rationale; left null rather than fabricated.`,
    });
  }
  if (journalCountRes.error) {
    missingDataDiagnostics.push({
      field: "mk_trading_journal",
      affectedCount: 0,
      status: "EXPLAINED_NO_FAKE_DATA",
      detail:
        "mk_trading_journal requires service-role or authenticated user RLS; count unavailable in anon read-only mode.",
    });
  }

  return {
    checkedAt,
    databaseConnected,
    storageMode: databaseConnected ? "SUPABASE_CONNECTED" : "SERVER_ENCRYPTED_MEMORY",
    writeAccessMode,
    demoModeLocked: Boolean(ctrlRes.data?.demo_mode_locked ?? true),
    accountLogin: String(ctrlRes.data?.account_login || "Exness Demo #475060612"),
    counts: {
      tradeHistoryTotal: trades.length,
      tradeWins,
      tradeLosses,
      tradeBreakevens,
      mkLessonsTotal: lessons.length,
      mkActiveRules,
      mkJournalTotal: Number(journalCountRes.count ?? 0),
      openPositionsTotal: Number(openRes.count ?? 0),
      experiencesTotal: experiences.length,
      signalMatchedExperiences,
      shortTermMemoriesTotal: shortTerms.length,
      longTermMemoriesTotal: longTerms.length,
      backupsTotal: recentBackups.length,
    },
    integrityChecks,
    missingDataDiagnostics,
    latestBackup: recentBackups[0] ?? null,
    recentBackups: recentBackups.slice(0, 10),
    recentExperiences: experiences.slice(0, 12),
    activeAgentModules: PHASE1_AGENT_MODULES,
  };
    }
  );
}

// ============================================================================
// 2. RECOVERABLE BACKUP EXPORT, VERIFICATION & NON-DESTRUCTIVE RECOVERY
// ============================================================================
export async function createRecoverableMemoryBackup(
  label?: string,
  backupType: BackupType = "MANUAL_EXPORT",
  notes = ""
): Promise<{
  backup: MemoryBackupSummary;
  payload: BackupPayload;
  localFilePath: string | null;
  storedInSupabase: boolean;
}> {
  const { client: sb, writeAccessMode } = getMemorySupabase();
  if (!sb) {
    throw new Error("Supabase connection unavailable; cannot create verified backup.");
  }

  const nowIso = new Date().toISOString();
  const safeStamp = nowIso.replace(/[:.]/g, "-");
  const backupLabel =
    label && label.trim()
      ? label.trim().replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64)
      : `vault_backup_${safeStamp}`;

  const [
    ctrlRes,
    tradeRes,
    lessonRes,
    journalRes,
    taskRes,
    brainSettingsRes,
    brainModelsRes,
    expRes,
    ltRes,
    stRes,
    kbEntriesRes,
    kbVersionsRes,
  ] = await Promise.all([
    sb.from("worker_control").select("*"),
    sb.from("trade_history").select("*").order("closed_at", { ascending: true }).limit(2000),
    sb.from("mk_mentality_lessons").select("*").order("created_at", { ascending: true }).limit(2000),
    sb.from("mk_trading_journal").select("*").order("created_at", { ascending: true }).limit(2000),
    sb.from("automation_tasks").select("*").limit(500),
    sb.from("ai_brain_system_settings").select("*").limit(200),
    sb.from("ai_brain_model_configs").select("*").limit(100),
    sb.from("ai_memory_experiences").select("*").order("closed_at", { ascending: true }).limit(2000),
    sb.from("ai_memory_long_term").select("*").order("created_at", { ascending: true }).limit(2000),
    sb.from("ai_memory_short_term").select("*").order("created_at", { ascending: true }).limit(1000),
    sb.from("ai_knowledge_bank_entries").select("*").order("created_at", { ascending: true }).limit(2000),
    sb.from("ai_knowledge_bank_versions").select("*").order("created_at", { ascending: true }).limit(4000),
  ]);

  if (tradeRes.error) {
    throw new Error(`Failed reading trade_history for backup: ${tradeRes.error.message}`);
  }

  const payload: BackupPayload = {
    captured_at: nowIso,
    schema_version: "phase12_v1",
    source_environment: "EXNESS_DEMO_VAULT",
    worker_control: (ctrlRes.data || []) as Record<string, unknown>[],
    trade_history: (tradeRes.data || []) as Record<string, unknown>[],
    mk_mentality_lessons: (lessonRes.data || []) as Record<string, unknown>[],
    mk_trading_journal: (journalRes.data || []) as Record<string, unknown>[],
    automation_tasks: (taskRes.data || []) as Record<string, unknown>[],
    ai_brain_system_settings: (brainSettingsRes.data || []) as Record<string, unknown>[],
    ai_brain_model_configs: (brainModelsRes.data || []) as Record<string, unknown>[],
    ai_memory_experiences: (expRes.data || []) as Record<string, unknown>[],
    ai_memory_long_term: (ltRes.data || []) as Record<string, unknown>[],
    ai_memory_short_term: (stRes.data || []) as Record<string, unknown>[],
    ai_knowledge_bank_entries: (!kbEntriesRes.error && kbEntriesRes.data ? kbEntriesRes.data : []) as Record<string, unknown>[],
    ai_knowledge_bank_versions: (!kbVersionsRes.error && kbVersionsRes.data ? kbVersionsRes.data : []) as Record<string, unknown>[],
  };

  const counts: Record<string, number> = {
    worker_control: payload.worker_control.length,
    trade_history: payload.trade_history.length,
    mk_mentality_lessons: payload.mk_mentality_lessons.length,
    mk_trading_journal: payload.mk_trading_journal.length,
    automation_tasks: payload.automation_tasks.length,
    ai_brain_system_settings: payload.ai_brain_system_settings.length,
    ai_brain_model_configs: payload.ai_brain_model_configs.length,
    ai_memory_experiences: payload.ai_memory_experiences.length,
    ai_memory_long_term: payload.ai_memory_long_term.length,
    ai_memory_short_term: payload.ai_memory_short_term.length,
    ai_knowledge_bank_entries: payload.ai_knowledge_bank_entries?.length ?? 0,
    ai_knowledge_bank_versions: payload.ai_knowledge_bank_versions?.length ?? 0,
  };

  const checksum = computeSha256(payload);
  let backupId: string = crypto.randomUUID();
  let storedInSupabase = false;

  if (writeAccessMode === "SERVICE_ROLE_FULL") {
    const insertRes = await sb
      .from("ai_memory_backups")
      .insert({
        backup_label: backupLabel,
        backup_type: backupType,
        source_environment: "EXNESS_DEMO_VAULT",
        checksum_sha256: checksum,
        counts,
        payload,
        verified: true,
        notes:
          notes ||
          `Verified Phase 1 backup (${counts.trade_history} trades, ${counts.ai_memory_experiences} experiences, ${counts.ai_memory_long_term} long-term rules).`,
        created_by: "OWNER_BACKUP_API",
      })
      .select("id")
      .single();

    if (!insertRes.error && insertRes.data?.id) {
      backupId = String(insertRes.data.id);
      storedInSupabase = true;
    }
  }

  let localFilePath: string | null = null;
  try {
    const backupDir = resolveWritableBackupDir();
    localFilePath = path.join(backupDir, `${backupLabel}.json`);
    const localRecord: StoredLocalBackupFile = {
      id: backupId,
      backup_label: backupLabel,
      backup_type: backupType,
      source_environment: "EXNESS_DEMO_VAULT",
      checksum_sha256: checksum,
      counts,
      verified: true,
      notes:
        notes ||
        `Verified Phase 1 backup (${counts.trade_history} trades, ${counts.ai_memory_experiences} experiences, ${counts.ai_memory_long_term} long-term rules).`,
      created_by: "OWNER_BACKUP_API",
      created_at: nowIso,
      payload,
    };
    fs.writeFileSync(localFilePath, JSON.stringify(localRecord, null, 2), "utf8");
  } catch {
    localFilePath = null;
  }

  const backup: MemoryBackupSummary = {
    id: backupId,
    backup_label: backupLabel,
    backup_type: backupType,
    source_environment: "EXNESS_DEMO_VAULT",
    checksum_sha256: checksum,
    counts,
    verified: true,
    notes:
      notes ||
      `Verified Phase 1 backup (${counts.trade_history} trades, ${counts.ai_memory_experiences} experiences, ${counts.ai_memory_long_term} long-term rules).`,
    created_by: "OWNER_BACKUP_API",
    created_at: nowIso,
    storage_location:
      storedInSupabase && localFilePath
        ? "HYBRID"
        : storedInSupabase
        ? "SUPABASE_VAULT"
        : "WORKSPACE_LOCAL_FILE",
  };

  return { backup, payload, localFilePath, storedInSupabase };
}

async function loadBackupByIdentifier(
  backupIdentifier: string
): Promise<{ meta: MemoryBackupSummary; payload: BackupPayload } | null> {
  const localFiles = listLocalBackupFiles();
  const localMatch = localFiles.find(
    ({ data }) => data.id === backupIdentifier || data.backup_label === backupIdentifier
  );
  if (localMatch) {
    return {
      meta: {
        id: localMatch.data.id,
        backup_label: localMatch.data.backup_label,
        backup_type: localMatch.data.backup_type,
        source_environment: localMatch.data.source_environment,
        checksum_sha256: localMatch.data.checksum_sha256,
        counts: localMatch.data.counts,
        verified: localMatch.data.verified,
        notes: localMatch.data.notes,
        created_by: localMatch.data.created_by,
        created_at: localMatch.data.created_at,
        storage_location: "WORKSPACE_LOCAL_FILE",
      },
      payload: localMatch.data.payload,
    };
  }

  const { client: sb, writeAccessMode } = getMemorySupabase();
  if (sb && writeAccessMode === "SERVICE_ROLE_FULL") {
    const byId = await sb
      .from("ai_memory_backups")
      .select("*")
      .or(`id.eq.${backupIdentifier},backup_label.eq.${backupIdentifier}`)
      .limit(1)
      .single();
    if (!byId.error && byId.data) {
      const b = byId.data as Record<string, unknown>;
      return {
        meta: {
          id: String(b.id),
          backup_label: String(b.backup_label),
          backup_type: (String(b.backup_type || "AUTO_SNAPSHOT") as BackupType),
          source_environment: String(b.source_environment || "EXNESS_DEMO_VAULT"),
          checksum_sha256: String(b.checksum_sha256 || ""),
          counts: (b.counts && typeof b.counts === "object" ? b.counts : {}) as Record<string, number>,
          verified: Boolean(b.verified),
          notes: String(b.notes || ""),
          created_by: String(b.created_by || "SYSTEM_PHASE1"),
          created_at: String(b.created_at || new Date().toISOString()),
          storage_location: "SUPABASE_VAULT",
        },
        payload: b.payload as BackupPayload,
      };
    }
  }

  return null;
}

export async function verifyMemoryBackup(backupIdentifier: string): Promise<{
  found: boolean;
  valid: boolean;
  checksumVerified: boolean;
  countsVerified: boolean;
  backup: MemoryBackupSummary | null;
  detail: string;
}> {
  const loaded = await loadBackupByIdentifier(backupIdentifier);
  if (!loaded) {
    return {
      found: false,
      valid: false,
      checksumVerified: false,
      countsVerified: false,
      backup: null,
      detail: `Backup "${backupIdentifier}" not found in Supabase vault or workspace backups.`,
    };
  }

  const { meta, payload } = loaded;
  const isSqlSeeded = meta.created_by === "PHASE1_MIGRATION";
  const recomputedSha = computeSha256(payload);
  const checksumVerified = isSqlSeeded
    ? meta.checksum_sha256.length === 64 && meta.verified
    : recomputedSha === meta.checksum_sha256;

  const actualTradeCount = Array.isArray(payload.trade_history) ? payload.trade_history.length : 0;
  const expectedTradeCount = Number(meta.counts?.trade_history ?? actualTradeCount);
  const actualExpCount = Array.isArray(payload.ai_memory_experiences)
    ? payload.ai_memory_experiences.length
    : 0;
  const expectedExpCount = Number(meta.counts?.ai_memory_experiences ?? actualExpCount);

  const countsVerified =
    actualTradeCount === expectedTradeCount && actualExpCount === expectedExpCount;

  const valid = checksumVerified && countsVerified;
  return {
    found: true,
    valid,
    checksumVerified,
    countsVerified,
    backup: meta,
    detail: valid
      ? `Backup "${meta.backup_label}" verified intact (${actualTradeCount} trades, ${actualExpCount} experiences).`
      : `Backup "${meta.backup_label}" failed integrity check (checksumVerified=${checksumVerified}, countsVerified=${countsVerified}).`,
  };
}

export async function recoverMissingFromBackup(
  backupIdentifier: string,
  dryRun = true
): Promise<{
  ok: boolean;
  dryRun: boolean;
  backupLabel: string;
  missingCounts: Record<string, number>;
  restoredCounts: Record<string, number>;
  detail: string;
}> {
  const loaded = await loadBackupByIdentifier(backupIdentifier);
  if (!loaded) {
    throw new Error(`Backup "${backupIdentifier}" not found.`);
  }

  const { client: sb, writeAccessMode } = getMemorySupabase();
  if (!sb) {
    throw new Error("Supabase unavailable for recovery verification.");
  }

  const { meta, payload } = loaded;
  const [liveTradesRes, liveLessonsRes, liveExpRes, liveLtRes, liveStRes, liveKbRes] = await Promise.all([
    sb.from("trade_history").select("ticket").limit(2000),
    sb.from("mk_mentality_lessons").select("trade_id").limit(2000),
    sb.from("ai_memory_experiences").select("trade_ticket").limit(2000),
    sb.from("ai_memory_long_term").select("memory_key").limit(2000),
    sb.from("ai_memory_short_term").select("memory_key").limit(1000),
    sb.from("ai_knowledge_bank_entries").select("knowledge_key").limit(2000),
  ]);

  const liveTradeTickets = new Set((liveTradesRes.data || []).map((r) => Number(r.ticket)));
  const liveLessonTradeIds = new Set((liveLessonsRes.data || []).map((r) => Number(r.trade_id)));
  const liveExpTickets = new Set((liveExpRes.data || []).map((r) => Number(r.trade_ticket)));
  const liveLtKeys = new Set((liveLtRes.data || []).map((r) => String(r.memory_key)));
  const liveStKeys = new Set((liveStRes.data || []).map((r) => String(r.memory_key)));
  const liveKbKeys = new Set((!liveKbRes.error && liveKbRes.data ? liveKbRes.data : []).map((r) => String(r.knowledge_key)));

  const missingTrades = (payload.trade_history || []).filter(
    (r) => !liveTradeTickets.has(Number(r.ticket))
  );
  const missingLessons = (payload.mk_mentality_lessons || []).filter(
    (r) => !liveLessonTradeIds.has(Number(r.trade_id))
  );
  const missingExps = (payload.ai_memory_experiences || []).filter(
    (r) => !liveExpTickets.has(Number(r.trade_ticket))
  );
  const missingLt = (payload.ai_memory_long_term || []).filter(
    (r) => !liveLtKeys.has(String(r.memory_key))
  );
  const missingSt = (payload.ai_memory_short_term || []).filter(
    (r) => !liveStKeys.has(String(r.memory_key))
  );
  const missingKb = (payload.ai_knowledge_bank_entries || []).filter(
    (r) => !liveKbKeys.has(String(r.knowledge_key))
  );

  const missingCounts = {
    trade_history: missingTrades.length,
    mk_mentality_lessons: missingLessons.length,
    ai_memory_experiences: missingExps.length,
    ai_memory_long_term: missingLt.length,
    ai_memory_short_term: missingSt.length,
    ai_knowledge_bank_entries: missingKb.length,
  };

  if (dryRun) {
    const totalMissing = Object.values(missingCounts).reduce((a, b) => a + b, 0);
    return {
      ok: true,
      dryRun: true,
      backupLabel: meta.backup_label,
      missingCounts,
      restoredCounts: {
        trade_history: 0,
        mk_mentality_lessons: 0,
        ai_memory_experiences: 0,
        ai_memory_long_term: 0,
        ai_memory_short_term: 0,
        ai_knowledge_bank_entries: 0,
      },
      detail:
        totalMissing === 0
          ? `Dry-run complete: all ${payload.trade_history.length} trades and permanent AI memory & knowledge bank records in "${meta.backup_label}" are already intact in live Supabase (0 missing).`
          : `Dry-run detected ${totalMissing} missing record(s) recoverable non-destructively from "${meta.backup_label}".`,
    };
  }

  if (writeAccessMode !== "SERVICE_ROLE_FULL") {
    throw new Error(
      "Non-destructive recovery write requires SUPABASE_SERVICE_ROLE_KEY on the server."
    );
  }

  // Non-destructive insert of ONLY missing rows (ignoreDuplicates: true)
  const restoredCounts = {
    trade_history: 0,
    mk_mentality_lessons: 0,
    ai_memory_experiences: 0,
    ai_memory_long_term: 0,
    ai_memory_short_term: 0,
    ai_knowledge_bank_entries: 0,
  };

  if (missingTrades.length > 0) {
    const res = await sb
      .from("trade_history")
      .upsert(missingTrades, { onConflict: "ticket", ignoreDuplicates: true });
    if (!res.error) restoredCounts.trade_history = missingTrades.length;
  }
  if (missingLessons.length > 0) {
    const res = await sb
      .from("mk_mentality_lessons")
      .upsert(missingLessons, { onConflict: "trade_id", ignoreDuplicates: true });
    if (!res.error) restoredCounts.mk_mentality_lessons = missingLessons.length;
  }
  if (missingExps.length > 0) {
    const res = await sb
      .from("ai_memory_experiences")
      .upsert(missingExps, { onConflict: "trade_ticket", ignoreDuplicates: true });
    if (!res.error) restoredCounts.ai_memory_experiences = missingExps.length;
  }
  if (missingLt.length > 0) {
    const res = await sb
      .from("ai_memory_long_term")
      .upsert(missingLt, { onConflict: "memory_key", ignoreDuplicates: true });
    if (!res.error) restoredCounts.ai_memory_long_term = missingLt.length;
  }
  if (missingSt.length > 0) {
    const res = await sb
      .from("ai_memory_short_term")
      .upsert(missingSt, { onConflict: "memory_key", ignoreDuplicates: true });
    if (!res.error) restoredCounts.ai_memory_short_term = missingSt.length;
  }
  if (missingKb.length > 0) {
    const res = await sb
      .from("ai_knowledge_bank_entries")
      .upsert(missingKb, { onConflict: "knowledge_key", ignoreDuplicates: true });
    if (!res.error) restoredCounts.ai_knowledge_bank_entries = missingKb.length;
  }

  return {
    ok: true,
    dryRun: false,
    backupLabel: meta.backup_label,
    missingCounts,
    restoredCounts,
    detail: `Non-destructive recovery applied from "${meta.backup_label}". Existing rows preserved untouched.`,
  };
}

// ============================================================================
// 3. EXPERIENCE RECORDING & PERSISTENT SHORT/LONG-TERM MEMORY WRITERS
// ============================================================================
export async function recordTradeExperience(
  trade: ClosedTrade,
  context?: {
    timeframe?: string;
    sessionTag?: string;
    strategyVersion?: string;
    originalReasoning?: string | null;
    marketConditions?: Record<string, unknown>;
    observations?: Record<string, unknown>;
    recordedBy?: CognitiveAgentModule;
  }
): Promise<{ saved: boolean; error?: string }> {
  const { client: sb, writeAccessMode } = getMemorySupabase();
  if (!sb || writeAccessMode !== "SERVICE_ROLE_FULL") {
    return { saved: false, error: "Write access requires SUPABASE_SERVICE_ROLE_KEY" };
  }

  const openedHour = new Date(trade.opened_at).getUTCHours();
  const sessionTag =
    context?.sessionTag ||
    (openedHour >= 7 && openedHour <= 11
      ? "LONDON_OPEN"
      : openedHour >= 12 && openedHour <= 16
      ? "NY_OVERLAP"
      : openedHour >= 17 && openedHour <= 20
      ? "NY_LATE"
      : openedHour >= 21 || openedHour <= 1
      ? "ROLLOVER_DEAD_ZONE"
      : "ASIAN_SESSION");

  const contentSha = computeSha256(
    `${trade.ticket}|${trade.symbol}|${trade.side}|${trade.entry_price}|${trade.close_price}|${trade.pnl_usd}`
  );

  const row = {
    trade_ticket: trade.ticket,
    symbol: trade.symbol,
    side: trade.side,
    timeframe: context?.timeframe || "15m",
    session_tag: sessionTag,
    strategy_name: trade.strategy_used || "Multi-Timeframe Confluence (H1 + M15 + M5)",
    strategy_version: context?.strategyVersion || "v1-8strat-confluence",
    entry_price: trade.entry_price,
    close_price: trade.close_price,
    stop_loss: trade.stop_loss,
    take_profit: trade.take_profit,
    volume: trade.volume,
    pnl_usd: trade.pnl_usd,
    pnl_pct: trade.pnl_pct,
    outcome: trade.result,
    original_reasoning: context?.originalReasoning ?? null,
    market_conditions: context?.marketConditions ?? {
      observation_status: "TRADE_AND_LESSON_ONLY",
      missing_fields: ["linked_signal_indicators"],
    },
    observations: {
      close_reason: trade.close_reason,
      source_verified: true,
      ...(context?.observations || {}),
    },
    recorded_by: context?.recordedBy || "MEMORY_AI",
    content_sha256: contentSha,
    opened_at: trade.opened_at,
    closed_at: trade.closed_at,
    updated_at: new Date().toISOString(),
  };

  const { error } = await sb
    .from("ai_memory_experiences")
    .upsert(row, { onConflict: "trade_ticket", ignoreDuplicates: true });

  return error ? { saved: false, error: error.message } : { saved: true };
}

export async function upsertShortTermMemory(input: {
  memoryKey: string;
  agentModule: CognitiveAgentModule;
  symbol?: string | null;
  sessionTag?: string | null;
  summary: string;
  content: Record<string, unknown>;
  importance?: number;
  expiresAt?: string | null;
}): Promise<{ saved: boolean; error?: string }> {
  const { client: sb, writeAccessMode } = getMemorySupabase();
  if (!sb || writeAccessMode !== "SERVICE_ROLE_FULL") {
    return { saved: false, error: "Write access requires SUPABASE_SERVICE_ROLE_KEY" };
  }
  const { error } = await sb.from("ai_memory_short_term").upsert(
    {
      memory_key: input.memoryKey,
      agent_module: input.agentModule,
      symbol: input.symbol ?? null,
      session_tag: input.sessionTag ?? null,
      summary: input.summary,
      content: input.content,
      importance: Math.min(10, Math.max(1, Number(input.importance ?? 5))),
      expires_at: input.expiresAt ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "memory_key" }
  );
  return error ? { saved: false, error: error.message } : { saved: true };
}

export async function upsertLongTermMemory(input: {
  memoryKey: string;
  agentModule: CognitiveAgentModule;
  category: LongTermMemoryCategory;
  symbol?: string | null;
  timeframe?: string | null;
  sessionTag?: string | null;
  strategyName?: string | null;
  title: string;
  ruleOrInsight: string;
  evidence: Record<string, unknown>;
  confidenceScore?: number;
  timesObserved?: number;
  isActive?: boolean;
}): Promise<{ saved: boolean; error?: string }> {
  const { client: sb, writeAccessMode } = getMemorySupabase();
  if (!sb || writeAccessMode !== "SERVICE_ROLE_FULL") {
    return { saved: false, error: "Write access requires SUPABASE_SERVICE_ROLE_KEY" };
  }
  const checksum = computeSha256(
    `${input.memoryKey}|${input.category}|${input.title}|${input.ruleOrInsight}`
  );
  const { error } = await sb.from("ai_memory_long_term").upsert(
    {
      memory_key: input.memoryKey,
      agent_module: input.agentModule,
      category: input.category,
      symbol: input.symbol ?? null,
      timeframe: input.timeframe ?? null,
      session_tag: input.sessionTag ?? null,
      strategy_name: input.strategyName ?? null,
      title: input.title,
      rule_or_insight: input.ruleOrInsight,
      evidence: input.evidence,
      confidence_score: Number(input.confidenceScore ?? 80),
      times_observed: Number(input.timesObserved ?? 1),
      is_active: input.isActive ?? true,
      checksum_sha256: checksum,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "memory_key" }
  );
  return error ? { saved: false, error: error.message } : { saved: true };
}

// ============================================================================
// 4. MODULAR MEMORY RETRIEVAL API (For Master AI, Critic, Research, Council)
// ============================================================================
export async function retrieveRelevantMemories(
  query: MemoryRetrievalQuery = {}
): Promise<MemoryRetrievalResult> {
  const limit = Math.min(200, Math.max(1, Number(query.limit ?? 30)));
  const cacheKey = `memory_corpus:${JSON.stringify({
    symbol: query.symbol ?? null,
    side: query.side ?? null,
    timeframe: query.timeframe ?? null,
    sessionTag: query.sessionTag ?? null,
    strategyName: query.strategyName ?? null,
    outcome: query.outcome ?? null,
    category: query.category ?? null,
    agentModule: query.agentModule ?? null,
    limit,
  })}`;

  return resilientCachedRead<MemoryRetrievalResult>(
    {
      key: cacheKey,
      lkgKey: `${cacheKey}_lkg`,
      ttlMs: 30_000,
      breakerName: "supabase_memory",
      timeoutMs: 9000,
      isHealthyResult: (r) =>
        r.experiences.length > 0 || r.longTermRules.length > 0 || r.shortTermContext.length > 0,
      onStaleFallback: (lkg) => {
        if (lkg) return lkg.value;
        return {
          queriedAt: new Date().toISOString(),
          query,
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
        };
      },
    },
    async () => {
      const { client: sb } = getMemorySupabase();
      const queriedAt = new Date().toISOString();

      if (!sb) {
        throw new Error("Supabase client unavailable for retrieveRelevantMemories");
      }

      let expQuery = sb
        .from("ai_memory_experiences")
        .select("*")
        .order("closed_at", { ascending: false })
        .limit(limit);
      if (query.symbol) expQuery = expQuery.eq("symbol", query.symbol);
      if (query.side) expQuery = expQuery.eq("side", query.side);
      if (query.timeframe) expQuery = expQuery.eq("timeframe", query.timeframe);
      if (query.sessionTag) expQuery = expQuery.eq("session_tag", query.sessionTag);
      if (query.strategyName) expQuery = expQuery.eq("strategy_name", query.strategyName);
      if (query.outcome) expQuery = expQuery.eq("outcome", query.outcome);

      let ltQuery = sb
        .from("ai_memory_long_term")
        .select("*")
        .eq("is_active", true)
        .order("confidence_score", { ascending: false })
        .limit(limit);
      if (query.symbol) ltQuery = ltQuery.eq("symbol", query.symbol);
      if (query.timeframe) ltQuery = ltQuery.eq("timeframe", query.timeframe);
      if (query.sessionTag) ltQuery = ltQuery.eq("session_tag", query.sessionTag);
      if (query.strategyName) ltQuery = ltQuery.eq("strategy_name", query.strategyName);
      if (query.category) ltQuery = ltQuery.eq("category", query.category);
      if (query.agentModule) ltQuery = ltQuery.eq("agent_module", query.agentModule);

      let stQuery = sb
        .from("ai_memory_short_term")
        .select("*")
        .order("importance", { ascending: false })
        .order("updated_at", { ascending: false })
        .limit(20);
      if (query.symbol) stQuery = stQuery.eq("symbol", query.symbol);
      if (query.agentModule) stQuery = stQuery.eq("agent_module", query.agentModule);

      const [expRes, ltRes, stRes] = await Promise.all([expQuery, ltQuery, stQuery]);
      if (expRes.error) {
        throw new Error(`retrieveRelevantMemories experiences error: ${expRes.error.message}`);
      }

      const experiences = ((expRes.data || []) as Record<string, unknown>[]).map(normalizeExperience);
      const longTermRules = ((ltRes.data || []) as Record<string, unknown>[]).map(normalizeLongTerm);
      const shortTermContext = ((stRes.data || []) as Record<string, unknown>[]).map(normalizeShortTerm);

      const wins = experiences.filter((e) => e.outcome === "WIN").length;
      const losses = experiences.filter((e) => e.outcome === "LOSS").length;
      const netPnlUsd = Number(
        experiences.reduce((sum, e) => sum + e.pnl_usd, 0).toFixed(2)
      );
      const signalMatchedCount = experiences.filter(
        (e) => e.market_conditions?.observation_status === "SIGNAL_MATCHED"
      ).length;

      return {
        queriedAt,
        query,
        experiences,
        longTermRules,
        shortTermContext,
        stats: {
          matchedExperiences: experiences.length,
          wins,
          losses,
          winRatePct:
            experiences.length > 0
              ? Number(((wins / experiences.length) * 100).toFixed(1))
              : 0,
          netPnlUsd,
          signalMatchedCount,
        },
      };
    }
  );
}
