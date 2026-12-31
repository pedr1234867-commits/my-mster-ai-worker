"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Lock,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import type {
  AiCouncilReport,
  CouncilMemberStance,
  CouncilVerdict,
} from "@/types/system";

interface AiCouncilPanelProps {
  selectedSymbol: string;
  initialReport?: AiCouncilReport | null;
}

type CouncilSubView =
  | "MEMBERS_CONSENSUS"
  | "CHALLENGES_DISAGREEMENTS"
  | "UNSEEN_REPORT";

function verdictBadge(verdict: CouncilVerdict): string {
  if (verdict === "EVIDENCE_SUPPORTED_RESEARCH") {
    return "bg-emerald-500/20 text-emerald-300 border-emerald-500/45";
  }
  if (verdict === "PARTIAL_CONSENSUS_WITH_CAVEATS") {
    return "bg-amber-400/20 text-amber-200 border-amber-400/45";
  }
  return "bg-rose-500/20 text-rose-200 border-rose-500/45";
}

function stanceBadge(stance: CouncilMemberStance): string {
  if (stance === "RELIABLE_EVIDENCE") {
    return "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
  }
  if (stance === "CAUTIOUS_MIXED") {
    return "bg-cyan-500/20 text-cyan-300 border-cyan-500/40";
  }
  if (stance === "CHALLENGE_WEAK_EVIDENCE") {
    return "bg-amber-400/20 text-amber-300 border-amber-400/40";
  }
  if (stance === "INSUFFICIENT_EVIDENCE") {
    return "bg-rose-500/20 text-rose-300 border-rose-500/40";
  }
  return "bg-slate-800 text-slate-400 border-slate-700";
}

