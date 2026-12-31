"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Eye,
  FlaskConical,
  Gauge,
  RefreshCw,
  Scale,
  ShieldAlert,
} from "lucide-react";
import type { CriticAiReport, CriticTargetModule } from "@/types/system";

interface CriticAiPanelProps {
  selectedSymbol: string;
  initialReport?: CriticAiReport | null;
}

type CriticSubView = "FINDINGS" | "CONFIDENCE" | "CHALLENGES" | "SIMULATIONS";

const MODULE_OPTIONS: Array<"ALL" | CriticTargetModule> = [
  "ALL",
  "MASTER_AI_BRAIN",
  "MEMORY_AI",
  "MARKET_RESEARCH_AI",
  "OFFLINE_SIMULATIONS",
];

function bandBadgeClass(band: "LOW" | "MODERATE" | "HIGH"): string {
  if (band === "HIGH") {
    return "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
  }
  if (band === "MODERATE") {
    return "bg-amber-400/20 text-amber-300 border-amber-400/40";
  }
  return "bg-rose-500/20 text-rose-300 border-rose-500/40";
}

function severityBadgeClass(sev: "CRITICAL" | "WARN" | "INFO"): string {
  if (sev === "CRITICAL") {
    return "bg-rose-500/20 text-rose-300 border-rose-500/40";
  }
  if (sev === "WARN") {
    return "bg-amber-400/20 text-amber-300 border-amber-400/40";
  }
  return "bg-cyan-500/20 text-cyan-300 border-cyan-500/40";
}

