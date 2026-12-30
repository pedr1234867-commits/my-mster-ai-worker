import "server-only";
import { AISignal, ClosedTrade, MkMentalityLesson } from "@/types/system";

export type MarketSessionTag =
  | "LONDON_OPEN"
  | "NY_OVERLAP"
  | "NY_LATE"
  | "ROLLOVER_DEAD_ZONE"
  | "ASIAN_SESSION";

export function classifyUtcSession(date: Date = new Date()): MarketSessionTag {
  const hour = date.getUTCHours();
  if (hour >= 7 && hour <= 11) return "LONDON_OPEN";
  if (hour >= 12 && hour <= 16) return "NY_OVERLAP";
  if (hour >= 17 && hour <= 20) return "NY_LATE";
  if (hour >= 21 || hour <= 1) return "ROLLOVER_DEAD_ZONE";
  return "ASIAN_SESSION";
}

function getStrategyShortCode(strategy: string): string {
  const s = strategy.toLowerCase();
  if (s.includes("ema")) return "EMA_RSI";
  if (s.includes("smc") || s.includes("fvg")) return "SMC_FVG";
  if (s.includes("bollinger")) return "BB_ATR";
  if (s.includes("killzone") || s.includes("ict")) return "ICT_KILL";
  if (s.includes("fibonacci") || s.includes("golden")) return "FIB_GOLD";
  if (s.includes("macd")) return "MACD_DIV";
  if (s.includes("supply") || s.includes("demand")) return "SD_ZONE";
  return "MTF_3TF";
}

function extractTimeframeFromTrade(trade: ClosedTrade): "15m" | "1h" | "5m" {
  const text = `${trade.close_reason || ""} ${trade.strategy_used || ""}`.toLowerCase();
  if (/\b(1h|h1)\b/.test(text)) return "1h";
  if (/\b(15m|m15)\b/.test(text)) return "15m";
  if (/\b(5m|m5)\b/.test(text)) return "5m";
  return "15m";
}

/**
 * Generates an institutional AI Post-Mortem lesson from a closed trade (WIN or LOSS).
 * Records Pair, Timeframe, Session, Strategy, and Indicator Condition so both
 * `/api/worker/analyze` and `bot_worker.py` learn from losses AND reinforce wins.
 */
