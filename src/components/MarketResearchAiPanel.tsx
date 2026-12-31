"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Clock,
  Compass,
  Link2,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import type { MarketRegimeType, MarketResearchReport } from "@/types/system";

interface MarketResearchAiPanelProps {
  selectedSymbol: string;
  initialReport?: MarketResearchReport | null;
}

type ResearchSubView = "REGIMES" | "SESSIONS" | "PULLBACKS" | "QUALITY";

const REGIME_OPTIONS: Array<"ALL" | MarketRegimeType> = [
  "ALL",
  "TRENDING",
  "RANGING",
  "VOLATILE",
  "UNCERTAIN",
];

export default function MarketResearchAiPanel({
  selectedSymbol,
  initialReport,
}: MarketResearchAiPanelProps) {
  const [subView, setSubView] = useState<ResearchSubView>("REGIMES");
  const [regimeFilter, setRegimeFilter] = useState<"ALL" | MarketRegimeType>("ALL");
  const [report, setReport] = useState<MarketResearchReport | null>(initialReport ?? null);
  const [loading, setLoading] = useState<boolean>(initialReport === undefined);
  const [errorText, setErrorText] = useState<string | null>(null);

  const fetchResearch = useCallback(
    async (sym: string, reg: "ALL" | MarketRegimeType) => {
      setLoading(true);
      setErrorText(null);
      try {
        const params = new URLSearchParams();
        if (sym && sym !== "ALL") params.set("symbol", sym);
        if (reg && reg !== "ALL") params.set("regime", reg);
        params.set("limit", "45");

        const res = await fetch(
          `/api/brain/market-research?${params.toString()}`,
          { cache: "no-store" }
        );
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err?.error || `HTTP ${res.status}`);
        }
        const data = (await res.json()) as MarketResearchReport;
        setReport(data);
      } catch (err) {
        setErrorText(
          err instanceof Error
            ? err.message
            : "Market Research AI read-only query failed."
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (initialReport !== undefined && regimeFilter === "ALL") {
      if (initialReport) {
        setReport(initialReport);
        setLoading(false);
        setErrorText(null);
      }
      return;
    }
    void fetchResearch(selectedSymbol, regimeFilter);
  }, [fetchResearch, selectedSymbol, regimeFilter, initialReport]);

  const pb = report?.pullbackReversal;
  const pp = report?.profitProtectionResearch;
  const dq = report?.dataQuality;
  const rel = report?.reliabilitySummary;

  return (
    <div className="relative z-10 mt-5 rounded-2xl border border-cyan-500/35 bg-[#050a14]/95 p-4 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 pb-3.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider bg-cyan-500/20 text-cyan-300 border border-cyan-500/45">
              <Compass className="w-3.5 h-3.5" />
              PHASE 4 · MARKET RESEARCH AI ACTIVE
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-400/15 text-amber-300 border border-amber-400/35">
              HISTORICAL RESEARCH ONLY · ZERO SIGNALS · ZERO SETTING CHANGES
            </span>
          </div>
          <h3 className="text-sm sm:text-base font-extrabold text-white mt-1.5">
            Historical Market Regime, Session &amp; Pullback Research Engine
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5 max-w-3xl">
            Connected read-only to Master AI Brain and Memory AI. Classifies historical regimes,
            session volatility, reversals, and offline profit-protection sensitivity with source
            traceability and explicit{" "}
            <strong className="text-emerald-300">VERIFIED_FACT</strong>,{" "}
            <strong className="text-cyan-300">AI_INTERPRETATION</strong>, and{" "}
            <strong className="text-amber-300">UNCERTAIN_HYPOTHESIS</strong> separation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={regimeFilter}
            onChange={(e) =>
              setRegimeFilter(e.target.value as "ALL" | MarketRegimeType)
            }
            aria-label="Filter Market Research AI by regime"
            className="px-2.5 py-1.5 rounded-lg text-xs font-mono bg-slate-900 border border-slate-700 text-slate-200"
          >
            {REGIME_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt === "ALL" ? "All Regimes" : opt}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void fetchResearch(selectedSymbol, regimeFilter)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/40 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Analyzing..." : "Run Historical Research"}
          </button>
        </div>
      </div>

      {errorText && (
        <div className="px-3.5 py-2 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200">
          Market Research AI notice: {errorText}
        </div>
      )}

      {/* Genuine Research Activity & Evidence Strip */}
      <div className="rounded-xl bg-[#070d1b] border border-slate-800/90 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono">
        <div className="flex flex-wrap items-center gap-3 text-slate-300">
          <span className="inline-flex items-center gap-1.5 text-cyan-300 font-bold">
            <span
              className={`w-2 h-2 rounded-full ${
                report?.databaseConnected ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            Research Telemetry:
          </span>
          <span>
            Analyzed:{" "}
            <strong className="text-white">
              {report?.totalAnalyzedExperiences ?? 0} trades
            </strong>
          </span>
          <span>
            Evidence Coverage:{" "}
            <strong className="text-emerald-300">
              {report ? `${report.evidenceCoveragePct}%` : "—"}
            </strong>
          </span>
          <span>
            Quality Findings:{" "}
            <strong className="text-amber-300">
              {dq?.issues.length ?? 0}
            </strong>
          </span>
          <span>
            Latency:{" "}
            <strong className="text-cyan-300">
              {report?.retrievalLatencyMs ?? "—"} ms
            </strong>
          </span>
        </div>

        <span className="text-[10px] text-slate-500">
          Sources: trade_history · signals · ai_memory_experiences · ai_memory_long_term
        </span>
      </div>

      {/* Sub-Navigation */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800/80 pb-2">
        {(
          [
            {
              id: "REGIMES" as ResearchSubView,
              label: `Regime Classification (${report?.samples.length ?? 0})`,
              icon: TrendingUp,
            },
            {
              id: "SESSIONS" as ResearchSubView,
              label: `Volatility & Sessions (${report?.sessionVolatility.length ?? 0})`,
              icon: Clock,
            },
            {
              id: "PULLBACKS" as ResearchSubView,
              label: "Pullbacks & Profit Protection Research",
              icon: BarChart3,
            },
            {
              id: "QUALITY" as ResearchSubView,
              label: `Data Quality & Reliability (${dq?.issues.length ?? 0})`,
              icon: ShieldAlert,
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
                  ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                  : "bg-slate-900/70 text-slate-400 border border-slate-800 hover:text-slate-200"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* VIEW 1: HISTORICAL MARKET REGIMES & EVIDENCE SAMPLES */}
      {subView === "REGIMES" && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {(report?.regimeSummaries || []).map((rg) => (
              <div
                key={rg.regime}
                className="rounded-xl p-3 bg-[#070c18] border border-slate-800/90 space-y-1"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-extrabold text-cyan-300 font-mono">
                    {rg.regime}
                  </span>
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-slate-900 text-amber-300 border border-slate-700">
                    {rg.epistemicTag}
                  </span>
                </div>
                <div className="text-lg font-extrabold font-mono text-white">
                  {rg.count} trades
                </div>
                <div className="text-[11px] font-mono text-slate-400">
                  {rg.wins}W / {rg.losses}L ({rg.winRatePct}%) ·{" "}
                  <span
                    className={
                      rg.netPnlUsd >= 0 ? "text-emerald-300" : "text-rose-300"
                    }
                  >
                    {rg.netPnlUsd >= 0 ? "+" : "-"}${Math.abs(rg.netPnlUsd).toFixed(2)}
                  </span>
                </div>
                <div className="text-[10px] font-mono text-slate-500">
                  Avg Dur: {rg.avgDurationMinutes}m · Avg R: {rg.avgRMultiple}R
                </div>
                {rg.lowSampleWarning && (
                  <div className="text-[10px] text-amber-300 font-semibold">
                    Low-sample warning (N &lt; 3)
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
            {(report?.samples || []).map((s) => (
              <div
                key={s.tradeTicket}
                className="rounded-xl p-3 bg-[#070c18] border border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2 font-mono">
                    <span className="font-bold text-white">
                      #{s.tradeTicket} · {s.symbol} {s.side}
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[10px] bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                      {s.regime}
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300">
                      Vol: {s.volatilityTier}
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-900 text-amber-300 border border-slate-700">
                      {s.sessionTag}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-slate-400 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1">
                      <Link2 className="w-3 h-3 text-emerald-400" />
                      EMA: {s.emaAlignment} ({s.directionVsEma})
                    </span>
                    <span>RSI: {s.rsi14 ?? "—"}</span>
                    <span>SL%: {s.slDistancePct ?? "—"}%</span>
                    <span>Dur: {s.durationMinutes}m</span>
                    <span>SHA256: {s.evidence.contentSha256.slice(0, 10)}…</span>
                  </div>
                </div>

                <div className="text-right font-mono">
                  <div
                    className={`font-extrabold ${
                      s.pnlUsd >= 0 ? "text-emerald-300" : "text-rose-300"
                    }`}
                  >
                    {s.outcome} ({s.pnlUsd >= 0 ? "+" : "-"}$
                    {Math.abs(s.pnlUsd).toFixed(2)} / {s.rMultiple}R)
                  </div>
                  <div className="text-[10px] text-slate-500">
                    1R=${s.risk1RUsd.toFixed(2)} · TP=${s.plannedTp2RUsd.toFixed(2)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW 2: VOLATILITY, SESSION ANALYSIS & CONDITION COMPARISONS */}
      {subView === "SESSIONS" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {(report?.sessionVolatility || []).map((sv) => (
              <div
                key={sv.sessionTag}
                className="rounded-xl p-3.5 bg-[#070c18] border border-slate-800/90 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold font-mono text-cyan-300">
                    {sv.sessionTag}
                  </span>
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    VERIFIED_FACT
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-white font-bold">
                    {sv.totalTrades} trades ({sv.wins}W / {sv.losses}L · {sv.winRatePct}%)
                  </span>
                  <span
                    className={`font-extrabold ${
                      sv.netPnlUsd >= 0 ? "text-emerald-300" : "text-rose-300"
                    }`}
                  >
                    {sv.netPnlUsd >= 0 ? "+" : "-"}${Math.abs(sv.netPnlUsd).toFixed(2)}
                  </span>
                </div>
                <div className="text-[10px] font-mono text-slate-400">
                  Avg SL%: {sv.avgSlDistancePct ?? "—"}% · Avg Dur: {sv.avgDurationMinutes}m · Vol
                  (L:{sv.volatilityDistribution.LOW} / N:{sv.volatilityDistribution.NORMAL} / H:
                  {sv.volatilityDistribution.HIGH})
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
            <div className="text-[11px] font-bold text-slate-300">
              Historical Market Conditions vs Stored Experiences &amp; Active Rules
            </div>
            {(report?.conditionComparisons || []).map((cc) => (
              <div
                key={cc.comparisonKey}
                className="rounded-xl p-3 bg-[#070c18] border border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px]"
              >
                <div>
                  <div className="font-mono font-bold text-white">
                    {cc.symbol} · {cc.regime} · {cc.sessionTag}{" "}
                    <span className="text-amber-300">({cc.storedActiveRulesCount} active rules)</span>
                  </div>
                  <div className="text-slate-400">{cc.conditionNote}</div>
                </div>
                <div className="text-right font-mono">
                  <div
                    className={
                      cc.netPnlUsd >= 0 ? "text-emerald-300 font-bold" : "text-rose-300 font-bold"
                    }
                  >
                    {cc.wins}W/{cc.losses}L · {cc.netPnlUsd >= 0 ? "+" : "-"}$
                    {Math.abs(cc.netPnlUsd).toFixed(2)}
                  </div>
                  <div className="text-[9px] text-cyan-300">{cc.epistemicTag}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW 3: PULLBACKS, REVERSALS & OFFLINE PROFIT PROTECTION RESEARCH */}
      {subView === "PULLBACKS" && pb && pp && (
        <div className="space-y-3">
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/35 text-[11px] text-amber-200">
            <strong>Read-Only Descriptive Research Notice:</strong> {pp.descriptiveDisclaimer}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono">
            <div className="p-2.5 rounded-xl bg-[#070c18] border border-slate-800">
              <div className="text-[10px] text-slate-400">TP Hits (Full 2R)</div>
              <div className="text-sm font-bold text-emerald-300">
                {pb.tpHitCount} (+${pb.tpHitNetPnlUsd.toFixed(2)})
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#070c18] border border-slate-800">
              <div className="text-[10px] text-slate-400">Trailed-SL Wins</div>
              <div className="text-sm font-bold text-cyan-300">
                {pb.trailedSlWinCount} (+${pb.trailedSlWinNetPnlUsd.toFixed(2)})
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#070c18] border border-slate-800">
              <div className="text-[10px] text-slate-400">SL Hits (Losses)</div>
              <div className="text-sm font-bold text-rose-300">
                {pb.slHitLossCount} (-${Math.abs(pb.slHitLossNetPnlUsd).toFixed(2)})
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#070c18] border border-slate-800">
              <div className="text-[10px] text-slate-400">$10 Lock Reachability</div>
              <div className="text-sm font-bold text-amber-300">
                {pp.currentPolicyObserved.reachableTpAtOrAbove10Count}/
                {pp.currentPolicyObserved.totalTrades} ({pp.currentPolicyObserved.unreachablePct}% &lt; $10 TP)
              </div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#070c18] border border-slate-800 text-[11px] text-slate-300 space-y-1">
            <div className="font-mono text-cyan-300 font-bold">
              Observed Execution Friction &amp; Duration Profile (VERIFIED_FACT)
            </div>
            <div>
              Avg Win Duration: <strong>{pb.avgWinDurationMin}m</strong> · Avg Loss Duration:{" "}
              <strong>{pb.avgLossDurationMin}m</strong> · Observed Non-Zero SL Slippage Events:{" "}
              <strong>{pb.observedSlSlippageEvents.length}</strong>{" "}
              {pb.observedSlSlippageEvents.length > 0 &&
                `(${pb.observedSlSlippageEvents
                  .map((e) => `#${e.ticket} ${e.symbol}: ${e.slippageUsd}$`)
                  .join(", ")})`}
            </div>
            <div className="text-slate-400 italic">{pb.uncertaintyNote}</div>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-bold text-amber-300 font-mono">
              Isolated Offline Sensitivity Scenarios (UNCERTAIN_HYPOTHESIS · Descriptive Only)
            </div>
            {pp.offlineScenarios.map((sc) => (
              <div
                key={sc.scenarioId}
                className="p-3 rounded-xl bg-[#070c18] border border-slate-800/90 space-y-1.5 text-[11px]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-white">{sc.title}</span>
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-amber-400/15 text-amber-300 border border-amber-400/30">
                    {sc.epistemicTag} · {sc.slippageAssumption}
                  </span>
                </div>
                <p className="text-slate-400">{sc.assumption}</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 font-mono text-[10px]">
                  <div className="p-1.5 rounded bg-slate-900 text-slate-300">
                    Baseline: <strong>${sc.actualBaselineUsd.toFixed(2)}</strong>
                  </div>
                  <div className="p-1.5 rounded bg-slate-900 text-amber-300">
                    Fixed $10+50%: <strong>${sc.currentFixed10Usd50PctUsd.toFixed(2)}</strong>
                  </div>
                  <div className="p-1.5 rounded bg-slate-900 text-emerald-300">
                    BE @ 1.0R: <strong>${sc.breakEvenAt1RUsd.toFixed(2)}</strong>
                  </div>
                  <div className="p-1.5 rounded bg-slate-900 text-cyan-300">
                    50% R-Trail @ 1R: <strong>${sc.rTrail50PctAt1RUsd.toFixed(2)}</strong>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW 4: DATA QUALITY, CONFLICTS & EPISTEMIC SEPARATION */}
      {subView === "QUALITY" && dq && rel && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-emerald-950/20 border border-emerald-500/30">
              <div className="text-[10px] font-mono font-bold text-emerald-300">
                VERIFIED_FACT
              </div>
              <div className="text-xl font-extrabold font-mono text-white mt-0.5">
                {rel.verifiedFactsCount}
              </div>
              <div className="text-[11px] text-slate-400">
                Recorded broker prices, SL/TP distances, durations &amp; slippage
              </div>
            </div>
            <div className="p-3 rounded-xl bg-cyan-950/20 border border-cyan-500/30">
              <div className="text-[10px] font-mono font-bold text-cyan-300">
                AI_INTERPRETATION
              </div>
              <div className="text-xl font-extrabold font-mono text-white mt-0.5">
                {rel.aiInterpretationsCount}
              </div>
              <div className="text-[11px] text-slate-400">
                Deterministic regime &amp; volatility tier classifications
              </div>
            </div>
            <div className="p-3 rounded-xl bg-amber-950/20 border border-amber-400/30">
              <div className="text-[10px] font-mono font-bold text-amber-300">
                UNCERTAIN_HYPOTHESIS
              </div>
              <div className="text-xl font-extrabold font-mono text-white mt-0.5">
                {rel.uncertainHypothesesCount}
              </div>
              <div className="text-[11px] text-slate-400">
                Mixed-outcome buckets, low-N regimes &amp; offline MFE models
              </div>
            </div>
          </div>

          <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
            {dq.issues.map((iss) => (
              <div
                key={iss.issueId}
                className="p-3 rounded-xl bg-[#070c18] border border-slate-800 flex items-start justify-between gap-3"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-800 text-amber-300">
                      {iss.category}
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-900 text-cyan-300 border border-slate-700">
                      {iss.epistemicTag}
                    </span>
                    <span className="text-xs font-bold text-white">{iss.title}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">{iss.detail}</p>
                </div>
                <AlertTriangle
                  className={`w-4 h-4 shrink-0 ${
                    iss.severity === "WARN" ? "text-amber-400" : "text-cyan-400"
                  }`}
                />
              </div>
            ))}
          </div>

          <p className="text-[11px] text-slate-400 italic flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            {rel.policyNote}
          </p>
        </div>
      )}
    </div>
  );
}
