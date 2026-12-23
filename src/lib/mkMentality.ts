import "server-only";
import crypto from "crypto";
import { AISignal, ClosedTrade, MkMentalityLesson } from "@/types/system";

/**
 * Generates an institutional AI Post-Mortem lesson from a closed trade (WIN or LOSS).
 * Assigns a deterministic `mistake_signature` on losses so `/api/worker/analyze`
 * and `bot_worker.py` can actively block matching bad market setups in the future.
 */
export function buildLessonFromClosedTrade(
  trade: ClosedTrade
): Omit<MkMentalityLesson, "id" | "created_at"> {
  const isWin = trade.pnl_usd >= 0;
  const strategy = trade.strategy_used || "Multi-Timeframe Confluence (H1 + M15)";
  const openHourUtc = new Date(trade.opened_at).getUTCHours();

  if (isWin) {
    return {
      trade_id: trade.ticket,
      symbol: trade.symbol,
      side: trade.side,
      strategy_used: strategy,
      result: "WIN",
      pnl: trade.pnl_usd,
      reason_why: `${trade.symbol} ${trade.side} aligned with ${strategy}, respected dynamic 1.5x ATR Stop-Loss, and expanded cleanly into 1:2 RR Take-Profit (+$${trade.pnl_usd.toFixed(
        2
      )}).`,
      future_rule: `Continue prioritizing ${trade.symbol} ${trade.side} setups when ≥3/4 strategies align during high-liquidity London/NY flow with clean EMA200 structure.`,
      mistake_signature: `WINNING_EDGE_REINFORCED`,
      is_active_rule: false,
    };
  }

  // Classify specific root-cause mistake signature on LOSS trades
  if (openHourUtc >= 21 || openHourUtc <= 1) {
    return {
      trade_id: trade.ticket,
      symbol: trade.symbol,
      side: trade.side,
      strategy_used: strategy,
      result: "LOSS",
      pnl: trade.pnl_usd,
      reason_why: `${trade.symbol} ${trade.side} entered during low-liquidity Rollover / Asian dead-zone (${openHourUtc}:00 UTC), causing a false break and stop-out (-$${Math.abs(
        trade.pnl_usd
      ).toFixed(2)}).`,
      future_rule: `Block ${trade.symbol} entries during thin rollover liquidity (21:00–01:59 UTC) unless 4/4 confluence >= 90% confidence.`,
      mistake_signature: `${trade.symbol}:DEAD_ZONE_SESSION_TRAP`,
      is_active_rule: true,
    };
  }

  if (strategy.includes("Bollinger")) {
    return {
      trade_id: trade.ticket,
      symbol: trade.symbol,
      side: trade.side,
      strategy_used: strategy,
      result: "LOSS",
      pnl: trade.pnl_usd,
      reason_why: `${trade.symbol} ${trade.side} chased a late Bollinger + ATR spike when RSI was already exhausted/overextended, resulting in mean-reversion into SL (-$${Math.abs(
        trade.pnl_usd
      ).toFixed(2)}).`,
      future_rule: `Block ${trade.symbol} ${trade.side} breakouts when RSI(14) is overextended (>70 on BUY or <30 on SELL) far away from EMA20.`,
      mistake_signature: `${trade.symbol}:${trade.side}:OVEREXTENDED_BB_CHASE`,
      is_active_rule: true,
    };
  }

  if (strategy.includes("EMA 20/50")) {
    return {
      trade_id: trade.ticket,
      symbol: trade.symbol,
      side: trade.side,
      strategy_used: strategy,
      result: "LOSS",
      pnl: trade.pnl_usd,
      reason_why: `${trade.symbol} ${trade.side} entered on an EMA 20/50 pullback while macro EMA200 trend or RSI momentum was counter-trend/weak, triggering 1% risk SL protection (-$${Math.abs(
        trade.pnl_usd
      ).toFixed(2)}).`,
      future_rule: `Block ${trade.symbol} ${trade.side} if price is counter-trend to EMA200 or RSI(14) fails momentum confirmation (<45 on BUY or >55 on SELL).`,
      mistake_signature: `${trade.symbol}:${trade.side}:COUNTER_TREND_WEAK_RSI`,
      is_active_rule: true,
    };
  }

  return {
    trade_id: trade.ticket,
    symbol: trade.symbol,
    side: trade.side,
    strategy_used: strategy,
    result: "LOSS",
    pnl: trade.pnl_usd,
    reason_why: `${trade.symbol} ${trade.side} entered inside a choppy consolidation range without full 4/4 multi-timeframe expansion (-$${Math.abs(
      trade.pnl_usd
    ).toFixed(2)}).`,
    future_rule: `Block ${trade.symbol} ${trade.side} setups with weak confluence (<3/4 strategies or <80% confidence) inside tight consolidation.`,
    mistake_signature: `${trade.symbol}:${trade.side}:LOW_CONFLUENCE_RANGE`,
    is_active_rule: true,
  };
}

