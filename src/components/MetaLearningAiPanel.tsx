"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Cpu,
  FlaskConical,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { MetaLearningAiReport } from "@/types/system";

interface MetaLearningAiPanelProps {
  selectedSymbol: string;
  initialReport?: MetaLearningAiReport | null;
}

type MetaSubView =
  | "MODULES_BIASES"
  | "BENCHMARKS_AUDITS"
  | "METHODOLOGIES_REPORT";

function riskBadge(risk: "LOW" | "MODERATE" | "HIGH"): string {
  if (risk === "LOW") return "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
  if (risk === "MODERATE") return "bg-amber-400/20 text-amber-300 border-amber-400/40";
  return "bg-rose-500/20 text-rose-300 border-rose-500/40";
}

export default function MetaLearningAiPanel({
  selectedSymbol,
  initialReport = null,
}: MetaLearningAiPanelProps) {
  const [subView, setSubView] = useState<MetaSubView>("MODULES_BIASES");
  const [report, setReport] = useState<MetaLearningAiReport | null>(initialReport);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const inFlightRef = useRef<boolean>(false);

  useEffect(() => {
    if (initialReport) {
      setReport(initialReport);
    }
  }, [initialReport]);

  const fetchMetaAudit = useCallback(
    async (
      mode: "LIVE_AND_SYNTHETIC" | "OFFLINE_SYNTHETIC_ONLY",
      forceRefresh = false
    ) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      setLoading(true);
      setErrorText(null);
      try {
        const params = new URLSearchParams();
        if (selectedSymbol && selectedSymbol !== "ALL") {
          params.set("symbol", selectedSymbol);
        }
        params.set("mode", mode);
        if (forceRefresh) params.set("force", "1");
        const res = await fetch(`/api/brain/meta-learning?${params.toString()}`, {
          cache: "no-store",
          signal: AbortSignal.timeout(15_000),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err?.error || `HTTP ${res.status}`);
        }
        const data = (await res.json()) as MetaLearningAiReport;
        setReport(data);
      } catch (err) {
        setErrorText(
          err instanceof Error
            ? err.message
            : "Meta-Learning AI audit failed — preserving last loaded report."
        );
      } finally {
        inFlightRef.current = false;
        setLoading(false);
      }
    },
    [selectedSymbol]
  );

  const meta = report?.overallMetaAssessment;
  const evals = report?.moduleEvaluations ?? [];
  const biases = report?.reasoningErrorsAndBiases ?? [];
  const benches = report?.benchmarkComparison ?? [];
  const audits = report?.outdatedAndIneffectiveMethods ?? [];
  const alt = report?.alternativeMethodologies;
  const rpt = report?.transparentImprovementReport;

  return (
    <div className="relative z-10 mt-5 rounded-2xl border border-cyan-400/45 bg-[#050912]/95 p-4 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 pb-3.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider bg-cyan-500/20 text-cyan-300 border border-cyan-400/45">
              <Cpu className="w-3.5 h-3.5" />
              PHASE 10 · ADVANCED META-LEARNING AI ACTIVE
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
              <Lock className="w-3 h-3" />
              SELF-MODIFICATION BLOCKED · OFFLINE BENCHMARKED · READ-ONLY
            </span>
          </div>
          <h3 className="text-sm sm:text-base font-extrabold text-white mt-1.5">
            Meta-Cognitive Research Quality Auditor &amp; Methodology Benchmark Lab
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5 max-w-3xl">
            Evaluates how all Phase 2–9 modules learn and reason, surfaces repeated reasoning
            errors, statistical biases, and overconfidence, compares previous vs current research
            quality offline, and benchmarks alternative learning methods on unseen synthetic
            datasets without self-modification or rule activation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchMetaAudit("OFFLINE_SYNTHETIC_ONLY", false)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border border-cyan-400/40 transition disabled:opacity-50"
          >
            <FlaskConical className="w-3.5 h-3.5" />
            Run Offline Methodology Benchmark
          </button>
          <button
            type="button"
            onClick={() => void fetchMetaAudit("LIVE_AND_SYNTHETIC", true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-slate-900 hover:bg-slate-800 text-amber-200 border border-amber-400/35 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-cyan-300" : ""}`} />
            {loading ? "Auditing..." : "Refresh Meta-Learning Audit"}
          </button>
        </div>
      </div>

      {errorText && (
        <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-100 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
          <span>{errorText}</span>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-2.5">
        <div className="rounded-xl bg-[#070b16]/90 border border-cyan-500/30 p-3">
          <div className="text-[10px] font-mono uppercase text-cyan-300">
            Meta-Quality Score
          </div>
          <div className="text-xl font-black font-mono text-white mt-0.5">
            {meta ? `${meta.metaQualityScore}/100` : "—"}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            {meta ? `${meta.evaluatedModulesCount}/8 modules` : "—"}
          </div>
        </div>

        <div className="rounded-xl bg-[#070b16]/90 border border-rose-500/30 p-3">
          <div className="text-[10px] font-mono uppercase text-rose-300">
            Meta Uncertainty
          </div>
          <div className="text-xl font-black font-mono text-amber-300 mt-0.5">
            {meta ? `${meta.uncertaintyScore}/100` : "—"}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">Uninflated calibration</div>
        </div>

        <div className="rounded-xl bg-[#070b16]/90 border border-emerald-500/30 p-3">
          <div className="text-[10px] font-mono uppercase text-emerald-300">
            Benchmark Delta
          </div>
          <div className="text-xl font-black font-mono text-emerald-300 mt-0.5">
            {meta ? `${meta.benchmarkDeltaPct >= 0 ? "+" : ""}${meta.benchmarkDeltaPct}` : "—"}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            {meta ? `${meta.previousBaselineAvgScore} → ${meta.currentPipelineAvgScore}` : "Prev → Curr"}
          </div>
        </div>

        <div className="rounded-xl bg-[#070b16]/90 border border-amber-400/30 p-3">
          <div className="text-[10px] font-mono uppercase text-amber-300">
            Errors &amp; Biases
          </div>
          <div className="text-xl font-black font-mono text-amber-300 mt-0.5">
            {biases.length}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            {audits.length} outdated/ineffective
          </div>
        </div>

        <div className="rounded-xl bg-[#070b16]/90 border border-cyan-500/30 p-3">
          <div className="text-[10px] font-mono uppercase text-cyan-300">
            Unseen Datasets
          </div>
          <div className="text-xl font-black font-mono text-cyan-300 mt-0.5">
            {alt ? `${alt.unseenDatasetResults.filter((r) => r.passed).length}/${alt.unseenDatasetResults.length}` : "—"}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            {alt ? `${alt.scorecards.length} methods tested` : "Offline benchmark"}
          </div>
        </div>

        <div className="rounded-xl bg-[#070b16]/90 border border-emerald-500/30 p-3">
          <div className="text-[10px] font-mono uppercase text-emerald-300">
            Safety Locks
          </div>
          <div className="text-xl font-black font-mono text-emerald-300 mt-0.5">
            {rpt?.nonActionableGuardrailPassed ? "LOCKED" : "CHECK"}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">No self-modify/rules</div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSubView("MODULES_BIASES")}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
            subView === "MODULES_BIASES"
              ? "bg-cyan-500/20 text-cyan-200 border-cyan-400/50"
              : "bg-slate-900/70 text-slate-400 border-slate-800 hover:text-white"
          }`}
        >
          1. Module Learning Audits ({evals.length}) &amp; Biases ({biases.length})
        </button>
        <button
          type="button"
          onClick={() => setSubView("BENCHMARKS_AUDITS")}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
            subView === "BENCHMARKS_AUDITS"
              ? "bg-amber-400/20 text-amber-200 border-amber-400/50"
              : "bg-slate-900/70 text-slate-400 border-slate-800 hover:text-white"
          }`}
        >
          2. Prev vs Current Benchmarks ({benches.length}) &amp; Outdated Methods ({audits.length})
        </button>
        <button
          type="button"
          onClick={() => setSubView("METHODOLOGIES_REPORT")}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
            subView === "METHODOLOGIES_REPORT"
              ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/50"
              : "bg-slate-900/70 text-slate-400 border-slate-800 hover:text-white"
          }`}
        >
          3. Alternative Methodologies (Unseen) &amp; Improvement Report
        </button>
      </div>

      {/* View 1: Module Evaluations + Integrated Feedback + Biases */}
      {subView === "MODULES_BIASES" && (
        <div className="space-y-4">
          {report?.integratedFeedback && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5 text-[11px]">
              <div className="p-3 rounded-xl bg-[#070b16]/90 border border-amber-400/30">
                <div className="font-mono font-bold text-amber-300">Critic AI Feedback</div>
                <p className="text-slate-300 mt-1">{report.integratedFeedback.criticFeedback}</p>
              </div>
              <div className="p-3 rounded-xl bg-[#070b16]/90 border border-emerald-400/30">
                <div className="font-mono font-bold text-emerald-300">Simulation AI Feedback</div>
                <p className="text-slate-300 mt-1">{report.integratedFeedback.simulationFeedback}</p>
              </div>
              <div className="p-3 rounded-xl bg-[#070b16]/90 border border-emerald-400/30">
                <div className="font-mono font-bold text-emerald-300">Learning AI Feedback</div>
                <p className="text-slate-300 mt-1">{report.integratedFeedback.learningFeedback}</p>
              </div>
              <div className="p-3 rounded-xl bg-[#070b16]/90 border border-amber-400/30">
                <div className="font-mono font-bold text-amber-300">AI Council Feedback</div>
                <p className="text-slate-300 mt-1">{report.integratedFeedback.councilFeedback}</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {evals.map((m) => (
              <div
                key={m.moduleId}
                className="rounded-xl bg-[#070b16]/90 border border-slate-800 p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-extrabold text-white">{m.moduleName}</span>
                    <span className="ml-2 text-[10px] font-mono text-slate-400">
                      {m.phaseLabel}
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${riskBadge(
                      m.overconfidenceRisk
                    )}`}
                  >
                    Overconf. Risk: {m.overconfidenceRisk}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-[10px] font-mono">
                  <div className="px-2 py-1 rounded bg-slate-900/80 border border-slate-800">
                    Quality: <strong className="text-cyan-300">{m.learningQualityScore}/100</strong>
                  </div>
                  <div className="px-2 py-1 rounded bg-slate-900/80 border border-slate-800">
                    Discipline: <strong className="text-emerald-300">{m.evidenceDisciplineScore}/100</strong>
                  </div>
                  <div className="px-2 py-1 rounded bg-slate-900/80 border border-slate-800">
                    Uncertainty: <strong className="text-amber-300">{m.uncertaintyScore}/100</strong>
                  </div>
                </div>
                <p className="text-xs text-slate-300">{m.howItLearnsAndReasons}</p>
                {m.statisticalBiasesDetected.length > 0 && (
                  <div className="text-[11px] text-amber-200/85 space-y-0.5">
                    {m.statisticalBiasesDetected.map((b, i) => (
                      <div key={i}>⚑ {b}</div>
                    ))}
                  </div>
                )}
                {m.learningWeaknesses.length > 0 && (
                  <div className="text-[11px] text-slate-400 space-y-0.5">
                    {m.learningWeaknesses.map((w, i) => (
                      <div key={i}>• {w}</div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {biases.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                Detected Reasoning Errors, Statistical Biases &amp; Overconfidence ({biases.length})
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {biases.map((f) => (
                  <div
                    key={f.findingId}
                    className="rounded-xl bg-[#070b16]/90 border border-amber-400/30 p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                      <span className="font-bold text-amber-300">{f.category}</span>
                      <span className="text-slate-400">
                        {f.severity} · Unc: {f.uncertaintyScore}/100
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{f.detail}</p>
                    <div className="text-[10px] font-mono text-slate-500">
                      Evidence: {f.evidenceRef}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* View 2: Previous vs Current Benchmarks & Outdated/Ineffective Methods */}
      {subView === "BENCHMARKS_AUDITS" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2.5">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4" />
              Previous Baseline vs Current Research Pipeline
            </h4>
            {benches.map((b) => (
              <div
                key={b.benchmarkId}
                className="rounded-xl bg-[#070b16]/90 border border-slate-800 p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">{b.benchmarkName}</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                      b.improved
                        ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                        : "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                    }`}
                  >
                    {b.previousBaselineScore} → {b.currentPipelineScore} ({b.deltaScore >= 0 ? "+" : ""}
                    {b.deltaScore})
                  </span>
                </div>
                <p className="text-[11px] text-slate-300">{b.note}</p>
                <div className="text-[10px] font-mono text-slate-500">
                  Evidence: {b.verifiableEvidenceRef}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-2.5">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-rose-300">
              Outdated Knowledge, Contradictions &amp; Ineffective Methods ({audits.length})
            </h4>
            {audits.map((a) => (
              <div
                key={a.auditId}
                className="rounded-xl bg-[#070b16]/90 border border-rose-500/25 p-3.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                  <span className="font-bold text-rose-300">{a.auditType}</span>
                  <span className="text-slate-400">
                    {a.sourceModule} · Unc: {a.uncertaintyScore}/100
                  </span>
                </div>
                <div className="text-xs font-bold text-white">{a.title}</div>
                <p className="text-[11px] text-slate-300">{a.readOnlyReviewNote}</p>
                <div className="text-[10px] font-mono text-slate-500">
                  Evidence: {a.evidenceRef}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* View 3: Alternative Methodologies & Transparent Report */}
      {subView === "METHODOLOGIES_REPORT" && (
        <div className="space-y-4">
          {alt && (
            <div className="space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <FlaskConical className="w-4 h-4" />
                Alternative Learning Methodologies Evaluated on Unseen Synthetic Datasets (Seed{" "}
                {alt.seed})
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {alt.scorecards.map((s) => (
                  <div
                    key={s.methodologyId}
                    className={`rounded-xl p-3.5 border space-y-1.5 ${
                      s.methodologyId === alt.bestMethodologyId
                        ? "bg-emerald-500/10 border-emerald-400/50"
                        : "bg-[#070b16]/90 border-slate-800"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">{s.methodologyName}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-900 text-cyan-300 border border-slate-700">
                        {s.accuracyPct}% Acc · {s.overconfidenceFalsePositives} FP
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300">{s.summary}</p>
                    <div className="text-[10px] font-mono text-slate-400">
                      Verdict: <strong className="text-white">{s.verdict}</strong> · Calibration
                      Penalty: {s.calibrationPenalty}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {rpt && (
            <div className="rounded-xl bg-[#070b16]/95 border border-cyan-400/35 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  {rpt.title}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                  <CheckCircle2 className="w-3 h-3" />
                  Guardrail: {rpt.nonActionableGuardrailPassed ? "SELF-MODIFY BLOCKED" : "CHECK"}
                </span>
              </div>
              <p className="text-xs text-slate-300">{rpt.executiveSummary}</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {rpt.sections.map((sec, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-white">{sec.sectionTitle}</span>
                      <span className="text-[9px] font-mono text-cyan-300">
                        {sec.epistemicTag} · Unc {sec.uncertaintyScore}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">{sec.body}</p>
                  </div>
                ))}
              </div>
              <div className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span>{report?.epistemicBreakdown.policyNote}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