export function buildLessonFromClosedTrade(
  trade: ClosedTrade
): Omit<MkMentalityLesson, "id" | "created_at"> {
  const isWin = trade.pnl_usd >= 0;
  const strategy = trade.strategy_used || "Multi-Timeframe Confluence (H1 + M15 + M5)";
  const shortCode = getStrategyShortCode(strategy);
  const timeframe = extractTimeframeFromTrade(trade);
  const openDate = new Date(trade.opened_at || trade.closed_at);
  const openHourUtc = Number.isNaN(openDate.getTime()) ? 12 : openDate.getUTCHours();
  const session = classifyUtcSession(
    Number.isNaN(openDate.getTime()) ? new Date() : openDate
  );

  if (isWin) {
    return {
      trade_id: trade.ticket,
      symbol: trade.symbol,
      side: trade.side,
      strategy_used: strategy,
      result: "WIN",
      pnl: trade.pnl_usd,
      reason_why: `[WIN PLAYBOOK | ${trade.symbol} ${trade.side} | ${timeframe} | ${session}] Closed +$${trade.pnl_usd.toFixed(
        2
      )} via ${strategy}. EMA20/50/200 trend & RSI momentum expanded cleanly into 1:2 RR target.`,
      future_rule: `Focus & boost confidence (+3% to +8%) on repeating ${trade.symbol} ${trade.side} (${timeframe}, ${session}) setups via ${strategy} with >=5/8 confluence.`,
      mistake_signature: `WIN_FOCUS:${trade.symbol}:${trade.side}:${timeframe}:${session}:${shortCode}`,
      is_active_rule: true,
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
      reason_why: `[${trade.symbol} ${trade.side} | ${timeframe} | ${session}] Entered during thin rollover liquidity (${openHourUtc}:00 UTC) on ${strategy}, causing false break stop-out (-$${Math.abs(
        trade.pnl_usd
      ).toFixed(2)}).`,
      future_rule: `Block ${trade.symbol} ${trade.side} (${timeframe}) entries during ${session} rollover liquidity unless >=90% confidence.`,
      mistake_signature: `${trade.symbol}:${trade.side}:${timeframe}:${session}:DEAD_ZONE_SESSION_TRAP`,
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
      reason_why: `[${trade.symbol} ${trade.side} | ${timeframe} | ${session}] Chased an overextended Bollinger + ATR spike with exhausted RSI, snapping back into SL (-$${Math.abs(
        trade.pnl_usd
      ).toFixed(2)}).`,
      future_rule: `Block ${trade.symbol} ${trade.side} (${timeframe}, ${session}) breakouts when RSI(14) is overextended (>68 BUY / <32 SELL).`,
      mistake_signature: `${trade.symbol}:${trade.side}:${timeframe}:${session}:OVEREXTENDED_BB_CHASE`,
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
      reason_why: `[${trade.symbol} ${trade.side} | ${timeframe} | ${session}] Entered on EMA 20/50 pullback while macro EMA200 or RSI(14) momentum conflicted (-$${Math.abs(
        trade.pnl_usd
      ).toFixed(2)}).`,
      future_rule: `Block ${trade.symbol} ${trade.side} (${timeframe}, ${session}) if counter-trend to EMA200 or RSI(14) is weak (<46 BUY / >54 SELL).`,
      mistake_signature: `${trade.symbol}:${trade.side}:${timeframe}:${session}:COUNTER_TREND_WEAK_RSI`,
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
    reason_why: `[${trade.symbol} ${trade.side} | ${timeframe} | ${session}] Stopped out (-$${Math.abs(
      trade.pnl_usd
    ).toFixed(2)}) on ${strategy} in choppy range / weak RSI momentum.`,
    future_rule: `Block/penalize ${trade.symbol} ${trade.side} (${timeframe}, ${session}) setups on ${strategy} with weak confluence or conflicting RSI/EMA.`,
    mistake_signature: `${trade.symbol}:${trade.side}:${timeframe}:${session}:LOW_CONFLUENCE_RANGE`,
    is_active_rule: true,
  };
}

export interface MkSignalEvaluation {
  blockedRule: MkMentalityLesson | null;
  adjustedConfidence: number;
  winBoost: number;
  lossPenalty: number;
  notes: string[];
}

/**
 * Evaluates a candidate signal against BOTH:
 *  - Active WIN-Focus rules (boosts confidence/priority when a winning setup repeats)
 *  - Active LOSS-Avoidance rules (blocks matching indicator/session traps or penalizes repeat loss context)
 */
export function evaluateSignalWithMkMentality(
  signal: Omit<AISignal, "id" | "created_at">,
  lessons: MkMentalityLesson[],
  nowUtc: Date = new Date()
): MkSignalEvaluation {
  if (signal.direction !== "BUY" && signal.direction !== "SELL") {
    return {
      blockedRule: null,
      adjustedConfidence: signal.confidence_score,
      winBoost: 0,
      lossPenalty: 0,
      notes: [],
    };
  }

  const hourUtc = nowUtc.getUTCHours();
  const currentSession = classifyUtcSession(nowUtc);
  const strategy = signal.strategy_used || "Multi-Timeframe Confluence (H1 + M15 + M5)";
  const strategyShort = getStrategyShortCode(strategy);
  const distFromEma20Atr =
    Math.abs(signal.entry_price - signal.ema_20) / Math.max(signal.atr_value, 1e-9);

  let winBoost = 0;
  let lossPenalty = 0;
  let blockedRule: MkMentalityLesson | null = null;
  const notes: string[] = [];

  // 1. WIN-FOCUS ENGINE
  for (const rule of lessons) {
    if (rule.result !== "WIN") continue;
    const sig = rule.mistake_signature || "";
    const isArmed = Boolean(rule.is_active_rule) || sig.includes("WINNING_EDGE");
    if (!isArmed) continue;
    if (rule.symbol !== signal.symbol || rule.side !== signal.direction) continue;

    let stepBoost = 3;
    if (rule.strategy_used === strategy || sig.includes(strategyShort)) {
      stepBoost += 2;
    }
    if (sig.includes(currentSession)) {
      stepBoost += 2;
    }
    if (sig.includes(`:${signal.timeframe}:`)) {
      stepBoost += 1;
    }
    winBoost = Math.min(8, Math.max(winBoost, stepBoost));
  }

  if (winBoost > 0) {
    notes.push(`MK Win-Focus +${winBoost}% (${signal.symbol} ${signal.direction} ${signal.timeframe} ${currentSession})`);
  }

  // 2. LOSS-AVOIDANCE ENGINE
  for (const rule of lessons) {
    if (!rule.is_active_rule || rule.result !== "LOSS") continue;
    const sigCode = rule.mistake_signature || "";
    const symbolMatches =
      rule.symbol === signal.symbol ||
      sigCode.startsWith(`${signal.symbol}:`) ||
      sigCode.startsWith("GLOBAL:");
    if (!symbolMatches) continue;

    // 1. Counter-Trend Weak RSI Trap
    if (sigCode.includes("COUNTER_TREND_WEAK_RSI") && rule.side === signal.direction) {
      const counterEma200 =
        (signal.direction === "BUY" && signal.entry_price < signal.ema_200) ||
        (signal.direction === "SELL" && signal.entry_price > signal.ema_200);
      const weakRsi =
        (signal.direction === "BUY" && signal.rsi_14 < 46) ||
        (signal.direction === "SELL" && signal.rsi_14 > 54);
      if (counterEma200 || weakRsi) {
        blockedRule = rule;
        break;
      }
    }

    // 2. Overextended Bollinger / Momentum Chase Trap
    if (sigCode.includes("OVEREXTENDED_BB_CHASE") && rule.side === signal.direction) {
      const overextendedRsi =
        (signal.direction === "BUY" && signal.rsi_14 > 68) ||
        (signal.direction === "SELL" && signal.rsi_14 < 32);
      if (overextendedRsi || distFromEma20Atr > 2.2) {
        blockedRule = rule;
        break;
      }
    }

    // 3. Dead-Zone Session Trap (21:00 - 01:59 UTC)
    if (sigCode.includes("DEAD_ZONE_SESSION_TRAP")) {
      if ((hourUtc >= 21 || hourUtc <= 1) && signal.confidence_score < 90) {
        blockedRule = rule;
        break;
      }
    }

    // 4. Low-Confluence Range Trap
    if (sigCode.includes("LOW_CONFLUENCE_RANGE")) {
      if ((signal.confluence_count ?? 3) <= 4 && signal.confidence_score < 84) {
        blockedRule = rule;
        break;
      }
    }

    // 5. Exact Pair + Side + Timeframe + Session + Strategy repeat loss
    if (
      rule.side === signal.direction &&
      sigCode.includes(currentSession) &&
      sigCode.includes(`:${signal.timeframe}:`) &&
      (rule.strategy_used === strategy || sigCode.includes(strategyShort)) &&
      signal.confidence_score < 88
    ) {
      blockedRule = rule;
      break;
    }

    // 6. Soft penalty when same pair + direction + session had an active loss
    if (
      rule.side === signal.direction &&
      (sigCode.includes(currentSession) || sigCode.includes(`:${signal.timeframe}:`))
    ) {
      lossPenalty = Math.max(lossPenalty, 8);
    }
  }

  if (lossPenalty > 0 && !blockedRule) {
    notes.push(`MK Loss-Caution -${lossPenalty}% (${signal.symbol} ${signal.direction} ${currentSession})`);
  }

  const adjustedConfidence = Math.min(
    99,
    Math.max(40, Math.round(signal.confidence_score + winBoost - lossPenalty))
  );

  return {
    blockedRule,
    adjustedConfidence,
    winBoost,
    lossPenalty,
    notes,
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
  return evaluateSignalWithMkMentality(signal, activeRules, nowUtc).blockedRule;
}