/**
 * Evaluates a candidate signal against all active `mk_mentality_lessons` mistake rules.
 * Returns the matching mistake rule if the trade should be blocked, or `null` if safe.
 */
export function matchActiveMistakeRule(
  signal: Omit<AISignal, "id" | "created_at">,
  activeRules: MkMentalityLesson[],
  nowUtc: Date = new Date()
): MkMentalityLesson | null {
  if (signal.direction !== "BUY" && signal.direction !== "SELL") return null;

  const hourUtc = nowUtc.getUTCHours();
  const distFromEma20Atr =
    Math.abs(signal.entry_price - signal.ema_20) / Math.max(signal.atr_value, 1e-9);

  for (const rule of activeRules) {
    if (!rule.is_active_rule || rule.result !== "LOSS") continue;
    const sigCode = rule.mistake_signature || "";

    // Check symbol scope (supports global rules or symbol-specific rules)
    const symbolMatches =
      sigCode.startsWith(`${signal.symbol}:`) || sigCode.startsWith("GLOBAL:");
    if (!symbolMatches) continue;

    // 1. Counter-Trend Weak RSI Trap
    if (sigCode.includes("COUNTER_TREND_WEAK_RSI")) {
      const counterEma200 =
        (signal.direction === "BUY" && signal.entry_price < signal.ema_200) ||
        (signal.direction === "SELL" && signal.entry_price > signal.ema_200);
      const weakRsi =
        (signal.direction === "BUY" && signal.rsi_14 < 46) ||
        (signal.direction === "SELL" && signal.rsi_14 > 54);

      if (counterEma200 || weakRsi) {
        return rule;
      }
    }

    // 2. Overextended Bollinger / Momentum Chase Trap
    if (sigCode.includes("OVEREXTENDED_BB_CHASE")) {
      const overextendedRsi =
        (signal.direction === "BUY" && signal.rsi_14 > 70) ||
        (signal.direction === "SELL" && signal.rsi_14 < 30);
      if (overextendedRsi || distFromEma20Atr > 2.2) {
        return rule;
      }
    }

    // 3. Dead-Zone Session Trap (21:00 - 01:59 UTC)
    if (sigCode.includes("DEAD_ZONE_SESSION_TRAP")) {
      if ((hourUtc >= 21 || hourUtc <= 1) && signal.confidence_score < 90) {
        return rule;
      }
    }

    // 4. Low-Confluence Range Trap
    if (sigCode.includes("LOW_CONFLUENCE_RANGE")) {
      if ((signal.confluence_count ?? 3) <= 3 && signal.confidence_score < 82) {
        return rule;
      }
    }
  }

  return null;
}

export function hydrateInitialMemoryLessons(trades: ClosedTrade[]): MkMentalityLesson[] {
  return trades.map((t) => ({
    id: crypto.randomUUID(),
    ...buildLessonFromClosedTrade(t),
    created_at: t.closed_at,
  }));
}
