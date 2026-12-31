"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FlaskConical,
  GitCompare,
  Layers,
  Lock,
  RefreshCw,
  Scale,
  ShieldCheck,
} from "lucide-react";
import type {
  StrategyResearchReport,
  StrategyResearchUncertaintyLabel,
} from "@/types/system";

interface StrategyResearchAiPanelProps {
  selectedSymbol: string;
  initialReport?: StrategyResearchReport | null;
}

type StrategySubView =
  | "HYPOTHESES"
  | "CONTRADICTIONS_BIAS"
  | "SYNTHETIC_BENCHMARKS"
  | "DESCRIPTIVE_REPORT";

function uncertaintyBadgeClass(label: StrategyResearchUncertaintyLabel): string {
  switch (label) {
    case "HIGH_CERTAINTY_DESCRIPTIVE":
      return "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
    case "MODERATE_UNCERTAINTY":
      return "bg-amber-400/20 text-amber-300 border-amber-400/40";
    case "HIGH_UNCERTAINTY":
      return "bg-rose-500/20 text-rose-300 border-rose-500/40";
    default:
      return "bg-slate-800 text-cyan-300 border-cyan-500/35";
  }
}

export default function StrategyResearchAiPanel({
  selectedSymbol,
  initialReport = null,
}: StrategyResearchAiPanelProps) {
  const [subView, setSubView] = useState<StrategySubView>("HYPOTHESES");
  const [report, setReport] = useState<StrategyResearchReport | null>(
    initialReport
  );
  const [syntheticSeed, setSyntheticSeed] = useState<number>(2026);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (initialReport) {
      setReport(initialReport);
    }
  }, [initialReport]);

  const runOnDemandResearch = useCallback(
    async (mode: "live" | "offline_synthetic", seedVal: number) => {
      setLoading(true);
      setErrorText(null);
      try {
        const params = new URLSearchParams();
        if (selectedSymbol && selectedSymbol !== "ALL") {
          params.set("symbol", selectedSymbol);
        }
        params.set("mode", mode);
        params.set("seed", String(seedVal));
        params.set("limit", "200");

        const res = await fetch(
          `/api/brain/strategy-research?${params.toString()}`,
          { cache: "no-store" }
        );
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err?.error || `HTTP ${res.status}`);
        }
        const data = (await res.json()) as StrategyResearchReport;
        setReport(data);
      } catch (err) {
        setErrorText(
          err instanceof Error
            ? err.message
            : "Strategy Research AI read-only request failed."
        );
      } finally {
        setLoading(false);
      }
    },
    [selectedSymbol]
  );

  const synth = report?.syntheticMethodologyComparison;
  const reviews = report?.integratedReviews;
  const desc = report?.descriptiveReport;

  return (
    <div className="relative z-10 mt-5 rounded-2xl border border-cyan-400/40 bg-[#050912]/95 p-4 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 pb-3.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider bg-cyan-500/20 text-cyan-300 border border-cyan-400/45">
              <FlaskConical className="w-3.5 h-3.5" />
              PHASE 6 · STRATEGY RESEARCH AI ACTIVE
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-400/15 text-amber-300 border border-amber-400/35">
              <Lock className="w-3 h-3" />
              EDUCATIONAL DESCRIPTIVE RESEARCH · ZERO TRADING SIGNALS
            </span>
          </div>
          <h3 className="text-sm sm:text-base font-extrabold text-white mt-1.5">
            Historical Strategy Research, Bias Detection &amp; Synthetic Methodology Lab
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5 max-w-3xl">
            Organizes historical strategy hypotheses, tests contradictory explanations, flags
            overfitting and small-sample bias, compares methodologies on synthetic datasets, and
            synthesizes Memory AI, Market Research AI &amp; Critic AI reviews with zero database
            polling or writes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void runOnDemandResearch("offline_synthetic", syntheticSeed)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 transition disabled:opacity-50"
          >
            <GitCompare className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Run Offline Synthetic Benchmark
          </button>
          <button
            type="button"
            onClick={() => void runOnDemandResearch("live", syntheticSeed)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-cyan-200 border border-cyan-500/35 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-amber-300" : ""}`} />
            {loading ? "Analyzing..." : "Refresh Strategy Research"}
          </button>
        </div>
      </div>

      {errorText && (
        <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs text-amber-200">
          Strategy Research AI notice: {errorText}
        </div>
      )}

      {/* Top KPI Ribbon */}
      {report && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <div className="rounded-xl bg-[#070b16] border border-cyan-500/30 p-3">
            <div className="text-[10px] font-mono uppercase text-cyan-300">
              Hypotheses
            </div>
            <div className="text-xl font-extrabold font-mono text-white mt-0.5">
              {report.hypotheses.length}
            </div>
            <div className="text-[10px] font-mono text-slate-400">
              {report.researchMode === "OFFLINE_SYNTHETIC_ONLY"
                ? "Offline synthetic"
                : report.databaseConnected
                  ? "Live historical"
                  : "Fallback mode"}
            </div>
          </div>

          <div className="rounded-xl bg-[#070b16] border border-amber-400/30 p-3">
            <div className="text-[10px] font-mono uppercase text-amber-300">
              Contradictions
            </div>
            <div className="text-xl font-extrabold font-mono text-amber-300 mt-0.5">
              {report.contradictions.length}
            </div>
            <div className="text-[10px] font-mono text-slate-400">
              Alt explanations logged
            </div>
          </div>

          <div className="rounded-xl bg-[#070b16] border border-rose-500/30 p-3">
            <div className="text-[10px] font-mono uppercase text-rose-300">
              Bias / Overfit Flags
            </div>
            <div className="text-xl font-extrabold font-mono text-rose-300 mt-0.5">
              {report.biasAndOverfitFindings.length}
            </div>
            <div className="text-[10px] font-mono text-slate-400">
              Wilson CI &amp; IS/OOS checks
            </div>
          </div>

          <div className="rounded-xl bg-[#070b16] border border-emerald-500/30 p-3">
            <div className="text-[10px] font-mono uppercase text-emerald-300">
              Rigorous Protocol
            </div>
            <div className="text-xl font-extrabold font-mono text-emerald-300 mt-0.5">
              {synth?.scorecards.find(
                (s) => s.methodologyId === "RIGOROUS_MULTI_CHECK_PROTOCOL"
              )?.accuracyPct ?? 0}
              %
            </div>
            <div className="text-[10px] font-mono text-slate-400">
              {synth?.datasetsTested ?? 0} synthetic datasets
            </div>
          </div>

          <div className="rounded-xl bg-[#070b16] border border-slate-700 p-3">
            <div className="text-[10px] font-mono uppercase text-slate-300">
              Non-Actionable Guard
            </div>
            <div className="text-sm font-extrabold font-mono text-emerald-300 mt-1.5 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              {desc?.nonActionableGuardrailPassed ? "VERIFIED" : "REVIEW"}
            </div>
            <div className="text-[10px] font-mono text-slate-400 mt-0.5">
              {report.retrievalLatencyMs} ms
            </div>
          </div>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            ["HYPOTHESES", "Hypotheses & Observations"],
            ["CONTRADICTIONS_BIAS", "Contradictions & Bias Audit"],
            ["SYNTHETIC_BENCHMARKS", "Synthetic Methodology Lab"],
            ["DESCRIPTIVE_REPORT", "Integrated Descriptive Report"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubView(key)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
              subView === key
                ? "bg-cyan-500/20 text-cyan-200 border border-cyan-400/50"
                : "bg-slate-900/90 text-slate-400 border border-slate-800 hover:text-white"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: HYPOTHESES & OBSERVATIONS */}
      {subView === "HYPOTHESES" && report && (
        <div className="space-y-3">
          {report.hypotheses.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-[#070b16] p-4 text-xs text-slate-300 font-mono">
              No live historical hypotheses loaded in current{" "}
              <strong className="text-cyan-300">{report.researchMode}</strong> view
              (databaseConnected={String(report.databaseConnected)}). Switch to the{" "}
              <strong className="text-emerald-300">Synthetic Methodology Lab</strong> tab to
              inspect offline methodology comparisons.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {report.hypotheses.map((h) => (
                <div
                  key={h.hypothesisId}
                  className="rounded-xl border border-slate-800 bg-[#070b16] p-3.5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-mono text-cyan-300 font-bold">
                        {h.hypothesisId} · {h.symbol} · {h.timeframe} · {h.sessionTag}
                      </span>
                      <h4 className="text-xs font-extrabold text-white mt-0.5">
                        {h.strategyName}
                      </h4>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold border ${uncertaintyBadgeClass(
                        h.uncertaintyLabel
                      )}`}
                    >
                      {h.uncertaintyLabel}
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    {h.statement}
                  </p>

                  <div className="grid grid-cols-3 gap-2 text-[10px] font-mono">
                    <div className="p-2 rounded-lg bg-slate-900/90 border border-slate-800">
                      <div className="text-slate-400">Sample / WR</div>
                      <div className="text-white font-bold">
                        N={h.observations.totalTrades} ({h.observations.winRatePct}%)
                      </div>
                      <div className="text-cyan-300">
                        CI [{h.observations.wilson95LowPct}–{h.observations.wilson95HighPct}%]
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-slate-900/90 border border-slate-800">
                      <div className="text-slate-400">Net PnL / PF</div>
                      <div
                        className={`font-bold ${
                          h.observations.netPnlUsd >= 0
                            ? "text-emerald-300"
                            : "text-rose-300"
                        }`}
                      >
                        ${h.observations.netPnlUsd} · PF{" "}
                        {h.observations.profitFactor ?? "∞"}
                      </div>
                      <div className="text-slate-400">
                        MaxDD ${h.observations.maxDrawdownUsd}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-slate-900/90 border border-slate-800">
                      <div className="text-slate-400">IS vs OOS Exp</div>
                      <div className="text-amber-300 font-bold">
                        ${h.observations.inSampleExpectancyUsd} → $
                        {h.observations.outOfSampleExpectancyUsd}
                      </div>
                      <div className="text-slate-400">
                        No-Top1 ${h.observations.netPnlWithoutTopTradeUsd}
                      </div>
                    </div>
                  </div>

                  <div className="text-[10px] font-mono text-slate-400 border-t border-slate-800/80 pt-2">
                    Evidence: {h.evidenceRefs.tickets.length} ticket(s) ·{" "}
                    {h.evidenceRefs.signalLinkedCount} signal-linked ·{" "}
                    {h.evidenceRefs.activeLossRulesCount} active symbol loss rules
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CONTRADICTIONS & BIAS AUDIT */}
      {subView === "CONTRADICTIONS_BIAS" && report && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-amber-400/30 bg-[#070b16] p-3.5 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-extrabold text-amber-300">
              <Scale className="w-4 h-4" />
              Contradictory Evidence &amp; Alternative Explanations (
              {report.contradictions.length})
            </div>
            {report.contradictions.length === 0 ? (
              <p className="text-xs text-slate-400 font-mono">
                No contradictory historical clusters in current dataset.
              </p>
            ) : (
              report.contradictions.map((c) => (
                <div
                  key={c.contradictionId}
                  className="rounded-lg bg-slate-900/80 border border-slate-800 p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                    <span className="text-amber-300 font-bold">
                      {c.contradictionType} · {c.strategyName}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded border ${uncertaintyBadgeClass(
                        c.uncertaintyLabel
                      )}`}
                    >
                      {c.uncertaintyLabel}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-200">{c.observationSummary}</p>
                  <ul className="list-disc list-inside text-[10px] text-slate-400 space-y-0.5">
                    {c.alternativeExplanations.map((alt, i) => (
                      <li key={i}>{alt}</li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </div>

          <div className="rounded-xl border border-rose-500/30 bg-[#070b16] p-3.5 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-extrabold text-rose-300">
              <AlertTriangle className="w-4 h-4" />
              Statistical Bias, Overfitting &amp; Sample Diagnostics (
              {report.biasAndOverfitFindings.length})
            </div>
            {report.biasAndOverfitFindings.length === 0 ? (
              <p className="text-xs text-slate-400 font-mono">
                No statistical bias flags in current scope.
              </p>
            ) : (
              report.biasAndOverfitFindings.map((b) => (
                <div
                  key={b.findingId}
                  className="rounded-lg bg-slate-900/80 border border-slate-800 p-2.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                    <span
                      className={
                        b.severity === "CRITICAL"
                          ? "text-rose-300 font-bold"
                          : b.severity === "WARN"
                            ? "text-amber-300 font-bold"
                            : "text-cyan-300 font-bold"
                      }
                    >
                      [{b.severity}] {b.category}
                    </span>
                    <span className="text-slate-400">{b.targetLabel}</span>
                  </div>
                  <div className="text-[11px] font-mono text-cyan-200">
                    {b.metricSummary}
                  </div>
                  <p className="text-[10px] text-slate-400">{b.detail}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SYNTHETIC METHODOLOGY COMPARISON LAB */}
      {subView === "SYNTHETIC_BENCHMARKS" && synth && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#070b16] border border-slate-800 p-3">
            <div className="text-xs text-slate-300">
              <strong className="text-emerald-300">Controlled Synthetic Benchmark</strong>{" "}
              (Seed <code className="text-cyan-300">{synth.seed}</code> ·{" "}
              {synth.datasetsTested} synthetic datasets)
            </div>
            <div className="flex items-center gap-1.5">
              {[2026, 4242, 9001, 1337].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setSyntheticSeed(s);
                    void runOnDemandResearch("offline_synthetic", s);
                  }}
                  className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold border transition ${
                    syntheticSeed === s
                      ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/50"
                      : "bg-slate-900 text-slate-400 border-slate-800 hover:text-white"
                  }`}
                >
                  Seed {s}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {synth.scorecards.map((sc) => (
              <div
                key={sc.methodologyId}
                className={`rounded-xl p-3 border ${
                  sc.methodologyId === "RIGOROUS_MULTI_CHECK_PROTOCOL"
                    ? "bg-emerald-500/10 border-emerald-400/50"
                    : "bg-[#070b16] border-slate-800"
                }`}
              >
                <div className="text-[11px] font-extrabold text-white">
                  {sc.methodologyName}
                </div>
                <div className="mt-1.5 flex items-baseline justify-between font-mono">
                  <span className="text-lg font-extrabold text-cyan-300">
                    {sc.accuracyPct}%
                  </span>
                  <span className="text-[10px] text-slate-400">
                    FP: {sc.falsePositives} · FN: {sc.falseNegatives}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 mt-1 leading-snug">
                  {sc.summaryNote}
                </p>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#070b16]">
            <table className="w-full text-left text-[11px] font-mono">
              <thead className="bg-slate-900/90 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="p-2.5">Synthetic Dataset</th>
                  <th className="p-2.5">Methodology</th>
                  <th className="p-2.5">Verdict</th>
                  <th className="p-2.5">Truth Match</th>
                  <th className="p-2.5">IS → OOS Exp</th>
                  <th className="p-2.5">Rationale</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {synth.evaluations.map((ev) => (
                  <tr key={`${ev.datasetId}-${ev.methodologyId}`}>
                    <td className="p-2.5 text-slate-200">{ev.datasetId}</td>
                    <td className="p-2.5 text-cyan-300">{ev.methodologyName}</td>
                    <td className="p-2.5">
                      <span
                        className={
                          ev.verdict === "PASS_HYPOTHESIS"
                            ? "text-emerald-300 font-bold"
                            : "text-amber-300 font-bold"
                        }
                      >
                        {ev.verdict}
                      </span>
                    </td>
                    <td className="p-2.5">
                      {ev.correctClassification ? (
                        <span className="text-emerald-300 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> CORRECT
                        </span>
                      ) : (
                        <span className="text-rose-300">MISCLASSIFIED</span>
                      )}
                    </td>
                    <td className="p-2.5 text-slate-300">
                      ${ev.inSampleExpectancyUsd} → ${ev.outOfSampleExpectancyUsd}
                    </td>
                    <td className="p-2.5 text-slate-400 max-w-xs">{ev.rationale}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: INTEGRATED DESCRIPTIVE REPORT */}
      {subView === "DESCRIPTIVE_REPORT" && report && reviews && desc && (
        <div className="space-y-4">
          {/* Integrated Reviews */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-xl bg-[#070b16] border border-emerald-500/30 p-3 space-y-1">
              <div className="text-[11px] font-extrabold text-emerald-300 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" /> Memory AI Review
              </div>
              <p className="text-[11px] text-slate-300">{reviews.memoryAiReview.keyNote}</p>
            </div>
            <div className="rounded-xl bg-[#070b16] border border-cyan-500/30 p-3 space-y-1">
              <div className="text-[11px] font-extrabold text-cyan-300 flex items-center gap-1.5">
                <GitCompare className="w-3.5 h-3.5" /> Market Research Review
              </div>
              <p className="text-[11px] text-slate-300">
                {reviews.marketResearchReview.keyNote}
              </p>
            </div>
            <div className="rounded-xl bg-[#070b16] border border-amber-400/30 p-3 space-y-1">
              <div className="text-[11px] font-extrabold text-amber-300 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" /> Critic AI Review
              </div>
              <p className="text-[11px] text-slate-300">{reviews.criticAiReview.keyNote}</p>
            </div>
          </div>

          {/* Educational Descriptive Report */}
          <div className="rounded-xl bg-[#070b16] border border-cyan-500/35 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-cyan-300" />
                <h4 className="text-xs sm:text-sm font-extrabold text-white">
                  {desc.title}
                </h4>
              </div>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                {desc.nonActionableGuardrailPassed
                  ? "NON-ACTIONABLE GUARDRAIL PASSED"
                  : "GUARDRAIL CHECK"}
              </span>
            </div>

            <div className="rounded-lg bg-amber-400/10 border border-amber-400/30 p-2.5 text-[11px] text-amber-200">
              {desc.educationalDisclaimer}
            </div>

            <p className="text-xs text-slate-200 leading-relaxed">{desc.executiveSummary}</p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {desc.sections.map((sec) => (
                <div
                  key={sec.sectionTitle}
                  className="rounded-lg bg-slate-900/80 border border-slate-800 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-cyan-200">
                      {sec.sectionTitle}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-mono border ${uncertaintyBadgeClass(
                        sec.uncertaintyLabel
                      )}`}
                    >
                      {sec.uncertaintyLabel}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">{sec.body}</p>
                  <div className="text-[10px] font-mono text-slate-500">
                    Refs: {sec.evidenceRefs.join(", ") || "N/A"}
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-800 pt-2.5">
              <div className="text-[10px] font-mono uppercase text-slate-400 mb-1">
                Explicit Research Limitations
              </div>
              <ul className="list-disc list-inside text-[11px] text-slate-400 space-y-0.5">
                {report.researchLimitations.map((lim, idx) => (
                  <li key={idx}>{lim}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