export default function CriticAiPanel({
  selectedSymbol,
  initialReport,
}: CriticAiPanelProps) {
  const [subView, setSubView] = useState<CriticSubView>("FINDINGS");
  const [moduleFilter, setModuleFilter] = useState<"ALL" | CriticTargetModule>("ALL");
  const [report, setReport] = useState<CriticAiReport | null>(initialReport ?? null);
  const [loading, setLoading] = useState<boolean>(initialReport === undefined);
  const [errorText, setErrorText] = useState<string | null>(null);

  const fetchCritic = useCallback(
    async (sym: string, targetMod: "ALL" | CriticTargetModule) => {
      setLoading(true);
      setErrorText(null);
      try {
        const params = new URLSearchParams();
        if (sym && sym !== "ALL") params.set("symbol", sym);
        if (targetMod && targetMod !== "ALL") params.set("targetModule", targetMod);
        params.set("limit", "200");

        const res = await fetch(`/api/brain/critic?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err?.error || `HTTP ${res.status}`);
        }
        const data = (await res.json()) as CriticAiReport;
        setReport(data);
      } catch (err) {
        setErrorText(
          err instanceof Error
            ? err.message
            : "Critic AI read-only audit failed."
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (initialReport !== undefined && moduleFilter === "ALL") {
      if (initialReport) {
        setReport(initialReport);
        setLoading(false);
        setErrorText(null);
      }
      return;
    }
    void fetchCritic(selectedSymbol, moduleFilter);
  }, [fetchCritic, selectedSymbol, moduleFilter, initialReport]);

  const cov = report?.coverageDistinction;
  const conf = report?.overallResearchConfidence;
  const ep = report?.epistemicBreakdown;

  return (
    <div className="relative z-10 mt-5 rounded-2xl border border-amber-400/40 bg-[#050912]/95 p-4 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 pb-3.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider bg-amber-400/20 text-amber-300 border border-amber-400/45">
              <ShieldAlert className="w-3.5 h-3.5" />
              PHASE 5 · ADVANCED CRITIC AI ACTIVE
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/35">
              INDEPENDENT SKEPTIC · READ-ONLY · ZERO SETTINGS CHANGED
            </span>
          </div>
          <h3 className="text-sm sm:text-base font-extrabold text-white mt-1.5">
            Independent AI Research Audit, Bias &amp; Counterevidence Engine
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5 max-w-3xl">
            Audits Master AI Brain, Memory AI, Market Research AI, and offline simulations for
            logical errors, overconfidence, missing data, simulation weaknesses, and{" "}
            <strong className="text-amber-300">base hash coverage vs upstream signal/lesson linkage</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={moduleFilter}
            onChange={(e) =>
              setModuleFilter(e.target.value as "ALL" | CriticTargetModule)
            }
            aria-label="Filter Critic AI by audited module"
            className="px-2.5 py-1.5 rounded-lg text-xs font-mono bg-slate-900 border border-slate-700 text-slate-200"
          >
            {MODULE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt === "ALL" ? "All Audited Modules" : opt}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void fetchCritic(selectedSymbol, moduleFilter)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-400/15 hover:bg-amber-400/25 text-amber-300 border border-amber-400/40 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Auditing..." : "Run Critic Audit"}
          </button>
        </div>
      </div>

      {errorText && (
        <div className="px-3.5 py-2 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200">
          Critic AI notice: {errorText}
        </div>
      )}

      {/* Genuine Review Telemetry Strip */}
      <div className="rounded-xl bg-[#070c18] border border-slate-800/90 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono">
        <div className="flex flex-wrap items-center gap-3 text-slate-300">
          <span className="inline-flex items-center gap-1.5 text-amber-300 font-bold">
            <span
              className={`w-2 h-2 rounded-full ${
                report?.databaseConnected ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            Critic Telemetry:
          </span>
          <span>
            Confidence:{" "}
            <strong className="text-white">
              {conf ? `${conf.score}/100 (${conf.band})` : "—"}
            </strong>
          </span>
          <span>
            Detected Issues:{" "}
            <strong className="text-amber-300">
              {report?.findings.length ?? 0}
            </strong>
          </span>
          <span>
            Base Hash Cov:{" "}
            <strong className="text-emerald-300">
              {cov ? `${cov.baseTradeAndHashPct}%` : "—"}
            </strong>
          </span>
          <span>
            Full Signal/Lesson Linkage:{" "}
            <strong className="text-cyan-300">
              {cov ? `${cov.fullEndToEndProvenancePct}%` : "—"}
            </strong>
          </span>
          <span>
            Arithmetic Parity:{" "}
            <strong
              className={
                report?.arithmeticConsistencyPassed
                  ? "text-emerald-300"
                  : "text-rose-300"
              }
            >
              {report ? (report.arithmeticConsistencyPassed ? "PASS" : "FAIL") : "—"}
            </strong>
          </span>
          <span>
            Latency:{" "}
            <strong className="text-slate-200">
              {report?.retrievalLatencyMs ?? "—"} ms
            </strong>
          </span>
        </div>

        <span className="text-[10px] text-slate-500">
          Audits: Master Brain · Memory AI · Market Research AI · Offline Sims
        </span>
      </div>

      {/* Explicit Coverage Distinction Strip (Always Visible) */}
      {cov && (
        <div className="rounded-xl p-3 bg-[#070c18] border border-cyan-500/30 space-y-1.5 text-[11px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono font-bold text-cyan-300">
              Evidence Coverage Reconciliation (VERIFIED_FACT)
            </span>
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                Base Trade &amp; SHA-256: {cov.baseTradeAndHashCount}/{cov.totalExperiences} ({cov.baseTradeAndHashPct}%)
              </span>
              <span className="px-2 py-0.5 rounded bg-amber-400/15 text-amber-300 border border-amber-400/30">
                Signal Linkage (signal_id): {cov.fullSignalLinkageCount}/{cov.totalExperiences} ({cov.fullSignalLinkagePct}%)
              </span>
              <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                Lesson Linkage (lesson_id): {cov.fullLessonLinkageCount}/{cov.totalExperiences} ({cov.fullLessonLinkagePct}%)
              </span>
            </div>
          </div>
          <p className="text-slate-300">{cov.reconciliationNote}</p>
        </div>
      )}

      {/* Sub-Navigation */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800/80 pb-2">
        {(
          [
            {
              id: "FINDINGS" as CriticSubView,
              label: `Detected Errors & Biases (${report?.findings.length ?? 0})`,
              icon: AlertOctagon,
            },
            {
              id: "CONFIDENCE" as CriticSubView,
              label: `Research Confidence (${conf?.score ?? "—"}/100)`,
              icon: Gauge,
            },
            {
              id: "CHALLENGES" as CriticSubView,
              label: `Counterevidence Challenges (${report?.counterevidenceChallenges.length ?? 0})`,
              icon: Scale,
            },
            {
              id: "SIMULATIONS" as CriticSubView,
              label: `Simulation Weaknesses & Epistemics (${report?.simulationWeaknesses.length ?? 0})`,
              icon: FlaskConical,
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
                  ? "bg-amber-400/20 text-amber-300 border border-amber-400/45"
                  : "bg-slate-900/70 text-slate-400 border border-slate-800 hover:text-slate-200"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* VIEW 1: DETECTED LOGICAL ERRORS, CONTRADICTIONS & BIASES */}
      {subView === "FINDINGS" && (
        <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
          {(report?.findings || []).map((f) => (
            <div
              key={f.findingId}
              className="rounded-xl p-3.5 bg-[#070c18] border border-slate-800/90 space-y-1.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                  <span
                    className={`px-1.5 py-0.5 rounded border font-bold ${severityBadgeClass(
                      f.severity
                    )}`}
                  >
                    {f.severity}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-800 text-amber-300">
                    {f.category}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-900 text-cyan-300 border border-slate-700">
                    {f.targetModule}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    {f.epistemicTag}
                  </span>
                </div>
                <span className="font-mono text-[10px] text-rose-300">
                  Confidence Impact: {f.confidenceImpactPoints} pts
                </span>
              </div>

              <div className="font-bold text-white">{f.title}</div>
              <p className="text-[11px] text-slate-300">
                <strong className="text-amber-300">Detected Issue:</strong> {f.detectedIssue}
              </p>
              <p className="text-[11px] text-slate-400">
                <strong className="text-cyan-300">Alternative Explanation:</strong>{" "}
                {f.alternativeExplanation}
              </p>
              <div className="text-[10px] font-mono text-slate-500">
                {f.counterevidenceSummary}
                {f.counterevidenceTickets.length > 0 &&
                  ` · Tickets: ${f.counterevidenceTickets.map((t) => `#${t}`).join(", ")}`}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* VIEW 2: EVIDENCE-BASED CONFIDENCE SCORES PER MODULE */}
      {subView === "CONFIDENCE" && conf && (
        <div className="space-y-3">
          <div className="p-3.5 rounded-xl bg-[#070c18] border border-amber-400/35 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[10px] font-mono text-amber-300 font-bold">
                OVERALL CORPUS RESEARCH CONFIDENCE
              </div>
              <div className="text-2xl font-extrabold font-mono text-white">
                {conf.score} / 100
              </div>
              <p className="text-[11px] text-slate-300 mt-1 max-w-3xl">{conf.explanation}</p>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-mono font-extrabold border ${bandBadgeClass(
                conf.band
              )}`}
            >
              {conf.band} CONFIDENCE
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {(report?.moduleReviews || []).map((mr) => (
              <div
                key={mr.moduleId}
                className="rounded-xl p-3.5 bg-[#070c18] border border-slate-800/90 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">{mr.moduleName}</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${bandBadgeClass(
                      mr.band
                    )}`}
                  >
                    {mr.score}/100 · {mr.band}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">{mr.summary}</p>
                <div className="space-y-1 pt-1 border-t border-slate-800/70">
                  {mr.scoreBreakdown.map((sb, idx) => (
                    <div
                      key={`${mr.moduleId}-${idx}`}
                      className="flex items-start justify-between gap-2 text-[10px] font-mono"
                    >
                      <span className="text-slate-300">
                        {sb.factor} <span className="text-slate-500">({sb.reason})</span>
                      </span>
                      <span
                        className={
                          sb.delta < 0 ? "text-rose-300 shrink-0" : "text-emerald-300 shrink-0"
                        }
                      >
                        {sb.delta === 0 ? "0" : sb.delta}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {report?.statisticalIntervals && report.statisticalIntervals.length > 0 && (
            <div className="rounded-xl p-3.5 bg-[#070c18] border border-slate-800/90 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-cyan-300 font-mono">
                  Wilson Score 95% Confidence Intervals (Statistical Uncertainty Calibration)
                </span>
                <span className="text-[10px] font-mono text-slate-400">
                  {report.statisticalIntervals.filter((s) => s.statisticallyUncertain).length}/
                  {report.statisticalIntervals.length} uncertain (&gt;=30pp width)
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 max-h-[180px] overflow-y-auto pr-1">
                {report.statisticalIntervals.map((si, idx) => (
                  <div
                    key={`${si.sourceType}-${si.sourceLabel}-${idx}`}
                    className="px-2.5 py-1.5 rounded bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-2 text-[10px] font-mono"
                  >
                    <span className="text-slate-200 truncate">
                      [{si.sourceType}] {si.sourceLabel} (N={si.total})
                    </span>
                    <span
                      className={
                        si.statisticallyUncertain ? "text-amber-300 shrink-0" : "text-emerald-300 shrink-0"
                      }
                    >
                      {si.observedWinRatePct}% · 95% CI [{si.wilson95LowPct}–{si.wilson95HighPct}%]
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: ALTERNATIVE EXPLANATIONS & COUNTEREVIDENCE CHALLENGES */}
      {subView === "CHALLENGES" && (
        <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
          {(report?.counterevidenceChallenges || []).map((ch) => (
            <div
              key={ch.challengeId}
              className="rounded-xl p-3.5 bg-[#070c18] border border-slate-800/90 space-y-1.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  Target: {ch.claimSource}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-300 border border-amber-400/30">
                  {ch.epistemicTag}
                </span>
              </div>
              <div className="font-bold text-white">Claim: {ch.claimStatement}</div>
              <p className="text-[11px] text-slate-300">
                <strong className="text-amber-300">Alternative Hypothesis:</strong>{" "}
                {ch.alternativeHypothesis}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono pt-1">
                <span className="text-emerald-300">
                  Supporting: {ch.supportingTickets.map((t) => `#${t}`).join(", ") || "—"}
                </span>
                <span className="text-rose-300">
                  Counterevidence: {ch.counterevidenceTickets.map((t) => `#${t}`).join(", ") || "—"}
                </span>
              </div>
              <div className="text-[11px] font-mono text-cyan-300 font-semibold">
                {ch.verdict}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* VIEW 4: SIMULATION WEAKNESSES & EPISTEMIC BREAKDOWN */}
      {subView === "SIMULATIONS" && ep && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-emerald-950/20 border border-emerald-500/30">
              <div className="text-[10px] font-mono font-bold text-emerald-300">
                VERIFIED_FACT
              </div>
              <div className="text-xl font-extrabold font-mono text-white mt-0.5">
                {ep.verifiedFactsCount}
              </div>
              <div className="text-[11px] text-slate-400">
                Raw coverage gaps, missing EMA/ATR counts &amp; slippage evidence
              </div>
            </div>
            <div className="p-3 rounded-xl bg-cyan-950/20 border border-cyan-500/30">
              <div className="text-[10px] font-mono font-bold text-cyan-300">
                AI_INTERPRETATION
              </div>
              <div className="text-xl font-extrabold font-mono text-white mt-0.5">
                {ep.aiInterpretationsCount}
              </div>
              <div className="text-[11px] text-slate-400">
                Bias detections, contradiction audits &amp; confidence weights
              </div>
            </div>
            <div className="p-3 rounded-xl bg-amber-950/20 border border-amber-400/30">
              <div className="text-[10px] font-mono font-bold text-amber-300">
                UNCERTAIN_HYPOTHESIS
              </div>
              <div className="text-xl font-extrabold font-mono text-white mt-0.5">
                {ep.uncertainHypothesesCount}
              </div>
              <div className="text-[11px] text-slate-400">
                Offline MFE simulation assumptions &amp; unverified counterfactuals
              </div>
            </div>
          </div>

          <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
            {(report?.simulationWeaknesses || []).map((sw) => (
              <div
                key={sw.scenarioId}
                className="p-3 rounded-xl bg-[#070c18] border border-slate-800 space-y-1.5 text-[11px]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                    {sw.title}
                  </span>
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-amber-400/15 text-amber-300 border border-amber-400/30">
                    {sw.epistemicTag}
                  </span>
                </div>
                <p className="text-slate-300">{sw.flawSummary}</p>
                <ul className="list-disc list-inside text-slate-400 space-y-0.5">
                  {sw.unverifiedAssumptions.map((ua, i) => (
                    <li key={i}>{ua}</li>
                  ))}
                </ul>
                <div className="text-[10px] font-mono text-emerald-300 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                  {sw.caveat}
                </div>
              </div>
            ))}
          </div>

          <p className="text-[11px] text-slate-400 italic flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            {ep.policyNote}
          </p>

          {report?.reasoningArchitecture && (
            <div className="rounded-xl p-3 bg-[#070c18] border border-cyan-500/30 space-y-2 text-[11px]">
              <div className="font-mono font-bold text-cyan-300">
                Rule-Based Validation vs Independent AI Reasoning
              </div>
              <p className="text-slate-400">{report.reasoningArchitecture.distinctionNote}</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div className="space-y-1">
                  <div className="text-[10px] font-mono text-emerald-300 font-bold">
                    RULE-BASED VALIDATION CHECKS
                  </div>
                  {report.reasoningArchitecture.ruleBasedChecks.map((rb, i) => (
                    <div key={i} className="text-[10px] font-mono text-slate-300">
                      <span className={rb.passed ? "text-emerald-300" : "text-rose-300"}>
                        [{rb.passed ? "PASS" : "FAIL"}]
                      </span>{" "}
                      {rb.checkName}: <span className="text-slate-400">{rb.detail}</span>
                    </div>
                  ))}
                </div>
                <div className="space-y-1">
                  <div className="text-[10px] font-mono text-amber-300 font-bold">
                    STATISTICAL &amp; AI REASONING AUDITS
                  </div>
                  {report.reasoningArchitecture.statisticalAndReasoningAudits.map((sa, i) => (
                    <div key={i} className="text-[10px] font-mono text-slate-300">
                      <strong className="text-amber-300">{sa.auditName}:</strong>{" "}
                      <span className="text-slate-400">{sa.outcome}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {report?.infrastructureSafetyAdvisories &&
            report.infrastructureSafetyAdvisories.length > 0 && (
              <div className="rounded-xl p-3 bg-[#070c18] border border-slate-700 space-y-1.5 text-[11px]">
                <div className="font-mono font-bold text-slate-300">
                  Separate Execution-Layer Infrastructure Advisories (Out of Phase 5 Scope)
                </div>
                {report.infrastructureSafetyAdvisories.map((adv) => (
                  <div key={adv.advisoryId} className="text-[10px] font-mono text-slate-400">
                    <span className="text-amber-300">[{adv.subsystem}]</span>{" "}
                    <strong className="text-slate-200">{adv.title}</strong> — {adv.detail}
                  </div>
                ))}
              </div>
            )}
        </div>
      )}
    </div>
  );
}
