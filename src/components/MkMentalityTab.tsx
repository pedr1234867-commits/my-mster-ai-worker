"use client";

import React, { useMemo, useState } from "react";
import {
  Brain,
  CheckCircle2,
  Filter,
  FlaskConical,
  PlusCircle,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type { AISignal, MkMentalityLesson } from "@/types/system";
import MkMasterAiBrain from "@/components/MkMasterAiBrain";

interface Props {
  lessons: MkMentalityLesson[];
  signals: AISignal[];
  onRefresh: () => Promise<void>;
  onStatusMessage: (msg: string) => void;
}

export default function MkMentalityTab({
  lessons = [],
  signals = [],
  onRefresh,
  onStatusMessage,
}: Props) {
  const [filterResult, setFilterResult] = useState<"ALL" | "LOSS" | "WIN">("ALL");
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [showAddRule, setShowAddRule] = useState(false);
  const [openTestingLabTrigger, setOpenTestingLabTrigger] = useState(0);

  const [newSymbol, setNewSymbol] = useState("XAUUSD");
  const [newSide, setNewSide] = useState<"BUY" | "SELL">("BUY");
  const [newSignature, setNewSignature] = useState("COUNTER_TREND_WEAK_RSI");
  const [newReason, setNewReason] = useState(
    "Avoid repeating counter-trend pullback entries when RSI momentum lacks institutional H1 alignment."
  );
  const [newFutureRule, setNewFutureRule] = useState(
    "Block entries when EMA20/50 alignment weakens or RSI-14 is outside clean momentum zone."
  );
  const [savingCustom, setSavingCustom] = useState(false);

  const safeLessons = useMemo(() => (Array.isArray(lessons) ? lessons : []), [lessons]);
  const safeSignals = useMemo(() => (Array.isArray(signals) ? signals : []), [signals]);

  const lossLessons = useMemo(
    () => safeLessons.filter((l) => l?.result === "LOSS"),
    [safeLessons]
  );
  const activeRules = useMemo(
    () => safeLessons.filter((l) => l?.result === "LOSS" && l?.is_active_rule),
    [safeLessons]
  );
  const winLessons = useMemo(
    () => safeLessons.filter((l) => l?.result === "WIN"),
    [safeLessons]
  );
  const activeWinPlaybooks = useMemo(
    () =>
      winLessons.filter(
        (l) =>
          Boolean(l?.is_active_rule) ||
          String(l?.mistake_signature || "").includes("WINNING_EDGE")
      ),
    [winLessons]
  );
  const blockedSignalsCount = useMemo(
    () => safeSignals.filter((s) => s?.status === "FILTERED").length,
    [safeSignals]
  );

  const filteredJournal = useMemo(() => {
    if (filterResult === "ALL") return safeLessons;
    return safeLessons.filter((l) => l?.result === filterResult);
  }, [safeLessons, filterResult]);

  async function handleToggleRule(lesson: MkMentalityLesson) {
    setTogglingId(lesson.id);
    try {
      const res = await fetch("/api/mk-mentality", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: lesson.id,
          is_active_rule: !lesson.is_active_rule,
        }),
      });
      if (res.ok) {
        onStatusMessage(
          `Mk Mentality rule [${lesson.mistake_signature}] ${
            !lesson.is_active_rule ? "ARMED" : "PAUSED"
          }.`
        );
        await onRefresh();
      }
    } finally {
      setTogglingId(null);
    }
  }

  async function handleCreateCustomRule(e: React.FormEvent) {
    e.preventDefault();
    setSavingCustom(true);
    try {
      const res = await fetch("/api/mk-mentality", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbol: newSymbol,
          side: newSide,
          mistake_signature: newSignature,
          reason_why: newReason,
          future_rule: newFutureRule,
        }),
      });
      if (res.ok) {
        onStatusMessage(
          `Armed custom Mk Mentality blocker for ${newSymbol} ${newSide} (${newSignature}).`
        );
        setShowAddRule(false);
        await onRefresh();
      }
    } finally {
      setSavingCustom(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* MK MENTALITY QUICK-ACCESS BAR FOR PHASE 13 AI TESTING LAB */}
      <div className="rounded-2xl border border-cyan-500/40 bg-gradient-to-r from-[#061124] via-[#091933] to-[#061124] px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-lg shadow-cyan-500/10">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold tracking-wider bg-cyan-500/20 text-cyan-200 border border-cyan-400/50">
            <FlaskConical className="w-3.5 h-3.5 text-cyan-300" />
            PHASE 13 · AI TESTING LAB
          </span>
          <span className="text-xs text-slate-200 font-medium">
            Interactive Offline Intelligence Lab, Module Verification &amp; System Audit
          </span>
        </div>
        <button
          type="button"
          data-testid="mk-mentality-open-testing-lab-btn"
          onClick={() => setOpenTestingLabTrigger((n) => n + 1)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-md shadow-cyan-500/25 transition"
        >
          <FlaskConical className="w-4 h-4" />
          Open Testing Lab
        </button>
      </div>

      {/* PHASE 2: MK MASTER AI BRAIN (Premium Neural Coordinator above preserved MK Mentality Vault) */}
      <MkMasterAiBrain
        lessons={safeLessons}
        openTestingLabTrigger={openTestingLabTrigger}
      />

      {/* Header & Self-Learning Summary KPIs */}
      <div className="bg-gradient-to-r from-[#0d1424] via-[#11192e] to-[#0d1424] border border-violet-500/30 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-500/15 border border-violet-500/30 text-violet-300 text-xs font-semibold mb-2">
              <Brain className="w-3.5 h-3.5" />
              SELF-LEARNING AI POST-MORTEM &amp; MISTAKE BLOCKER
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
              Mk Mentality Intelligence Vault
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-3xl">
              Every closed Exness Demo trade (<span className="text-emerald-400 font-semibold">WIN</span> or{" "}
              <span className="text-rose-400 font-semibold">LOSS</span>) is automatically dissected into{" "}
              <code className="text-cyan-300">mk_mentality_lessons</code>. Active loss signatures are checked by both{" "}
              <code className="text-cyan-300">/api/worker/analyze</code> and{" "}
              <code className="text-cyan-300">bot_worker.py</code> before any new order opens.
            </p>
          </div>

          <button
            onClick={() => setShowAddRule((v) => !v)}
            className="px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold flex items-center gap-2 transition"
          >
            <PlusCircle className="w-4 h-4" />
            {showAddRule ? "Close Custom Rule Form" : "Add Mistake Guardrail"}
          </button>
        </div>

        {/* 4 Summary Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          <div className="bg-[#080c15]/90 border border-slate-800 rounded-xl p-3.5">
            <div className="text-[11px] text-slate-400 flex items-center justify-between">
              <span>Total Lessons Learned</span>
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
            </div>
            <div className="text-2xl font-bold text-white mt-1 font-mono">
              {lessons.length}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Auto-synced from closed MT5 deals
            </div>
          </div>

          <div className="bg-[#080c15]/90 border border-rose-500/30 rounded-xl p-3.5">
            <div className="text-[11px] text-rose-300 flex items-center justify-between">
              <span>Active Mistake Blockers</span>
              <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
            </div>
            <div className="text-2xl font-bold text-rose-400 mt-1 font-mono">
              {activeRules.length}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Out of {lossLessons.length} recorded loss lesson(s)
            </div>
          </div>

          <div className="bg-[#080c15]/90 border border-emerald-500/30 rounded-xl p-3.5">
            <div className="text-[11px] text-emerald-300 flex items-center justify-between">
              <span>Active Win-Focus Rules</span>
              <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <div className="text-2xl font-bold text-emerald-400 mt-1 font-mono">
              {activeWinPlaybooks.length}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Out of {winLessons.length} winning setup(s) boosting live scans
            </div>
          </div>

          <div className="bg-[#080c15]/90 border border-amber-500/30 rounded-xl p-3.5">
            <div className="text-[11px] text-amber-300 flex items-center justify-between">
              <span>Setups Filtered Today</span>
              <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
            </div>
            <div className="text-2xl font-bold text-amber-300 mt-1 font-mono">
              {blockedSignalsCount}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Status: FILTERED (past mistake avoided)
            </div>
          </div>
        </div>

        {/* Optional Custom Guardrail Creator */}
        {showAddRule && (
          <form
            onSubmit={handleCreateCustomRule}
            className="mt-4 pt-4 border-t border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-3"
          >
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Symbol</label>
              <select
                value={newSymbol}
                onChange={(e) => setNewSymbol(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#070a12] border border-slate-700 text-xs text-white"
              >
                <option value="XAUUSD">XAUUSD</option>
                <option value="EURUSD">EURUSD</option>
                <option value="GBPUSD">GBPUSD</option>
                <option value="BTCUSD">BTCUSD</option>
                <option value="GLOBAL">GLOBAL (All Pairs)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Direction</label>
              <select
                value={newSide}
                onChange={(e) => setNewSide(e.target.value as "BUY" | "SELL")}
                className="w-full px-3 py-2 rounded-lg bg-[#070a12] border border-slate-700 text-xs text-white"
              >
                <option value="BUY">BUY</option>
                <option value="SELL">SELL</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                Mistake Signature Pattern
              </label>
              <select
                value={newSignature}
                onChange={(e) => setNewSignature(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#070a12] border border-slate-700 text-xs text-white"
              >
                <option value="COUNTER_TREND_WEAK_RSI">
                  COUNTER_TREND_WEAK_RSI (Weak RSI / EMA Conflict)
                </option>
                <option value="OVEREXTENDED_BB_CHASE">
                  OVEREXTENDED_BB_CHASE (Exhausted Bollinger Chase)
                </option>
                <option value="DEAD_ZONE_SESSION_TRAP">
                  DEAD_ZONE_SESSION_TRAP (21:00–23:59 UTC Rollover Trap)
                </option>
                <option value="LOW_CONFLUENCE_RANGE">
                  LOW_CONFLUENCE_RANGE (&lt;3/4 Strategy Confluence)
                </option>
              </select>
            </div>
            <div className="md:col-span-3 grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Why This Setup Loses (Post-Mortem Context)
                </label>
                <input
                  type="text"
                  value={newReason}
                  onChange={(e) => setNewReason(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg bg-[#070a12] border border-slate-700 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Future Prevention Rule Enforced by Bot
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newFutureRule}
                    onChange={(e) => setNewFutureRule(e.target.value)}
                    required
                    className="flex-1 px-3 py-2 rounded-lg bg-[#070a12] border border-slate-700 text-xs text-white"
                  />
                  <button
                    type="submit"
                    disabled={savingCustom}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    {savingCustom ? "Arming..." : "Arm Rule"}
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* SECTION 1: Active Loss-Avoidance Rules */}
      <div className="bg-[#0d121d] border border-rose-500/25 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-400" />
            <h3 className="text-sm font-bold text-white">
              Active Loss-Avoidance Rules (Live Bot Shield)
            </h3>
          </div>
          <span className="text-xs px-2.5 py-1 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-300 font-mono">
            {activeRules.length} Armed / {lossLessons.length} Loss Rules
          </span>
        </div>

        {lossLessons.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl">
            No loss post-mortems recorded yet — as soon as any trade closes in red, Mk Mentality extracts its pair, timeframe, session, and indicator condition and arms an automatic shield here.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {lossLessons.map((rule) => (
              <div
                key={rule.id}
                className={`rounded-xl p-4 border transition ${
                  rule.is_active_rule
                    ? "bg-rose-950/20 border-rose-500/40"
                    : "bg-[#080c14] border-slate-800 opacity-70"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 font-mono text-[11px] font-bold">
                        {rule.mistake_signature}
                      </span>
                      <span className="text-xs font-semibold text-slate-300">
                        {rule.symbol} • {rule.side}
                      </span>
                      {rule.pnl !== 0 && (
                        <span className="text-xs font-mono text-rose-400 font-semibold">
                          (${Number(rule.pnl ?? 0).toFixed(2)})
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-white font-semibold mt-2">
                      Rule: {rule.future_rule}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Learned from Ticket #{Math.abs(rule.trade_id)} ({rule.strategy_used}):{" "}
                      {rule.reason_why}
                    </p>
                  </div>

                  <button
                    onClick={() => handleToggleRule(rule)}
                    disabled={togglingId === rule.id}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition shrink-0 ${
                      rule.is_active_rule
                        ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/30"
                        : "bg-slate-800 border-slate-700 text-slate-400 hover:text-white"
                    }`}
                  >
                    {togglingId === rule.id
                      ? "..."
                      : rule.is_active_rule
                      ? "ARMED"
                      : "PAUSED"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SECTION 2: Active Win-Focus Playbooks (Confidence & Priority Boosters) */}
      <div className="bg-[#0d121d] border border-emerald-500/25 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">
              Active Win-Focus Rules (Confidence &amp; Priority Boosters)
            </h3>
          </div>
          <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-mono">
            {activeWinPlaybooks.length} Boosting / {winLessons.length} Winning Setups
          </span>
        </div>

        {winLessons.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl">
            No winning playbooks recorded yet — as soon as a trade closes in profit, Mk Mentality saves its pair, timeframe, session, and strategy here to boost future high-probability matches.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {winLessons.map((playbook) => {
              const boosting =
                Boolean(playbook.is_active_rule) ||
                String(playbook.mistake_signature || "").includes("WINNING_EDGE");
              return (
                <div
                  key={playbook.id}
                  className={`rounded-xl p-4 border transition ${
                    boosting
                      ? "bg-emerald-950/20 border-emerald-500/40"
                      : "bg-[#080c14] border-slate-800 opacity-70"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono text-[11px] font-bold">
                          {playbook.mistake_signature || "WIN_FOCUS"}
                        </span>
                        <span className="text-xs font-semibold text-slate-300">
                          {playbook.symbol} • {playbook.side}
                        </span>
                        <span className="text-xs font-mono text-emerald-400 font-semibold">
                          (+${Math.abs(Number(playbook.pnl ?? 0)).toFixed(2)})
                        </span>
                      </div>
                      <p className="text-xs text-white font-semibold mt-2">
                        Focus Rule: {playbook.future_rule}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Learned from Ticket #{Math.abs(playbook.trade_id)} ({playbook.strategy_used}):{" "}
                        {playbook.reason_why}
                      </p>
                    </div>

                    <button
                      onClick={() => handleToggleRule(playbook)}
                      disabled={togglingId === playbook.id}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition shrink-0 ${
                        playbook.is_active_rule
                          ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/30"
                          : "bg-slate-800 border-slate-700 text-slate-400 hover:text-white"
                      }`}
                    >
                      {togglingId === playbook.id
                        ? "..."
                        : playbook.is_active_rule
                        ? "BOOSTING"
                        : "PAUSED"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SECTION 3: Trade-by-Trade AI Post-Mortem Journal */}
      <div className="bg-[#0d121d] border border-slate-800 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Brain className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-bold text-white">
              Trade-by-Trade AI Post-Mortem Journal
            </h3>
          </div>

          <div className="flex items-center gap-1.5 bg-[#070a12] p-1 rounded-xl border border-slate-800">
            <Filter className="w-3.5 h-3.5 text-slate-400 ml-2 mr-1" />
            {(["ALL", "WIN", "LOSS"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilterResult(tab)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                  filterResult === tab
                    ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {filteredJournal.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            No trades match the selected filter yet.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredJournal.map((entry) => {
              const isWin = entry.result === "WIN";
              const wholeBadge = `${entry.pnl >= 0 ? "+" : ""}${Math.trunc(entry.pnl)}`;
              return (
                <div
                  key={entry.id}
                  className={`rounded-xl p-4 border ${
                    isWin
                      ? "bg-emerald-950/10 border-emerald-500/25"
                      : "bg-rose-950/15 border-rose-500/25"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold ${
                          isWin
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                            : "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                        }`}
                      >
                        {isWin ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <TrendingDown className="w-3.5 h-3.5" />
                        )}
                        {entry.result}
                      </span>

                      <span className="font-bold text-white text-sm">
                        {entry.symbol}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          entry.side === "BUY"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-rose-500/15 text-rose-300"
                        }`}
                      >
                        {entry.side}
                      </span>
                      <span className="text-xs px-2.5 py-0.5 rounded bg-slate-800 text-cyan-300 font-medium">
                        {entry.strategy_used}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        Ticket #{Math.abs(entry.trade_id)} •{" "}
                        {new Date(entry.created_at).toLocaleString()}
                      </span>
                    </div>

                    <div
                      className={`px-3 py-1 rounded-lg font-mono text-sm font-extrabold border ${
                        entry.pnl >= 0
                          ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-300"
                          : "bg-rose-500/20 border-rose-400/50 text-rose-300"
                      }`}
                    >
                      {wholeBadge} ({entry.pnl >= 0 ? "+" : "-"}$
                      {Math.abs(entry.pnl).toFixed(2)})
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3 pt-3 border-t border-slate-800/80 text-xs">
                    <div>
                      <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-400 block mb-1">
                        Exact Reason Why Trade {isWin ? "Won" : "Lost"}
                      </span>
                      <p className="text-slate-200 leading-relaxed">
                        {entry.reason_why}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] uppercase tracking-wider font-semibold text-violet-300 block mb-1">
                        Future Rule Learned ({entry.mistake_signature})
                      </span>
                      <p className="text-violet-100 leading-relaxed">
                        {entry.future_rule}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
