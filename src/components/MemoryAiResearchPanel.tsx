"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  Database,
  GitCompare,
  Layers,
  Link2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import type { MemoryAiResearchReport } from "@/types/system";

interface MemoryAiResearchPanelProps {
  selectedSymbol: string;
  initialReport?: MemoryAiResearchReport | null;
}

type MemorySubView = "EPISODIC" | "ASSOCIATIVE" | "SEMANTIC" | "QUALITY";

export default function MemoryAiResearchPanel({
  selectedSymbol,
  initialReport,
}: MemoryAiResearchPanelProps) {
  const [subView, setSubView] = useState<MemorySubView>("EPISODIC");
  const [outcomeFilter, setOutcomeFilter] = useState<string>("ALL");
  const [focusTicket, setFocusTicket] = useState<number | null>(null);
  const [sessionHistory, setSessionHistory] = useState<string[]>([]);
  const [report, setReport] = useState<MemoryAiResearchReport | null>(initialReport ?? null);
  const [loading, setLoading] = useState<boolean>(initialReport === undefined);
  const [errorText, setErrorText] = useState<string | null>(null);

  const fetchMemoryAi = useCallback(
    async (sym: string, out: string, ticket: number | null) => {
      setLoading(true);
      setErrorText(null);
      try {
        const params = new URLSearchParams();
        if (sym && sym !== "ALL") params.set("symbol", sym);
        if (out && out !== "ALL") params.set("outcome", out);
        if (ticket) params.set("focusTicket", String(ticket));
        params.set("limit", "45");

        const res = await fetch(`/api/brain/memory-ai?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err?.error || `HTTP ${res.status}`);
        }
        const data = (await res.json()) as MemoryAiResearchReport;
        setReport(data);

        const label = `${sym}/${out}${ticket ? `/#${ticket}` : ""}`;
        setSessionHistory((prev) =>
          [label, ...prev.filter((item) => item !== label)].slice(0, 5)
        );
      } catch (err) {
        setErrorText(
          err instanceof Error ? err.message : "Memory AI read-only query failed."
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (
      initialReport !== undefined &&
      outcomeFilter === "ALL" &&
      focusTicket === null
    ) {
      if (initialReport) {
        setReport(initialReport);
        setLoading(false);
        setErrorText(null);
      }
      return;
    }
    void fetchMemoryAi(selectedSymbol, outcomeFilter, focusTicket);
  }, [fetchMemoryAi, selectedSymbol, outcomeFilter, focusTicket, initialReport]);

  const quality = report?.qualityAudit;
  const reliability = report?.reliabilitySummary;

  return (
    <div className="relative z-10 mt-5 rounded-2xl border border-emerald-500/35 bg-[#050a14]/95 p-4 sm:p-5 space-y-4">
      {/* Memory AI Header & Genuine Retrieval Telemetry */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 pb-3.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/45">
              <BrainCircuit className="w-3.5 h-3.5" />
              PHASE 3 · MEMORY AI ACTIVE
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/35">
              READ-ONLY HISTORICAL RESEARCH · ZERO RULE GENERATION
            </span>
          </div>
          <h3 className="text-sm sm:text-base font-extrabold text-white mt-1.5">
            Advanced Historical Research Memory Layer
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5 max-w-3xl">
            Episodic, Semantic, Working &amp; Associative recall wired into Phase 1 Permanent Memory with
            ticket/signal evidence links, quality checks, and strict epistemic separation between{" "}
            <strong className="text-emerald-300">VERIFIED_FACT</strong>,{" "}
            <strong className="text-cyan-300">AI_INTERPRETATION</strong>, and{" "}
            <strong className="text-amber-300">UNCERTAIN_HYPOTHESIS</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={outcomeFilter}
            onChange={(e) => setOutcomeFilter(e.target.value)}
            aria-label="Filter Memory AI by outcome"
            className="px-2.5 py-1.5 rounded-lg text-xs font-mono bg-slate-900 border border-slate-700 text-slate-200"
          >
            <option value="ALL">All Outcomes</option>
            <option value="WIN">WIN Only</option>
            <option value="LOSS">LOSS Only</option>
          </select>

          {focusTicket && (
            <button
              type="button"
              onClick={() => setFocusTicket(null)}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-mono bg-amber-400/15 text-amber-300 border border-amber-400/35 hover:bg-amber-400/25 transition"
            >
              Clear Anchor #{focusTicket}
            </button>
          )}

          <button
            type="button"
            onClick={() => void fetchMemoryAi(selectedSymbol, outcomeFilter, focusTicket)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Retrieving..." : "Query Memory AI"}
          </button>
        </div>
      </div>

      {errorText && (
        <div className="px-3.5 py-2 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200">
          Memory AI notice: {errorText}
        </div>
      )}

      {/* Working Memory Session Strip (Genuine Backend Telemetry) */}
      <div className="rounded-xl bg-[#070d1b] border border-slate-800/90 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono">
        <div className="flex flex-wrap items-center gap-3 text-slate-300">
          <span className="inline-flex items-center gap-1.5 text-emerald-300 font-bold">
            <span
              className={`w-2 h-2 rounded-full ${
                report?.databaseConnected ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            Working Memory:
          </span>
          <span>
            Anchor:{" "}
            <strong className="text-amber-300">
              {report?.workingMemory.focusTicket
                ? `#${report.workingMemory.focusTicket}`
                : "—"}
            </strong>
          </span>
          <span>
            Traceability:{" "}
            <strong className="text-cyan-300">
              {quality ? `${quality.traceabilityCoveragePct}%` : "—"}
            </strong>
          </span>
          <span>
            Checkpoints:{" "}
            <strong className="text-white">
              {report?.workingMemory.shortTermCheckpoints.length ?? 0}
            </strong>
          </span>
          <span>
            Latency:{" "}
            <strong className="text-emerald-300">
              {report?.retrievalLatencyMs ?? "—"} ms
            </strong>
          </span>
        </div>

        {sessionHistory.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
            <span>Session Queries:</span>
            {sessionHistory.map((q) => (
              <span
                key={q}
                className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300"
              >
                {q}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Sub-Navigation for 4 Memory AI Views */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800/80 pb-2">
        {(
          [
            {
              id: "EPISODIC" as MemorySubView,
              label: `Episodic & Traceability (${report?.episodicMemories.length ?? 0})`,
              icon: Database,
            },
            {
              id: "ASSOCIATIVE" as MemorySubView,
              label: `Associative Recall (${report?.associativeMatches.matches.length ?? 0})`,
              icon: GitCompare,
            },
            {
              id: "SEMANTIC" as MemorySubView,
              label: `Semantic Knowledge (${report?.semanticClusters.length ?? 0})`,
              icon: Layers,
            },
            {
              id: "QUALITY" as MemorySubView,
              label: `Quality & Reliability (${quality?.issues.length ?? 0} Findings)`,
              icon: ShieldCheck,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubView(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                active
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                  : "bg-slate-900/70 text-slate-400 border border-slate-800 hover:text-slate-200"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* VIEW 1: EPISODIC MEMORY & EVIDENCE TRACEABILITY */}
      {subView === "EPISODIC" && (
        <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
          {(report?.episodicMemories || []).length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No episodic historical experiences match the active filter.
            </div>
          ) : (
            (report?.episodicMemories || []).map((item) => {
              const exp = item.experience;
              const isWin = exp.outcome === "WIN";
              return (
                <div
                  key={exp.trade_ticket}
                  className="rounded-xl p-3.5 bg-[#070c18] border border-slate-800/90 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          isWin
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/35"
                            : "bg-rose-500/20 text-rose-300 border border-rose-500/35"
                        }`}
                      >
                        {exp.outcome}
                      </span>
                      <span className="text-xs font-bold text-white font-mono">
                        #{exp.trade_ticket} · {exp.symbol} {exp.side}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-emerald-500/10 text-emerald-300 border border-emerald-500/25">
                        VERIFIED_FACT
                      </span>
                      {item.recordedInterpretation && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-cyan-500/10 text-cyan-300 border border-cyan-500/25">
                          + AI_INTERPRETATION
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`font-mono text-xs font-extrabold ${
                          exp.pnl_usd >= 0 ? "text-emerald-300" : "text-rose-300"
                        }`}
                      >
                        {exp.pnl_usd >= 0 ? "+" : "-"}${Math.abs(exp.pnl_usd).toFixed(2)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setFocusTicket(exp.trade_ticket);
                          setSubView("ASSOCIATIVE");
                        }}
                        className="px-2 py-1 rounded-md text-[10px] font-bold bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-400/30 transition"
                      >
                        Compare Similar
                      </button>
                    </div>
                  </div>

                  <p className="text-[11px] font-mono text-slate-200">
                    {item.verifiedFactSummary}
                  </p>

                  {exp.original_reasoning && (
                    <p className="text-[11px] text-slate-300">
                      <strong className="text-slate-400">Original Signal Evidence:</strong>{" "}
                      {exp.original_reasoning}
                    </p>
                  )}

                  {item.recordedInterpretation && (
                    <p className="text-[11px] text-cyan-200/90">
                      <strong className="text-cyan-400">Stored Post-Mortem Narrative:</strong>{" "}
                      {item.recordedInterpretation}
                    </p>
                  )}

                  <div className="pt-1.5 border-t border-slate-800/70 flex flex-wrap items-center gap-3 text-[10px] font-mono text-slate-500">
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      <Link2 className="w-3 h-3 text-emerald-400" />
                      Sources: {item.evidence.sourceTables.join(" -> ")}
                    </span>
                    {item.evidence.signalId && (
                      <span>Signal: {item.evidence.signalId.slice(0, 8)}…</span>
                    )}
                    {item.evidence.longTermMemoryKey && (
                      <span>RuleKey: {item.evidence.longTermMemoryKey}</span>
                    )}
                    <span>SHA256: {item.evidence.contentSha256.slice(0, 12)}…</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* VIEW 2: ASSOCIATIVE MEMORY (SIMILARITIES & DIFFERENCES) */}
      {subView === "ASSOCIATIVE" && (
        <div className="space-y-3">
          <div className="p-3 rounded-xl bg-[#070d1b] border border-amber-400/30 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-mono text-amber-200">
              {report?.associativeMatches.anchorSummary || "Select any trade to compare."}
            </span>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-400/15 text-amber-300 border border-amber-400/35">
              UNCERTAIN_HYPOTHESIS · FEATURE OVERLAP ONLY
            </span>
          </div>

          <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
            {(report?.associativeMatches.matches || []).length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No historical trades met the similarity threshold for the current anchor.
              </div>
            ) : (
              (report?.associativeMatches.matches || []).map((match) => (
                <div
                  key={match.candidate.trade_ticket}
                  className="rounded-xl p-3.5 bg-[#070c18] border border-slate-800/90 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-mono text-xs">
                      <span className="font-bold text-white">
                        #{match.candidate.trade_ticket} · {match.candidate.symbol}{" "}
                        {match.candidate.side}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          match.candidate.outcome === "WIN"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-rose-500/20 text-rose-300"
                        }`}
                      >
                        {match.candidate.outcome} (
                        {match.candidate.pnl_usd >= 0 ? "+" : "-"}$
                        {Math.abs(match.candidate.pnl_usd).toFixed(2)})
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/35">
                      Feature Overlap: {match.similarityScore}%
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11px]">
                    <div className="p-2.5 rounded-lg bg-emerald-950/20 border border-emerald-500/20">
                      <div className="text-[10px] uppercase font-bold text-emerald-300 mb-1">
                        Similarities
                      </div>
                      <ul className="list-disc list-inside text-slate-300 space-y-0.5">
                        {match.similarities.map((s) => (
                          <li key={s}>{s}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="p-2.5 rounded-lg bg-amber-950/15 border border-amber-500/20">
                      <div className="text-[10px] uppercase font-bold text-amber-300 mb-1">
                        Differences
                      </div>
                      <ul className="list-disc list-inside text-slate-300 space-y-0.5">
                        {match.differences.map((d) => (
                          <li key={d}>{d}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* VIEW 3: SEMANTIC MEMORY (ORGANIZED RECORDED KNOWLEDGE) */}
      {subView === "SEMANTIC" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1">
          {(report?.semanticClusters || []).map((cl) => (
            <div
              key={cl.clusterKey}
              className="rounded-xl p-3.5 bg-[#070c18] border border-slate-800/90 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-mono uppercase text-cyan-300 font-bold">
                    {cl.dimension}
                  </span>
                  <div className="text-xs font-bold text-white">{cl.label}</div>
                </div>
                <div className="text-right font-mono text-xs">
                  <div
                    className={`font-bold ${
                      cl.netPnlUsd >= 0 ? "text-emerald-300" : "text-rose-300"
                    }`}
                  >
                    {cl.netPnlUsd >= 0 ? "+" : "-"}${Math.abs(cl.netPnlUsd).toFixed(2)}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {cl.wins}W / {cl.losses}L ({cl.winRatePct}%) · {cl.activeLossRulesCount} active rules
                  </div>
                </div>
              </div>

              {cl.linkedLessons.length > 0 && (
                <div className="pt-2 border-t border-slate-800/70 space-y-1">
                  {cl.linkedLessons.slice(0, 2).map((ls) => (
                    <div
                      key={ls.memoryKey}
                      className="text-[11px] text-slate-300 leading-snug"
                    >
                      <span className="font-mono text-[10px] text-amber-300">
                        [#{ls.sourceTradeTicket ?? "—"}]
                      </span>{" "}
                      {ls.ruleOrInsight}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* VIEW 4: MEMORY QUALITY & RELIABILITY AUDIT */}
      {subView === "QUALITY" && quality && reliability && (
        <div className="space-y-3">
          {/* Epistemic Reliability Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-emerald-950/20 border border-emerald-500/30">
              <div className="text-[10px] font-mono font-bold text-emerald-300">
                VERIFIED_FACT
              </div>
              <div className="text-xl font-extrabold font-mono text-white mt-0.5">
                {reliability.verifiedFactsCount}
              </div>
              <div className="text-[11px] text-slate-400">
                Raw broker prices, outcomes, timestamps &amp; matched signals
              </div>
            </div>

            <div className="p-3 rounded-xl bg-cyan-950/20 border border-cyan-500/30">
              <div className="text-[10px] font-mono font-bold text-cyan-300">
                AI_INTERPRETATION
              </div>
              <div className="text-xl font-extrabold font-mono text-white mt-0.5">
                {reliability.aiInterpretationsCount}
              </div>
              <div className="text-[11px] text-slate-400">
                Stored post-mortem lesson narratives &amp; mistake tags
              </div>
            </div>

            <div className="p-3 rounded-xl bg-amber-950/20 border border-amber-400/30">
              <div className="text-[10px] font-mono font-bold text-amber-300">
                UNCERTAIN_HYPOTHESIS
              </div>
              <div className="text-xl font-extrabold font-mono text-white mt-0.5">
                {reliability.uncertainHypothesesCount}
              </div>
              <div className="text-[11px] text-slate-400">
                Associative matches &amp; mixed-outcome regime contradictions
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono">
            <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
              <div className="text-[10px] text-slate-400">Incomplete</div>
              <div className="text-sm font-bold text-amber-300">{quality.incompleteCount}</div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
              <div className="text-[10px] text-slate-400">Contradictory Tuples</div>
              <div className="text-sm font-bold text-cyan-300">{quality.contradictoryCount}</div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
              <div className="text-[10px] text-slate-400">Outdated (&gt;72h)</div>
              <div className="text-sm font-bold text-slate-200">{quality.outdatedCount}</div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
              <div className="text-[10px] text-slate-400">Unsupported</div>
              <div
                className={`text-sm font-bold ${
                  quality.unsupportedCount === 0 ? "text-emerald-300" : "text-rose-300"
                }`}
              >
                {quality.unsupportedCount}
              </div>
            </div>
          </div>

          <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
            {quality.issues.length === 0 ? (
              <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-500/30 text-xs text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                All checked historical records passed Memory Quality validation cleanly.
              </div>
            ) : (
              quality.issues.map((issue) => (
                <div
                  key={issue.issueId}
                  className="p-3 rounded-xl bg-[#070c18] border border-slate-800 flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-800 text-amber-300">
                        {issue.category}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-900 text-cyan-300 border border-slate-700">
                        {issue.epistemicTag}
                      </span>
                      <span className="text-xs font-bold text-white">{issue.title}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">{issue.detail}</p>
                  </div>
                  <AlertTriangle
                    className={`w-4 h-4 shrink-0 ${
                      issue.severity === "WARN" ? "text-amber-400" : "text-cyan-400"
                    }`}
                  />
                </div>
              ))
            )}
          </div>

          <p className="text-[11px] text-slate-400 italic">{reliability.policyNote}</p>
        </div>
      )}
    </div>
  );
}
