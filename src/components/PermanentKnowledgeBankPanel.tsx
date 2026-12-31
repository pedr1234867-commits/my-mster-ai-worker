"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Archive,
  BookOpenCheck,
  CheckCircle2,
  Database,
  History,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import type {
  KnowledgeBankEntry,
  KnowledgeVerificationTier,
  PermanentKnowledgeBankReport,
} from "@/types/system";

interface PermanentKnowledgeBankPanelProps {
  selectedSymbol?: string;
  initialReport?: PermanentKnowledgeBankReport | null;
  compactHeader?: boolean;
  onStatusMessage?: (msg: string) => void;
}

const LKG_KB_STORAGE_KEY = "exness_lkg_knowledge_bank_v1";

function tierBadgeClass(tier: KnowledgeVerificationTier): string {
  switch (tier) {
    case "VERIFIED_KNOWLEDGE":
      return "bg-emerald-500/20 text-emerald-300 border-emerald-500/45";
    case "UNVERIFIED_HYPOTHESIS":
      return "bg-amber-400/20 text-amber-200 border-amber-400/45";
    case "REJECTED_FINDING":
      return "bg-rose-500/20 text-rose-200 border-rose-500/45";
    case "OUTDATED_INFORMATION":
      return "bg-slate-700/60 text-slate-300 border-slate-600";
  }
}

function tierDisplayLabel(tier: KnowledgeVerificationTier): string {
  switch (tier) {
    case "VERIFIED_KNOWLEDGE":
      return "VERIFIED KNOWLEDGE";
    case "UNVERIFIED_HYPOTHESIS":
      return "UNVERIFIED HYPOTHESIS";
    case "REJECTED_FINDING":
      return "REJECTED FINDING";
    case "OUTDATED_INFORMATION":
      return "OUTDATED INFO";
  }
}

