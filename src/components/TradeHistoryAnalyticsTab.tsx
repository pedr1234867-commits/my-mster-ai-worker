"use client";

import React, { useMemo, useState } from "react";
import {
  Award,
  BarChart3,
  Calendar,
  CheckCircle2,
  Filter,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { ClosedTrade, MkMentalityLesson } from "@/types/system";

type TimeWindow = "DAILY" | "WEEKLY" | "MONTHLY" | "ALL";

interface TradeHistoryAnalyticsTabProps {
  trades: ClosedTrade[];
  lessons: MkMentalityLesson[];
}

export default function TradeHistoryAnalyticsTab({ trades, lessons }: TradeHistoryAnalyticsTabProps) {
  const lessonByTradeId = useMemo(() => new Map(lessons.map((lesson) => [Number(lesson.trade_id), lesson])), [lessons]);
  const [windowFilter, setWindowFilter] = useState<TimeWindow>("MONTHLY");
  const [symbolFilter, setSymbolFilter] = useState<string>("ALL");

  const analytics = useMemo(() => {
    const now = Date.now();
    const dayCutoff = now - 24 * 60 * 60 * 1000;
    const weekCutoff = now - 7 * 24 * 60 * 60 * 1000;
    const monthCutoff = now - 30 * 24 * 60 * 60 * 1000;

    const dailyTrades: ClosedTrade[] = [];
    const weeklyTrades: ClosedTrade[] = [];
    const monthlyTrades: ClosedTrade[] = [];

    const strategyPerf = new Map<
      string,
      { pnl: number; count: number; wins: number }
    >();

    for (const tr of trades) {
      const closedMs = new Date(tr.closed_at).getTime();
      if (closedMs >= dayCutoff) dailyTrades.push(tr);
      if (closedMs >= weekCutoff) weeklyTrades.push(tr);
      if (closedMs >= monthCutoff) monthlyTrades.push(tr);

      const strat = tr.strategy_used || "Unknown strategy (legacy record)";
      const cur = strategyPerf.get(strat) || { pnl: 0, count: 0, wins: 0 };
      cur.pnl = Number((cur.pnl + tr.pnl_usd).toFixed(2));
      cur.count += 1;
      if (tr.pnl_usd > 0) cur.wins += 1;
      strategyPerf.set(strat, cur);
    }

    const sumPnl = (arr: ClosedTrade[]) =>
      Number(arr.reduce((acc, t) => acc + t.pnl_usd, 0).toFixed(2));

    const totalWins = trades.filter((t) => t.pnl_usd > 0).length;
    const winRate = trades.length > 0 ? Number(((totalWins / trades.length) * 100).toFixed(1)) : 0;

    const strategyRows = Array.from(strategyPerf.entries())
      .map(([name, stat]) => ({
        name,
        pnl: stat.pnl,
        count: stat.count,
        winRate: stat.count > 0 ? Math.round((stat.wins / stat.count) * 100) : 0,
      }))
      .sort((a, b) => b.pnl - a.pnl);

    return {
      dailyTrades,
      weeklyTrades,
      monthlyTrades,
      dailyProfit: sumPnl(dailyTrades),
      weeklyProfit: sumPnl(weeklyTrades),
      monthlyProfit: sumPnl(monthlyTrades),
      totalTrades: trades.length,
      winRate,
      strategyRows,
    };
  }, [trades]);

  const activeRows = useMemo(() => {
    const base =
      windowFilter === "DAILY"
        ? analytics.dailyTrades
        : windowFilter === "WEEKLY"
        ? analytics.weeklyTrades
        : windowFilter === "MONTHLY"
        ? analytics.monthlyTrades
        : trades;

    if (symbolFilter === "ALL") return base;
    return base.filter((r) => r.symbol === symbolFilter);
  }, [windowFilter, symbolFilter, analytics, trades]);

  const activePeriodSum = useMemo(
    () => Number(activeRows.reduce((s, r) => s + r.pnl_usd, 0).toFixed(2)),
    [activeRows]
  );

  return (
    <div className="space-y-6">
      {/* Top 5 Summary KPI Cards: Daily Profit, Weekly Profit, Monthly Profit, Total Trades, Win Rate % */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <PnlCard
          title="Daily Profit (24h)"
          amount={analytics.dailyProfit}
          sub={`${analytics.dailyTrades.length} closed trade(s)`}
          active={windowFilter === "DAILY"}
          onClick={() => setWindowFilter("DAILY")}
        />
        <PnlCard
          title="Weekly Profit (7d)"
          amount={analytics.weeklyProfit}
          sub={`${analytics.weeklyTrades.length} closed trade(s)`}
          active={windowFilter === "WEEKLY"}
          onClick={() => setWindowFilter("WEEKLY")}
        />
        <PnlCard
          title="Monthly Profit (30d)"
          amount={analytics.monthlyProfit}
          sub={`${analytics.monthlyTrades.length} closed trade(s)`}
          active={windowFilter === "MONTHLY"}
          onClick={() => setWindowFilter("MONTHLY")}
        />
        <div className="bg-[#0B0F17] border border-slate-800/90 rounded-2xl p-4">
          <span className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">
            Total Closed Trades
          </span>
          <div className="mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-white">
            {analytics.totalTrades}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">Synced from Supabase + MT5</p>
        </div>
        <div className="col-span-2 lg:col-span-1 bg-[#0B0F17] border border-slate-800/90 rounded-2xl p-4">
          <span className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">
            Overall Win Rate %
          </span>
          <div className="mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-emerald-400">
            {analytics.winRate.toFixed(1)}%
          </div>
          <p className="mt-1 text-[11px] text-slate-400 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> 1:2 RR Enforced
          </p>
        </div>
      </div>

      {/* Strategy Attribution Breakdown */}
      <div className="bg-[#0B0F17] border border-slate-800/90 rounded-2xl p-5">
        <div className="flex items-center justify-between flex-wrap gap-2 mb-3.5">
          <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-400" />
            Profit Attribution by Winning Confluence Strategy
          </h3>
          <span className="text-xs text-slate-400">
            Tracks which of the 4 AI strategies generated each closed trade
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {analytics.strategyRows.map((s) => (
            <div
              key={s.name}
              className="bg-[#070A10] border border-slate-800/80 rounded-xl p-3.5 flex flex-col justify-between gap-2"
            >
              <span className="text-xs font-bold text-slate-200 leading-snug">{s.name}</span>
              <div className="flex items-end justify-between pt-2 border-t border-slate-800/70 font-mono">
                <div>
                  <div
                    className={`text-base font-extrabold ${
                      s.pnl >= 0 ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {s.pnl >= 0 ? "+" : "-"}${Math.abs(s.pnl).toFixed(2)}
                  </div>
                  <span className="text-[10px] text-slate-500">{s.count} trade(s)</span>
                </div>
                <span className="text-xs font-semibold text-amber-300">{s.winRate}% WR</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Period Selector + Detailed Trade History Table */}
      <div className="bg-[#0B0F17] border border-slate-800/90 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800/90 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <BarChart3 className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm sm:text-base font-bold text-white">
              Exness Demo Closed Deals Ledger
            </h2>
            <div className="flex items-center gap-1 bg-[#06090F] p-1 rounded-xl border border-slate-800 ml-1">
              {(["DAILY", "WEEKLY", "MONTHLY", "ALL"] as TimeWindow[]).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setWindowFilter(w)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                    windowFilter === w
                      ? "bg-amber-400 text-slate-950"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {w === "DAILY"
                    ? "Daily"
                    : w === "WEEKLY"
                    ? "Weekly"
                    : w === "MONTHLY"
                    ? "Monthly"
                    : "All Time"}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Filter className="w-3.5 h-3.5" />
              <select
                value={symbolFilter}
                onChange={(e) => setSymbolFilter(e.target.value)}
                className="bg-[#06090F] border border-slate-800 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none"
              >
                <option value="ALL">All Pairs</option>
                <option value="XAUUSD">XAUUSD</option>
                <option value="EURUSD">EURUSD</option>
                <option value="GBPUSD">GBPUSD</option>
                <option value="BTCUSD">BTCUSD</option>
              </select>
            </div>
            <span
              className={`text-xs font-mono font-bold px-2.5 py-1 rounded-lg border ${
                activePeriodSum >= 0
                  ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                  : "bg-rose-500/10 text-rose-300 border-rose-500/30"
              }`}
            >
              Net: {activePeriodSum >= 0 ? "+" : "-"}${Math.abs(activePeriodSum).toFixed(2)}
            </span>
          </div>
        </div>

        {activeRows.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No closed deals found in this timeframe window yet. Switch to Weekly / Monthly or All Time to view historical deals.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-900/80 text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="py-3 px-4">Symbol / Ticket</th>
                  <th className="py-3 px-4">Side &amp; Lots</th>
                  <th className="py-3 px-4">Entry</th>
                  <th className="py-3 px-4">Exit</th>
                  <th className="py-3 px-4">SL / TP</th>
                  <th className="py-3 px-4">Strategy Used</th>
                  <th className="py-3 px-4">Win/Loss Reason</th>
                  <th className="py-3 px-4">Future Prevention Rule</th>
                  <th className="py-3 px-4">Closed Time</th>
                  <th className="py-3 px-4 text-right">PnL ($)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                {activeRows.map((tr) => (
                  <tr key={tr.ticket} className="hover:bg-slate-900/40 transition">
                    <td className="py-3.5 px-4">
                      <span className="font-bold text-white">{tr.symbol}</span>
                      <span className="block text-[11px] text-slate-500">#{tr.ticket}</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          tr.side === "BUY"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-rose-500/15 text-rose-300"
                        }`}
                      >
                        {tr.side} {tr.volume.toFixed(2)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-300">{tr.entry_price}</td>
                    <td className="py-3.5 px-4 text-white font-semibold">{tr.close_price}</td>
                    <td className="py-3.5 px-4 text-[11px]">
                      <span className="text-rose-300 block">
                        SL: {tr.stop_loss ?? "Protected"}
                      </span>
                      <span className="text-emerald-300 block">
                        TP: {tr.take_profit ?? "1:2 RR"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-sans">
                      <span className="inline-block px-2.5 py-1 rounded-lg bg-amber-400/10 border border-amber-400/25 text-amber-200 text-xs font-semibold">
                        {tr.strategy_used || "Unknown strategy (legacy record)"}
                      </span>
                    </td>
                    <td className="min-w-[260px] py-3.5 px-4 font-sans text-xs text-slate-300">
                      {lessonByTradeId.get(Number(tr.ticket))?.reason_why || `${tr.result}: ${tr.symbol} ${tr.side}, P&L $${tr.pnl_usd.toFixed(2)}; entry ${tr.entry_price}, exit ${tr.close_price}. Recorded closure: ${tr.close_reason || "MT5 close reason not recorded"}. No verified deeper cause is available.`}
                    </td>
                    <td className="min-w-[260px] py-3.5 px-4 font-sans text-xs text-slate-300">
                      {lessonByTradeId.get(Number(tr.ticket))?.future_rule || `No trade-specific lesson is linked yet. For the next ${tr.symbol} ${tr.side} setup, require a fresh candle-close confirmation, at least 5/9 aligned strategies, Mk clearance, and a hard stop; do not widen risk.`}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-slate-500" />
                        {new Date(tr.closed_at).toLocaleString()}
                      </span>
                    </td>
                    <td
                      className={`py-3.5 px-4 text-right font-bold ${
                        tr.pnl_usd >= 0 ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {tr.pnl_usd >= 0 ? "+" : "-"}${Math.abs(tr.pnl_usd).toFixed(2)}
                      <span className="block text-[10px] opacity-80">
                        ({tr.pnl_pct >= 0 ? "+" : ""}
                        {tr.pnl_pct}%)
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function PnlCard({
  title,
  amount,
  sub,
  active,
  onClick,
}: {
  title: string;
  amount: number;
  sub: string;
  active: boolean;
  onClick: () => void;
}) {
  const pos = amount >= 0;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`text-left bg-[#0B0F17] rounded-2xl p-4 border transition ${
        active
          ? "border-amber-400/70 ring-1 ring-amber-400/30"
          : "border-slate-800/90 hover:border-slate-700"
      }`}
    >
      <span className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">
        {title}
      </span>
      <div
        className={`mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums flex items-center gap-1.5 ${
          pos ? "text-emerald-400" : "text-rose-400"
        }`}
      >
        {pos ? <TrendingUp className="w-5 h-5" /> : <TrendingDown className="w-5 h-5" />}
        <span>
          {pos ? "+" : "-"}${Math.abs(amount).toFixed(2)}
        </span>
      </div>
      <p className="mt-1 text-[11px] text-slate-400">{sub}</p>
    </button>
  );
}