export default function AiCouncilPanel({
  selectedSymbol,
  initialReport = null,
}: AiCouncilPanelProps) {
  const [subView, setSubView] = useState<CouncilSubView>("MEMBERS_CONSENSUS");
  const [report, setReport] = useState<AiCouncilReport | null>(initialReport);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const inFlightRef = useRef<boolean>(false);

  useEffect(() => {
    if (initialReport) {
      setReport(initialReport);
    }
  }, [initialReport]);

  const fetchCouncil = useCallback(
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
        const res = await fetch(`/api/brain/council?${params.toString()}`, {
          cache: "no-store",
          signal: AbortSignal.timeout(15_000),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err?.error || `HTTP ${res.status}`);
        }
        const data = (await res.json()) as AiCouncilReport;
        setReport(data);
      } catch (err) {
        setErrorText(
          err instanceof Error
            ? err.message
            : "AI Council deliberation request failed — preserving last loaded consensus."
        );
      } finally {
        inFlightRef.current = false;
        setLoading(false);
      }
    },
    [selectedSymbol]
  );

  const cons = report?.consensus;
  const members = report?.memberAssessments ?? [];
  const challenges = report?.challenges ?? [];
  const disagreements = report?.disagreements ?? [];
  const unseen = report?.unseenSyntheticTests ?? [];
  const rpt = report?.researchReport;

  return (
    <div className="relative z-10 mt-5 rounded-2xl border border-amber-400/45 bg-[#050912]/95 p-4 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 pb-3.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider bg-amber-400/20 text-amber-300 border border-amber-400/45">
              <Users className="w-3.5 h-3.5" />
              PHASE 9 · ADVANCED AI COUNCIL ACTIVE
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
              <Lock className="w-3 h-3" />
              EVIDENCE-WEIGHTED · NO BLIND AGREEMENT · READ-ONLY
            </span>
          </div>
          <h3 className="text-sm sm:text-base font-extrabold text-white mt-1.5">
            Multi-Agent Research Review &amp; Consensus Deliberation Board
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5 max-w-3xl">
            Convenes Master Brain, Memory AI, Market Research AI, Critic AI, Strategy Research AI,
            Simulation AI, and Learning AI for independent evaluation, counterevidence challenges,
            disagreement scoring, and automatic{" "}
            <strong className="text-amber-300">INSUFFICIENT EVIDENCE</strong> protection.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchCouncil("OFFLINE_SYNTHETIC_ONLY", false)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-amber-400/15 hover:bg-amber-400/25 text-amber-200 border border-amber-400/40 transition disabled:opacity-50"
          >
            <FlaskConical className="w-3.5 h-3.5" />
            Run Offline Deliberation Tests
          </button>
          <button
            type="button"
            onClick={() => void fetchCouncil("LIVE_AND_SYNTHETIC", true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-slate-900 hover:bg-slate-800 text-cyan-200 border border-cyan-500/35 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-amber-300" : ""}`} />
            {loading ? "Deliberating..." : "Reconvene AI Council"}
          </button>
        </div>
      </div>

      {errorText && (
        <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-100 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
          <span>{errorText}</span>
        </div>
      )}

      {/* Verdict Banner */}
      {cons && (
        <div className="rounded-xl bg-[#070b16]/90 border border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Scale className="w-4 h-4 text-amber-300" />
              <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                Council Verdict:
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-extrabold border ${verdictBadge(
                  cons.verdict
                )}`}
              >
                {cons.verdict}
              </span>
            </div>
            <p className="text-xs text-slate-300">{cons.summary}</p>
          </div>
          <div className="text-[11px] font-mono text-slate-400">
            Active: <strong className="text-white">{cons.activeModulesCount}/7</strong> · Challenges:{" "}
            <strong className="text-amber-300">{challenges.length}</strong> · Disagreements:{" "}
            <strong className="text-rose-300">{disagreements.length}</strong>
          </div>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-2.5">
        <div className="rounded-xl bg-[#070b16]/90 border border-amber-400/30 p-3">
          <div className="text-[10px] font-mono uppercase text-amber-300">
            Weighted Consensus
          </div>
          <div className="text-xl font-black font-mono text-white mt-0.5">
            {cons ? `${cons.evidenceWeightedScore}/100` : "—"}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">Provenance-weighted</div>
        </div>

        <div className="rounded-xl bg-[#070b16]/90 border border-rose-500/30 p-3">
          <div className="text-[10px] font-mono uppercase text-rose-300">
            Uncertainty
          </div>
          <div className="text-xl font-black font-mono text-amber-300 mt-0.5">
            {cons ? `${cons.consensusUncertaintyScore}/100` : "—"}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">Gate ceiling: 72</div>
        </div>

        <div className="rounded-xl bg-[#070b16]/90 border border-cyan-500/30 p-3">
          <div className="text-[10px] font-mono uppercase text-cyan-300">
            Disagreement
          </div>
          <div className="text-xl font-black font-mono text-cyan-300 mt-0.5">
            {cons ? `${cons.disagreementScorePct}%` : "—"}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            {disagreements.length} active split(s)
          </div>
        </div>

        <div className="rounded-xl bg-[#070b16]/90 border border-emerald-500/30 p-3">
          <div className="text-[10px] font-mono uppercase text-emerald-300">
            Modules Seated
          </div>
          <div className="text-xl font-black font-mono text-emerald-300 mt-0.5">
            {cons ? `${cons.activeModulesCount}/7` : "—"}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            {cons?.unavailableModulesCount ?? 0} unavailable
          </div>
        </div>

        <div className="rounded-xl bg-[#070b16]/90 border border-slate-700 p-3">
          <div className="text-[10px] font-mono uppercase text-slate-300">
            Blind Agreement
          </div>
          <div className="text-xl font-black font-mono text-emerald-300 mt-0.5">
            {cons?.blindAgreementRiskDetected ? "FLAGGED" : "BLOCKED"}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">Anti-bias enforced</div>
        </div>

        <div className="rounded-xl bg-[#070b16]/90 border border-emerald-500/30 p-3">
          <div className="text-[10px] font-mono uppercase text-emerald-300">
            Unseen Scenarios
          </div>
          <div className="text-xl font-black font-mono text-emerald-300 mt-0.5">
            {unseen.filter((t) => t.passed).length}/{unseen.length}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            Guardrail: {rpt?.nonActionableGuardrailPassed ? "PASS" : "CHECK"}
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSubView("MEMBERS_CONSENSUS")}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
            subView === "MEMBERS_CONSENSUS"
              ? "bg-amber-400/20 text-amber-200 border-amber-400/50"
              : "bg-slate-900/70 text-slate-400 border-slate-800 hover:text-white"
          }`}
        >
          1. Independent Module Assessments ({members.length})
        </button>
        <button
          type="button"
          onClick={() => setSubView("CHALLENGES_DISAGREEMENTS")}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
            subView === "CHALLENGES_DISAGREEMENTS"
              ? "bg-rose-500/20 text-rose-200 border-rose-400/50"
              : "bg-slate-900/70 text-slate-400 border-slate-800 hover:text-white"
          }`}
        >
          2. Challenges ({challenges.length}) &amp; Disagreements ({disagreements.length})
        </button>
        <button
          type="button"
          onClick={() => setSubView("UNSEEN_REPORT")}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
            subView === "UNSEEN_REPORT"
              ? "bg-cyan-500/20 text-cyan-200 border-cyan-400/50"
              : "bg-slate-900/70 text-slate-400 border-slate-800 hover:text-white"
          }`}
        >
          3. Unseen Deliberation Tests ({unseen.length}) &amp; Council Report
        </button>
      </div>

      {/* View 1: Independent Module Assessments */}
      {subView === "MEMBERS_CONSENSUS" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {members.map((m) => (
            <div
              key={m.moduleId}
              className="rounded-xl bg-[#070b16]/90 border border-slate-800 p-3.5 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-extrabold text-white">
                    {m.moduleName}
                  </span>
                  <span className="ml-2 text-[10px] font-mono text-slate-400">
                    {m.phaseLabel}
                  </span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${stanceBadge(
                    m.stance
                  )}`}
                >
                  {m.stance}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-[10px] font-mono">
                <div className="px-2 py-1 rounded bg-slate-900/80 border border-slate-800">
                  Weight: <strong className="text-amber-300">{m.evidenceWeight.toFixed(2)}</strong>
                </div>
                <div className="px-2 py-1 rounded bg-slate-900/80 border border-slate-800">
                  Evidence: <strong className="text-emerald-300">{m.rawEvidenceScore}/100</strong>
                </div>
                <div className="px-2 py-1 rounded bg-slate-900/80 border border-slate-800">
                  Uncertainty: <strong className="text-rose-300">{m.uncertaintyScore}/100</strong>
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                {m.independentConclusion}
              </p>

              {m.verifiedFactsCited.length > 0 && (
                <div className="text-[11px] text-emerald-200/85 space-y-0.5">
                  {m.verifiedFactsCited.map((f, i) => (
                    <div key={i}>• {f}</div>
                  ))}
                </div>
              )}

              {m.challengesRaised.length > 0 && (
                <div className="text-[11px] text-amber-200/85 space-y-0.5">
                  {m.challengesRaised.map((c, i) => (
                    <div key={i}>⚑ {c}</div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* View 2: Challenges & Disagreements */}
      {subView === "CHALLENGES_DISAGREEMENTS" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2.5">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              Cross-Module Counterevidence Challenges ({challenges.length})
            </h4>
            {challenges.length === 0 ? (
              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-400">
                No counterevidence challenges raised.
              </div>
            ) : (
              challenges.map((c) => (
                <div
                  key={c.challengeId}
                  className="rounded-xl bg-[#070b16]/90 border border-amber-400/25 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                    <span className="font-bold text-amber-300">{c.challengerModule}</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-900 text-slate-300 border border-slate-700">
                      {c.severity} · {c.epistemicTag}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">{c.counterevidence}</p>
                </div>
              ))
            )}
          </div>

          <div className="space-y-2.5">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" />
              Transparent Disagreement Log ({disagreements.length})
            </h4>
            {disagreements.length === 0 ? (
              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-400">
                No inter-module stance disagreements flagged.
              </div>
            ) : (
              disagreements.map((d) => (
                <div
                  key={d.disagreementId}
                  className="rounded-xl bg-[#070b16]/90 border border-rose-500/25 p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{d.topic}</span>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-rose-500/15 text-rose-300 border border-rose-500/35">
                      {d.severity}
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-200/90">Side A: {d.sideA}</p>
                  <p className="text-[11px] text-amber-200/90">Side B: {d.sideB}</p>
                  <p className="text-[11px] text-slate-400">{d.unresolvedReason}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* View 3: Unseen Deliberation Tests & Read-Only Report */}
      {subView === "UNSEEN_REPORT" && (
        <div className="space-y-4">
          <div className="space-y-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <FlaskConical className="w-4 h-4" />
              Offline Unseen Council Deliberation Validation ({unseen.length})
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {unseen.map((t) => (
                <div
                  key={t.scenarioId}
                  className="rounded-xl bg-[#070b16]/90 border border-emerald-500/30 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{t.scenarioLabel}</span>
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
                  <div className="text-[10px] font-mono text-slate-400">
                    Verdict: {t.observedVerdict} · Active: {t.activeModulesCount}/7 · Score:{" "}
                    {t.evidenceWeightedScore}
                  </div>
                  <p className="text-[11px] text-slate-300">{t.summary}</p>
                </div>
              ))}
            </div>
          </div>

          {rpt && (
            <div className="rounded-xl bg-[#070b16]/95 border border-amber-400/35 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  {rpt.title}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                  <CheckCircle2 className="w-3 h-3" />
                  Guardrail: {rpt.nonActionableGuardrailPassed ? "NON-ACTIONABLE VERIFIED" : "CHECK"}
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
                      <span className="text-[9px] font-mono text-cyan-300">{sec.epistemicTag}</span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">{sec.body}</p>
                  </div>
                ))}
              </div>
              {cons && (
                <div className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Anti-Bias Checks: {cons.antiConfirmationBiasChecks.join(" · ")}</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
