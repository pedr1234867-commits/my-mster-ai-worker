"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FlaskConical,
  GraduationCap,
  Layers,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type {
  LearningAiReport,
  LearningEpistemicCategory,
} from "@/types/system";

interface LearningAiPanelProps {
  selectedSymbol: string;
  initialReport?: LearningAiReport | null;
}

type LearningSubView =
  | "PROPOSED_LESSONS"
  | "MISTAKES_CONTRADICTIONS"
  | "OUTDATED_SYNTHETIC_REPORT";

function epistemicBadge(cat: LearningEpistemicCategory): string {
  if (cat === "VERIFIED_FACT") {
    return "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
  }
  if (cat === "INTERPRETATION") {
    return "bg-cyan-500/20 text-cyan-300 border-cyan-500/40";
  }
  return "bg-amber-400/20 text-amber-300 border-amber-400/40";
}

export default function LearningAiPanel({
  selectedSymbol,
  initialReport = null,
}: LearningAiPanelProps) {
  const [subView, setSubView] = useState<LearningSubView>("PROPOSED_LESSONS");
  const [report, setReport] = useState<LearningAiReport | null>(initialReport);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const inFlightRef = useRef<boolean>(false);

  useEffect(() => {
    if (initialReport) {
      setReport(initialReport);
    }
  }, [initialReport]);

  const fetchLearning = useCallback(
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
        const res = await fetch(`/api/brain/learning?${params.toString()}`, {
          cache: "no-store",
          signal: AbortSignal.timeout(15_000),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err?.error || `HTTP ${res.status}`);
        }
        const data = (await res.json()) as LearningAiReport;
        setReport(data);
      } catch (err) {
        setErrorText(
          err instanceof Error
            ? err.message
            : "Read-only Learning AI query failed — preserving last loaded report."
        );
      } finally {
        inFlightRef.current = false;
        setLoading(false);
      }
    },
    [selectedSymbol]
  );

  const assess = report?.overallAssessment;
  const lessons = report?.proposedLessons ?? [];
  const mistakes = report?.recurringMistakes ?? [];
  const contradictions = report?.contradictoryObservations ?? [];
  const outdated = report?.outdatedKnowledge ?? [];
  const syntheticTests = report?.unseenSyntheticTests ?? [];
  const integ = report?.integratedModules;
  const roReport = report?.readOnlyReport;

  return (
    <div className="relative z-10 mt-5 rounded-2xl border border-emerald-400/40 bg-[#050912]/95 p-4 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 pb-3.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-400/45">
              <GraduationCap className="w-3.5 h-3.5" />
              PHASE 8 · ADVANCED LEARNING AI ACTIVE
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-400/15 text-amber-300 border border-amber-400/40">
              <Lock className="w-3 h-3" />
              PROPOSED LESSONS READ-ONLY · ZERO AUTO-ACTIVATION
            </span>
          </div>
          <h3 className="text-sm sm:text-base font-extrabold text-white mt-1.5">
            Evidence-Based Learning Evaluator, Contradiction &amp; Knowledge Decay Auditor
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5 max-w-3xl">
            Synthesizes Master Brain, Memory AI, Market Research AI, Critic AI, Strategy Research
            AI, and Simulation AI into separate read-only educational lessons. Distinguishes{" "}
            <strong className="text-emerald-300">VERIFIED_FACT</strong>,{" "}
            <strong className="text-cyan-300">INTERPRETATION</strong>, and{" "}
            <strong className="text-amber-300">UNCERTAIN_HYPOTHESIS</strong> and validates on unseen
            synthetic datasets offline without modifying any trading strategy or active rule.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchLearning("OFFLINE_SYNTHETIC_ONLY", false)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border border-emerald-400/40 transition disabled:opacity-50"
          >
            <FlaskConical className="w-3.5 h-3.5" />
            Run Unseen Synthetic Offline
          </button>
          <button
            type="button"
            onClick={() => void fetchLearning("LIVE_AND_SYNTHETIC", true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-slate-900 hover:bg-slate-800 text-cyan-200 border border-cyan-500/35 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-amber-300" : ""}`} />
            {loading ? "Evaluating..." : "Refresh Learning Audit"}
          </button>
        </div>
      </div>

      {errorText && (
        <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-100 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
          <span>{errorText}</span>
        </div>
      )}

      {/* Top KPI Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-2.5">
        <div className="rounded-xl bg-[#070b16]/90 border border-emerald-500/30 p-3">
          <div className="text-[10px] font-mono uppercase text-emerald-300">
            Evidence Score
          </div>
          <div className="text-xl font-black font-mono text-white mt-0.5">
            {assess ? `${assess.evidenceScore}/100` : "—"}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            {assess?.confidenceBand ?? "—"} band
          </div>
        </div>

        <div className="rounded-xl bg-[#070b16]/90 border border-amber-400/30 p-3">
          <div className="text-[10px] font-mono uppercase text-amber-300">
            Uncertainty Score
          </div>
          <div className="text-xl font-black font-mono text-amber-300 mt-0.5">
            {assess ? `${assess.uncertaintyScore}/100` : "—"}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            Higher = less certain
          </div>
        </div>

        <div className="rounded-xl bg-[#070b16]/90 border border-cyan-500/30 p-3">
          <div className="text-[10px] font-mono uppercase text-cyan-300">
            Proposed Lessons
          </div>
          <div className="text-xl font-black font-mono text-white mt-0.5">
            {lessons.length}
          </div>
          <div className="text-[10px] text-emerald-400 font-mono">
            Auto-Activate: BLOCKED
          </div>
        </div>

        <div className="rounded-xl bg-[#070b16]/90 border border-rose-500/30 p-3">
          <div className="text-[10px] font-mono uppercase text-rose-300">
            Mistakes / Contr.
          </div>
          <div className="text-xl font-black font-mono text-white mt-0.5">
            {mistakes.length} / {contradictions.length}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            Recurring / Opposing
          </div>
        </div>

        <div className="rounded-xl bg-[#070b16]/90 border border-slate-700 p-3">
          <div className="text-[10px] font-mono uppercase text-slate-300">
            Outdated Items
          </div>
          <div className="text-xl font-black font-mono text-amber-200 mt-0.5">
            {outdated.length}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            Freshness: {assess ? `${assess.knowledgeFreshnessPct}%` : "—"}
          </div>
        </div>

        <div className="rounded-xl bg-[#070b16]/90 border border-emerald-500/30 p-3">
          <div className="text-[10px] font-mono uppercase text-emerald-300">
            Unseen Synthetic
          </div>
          <div className="text-xl font-black font-mono text-emerald-300 mt-0.5">
            {syntheticTests.filter((t) => t.passed).length}/{syntheticTests.length}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            Guardrail: {roReport?.nonActionableGuardrailPassed ? "PASS" : "CHECK"}
          </div>
        </div>
      </div>

      {/* Epistemic Breakdown Pill Bar */}
      {report?.epistemicBreakdown && (
        <div className="rounded-xl bg-[#070b16]/85 border border-slate-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded border bg-emerald-500/15 text-emerald-300 border-emerald-500/35">
              VERIFIED_FACT: {report.epistemicBreakdown.verifiedFactsCount}
            </span>
            <span className="px-2 py-0.5 rounded border bg-cyan-500/15 text-cyan-300 border-cyan-500/35">
              INTERPRETATION: {report.epistemicBreakdown.interpretationsCount}
            </span>
            <span className="px-2 py-0.5 rounded border bg-amber-400/15 text-amber-300 border-amber-400/35">
              UNCERTAIN_HYPOTHESIS: {report.epistemicBreakdown.uncertainHypothesesCount}
            </span>
          </div>
          <span className="text-slate-400 text-[10px]">
            Mode: {report.researchMode} · Latency: {report.retrievalLatencyMs}ms
          </span>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSubView("PROPOSED_LESSONS")}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
            subView === "PROPOSED_LESSONS"
              ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/50"
              : "bg-slate-900/70 text-slate-400 border-slate-800 hover:text-white"
          }`}
        >
          1. Proposed Lessons ({lessons.length})
        </button>
        <button
          type="button"
          onClick={() => setSubView("MISTAKES_CONTRADICTIONS")}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
            subView === "MISTAKES_CONTRADICTIONS"
              ? "bg-amber-400/20 text-amber-200 border-amber-400/50"
              : "bg-slate-900/70 text-slate-400 border-slate-800 hover:text-white"
          }`}
        >
          2. Recurring Mistakes ({mistakes.length}) &amp; Contradictions ({contradictions.length})
        </button>
        <button
          type="button"
          onClick={() => setSubView("OUTDATED_SYNTHETIC_REPORT")}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
            subView === "OUTDATED_SYNTHETIC_REPORT"
              ? "bg-cyan-500/20 text-cyan-200 border-cyan-400/50"
              : "bg-slate-900/70 text-slate-400 border-slate-800 hover:text-white"
          }`}
        >
          3. Outdated Knowledge ({outdated.length}), Unseen Synthetic &amp; Report
        </button>
      </div>

      {/* View 1: Proposed Read-Only Lessons */}
      {subView === "PROPOSED_LESSONS" && (
        <div className="space-y-3">
          {lessons.length === 0 ? (
            <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-400">
              No proposed read-only lessons generated for the current filter.
            </div>
          ) : (
            lessons.map((lesson) => (
              <div
                key={lesson.lessonId}
                className="rounded-xl bg-[#070b16]/90 border border-slate-800 p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <BookOpen className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="text-xs sm:text-sm font-bold text-white">
                      {lesson.title}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${epistemicBadge(
                        lesson.epistemicCategory
                      )}`}
                    >
                      {lesson.epistemicCategory}
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-900 text-amber-300 border border-amber-400/35">
                    {lesson.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono">
                  <div className="px-2.5 py-1.5 rounded bg-slate-900/70 border border-slate-800">
                    Evidence: <strong className="text-emerald-300">{lesson.evidenceAssessment.evidenceScore}/100</strong>
                  </div>
                  <div className="px-2.5 py-1.5 rounded bg-slate-900/70 border border-slate-800">
                    Uncertainty: <strong className="text-amber-300">{lesson.evidenceAssessment.uncertaintyScore}/100</strong>
                  </div>
                  <div className="px-2.5 py-1.5 rounded bg-slate-900/70 border border-slate-800">
                    Wilson 95% Width: <strong className="text-cyan-300">{lesson.evidenceAssessment.wilson95WidthPct}%</strong>
                  </div>
                  <div className="px-2.5 py-1.5 rounded bg-slate-900/70 border border-slate-800">
                    Sample: <strong className="text-white">{lesson.evidenceAssessment.sampleAdequacy}</strong>
                  </div>
                </div>

                <p className="text-xs text-emerald-200/90 leading-relaxed">
                  {lesson.verifiedFactBasis}
                </p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {lesson.educationalLessonText}
                </p>
                <p className="text-[11px] text-amber-200/80 leading-relaxed">
                  {lesson.contradictionsAndLimitations}
                </p>
              </div>
            ))
          )}
        </div>
      )}

      {/* View 2: Recurring Mistakes & Contradictions */}
      {subView === "MISTAKES_CONTRADICTIONS" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2.5">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              Recurring Demo Mistake Clusters ({mistakes.length})
            </h4>
            {mistakes.length === 0 ? (
              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-400">
                No multi-loss clusters detected in current filter.
              </div>
            ) : (
              mistakes.map((m) => (
                <div
                  key={m.mistakeId}
                  className="rounded-xl bg-[#070b16]/90 border border-rose-500/25 p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">
                      {m.symbol} {m.side} · {m.strategyName}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono border ${epistemicBadge(
                        m.epistemicCategory
                      )}`}
                    >
                      {m.epistemicCategory}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-400">
                    {m.lossCount}L / {m.winCount}W · Evidence {m.evidenceScore}/100 · Uncertainty{" "}
                    {m.uncertaintyScore}/100
                  </div>
                  <p className="text-[11px] text-emerald-200">{m.observedFact}</p>
                  <p className="text-[11px] text-slate-300">{m.interpretation}</p>
                  <p className="text-[11px] text-amber-200/85">{m.hypothesisCaveat}</p>
                </div>
              ))
            )}
          </div>

          <div className="space-y-2.5">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" />
              Contradictory Observations ({contradictions.length})
            </h4>
            {contradictions.length === 0 ? (
              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-400">
                No contradictory observations flagged.
              </div>
            ) : (
              contradictions.map((c) => (
                <div
                  key={c.contradictionId}
                  className="rounded-xl bg-[#070b16]/90 border border-amber-400/25 p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{c.title}</span>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-900 text-cyan-300 border border-cyan-500/30">
                      {c.sourceModule}
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-200/90">A: {c.evidenceA}</p>
                  <p className="text-[11px] text-rose-200/90">B: {c.evidenceB}</p>
                  <p className="text-[11px] text-slate-300">{c.educationalNote}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* View 3: Outdated Knowledge, Unseen Synthetic Validation & Read-Only Report */}
      {subView === "OUTDATED_SYNTHETIC_REPORT" && (
        <div className="space-y-4">
          {/* Unseen Synthetic Generalization Tests */}
          <div className="space-y-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <FlaskConical className="w-4 h-4" />
              Isolated Unseen Synthetic Generalization Validation ({syntheticTests.length})
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {syntheticTests.map((t) => (
                <div
                  key={t.datasetId}
                  className="rounded-xl bg-[#070b16]/90 border border-emerald-500/30 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{t.datasetLabel}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-extrabold ${
                        t.passed
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                          : "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                      }`}
                    >
                      {t.passed ? "PASS" : "FAIL"}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-400">
                    Seed {t.seed} · N={t.unseenSampleSize} · Calibration {t.calibrationScorePct}% ·
                    Overfit Gap {t.overfitGapPct}%
                  </div>
                  <p className="text-[11px] text-slate-300">{t.summary}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Outdated Knowledge Audit */}
          <div className="space-y-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Layers className="w-4 h-4" />
              Outdated Knowledge &amp; Provenance Decay ({outdated.length})
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {outdated.map((o) => (
                <div
                  key={o.itemId}
                  className="rounded-xl bg-[#070b16]/90 border border-slate-800 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{o.label}</span>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-amber-400/15 text-amber-300 border border-amber-400/35">
                      {o.staleReason}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-400">
                    Table: {o.sourceTable} · Age: {o.ageDays}d · Uncertainty: {o.uncertaintyScore}/100
                  </div>
                  <p className="text-[11px] text-slate-300">{o.reviewNote}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Cross-Module Integration & Read-Only Report */}
          {integ && roReport && (
            <div className="rounded-xl bg-[#070b16]/95 border border-cyan-500/30 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  {roReport.title}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                  <CheckCircle2 className="w-3 h-3" />
                  Guardrail: {roReport.nonActionableGuardrailPassed ? "NON-ACTIONABLE VERIFIED" : "FAILED"}
                </span>
              </div>
              <p className="text-xs text-slate-300">{roReport.executiveSummary}</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] text-slate-300">
                <div className="p-2.5 rounded bg-slate-900/70 border border-slate-800">
                  <strong className="text-amber-300">Master Brain:</strong> {integ.masterBrain.note}
                </div>
                <div className="p-2.5 rounded bg-slate-900/70 border border-slate-800">
                  <strong className="text-emerald-300">Memory AI:</strong> {integ.memoryAi.note}
                </div>
                <div className="p-2.5 rounded bg-slate-900/70 border border-slate-800">
                  <strong className="text-cyan-300">Market Research AI:</strong> {integ.marketResearchAi.note}
                </div>
                <div className="p-2.5 rounded bg-slate-900/70 border border-slate-800">
                  <strong className="text-amber-300">Critic AI:</strong> {integ.criticAi.note}
                </div>
                <div className="p-2.5 rounded bg-slate-900/70 border border-slate-800">
                  <strong className="text-cyan-300">Strategy Research AI:</strong> {integ.strategyResearchAi.note}
                </div>
                <div className="p-2.5 rounded bg-slate-900/70 border border-slate-800">
                  <strong className="text-emerald-300">Simulation AI:</strong> {integ.simulationAi.note}
                </div>
              </div>
              <div className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>{integ.crossModuleSynthesis}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
