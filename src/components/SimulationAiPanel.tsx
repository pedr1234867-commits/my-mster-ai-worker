"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  FlaskConical,
  Layers,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type {
  SimulationAiReport,
  SimulationUncertaintyLevel,
} from "@/types/system";

interface SimulationAiPanelProps {
  initialReport?: SimulationAiReport | null;
}

type SimulationSubView =
  | "SCENARIOS_MC"
  | "STRESS_WEAKNESSES"
  | "RELIABILITY_INTEGRATION";

function uncertaintyPill(level: SimulationUncertaintyLevel): string {
  if (level === "LOW") {
    return "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
  }
  if (level === "MODERATE") {
    return "bg-amber-400/20 text-amber-300 border-amber-400/40";
  }
  return "bg-rose-500/20 text-rose-300 border-rose-500/40";
}

function calibrationPill(
  status: "ALIGNED" | "MODERATE_DRIFT" | "DIVERGENT"
): string {
  if (status === "ALIGNED") {
    return "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
  }
  if (status === "MODERATE_DRIFT") {
    return "bg-amber-400/20 text-amber-300 border-amber-400/40";
  }
  return "bg-rose-500/20 text-rose-300 border-rose-500/40";
}

export default function SimulationAiPanel({
  initialReport = null,
}: SimulationAiPanelProps) {
  const [subView, setSubView] = useState<SimulationSubView>("SCENARIOS_MC");
  const [report, setReport] = useState<SimulationAiReport | null>(initialReport);
  const [seed, setSeed] = useState<number>(2026);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (initialReport) {
      setReport(initialReport);
    }
  }, [initialReport]);

  const runOfflineSimulation = useCallback(async (chosenSeed: number) => {
    setLoading(true);
    setErrorText(null);
    try {
      const res = await fetch(
        `/api/brain/simulation?seed=${chosenSeed}&trades=60&runs=300`,
        { cache: "no-store" }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as SimulationAiReport;
      setReport(data);
    } catch (err) {
      setErrorText(
        err instanceof Error
          ? err.message
          : "Offline Simulation AI run failed."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const act = report?.activityMetrics;
  const rel = report?.reliabilityReport;
  const integ = report?.integratedModules;

  return (
    <div className="relative z-10 mt-5 rounded-2xl border border-emerald-400/40 bg-[#050912]/95 p-4 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 pb-3.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-400/45">
              <Cpu className="w-3.5 h-3.5" />
              PHASE 7 · ADVANCED SIMULATION AI ACTIVE
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/35">
              <Lock className="w-3 h-3" />
              SYNTHETIC SIMULATION ONLY · ZERO SUPABASE CALLS
            </span>
          </div>
          <h3 className="text-sm sm:text-base font-extrabold text-white mt-1.5">
            Offline Monte Carlo Simulator, Perturbation Stress Lab &amp; Reliability Auditor
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5 max-w-3xl">
            Simulates Trending, Ranging, Volatile, and Uncertain regimes using deterministic
            synthetic datasets, runs Monte Carlo bootstrap experiments, stress-tests conclusions
            under missing/contradictory data, and isolates simulated projections from verified
            historical facts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[2026, 4242, 9001, 1337].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setSeed(s);
                void runOfflineSimulation(s);
              }}
              disabled={loading}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-mono font-bold border transition ${
                seed === s
                  ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/50"
                  : "bg-slate-900 text-slate-400 border-slate-800 hover:text-white"
              }`}
            >
              Seed {s}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void runOfflineSimulation(seed)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-emerald-300 border border-emerald-500/40 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-amber-300" : ""}`} />
            {loading ? "Simulating..." : "Run Offline Simulation"}
          </button>
        </div>
      </div>

      {errorText && (
        <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs text-amber-200">
          Simulation AI notice: {errorText}
        </div>
      )}

      {/* Epistemic Boundary Banner */}
      {report && (
        <div className="rounded-xl bg-amber-400/10 border border-amber-400/35 px-3.5 py-2.5 text-[11px] text-amber-200 flex items-start gap-2">
          <Sparkles className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
          <span>{report.epistemicBoundary.distinctionStatement}</span>
        </div>
      )}

      {/* Top Activity & Validation KPI Ribbon */}
      {report && act && rel && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <div className="rounded-xl bg-[#070b16] border border-emerald-500/30 p-3">
            <div className="text-[10px] font-mono uppercase text-emerald-300">
              Completed Sims
            </div>
            <div className="text-xl font-extrabold font-mono text-white mt-0.5">
              {act.completedSimulationsCount}
            </div>
            <div className="text-[10px] font-mono text-slate-400">
              {act.totalSyntheticTradesSimulated} synthetic trades
            </div>
          </div>

          <div className="rounded-xl bg-[#070b16] border border-cyan-500/30 p-3">
            <div className="text-[10px] font-mono uppercase text-cyan-300">
              Monte Carlo Runs
            </div>
            <div className="text-xl font-extrabold font-mono text-cyan-300 mt-0.5">
              {act.totalMonteCarloRuns}
            </div>
            <div className="text-[10px] font-mono text-slate-400">
              Seed {report.query.seed} · {report.retrievalLatencyMs} ms
            </div>
          </div>

          <div className="rounded-xl bg-[#070b16] border border-amber-400/30 p-3">
            <div className="text-[10px] font-mono uppercase text-amber-300">
              Stress Survival
            </div>
            <div className="text-xl font-extrabold font-mono text-amber-300 mt-0.5">
              {act.stressTestsSurvived}/{act.stressTestsExecuted}
            </div>
            <div className="text-[10px] font-mono text-slate-400">
              Perturbation checks
            </div>
          </div>

          <div className="rounded-xl bg-[#070b16] border border-rose-500/30 p-3">
            <div className="text-[10px] font-mono uppercase text-rose-300">
              Weaknesses Found
            </div>
            <div className="text-xl font-extrabold font-mono text-rose-300 mt-0.5">
              {act.detectedWeaknessesCount}
            </div>
            <div className="text-[10px] font-mono text-slate-400">
              Tail &amp; overfit risks
            </div>
          </div>

          <div className="rounded-xl bg-[#070b16] border border-slate-700 p-3">
            <div className="text-[10px] font-mono uppercase text-slate-300">
              Sim Reliability
            </div>
            <div className="text-xl font-extrabold font-mono text-white mt-0.5">
              {rel.overallReliabilityScore}/100
            </div>
            <div className="text-[10px] font-mono text-amber-300">
              {rel.reliabilityBand} · DB={String(report.databaseContacted)}
            </div>
          </div>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            ["SCENARIOS_MC", "Regime Scenarios & Monte Carlo"],
            ["STRESS_WEAKNESSES", "Stress Tests & Weaknesses"],
            ["RELIABILITY_INTEGRATION", "Integrated Reviews & Reliability Report"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubView(key)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
              subView === key
                ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/50"
                : "bg-slate-900/90 text-slate-400 border border-slate-800 hover:text-white"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: REGIME SCENARIOS & MONTE CARLO */}
      {subView === "SCENARIOS_MC" && report && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {report.regimeScenarios.map((sc) => {
            const exp = sc.expectedVsObserved.expectedTheoretical;
            const obs = sc.expectedVsObserved.observedSimulated;
            const div = sc.expectedVsObserved.divergence;
            const mc = sc.monteCarlo;
            return (
              <div
                key={sc.scenarioId}
                className="rounded-xl border border-slate-800 bg-[#070b16] p-3.5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-mono text-emerald-300 font-bold">
                      {sc.scenarioId} · {sc.dataOrigin}
                    </span>
                    <h4 className="text-xs font-extrabold text-white mt-0.5">
                      {sc.title}
                    </h4>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold border ${calibrationPill(
                        div.calibrationStatus
                      )}`}
                    >
                      {div.calibrationStatus}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold border ${uncertaintyPill(
                        sc.uncertaintyLevel
                      )}`}
                    >
                      UNCERTAINTY: {sc.uncertaintyLevel}
                    </span>
                  </div>
                </div>

                <p className="text-[11px] text-slate-300 leading-relaxed">
                  {sc.description}
                </p>

                <div className="grid grid-cols-3 gap-2 text-[10px] font-mono">
                  <div className="p-2 rounded-lg bg-slate-900/90 border border-slate-800">
                    <div className="text-slate-400">Expected vs Obs WR</div>
                    <div className="text-white font-bold">
                      {exp.expectedWinRatePct}% → {obs.observedWinRatePct}%
                    </div>
                    <div className="text-cyan-300">
                      CI [{obs.wilson95LowPct}–{obs.wilson95HighPct}%]
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-900/90 border border-slate-800">
                    <div className="text-slate-400">Expected vs Obs $/Tr</div>
                    <div className="text-amber-300 font-bold">
                      ${exp.expectedExpectancyUsd} → ${obs.observedExpectancyUsd}
                    </div>
                    <div className="text-slate-400">
                      Net ${obs.observedNetPnlUsd}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-900/90 border border-slate-800">
                    <div className="text-slate-400">MC ({mc.iterations} runs)</div>
                    <div
                      className={`font-bold ${
                        mc.p05NetPnlUsd >= 0 ? "text-emerald-300" : "text-rose-300"
                      }`}
                    >
                      P05 ${mc.p05NetPnlUsd} / P95 ${mc.p95NetPnlUsd}
                    </div>
                    <div className="text-slate-400">
                      Loss Prob {mc.probabilityOfLossPct}%
                    </div>
                  </div>
                </div>

                <div className="text-[10px] font-mono text-slate-400 border-t border-slate-800/80 pt-2">
                  Median MaxDD: ${mc.medianMaxDrawdownUsd} · P95 MaxDD: $
                  {mc.p95MaxDrawdownUsd} · Missing telemetry:{" "}
                  {sc.missingTelemetryCount}/{sc.sampleCount}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: STRESS TESTS & DETECTED WEAKNESSES */}
      {subView === "STRESS_WEAKNESSES" && report && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-amber-400/30 bg-[#070b16] p-3.5 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-extrabold text-amber-300">
              <Activity className="w-4 h-4" />
              Missing-Data, Contradiction &amp; Tail Perturbation Tests (
              {report.stressTests.length})
            </div>
            {report.stressTests.map((st) => (
              <div
                key={st.stressId}
                className="rounded-lg bg-slate-900/80 border border-slate-800 p-2.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                  <span className="text-white font-bold">{st.title}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded border font-bold ${
                      st.conclusionSurvived
                        ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                        : "bg-rose-500/20 text-rose-300 border-rose-500/40"
                    }`}
                  >
                    {st.conclusionSurvived ? "SURVIVED" : "COLLAPSED"} · Fragility{" "}
                    {st.fragilityScore}/100
                  </span>
                </div>
                <p className="text-[10px] text-slate-400">
                  {st.perturbationDescription}
                </p>
                <div className="text-[10px] font-mono text-cyan-200">
                  Expectancy: ${st.baselineExpectancyUsd} → $
                  {st.stressedExpectancyUsd}/tr · MaxDD ${st.stressedMaxDrawdownUsd}
                </div>
                {st.failureReason && (
                  <div className="text-[10px] text-rose-300">{st.failureReason}</div>
                )}
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-rose-500/30 bg-[#070b16] p-3.5 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-extrabold text-rose-300">
              <AlertTriangle className="w-4 h-4" />
              Detected Statistical Weaknesses &amp; Overfitting (
              {report.weaknesses.length})
            </div>
            {report.weaknesses.map((w) => (
              <div
                key={w.weaknessId}
                className="rounded-lg bg-slate-900/80 border border-slate-800 p-2.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                  <span
                    className={
                      w.severity === "CRITICAL"
                        ? "text-rose-300 font-bold"
                        : w.severity === "WARN"
                          ? "text-amber-300 font-bold"
                          : "text-cyan-300 font-bold"
                    }
                  >
                    [{w.severity}] {w.category}
                  </span>
                  <span className="text-slate-400">{w.targetScenario}</span>
                </div>
                <div className="text-[11px] font-mono text-cyan-200">
                  {w.metricSummary}
                </div>
                <p className="text-[10px] text-slate-400">{w.detail}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: INTEGRATED MODULES & RELIABILITY REPORT */}
      {subView === "RELIABILITY_INTEGRATION" && report && rel && integ && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="rounded-xl bg-[#070b16] border border-emerald-500/30 p-3 space-y-1">
              <div className="text-[11px] font-extrabold text-emerald-300 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" /> Memory AI
              </div>
              <p className="text-[10px] text-slate-300">{integ.memoryAi.note}</p>
            </div>
            <div className="rounded-xl bg-[#070b16] border border-cyan-500/30 p-3 space-y-1">
              <div className="text-[11px] font-extrabold text-cyan-300 flex items-center gap-1.5">
                <FlaskConical className="w-3.5 h-3.5" /> Market Research
              </div>
              <p className="text-[10px] text-slate-300">
                {integ.marketResearchAi.note}
              </p>
            </div>
            <div className="rounded-xl bg-[#070b16] border border-amber-400/30 p-3 space-y-1">
              <div className="text-[11px] font-extrabold text-amber-300 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5" /> Critic AI
              </div>
              <p className="text-[10px] text-slate-300">{integ.criticAi.note}</p>
            </div>
            <div className="rounded-xl bg-[#070b16] border border-cyan-400/30 p-3 space-y-1">
              <div className="text-[11px] font-extrabold text-cyan-200 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" /> Strategy Research
              </div>
              <p className="text-[10px] text-slate-300">
                {integ.strategyResearchAi.note}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-[#070b16] border border-emerald-500/35 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
              <h4 className="text-xs sm:text-sm font-extrabold text-white">
                {rel.title}
              </h4>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                <ShieldCheck className="w-3.5 h-3.5" />
                {rel.nonActionableGuardrailPassed
                  ? "NON-ACTIONABLE GUARDRAIL PASSED"
                  : "GUARDRAIL CHECK"}
              </span>
            </div>

            <p className="text-xs text-slate-200 leading-relaxed">
              {rel.executiveSummary}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {rel.sections.map((sec) => (
                <div
                  key={sec.sectionTitle}
                  className="rounded-lg bg-slate-900/80 border border-slate-800 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-emerald-300">
                      {sec.sectionTitle}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-mono border ${uncertaintyPill(
                        sec.uncertaintyLevel
                      )}`}
                    >
                      {sec.uncertaintyLevel}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    {sec.body}
                  </p>
                  <div className="text-[10px] font-mono text-slate-500">
                    Refs: {sec.syntheticRefs.join(", ")}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
