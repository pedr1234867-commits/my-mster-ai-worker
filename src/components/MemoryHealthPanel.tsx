"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Cpu,
  Database,
  Download,
  HardDrive,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  MemoryHealthReport,
  MemoryRetrievalResult,
} from "@/types/system";
import PermanentKnowledgeBankPanel from "@/components/PermanentKnowledgeBankPanel";

interface MemoryHealthPanelProps {
  onStatusMessage?: (msg: string) => void;
}

export default function MemoryHealthPanel({ onStatusMessage }: MemoryHealthPanelProps) {
  const [health, setHealth] = useState<MemoryHealthReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [workingAction, setWorkingAction] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  // Modular Memory Retrieval Inspector state
  const [filterSymbol, setFilterSymbol] = useState<string>("ALL");
  const [filterOutcome, setFilterOutcome] = useState<string>("ALL");
  const [retrieval, setRetrieval] = useState<MemoryRetrievalResult | null>(null);
  const [retrieving, setRetrieving] = useState(false);
  const [staleWarning, setStaleWarning] = useState<string | null>(null);
  const healthInFlightRef = useRef<boolean>(false);
  const retrieveInFlightRef = useRef<boolean>(false);

  const loadHealth = useCallback(async () => {
    if (healthInFlightRef.current) return;
    healthInFlightRef.current = true;
    setLoading(true);
    try {
      const res = await fetch("/api/memory/health", {
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) {
        const data = (await res.json()) as MemoryHealthReport;
        setHealth(data);
        if (data.databaseConnected) {
          setStaleWarning(null);
          if (typeof window !== "undefined") {
            try {
              window.localStorage.setItem("exness_lkg_memory_health_v1", JSON.stringify(data));
            } catch {
              // Ignore quota errors
            }
          }
        } else {
          setStaleWarning("Database disconnected — showing last preserved memory health snapshot.");
        }
      } else {
        setStaleWarning(`Memory Health refresh HTTP ${res.status} — showing last known good state.`);
      }
    } catch {
      setStaleWarning("Temporary connection outage — preserving last retrieved memory health state.");
    } finally {
      healthInFlightRef.current = false;
      setLoading(false);
    }
  }, []);

  const runRetrievalQuery = useCallback(
    async (sym = filterSymbol, out = filterOutcome) => {
      if (retrieveInFlightRef.current) return;
      retrieveInFlightRef.current = true;
      setRetrieving(true);
      try {
        const params = new URLSearchParams();
        if (sym !== "ALL") params.set("symbol", sym);
        if (out !== "ALL") params.set("outcome", out);
        params.set("limit", "15");
        const res = await fetch(`/api/memory/retrieve?${params.toString()}`, {
          cache: "no-store",
          signal: AbortSignal.timeout(10_000),
        });
        if (res.ok) {
          const data = (await res.json()) as MemoryRetrievalResult;
          setRetrieval(data);
        }
      } catch {
        // Preserve last retrieved corpus on transient failure
      } finally {
        retrieveInFlightRef.current = false;
        setRetrieving(false);
      }
    },
    [filterSymbol, filterOutcome]
  );

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const cached = window.localStorage.getItem("exness_lkg_memory_health_v1");
        if (cached) {
          setHealth(JSON.parse(cached) as MemoryHealthReport);
          setLoading(false);
        }
      } catch {
        // Ignore malformed local cache
      }
    }
    void loadHealth();
    void runRetrievalQuery("ALL", "ALL");
  }, [loadHealth, runRetrievalQuery]);

  async function handleBackupAction(
    action: "CREATE" | "VERIFY" | "RECOVER_DRY_RUN" | "RECOVER_MISSING",
    backupId?: string
  ) {
    setWorkingAction(action);
    setActionFeedback(null);
    try {
      const res = await fetch("/api/memory/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          backupId,
          backupType: action === "CREATE" ? "MANUAL_EXPORT" : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionFeedback({
          ok: false,
          text: data?.error || `Action ${action} failed.`,
        });
        return;
      }
      const msg =
        data.detail ||
        (action === "CREATE"
          ? `Backup "${data.backup?.backup_label}" created & SHA-256 verified (${data.backup?.storage_location}).`
          : `Action ${action} completed.`);
      setActionFeedback({ ok: Boolean(data.ok ?? true), text: msg });
      onStatusMessage?.(msg);
      await loadHealth();
    } catch (err) {
      setActionFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Network error",
      });
    } finally {
      setWorkingAction(null);
    }
  }

  const latestBackupId = health?.latestBackup?.backup_label || health?.latestBackup?.id;

  return (
    <div className="space-y-5">
      {staleWarning && (
        <div className="px-4 py-2.5 rounded-xl bg-amber-500/15 border border-amber-400/45 text-xs text-amber-100 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
          <span>{staleWarning}</span>
        </div>
      )}
      {/* Header Banner */}
      <div className="bg-[#0B0F17] border border-emerald-500/30 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <Database className="w-5 h-5 text-emerald-400" />
            <h2 className="text-base sm:text-lg font-extrabold text-white">
              Phase 1 · Permanent AI Memory &amp; Data Protection Vault
            </h2>
            <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
              DEMO ONLY · ZERO FAKE DATA
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1.5 leading-relaxed max-w-3xl">
            Preserves every historical Exness Demo trade, post-mortem lesson, short-term working checkpoint,
            and long-term market rule in Supabase with SHA-256 integrity checksums, database delete-protection triggers,
            recoverable snapshots, and modular retrieval APIs for Phase 2+ Cognitive Agents.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => void loadHealth()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-amber-300" : ""}`} />
            Refresh Health
          </button>
          <button
            onClick={() => void handleBackupAction("CREATE")}
            disabled={workingAction !== null}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition disabled:opacity-50"
          >
            <Archive className="w-3.5 h-3.5" />
            {workingAction === "CREATE" ? "Creating Backup..." : "Create Verified Backup"}
          </button>
          <a
            href="/api/memory/backup?export=1"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-400 hover:bg-amber-300 text-slate-950 transition"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON Backup
          </a>
        </div>
      </div>

      {actionFeedback && (
        <div
          className={`px-4 py-3 rounded-xl text-xs sm:text-sm border flex items-center gap-2 ${
            actionFeedback.ok
              ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-200"
              : "bg-rose-500/15 border-rose-500/40 text-rose-200"
          }`}
        >
          {actionFeedback.ok ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-300" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-300" />
          )}
          <span>{actionFeedback.text}</span>
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="terminal-card rounded-2xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">
            DB Connectivity
          </div>
          <div
            className={`mt-1.5 text-sm font-extrabold font-mono ${
              health?.databaseConnected ? "text-emerald-300" : "text-rose-300"
            }`}
          >
            {health?.databaseConnected ? "ONLINE · SUPABASE" : "OFFLINE"}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono">
            {health?.writeAccessMode || "CHECKING"}
          </div>
        </div>

        <div className="terminal-card rounded-2xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">
            Closed Trades
          </div>
          <div className="mt-1.5 text-xl font-extrabold font-mono text-white">
            {health?.counts.tradeHistoryTotal ?? "—"}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 font-mono">
            {health?.counts.tradeWins ?? 0}W / {health?.counts.tradeLosses ?? 0}L
          </div>
        </div>

        <div className="terminal-card rounded-2xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">
            Experience Ledger
          </div>
          <div className="mt-1.5 text-xl font-extrabold font-mono text-cyan-300">
            {health?.counts.experiencesTotal ?? "—"}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 font-mono">
            {health?.counts.signalMatchedExperiences ?? 0} signal-matched
          </div>
        </div>

        <div className="terminal-card rounded-2xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">
            Long-Term Memory
          </div>
          <div className="mt-1.5 text-xl font-extrabold font-mono text-amber-300">
            {health?.counts.longTermMemoriesTotal ?? "—"}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 font-mono">
            {health?.counts.mkActiveRules ?? 0} active rules
          </div>
        </div>

        <div className="terminal-card rounded-2xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">
            Short-Term Memory
          </div>
          <div className="mt-1.5 text-xl font-extrabold font-mono text-violet-300">
            {health?.counts.shortTermMemoriesTotal ?? "—"}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 font-mono">
            Persists across restarts
          </div>
        </div>

        <div className="terminal-card rounded-2xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">
            Verified Backups
          </div>
          <div className="mt-1.5 text-xl font-extrabold font-mono text-emerald-300">
            {health?.counts.backupsTotal ?? "—"}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 font-mono truncate">
            {health?.latestBackup ? health.latestBackup.backup_type : "None local"}
          </div>
        </div>
      </div>

      {/* Integrity Checks & Backup Verification */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-[#0B0F17] border border-slate-800/90 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              Database Integrity &amp; Protection Checks
            </h3>
            <span className="text-[11px] font-mono text-slate-400">
              PostgreSQL Anti-Delete Triggers Active
            </span>
          </div>
          <div className="space-y-2">
            {(health?.integrityChecks || []).map((chk) => (
              <div
                key={chk.name}
                className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 flex items-start justify-between gap-3"
              >
                <div>
                  <div className="text-xs font-bold text-slate-100">{chk.name}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{chk.detail}</div>
                </div>
                <span
                  className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-extrabold ${
                    chk.passed
                      ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/35"
                      : "bg-amber-500/15 text-amber-300 border border-amber-500/35"
                  }`}
                >
                  {chk.passed ? "VERIFIED" : "CHECK"}
                </span>
              </div>
            ))}
          </div>

          {/* Honest Missing-Data Diagnostics */}
          {(health?.missingDataDiagnostics || []).length > 0 && (
            <div className="pt-2 border-t border-slate-800/80 space-y-2">
              <div className="text-[11px] uppercase tracking-wider font-bold text-amber-300">
                Honest Historical Data Audit (Zero Fabricated Data)
              </div>
              {health!.missingDataDiagnostics.map((diag) => (
                <div
                  key={diag.field}
                  className="p-2.5 rounded-xl bg-amber-500/5 border border-amber-500/20 text-[11px] text-slate-300"
                >
                  <span className="font-mono font-bold text-amber-300">{diag.field}:</span>{" "}
                  {diag.detail}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Backup Vault & Recovery Verification */}
        <div className="bg-[#0B0F17] border border-slate-800/90 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-amber-400" />
              Recoverable Backup Checkpoints
            </h3>
            {latestBackupId && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => void handleBackupAction("VERIFY", latestBackupId)}
                  disabled={workingAction !== null}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-900 hover:bg-slate-800 text-emerald-300 border border-emerald-500/35 transition"
                >
                  {workingAction === "VERIFY" ? "Verifying..." : "Verify SHA-256"}
                </button>
                <button
                  onClick={() => void handleBackupAction("RECOVER_DRY_RUN", latestBackupId)}
                  disabled={workingAction !== null}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-900 hover:bg-slate-800 text-cyan-300 border border-cyan-500/35 transition"
                >
                  {workingAction === "RECOVER_DRY_RUN" ? "Testing..." : "Dry-Run Recovery"}
                </button>
              </div>
            )}
          </div>

          {(health?.recentBackups || []).length === 0 ? (
            <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 text-xs text-slate-400">
              No backup listed in current mode. Click{" "}
              <strong className="text-emerald-300">Create Verified Backup</strong> above to write
              a SHA-256 verified recoverable checkpoint immediately.
            </div>
          ) : (
            <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
              {health!.recentBackups.map((bk) => (
                <div
                  key={bk.backup_label}
                  className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-white truncate">
                      {bk.backup_label}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                      {bk.storage_location}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 truncate">
                    SHA-256: {bk.checksum_sha256}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>
                      Trades: {bk.counts?.trade_history ?? 0} · Exp:{" "}
                      {bk.counts?.ai_memory_experiences ?? 0} · LT:{" "}
                      {bk.counts?.ai_memory_long_term ?? 0}
                    </span>
                    <span>{new Date(bk.created_at).toLocaleString()}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Phase 2+ Modular Compatibility Matrix */}
          <div className="pt-2 border-t border-slate-800/80">
            <div className="text-[11px] uppercase tracking-wider font-bold text-slate-400 mb-2 flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-amber-400" />
              Modular Cognitive Agent Interface Readiness
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(health?.activeAgentModules || []).map((mod) => (
                <div
                  key={mod.module}
                  className="p-2 rounded-lg bg-slate-900/80 border border-slate-800"
                  title={mod.role}
                >
                  <div className="text-[10px] font-mono font-bold text-white truncate">
                    {mod.module}
                  </div>
                  <div
                    className={`text-[10px] font-bold mt-0.5 ${
                      mod.phase1Status === "ACTIVE" ? "text-emerald-300" : "text-cyan-300"
                    }`}
                  >
                    {mod.phase1Status}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Modular Historical Experience & Memory Retrieval Inspector */}
      <div className="bg-[#0B0F17] border border-slate-800/90 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800/90 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              Historical Trade Experience &amp; Memory Retrieval Inspector
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Live query interface used by Memory AI, Critic AI, Research AI, Learning AI, and AI Council.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterSymbol}
              onChange={(e) => {
                const v = e.target.value;
                setFilterSymbol(v);
                void runRetrievalQuery(v, filterOutcome);
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-mono bg-slate-900 border border-slate-700 text-slate-200"
            >
              <option value="ALL">All Symbols</option>
              <option value="XAUUSD">XAUUSD</option>
              <option value="EURUSD">EURUSD</option>
              <option value="GBPUSD">GBPUSD</option>
              <option value="BTCUSD">BTCUSD</option>
            </select>
            <select
              value={filterOutcome}
              onChange={(e) => {
                const v = e.target.value;
                setFilterOutcome(v);
                void runRetrievalQuery(filterSymbol, v);
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-mono bg-slate-900 border border-slate-700 text-slate-200"
            >
              <option value="ALL">All Outcomes</option>
              <option value="WIN">WIN</option>
              <option value="LOSS">LOSS</option>
            </select>
            <button
              onClick={() => void runRetrievalQuery(filterSymbol, filterOutcome)}
              disabled={retrieving}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-400 hover:bg-amber-300 text-slate-950 transition"
            >
              <Search className="w-3.5 h-3.5" />
              {retrieving ? "Querying..." : "Retrieve"}
            </button>
          </div>
        </div>

        {retrieval && (
          <div className="px-5 py-2.5 bg-slate-900/60 border-b border-slate-800/80 flex flex-wrap items-center gap-4 text-xs font-mono text-slate-300">
            <span>
              Matched: <strong className="text-white">{retrieval.stats.matchedExperiences}</strong>
            </span>
            <span>
              W/L:{" "}
              <strong className="text-emerald-300">{retrieval.stats.wins}W</strong> /{" "}
              <strong className="text-rose-300">{retrieval.stats.losses}L</strong> (
              {retrieval.stats.winRatePct}%)
            </span>
            <span>
              Net PnL:{" "}
              <strong
                className={
                  retrieval.stats.netPnlUsd >= 0 ? "text-emerald-300" : "text-rose-300"
                }
              >
                {retrieval.stats.netPnlUsd >= 0 ? "+" : "-"}$
                {Math.abs(retrieval.stats.netPnlUsd).toFixed(2)}
              </strong>
            </span>
            <span>
              Active Long-Term Rules:{" "}
              <strong className="text-amber-300">{retrieval.longTermRules.length}</strong>
            </span>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/80 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="py-2.5 px-4">Ticket / Symbol</th>
                <th className="py-2.5 px-4">Session / TF</th>
                <th className="py-2.5 px-4">Strategy Version</th>
                <th className="py-2.5 px-4">Market Conditions</th>
                <th className="py-2.5 px-4">Original Reasoning</th>
                <th className="py-2.5 px-4 text-right">Outcome &amp; PnL</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {(retrieval?.experiences || []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 px-4 text-center text-slate-500">
                    No matching trade experiences found for current filter.
                  </td>
                </tr>
              ) : (
                (retrieval?.experiences || []).map((exp) => {
                  const rsi = exp.market_conditions?.rsi_14;
                  const conf = exp.market_conditions?.confluence_count;
                  return (
                    <tr key={exp.trade_ticket} className="hover:bg-slate-900/40">
                      <td className="py-3 px-4 font-mono">
                        <div className="font-bold text-white">
                          {exp.symbol} {exp.side}
                        </div>
                        <div className="text-[10px] text-slate-500">#{exp.trade_ticket}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-300">
                        <div>{exp.session_tag}</div>
                        <div className="text-[10px] text-slate-500">{exp.timeframe}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-200 font-semibold">{exp.strategy_name}</div>
                        <div className="text-[10px] font-mono text-slate-500">
                          {exp.strategy_version}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-300">
                        {rsi !== undefined ? (
                          <span>
                            RSI {Number(rsi).toFixed(1)} · Conf {String(conf ?? "—")}/8
                          </span>
                        ) : (
                          <span className="text-amber-300">
                            {String(exp.market_conditions?.observation_status || "LOGGED")}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-300 max-w-xs truncate" title={exp.original_reasoning || ""}>
                        {exp.original_reasoning || (
                          <span className="text-slate-500 italic">Not recorded</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] mr-2 ${
                            exp.outcome === "WIN"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-rose-500/15 text-rose-300"
                          }`}
                        >
                          {exp.outcome}
                        </span>
                        <span
                          className={
                            exp.pnl_usd >= 0 ? "text-emerald-400" : "text-rose-400"
                          }
                        >
                          {exp.pnl_usd >= 0 ? "+" : "-"}${Math.abs(exp.pnl_usd).toFixed(2)}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* PHASE 12: PERMANENT KNOWLEDGE BANK IN EXISTING MEMORY SECTION */}
      <PermanentKnowledgeBankPanel
        selectedSymbol="ALL"
        onStatusMessage={onStatusMessage}
      />
    </div>
  );
}