export default function PermanentKnowledgeBankPanel({
  selectedSymbol = "ALL",
  initialReport = null,
  compactHeader = false,
  onStatusMessage,
}: PermanentKnowledgeBankPanelProps) {
  const [report, setReport] = useState<PermanentKnowledgeBankReport | null>(
    initialReport
  );
  const [tierFilter, setTierFilter] = useState<KnowledgeVerificationTier | "ALL">("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [checkpointSaving, setCheckpointSaving] = useState<boolean>(false);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const inFlightRef = useRef<boolean>(false);

  useEffect(() => {
    if (initialReport) {
      setReport(initialReport);
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(
            LKG_KB_STORAGE_KEY,
            JSON.stringify(initialReport)
          );
        } catch {
          // Ignore storage quota errors
        }
      }
    }
  }, [initialReport]);

  useEffect(() => {
    if (!initialReport && typeof window !== "undefined") {
      try {
        const cached = window.localStorage.getItem(LKG_KB_STORAGE_KEY);
        if (cached) {
          setReport(JSON.parse(cached) as PermanentKnowledgeBankReport);
        }
      } catch {
        // Ignore malformed local cache
      }
    }
  }, [initialReport]);

  const fetchKnowledgeBank = useCallback(
    async (
      nextTier: KnowledgeVerificationTier | "ALL" = tierFilter,
      nextSearch: string = searchQuery,
      force = false
    ) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      setLoading(true);
      setErrorText(null);
      try {
        const params = new URLSearchParams();
        if (nextTier !== "ALL") params.set("tier", nextTier);
        if (selectedSymbol && selectedSymbol !== "ALL") {
          params.set("symbol", selectedSymbol);
        }
        if (nextSearch.trim()) params.set("search", nextSearch.trim());
        if (force) params.set("force", "1");
        params.set("limit", "100");
        const res = await fetch(`/api/brain/knowledge-bank?${params.toString()}`, {
          cache: "no-store",
          signal: AbortSignal.timeout(15_000),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err?.error || `HTTP ${res.status}`);
        }
        const data = (await res.json()) as PermanentKnowledgeBankReport;
        setReport(data);
        if (typeof window !== "undefined") {
          try {
            window.localStorage.setItem(LKG_KB_STORAGE_KEY, JSON.stringify(data));
          } catch {
            // Ignore quota errors
          }
        }
      } catch (err) {
        setErrorText(
          err instanceof Error
            ? err.message
            : "Knowledge Bank fetch degraded — preserving last verified snapshot."
        );
      } finally {
        inFlightRef.current = false;
        setLoading(false);
      }
    },
    [tierFilter, searchQuery, selectedSymbol]
  );

  useEffect(() => {
    if (!initialReport) {
      void fetchKnowledgeBank("ALL", "", false);
    }
  }, [initialReport, fetchKnowledgeBank]);

  async function handleCreateCheckpoint() {
    setCheckpointSaving(true);
    setErrorText(null);
    try {
      const res = await fetch("/api/brain/knowledge-bank", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CREATE_CHECKPOINT",
          symbol: selectedSymbol !== "ALL" ? selectedSymbol : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      if (data.report) {
        setReport(data.report as PermanentKnowledgeBankReport);
      }
      const msg = `Knowledge Bank checkpoint "${data.backup?.backup_label || "saved"}" verified (${data.report?.counts?.totalEntries ?? 0} entries).`;
      onStatusMessage?.(msg);
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : "Checkpoint backup failed."
      );
    } finally {
      setCheckpointSaving(false);
    }
  }

  const entries: KnowledgeBankEntry[] = report?.entries ?? [];
  const visibleEntries = entries.filter((e) => {
    if (tierFilter !== "ALL" && e.verificationTier !== tierFilter) return false;
    if (
      searchQuery.trim() &&
      !e.title.toLowerCase().includes(searchQuery.trim().toLowerCase()) &&
      !e.summary.toLowerCase().includes(searchQuery.trim().toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const counts = report?.counts;
  const integrityOk = report?.integrityAudit?.allChecksumsVerified ?? true;

  return (
    <div className="relative z-10 mt-5 rounded-2xl border border-amber-400/45 bg-[#050812]/95 p-4 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 pb-3.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider border ${
                loading && !report
                  ? "bg-cyan-500/20 text-cyan-300 border-cyan-400/45"
                  : !integrityOk
                  ? "bg-rose-500/20 text-rose-200 border-rose-500/45"
                  : report?.persistenceBackend === "SUPABASE_AND_DISK"
                  ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/45"
                  : "bg-amber-400/20 text-amber-200 border-amber-400/45"
              }`}
            >
              <BookOpenCheck className="w-3.5 h-3.5" />
              PHASE 12 · PERMANENT KNOWLEDGE BANK:{" "}
              {loading && !report
                ? "SYNCING..."
                : report
                ? `${report.persistenceBackend} (${counts?.verifiedKnowledge ?? 0} VERIFIED / ${counts?.totalEntries ?? 0} TOTAL)`
                : "AWAITING SYNC"}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/35">
              <Lock className="w-3 h-3" />
              EDUCATIONAL ONLY · AUTO-ACTIVATION BLOCKED · VERSIONED SHA-256
            </span>
          </div>
          {!compactHeader && (
            <>
              <h3 className="text-sm sm:text-base font-extrabold text-white mt-1.5">
                Persistent Versioned Knowledge Repository (Memory + Learning + Meta-Learning + AI Council + Independent Validation)
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5 max-w-3xl">
                Separates verified knowledge from unverified hypotheses, rejected findings, and outdated records with SHA-256 tamper verification, anti-duplication, anti-fabrication, and anti-overwrite protection across restarts &amp; outages.
              </p>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchKnowledgeBank(tierFilter, searchQuery, true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-amber-200 border border-amber-400/40 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Syncing..." : "Sync Knowledge Bank"}
          </button>
          <button
            type="button"
            onClick={() => void handleCreateCheckpoint()}
            disabled={checkpointSaving}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600/90 hover:bg-emerald-500 text-white transition disabled:opacity-50"
          >
            <Archive className="w-3.5 h-3.5" />
            {checkpointSaving ? "Saving Checkpoint..." : "Checkpoint Backup"}
          </button>
        </div>
      </div>

      {errorText && (
        <div className="px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-100 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" />
          <span>{errorText}</span>
        </div>
      )}

      {/* 4 Strict Knowledge Tier KPIs + Version & Guardrail Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5">
        <button
          type="button"
          onClick={() => setTierFilter("VERIFIED_KNOWLEDGE")}
          className={`text-left rounded-xl p-3 border transition ${
            tierFilter === "VERIFIED_KNOWLEDGE"
              ? "bg-emerald-500/15 border-emerald-400/70"
              : "bg-emerald-500/5 border-emerald-500/25 hover:border-emerald-400/50"
          }`}
        >
          <div className="text-[10px] font-bold text-emerald-300 uppercase">
            Verified Knowledge
          </div>
          <div className="text-xl font-extrabold font-mono text-white mt-0.5">
            {counts?.verifiedKnowledge ?? 0}
          </div>
          <div className="text-[10px] text-slate-400">Blind-validated &amp; grounded</div>
        </button>

        <button
          type="button"
          onClick={() => setTierFilter("UNVERIFIED_HYPOTHESIS")}
          className={`text-left rounded-xl p-3 border transition ${
            tierFilter === "UNVERIFIED_HYPOTHESIS"
              ? "bg-amber-400/15 border-amber-400/70"
              : "bg-amber-400/5 border-amber-400/25 hover:border-amber-400/50"
          }`}
        >
          <div className="text-[10px] font-bold text-amber-300 uppercase">
            Unverified Hypotheses
          </div>
          <div className="text-xl font-extrabold font-mono text-white mt-0.5">
            {counts?.unverifiedHypotheses ?? 0}
          </div>
          <div className="text-[10px] text-slate-400">Auto-activation blocked</div>
        </button>

        <button
          type="button"
          onClick={() => setTierFilter("REJECTED_FINDING")}
          className={`text-left rounded-xl p-3 border transition ${
            tierFilter === "REJECTED_FINDING"
              ? "bg-rose-500/15 border-rose-400/70"
              : "bg-rose-500/5 border-rose-500/25 hover:border-rose-400/50"
          }`}
        >
          <div className="text-[10px] font-bold text-rose-300 uppercase">
            Rejected Findings
          </div>
          <div className="text-xl font-extrabold font-mono text-white mt-0.5">
            {counts?.rejectedFindings ?? 0}
          </div>
          <div className="text-[10px] text-slate-400">Quarantined anomalies</div>
        </button>

        <button
          type="button"
          onClick={() => setTierFilter("OUTDATED_INFORMATION")}
          className={`text-left rounded-xl p-3 border transition ${
            tierFilter === "OUTDATED_INFORMATION"
              ? "bg-slate-700/50 border-slate-400/70"
              : "bg-slate-900/70 border-slate-700/70 hover:border-slate-500"
          }`}
        >
          <div className="text-[10px] font-bold text-slate-300 uppercase">
            Outdated Info
          </div>
          <div className="text-xl font-extrabold font-mono text-white mt-0.5">
            {counts?.outdatedInformation ?? 0}
          </div>
          <div className="text-[10px] text-slate-400">Archived timeline audit</div>
        </button>

        <div className="rounded-xl p-3 border border-cyan-500/30 bg-cyan-500/5">
          <div className="text-[10px] font-bold text-cyan-300 uppercase">
            Versions &amp; Integrity
          </div>
          <div className="text-xl font-extrabold font-mono text-white mt-0.5">
            {counts?.totalVersionRecords ?? 0}
          </div>
          <div className="text-[10px] text-slate-400">
            {integrityOk ? "100% SHA-256 intact" : "Tamper warning"}
          </div>
        </div>
      </div>

      {/* Integrated Modules & Anti-Corruption Guardrails */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="rounded-xl bg-slate-900/60 border border-slate-800 p-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-2 flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5 text-cyan-400" />
            Integrated AI Sources ({report?.integratedModules?.length ?? 5}/5)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {(report?.integratedModules || []).map((mod) => (
              <div
                key={mod.moduleId}
                className="px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800 flex items-center justify-between text-[11px]"
              >
                <span className="text-slate-200 font-semibold truncate">
                  {mod.moduleName}
                </span>
                <span className="font-mono text-emerald-300 font-bold shrink-0 ml-2">
                  {mod.contributedEntriesCount}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl bg-slate-900/60 border border-slate-800 p-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-2 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Protection &amp; Deduplication Guardrails
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono">
            <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800">
              <div className="text-[10px] text-slate-400">DEDUPED</div>
              <div className="font-bold text-cyan-300">
                {(report?.syncGuardrails.unchangedDeduplicatedCount ?? 0) +
                  (report?.syncGuardrails.duplicatesBlockedCount ?? 0)}
              </div>
            </div>
            <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800">
              <div className="text-[10px] text-slate-400">FAB BLOCKED</div>
              <div className="font-bold text-rose-300">
                {report?.syncGuardrails.fabricationsBlockedCount ?? 0}
              </div>
            </div>
            <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800">
              <div className="text-[10px] text-slate-400">OVERWRITE BLK</div>
              <div className="font-bold text-amber-300">
                {report?.syncGuardrails.overwriteAttemptsBlockedCount ?? 0}
              </div>
            </div>
            <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800">
              <div className="text-[10px] text-slate-400">CORRUPT</div>
              <div className="font-bold text-emerald-300">
                {report?.integrityAudit.corruptedCount ?? 0}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ["ALL", "All Tiers"],
              ["VERIFIED_KNOWLEDGE", "Verified"],
              ["UNVERIFIED_HYPOTHESIS", "Unverified"],
              ["REJECTED_FINDING", "Rejected"],
              ["OUTDATED_INFORMATION", "Outdated"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTierFilter(id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                tierFilter === id
                  ? "bg-amber-400 text-slate-950 border-amber-300"
                  : "bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative flex-1 min-w-[210px] max-w-xs">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter knowledge title or summary..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-400/50"
          />
        </div>
      </div>

      {/* Knowledge Records List */}
      {visibleEntries.length === 0 ? (
        <div className="p-5 rounded-xl bg-slate-900/50 border border-slate-800 text-xs text-slate-400 text-center">
          No knowledge entries match the current tier/search filter. Click{" "}
          <strong className="text-amber-300">Sync Knowledge Bank</strong> to refresh from live modules.
        </div>
      ) : (
        <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
          {visibleEntries.map((entry) => {
            const isOpen = expandedKey === entry.knowledgeKey;
            return (
              <div
                key={entry.knowledgeKey}
                className="rounded-xl bg-[#070b16] border border-slate-800/90 p-3.5 space-y-2"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-extrabold border ${tierBadgeClass(
                          entry.verificationTier
                        )}`}
                      >
                        {tierDisplayLabel(entry.verificationTier)}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-cyan-300">
                        v{entry.currentVersion}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-900 border border-slate-800 text-amber-300">
                        Conf {entry.confidenceScore}%
                      </span>
                      {entry.symbol && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-900 border border-slate-800 text-slate-200">
                          {entry.symbol}
                        </span>
                      )}
                      {entry.integrityVerified ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-300">
                          <CheckCircle2 className="w-3 h-3" /> SHA-256 OK
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono text-rose-300">
                          <ShieldAlert className="w-3 h-3" /> CORRUPTION DETECTED
                        </span>
                      )}
                    </div>
                    <h4 className="text-xs sm:text-sm font-bold text-white">
                      {entry.title}
                    </h4>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setExpandedKey(isOpen ? null : entry.knowledgeKey)
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700"
                  >
                    <History className="w-3 h-3 text-cyan-400" />
                    {isOpen ? "Hide Audit & Versions" : `Audit (${entry.versionHistory.length || 1} ver)`}
                  </button>
                </div>

                <p className="text-[11px] text-slate-300 leading-relaxed">
                  {entry.summary}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-500">
                  <span>
                    Sources: {entry.sourceModules.join(", ")} · Refs: {entry.evidenceReferences.length}
                  </span>
                  <span>
                    Updated: {new Date(entry.updatedAt).toLocaleString()}
                  </span>
                </div>

                {isOpen && (
                  <div className="pt-2 mt-2 border-t border-slate-800/80 space-y-2 text-[11px]">
                    <div className="text-slate-400">
                      <strong className="text-amber-300">Limitations:</strong>{" "}
                      {entry.limitations || "None specified."}
                    </div>
                    <div className="font-mono text-[10px] text-slate-500 break-all">
                      Key: {entry.knowledgeKey} · SHA-256: {entry.contentSha256}
                    </div>
                    <div className="space-y-1">
                      <div className="text-[10px] font-bold uppercase text-cyan-300">
                        Evidence References
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {entry.evidenceReferences.map((ref, idx) => (
                          <span
                            key={`${ref.refId}-${idx}`}
                            className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                              ref.verifiedAgainstCorpus
                                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                                : "bg-amber-500/10 border-amber-500/30 text-amber-300"
                            }`}
                          >
                            [{ref.refType}] {ref.label}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="text-[10px] font-bold uppercase text-amber-300">
                        Immutable Version History
                      </div>
                      {entry.versionHistory.map((v) => (
                        <div
                          key={`${v.knowledgeKey}-v${v.versionNumber}`}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-900/80 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono"
                        >
                          <span className="text-slate-200">
                            v{v.versionNumber} · {v.changeType} ({v.verificationTier}, {v.confidenceScore}%) — {v.changeReason}
                          </span>
                          <span className="text-slate-500">
                            {v.changedBy} · {new Date(v.createdAt).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
