import "server-only";
import crypto from "crypto";
import { AISignal, ClosedTrade, MkMentalityLesson } from "@/types/system";

/**
 * Generates an evidence-limited post-mortem for every closed trade (WIN, LOSS, or BREAKEVEN).
 * Assigns a deterministic `mistake_signature` on losses so `/api/worker/analyze`
 * and `bot_worker.py` can actively block matching bad market setups in the future.
 */
export function buildLessonFromClosedTrade(
  trade: ClosedTrade
): Omit<MkMentalityLesson, "id" | "created_at"> {
  const isWin = trade.pnl_usd > 0;
  const isBreakeven = trade.pnl_usd === 0 || trade.result === "BREAKEVEN";
  const result = isWin ? "WIN" : isBreakeven ? "BREAKEVEN" : "LOSS";
  const strategy = trade.strategy_used || "Unknown strategy (legacy record)";
  const recordedClose = trade.close_reason?.trim() || "MT5 close trigger was not recorded";
  const pnl = `${trade.pnl_usd < 0 ? "-" : "+"}$${Math.abs(trade.pnl_usd).toFixed(2)}`;
  const reason = `${result}: ${trade.symbol} ${trade.side} ${pnl}; entry ${trade.entry_price}, exit ${trade.close_price}. Recorded MT5 close reason: ${recordedClose}. The stored trade row has no verified news/chop/slippage diagnosis, so none is inferred.`;
  const signature = `${trade.symbol}:${trade.side}:REVIEW_REPEAT_AFTER_LOSS:${strategy.toUpperCase().replace(/[^A-Z0-9]+/g, "_").slice(0, 48)}`;
  return {
    trade_id: trade.ticket,
    symbol: trade.symbol,
    side: trade.side,
    strategy_used: strategy,
    result,
    pnl: trade.pnl_usd,
    reason_why: reason,
    future_rule: isBreakeven
      ? `No win/loss edge is established by this break-even ${trade.symbol} ${trade.side} ${strategy} trade. Require a fresh candle-close setup, at least 5/9 aligned strategies, Mk clearance, and an unchanged hard stop; do not increase risk to force a result.`
      : isWin
        ? `Winning record only: preserve the ${strategy} setup and its original risk plan; this is not a predictive guarantee.`
        : `For 24 hours, pause another ${trade.symbol} ${trade.side} ${strategy} entry. After the pause, require a fresh candle-close confirmation, full 5/9-strategy agreement, and unchanged hard SL before re-entry. Do not widen risk.`,
    mistake_signature: isBreakeven ? `${trade.symbol}:${trade.side}:BREAKEVEN_REVIEW_ONLY` : isWin ? `${trade.symbol}:${trade.side}:WIN_REVIEW_ONLY` : signature,
    is_active_rule: !isWin && !isBreakeven,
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

    // Recent loss cooldown: block the same strategy/direction for 24h, then require a fresh setup.
    if (sigCode.includes("REVIEW_REPEAT_AFTER_LOSS") && rule.side === signal.direction && rule.strategy_used === signal.strategy_used) {
      const createdAt = Date.parse(rule.created_at);
      if (Number.isFinite(createdAt) && nowUtc.getTime() - createdAt < 24 * 60 * 60 * 1000) return rule;
    }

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
