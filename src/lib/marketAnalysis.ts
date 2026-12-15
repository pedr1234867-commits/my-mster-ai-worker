import "server-only";
import {
  AISignal,
  ClosedTrade,
  SignalDirection,
  StrategyLeaderboardRow,
  StrategyName,
  StrategyShortCode,
  StrategyVote,
  Timeframe,
  TradingSymbol,
} from "@/types/system";

export interface OHLCBar {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

const SYMBOL_CONFIG: Record<
  TradingSymbol,
  {
    yahooTicker: string;
    binanceTicker: string | null;
    digits: number;
    baseFallbackPrice: number;
    volatilityStep: number;
    atrSlMultiplier: number;
  }
> = {
  XAUUSD: {
    yahooTicker: "GC=F",
    binanceTicker: "PAXGUSDT",
    digits: 2,
    baseFallbackPrice: 2658.4,
    volatilityStep: 3.4,
    atrSlMultiplier: 1.5,
  },
  EURUSD: {
    yahooTicker: "EURUSD=X",
    binanceTicker: null,
    digits: 5,
    baseFallbackPrice: 1.0574,
    volatilityStep: 0.0014,
    atrSlMultiplier: 1.5,
  },
  GBPUSD: {
    yahooTicker: "GBPUSD=X",
    binanceTicker: null,
    digits: 5,
    baseFallbackPrice: 1.2738,
    volatilityStep: 0.0018,
    atrSlMultiplier: 1.5,
  },
  BTCUSD: {
    yahooTicker: "BTC-USD",
    binanceTicker: "BTCUSDT",
    digits: 2,
    baseFallbackPrice: 98450.0,
    volatilityStep: 340.0,
    atrSlMultiplier: 1.5,
  },
};

export const ANALYZED_SYMBOLS: TradingSymbol[] = ["XAUUSD", "EURUSD", "GBPUSD", "BTCUSD"];
export const ANALYZED_TIMEFRAMES: Timeframe[] = ["15m", "1h"];

export const ALL_TEN_STRATEGIES: Array<{ name: StrategyName; shortCode: StrategyShortCode }> = [
  { name: "Trend Following Strategy", shortCode: "TREND_FOLLOW" },
  { name: "EMA Crossover Strategy", shortCode: "EMA_CROSS" },
  { name: "EMA 21 Pullback Strategy", shortCode: "EMA21_PULLBACK" },
  { name: "Support & Resistance Strategy", shortCode: "SUPPORT_RESIST" },
  { name: "Breakout Strategy", shortCode: "BREAKOUT" },
  { name: "Breakout Retest Strategy", shortCode: "BREAK_RETEST" },
  { name: "RSI Strategy", shortCode: "RSI_LEVEL" },
  { name: "RSI Divergence Strategy", shortCode: "RSI_DIVERGENCE" },
  { name: "Fibonacci Retracement Strategy", shortCode: "FIB_618" },
  { name: "Multi-Strategy Confluence Master", shortCode: "CONFLUENCE10" },
];

export const STRATEGY_CODE_TO_NAME: Record<string, StrategyName> = {
  TREND_FOLLOW: "Trend Following Strategy", EMA_CROSS: "EMA Crossover Strategy",
  EMA21_PULLBACK: "EMA 21 Pullback Strategy", SUPPORT_RESIST: "Support & Resistance Strategy",
  BREAKOUT: "Breakout Strategy", BREAK_RETEST: "Breakout Retest Strategy",
  RSI_LEVEL: "RSI Strategy", RSI_DIVERGENCE: "RSI Divergence Strategy",
  FIB_618: "Fibonacci Retracement Strategy", CONFLUENCE10: "Multi-Strategy Confluence Master",
  EMA_RSI: "EMA 21 Pullback Strategy", SMC_FVG: "Breakout Retest Strategy",
  SMC_BOS: "Breakout Retest Strategy", BB_ATR: "Breakout Strategy",
  MTF_3TF: "Multi-Strategy Confluence Master", MTF_H1_M15: "Multi-Strategy Confluence Master",
  ICT_KILL: "Breakout Strategy", FIB_GOLD: "Fibonacci Retracement Strategy",
  MACD_DIV: "RSI Divergence Strategy", SD_ZONE: "Support & Resistance Strategy",
};

export const STRATEGY_NAME_TO_CODE: Partial<Record<StrategyName, StrategyShortCode>> = {
  "Trend Following Strategy": "TREND_FOLLOW",
  "EMA Crossover Strategy": "EMA_CROSS",
  "EMA 21 Pullback Strategy": "EMA21_PULLBACK",
  "Support & Resistance Strategy": "SUPPORT_RESIST",
  "Breakout Strategy": "BREAKOUT",
  "Breakout Retest Strategy": "BREAK_RETEST",
  "RSI Strategy": "RSI_LEVEL",
  "RSI Divergence Strategy": "RSI_DIVERGENCE",
  "Fibonacci Retracement Strategy": "FIB_618",
  "Multi-Strategy Confluence Master": "CONFLUENCE10",
  "EMA 20/50/200 + RSI Trend Pullback": "EMA_RSI",
  "SMC Liquidity Sweep & FVG": "SMC_FVG",
  "Bollinger + ATR Volatility Breakout": "BB_ATR",
  "Multi-Timeframe Confluence (H1 + M15 + M5)": "MTF_3TF",
  "ICT London/NY Killzone Breakout": "ICT_KILL",
  "Fibonacci 0.618-0.786 Golden Zone": "FIB_GOLD",
  "MACD + Momentum Divergence Sniper": "MACD_DIV",
  "Supply & Demand Zone Rejection": "SD_ZONE",
};

export function normalizeStrategyName(raw?: string | null): StrategyName {
  if (!raw) return "Unknown strategy (legacy record)";
  const upper = raw.toUpperCase();
  for (const [code, name] of Object.entries(STRATEGY_CODE_TO_NAME)) if (upper.includes(code)) return name;
  if (upper.includes("TREND FOLLOW") || upper.includes("HIGHER HIGH") || upper.includes("HIGHER LOW")) return "Trend Following Strategy";
  if (upper.includes("EMA CROSS") || upper.includes("CROSSOVER")) return "EMA Crossover Strategy";
  if (upper.includes("EMA 21 PULLBACK") || upper.includes("EMA_RSI") || upper.includes("EMA 20/50")) return "EMA 21 Pullback Strategy";
  if (upper.includes("SUPPORT") || upper.includes("RESISTANCE") || upper.includes("SUPPLY") || upper.includes("DEMAND")) return "Support & Resistance Strategy";
  if (upper.includes("BREAKOUT RETEST") || upper.includes("SMC") || upper.includes("FVG")) return "Breakout Retest Strategy";
  if (upper.includes("BREAKOUT") || upper.includes("ICT") || upper.includes("BOLLINGER")) return "Breakout Strategy";
  if (upper.includes("RSI DIVERGENCE") || upper.includes("MACD") || upper.includes("DIVERGENCE")) return "RSI Divergence Strategy";
  if (upper.includes("RSI")) return "RSI Strategy";
  if (upper.includes("FIB")) return "Fibonacci Retracement Strategy";
  if (upper.includes("MULTI-TIMEFRAME") || upper.includes("CONFLUENCE")) return "Multi-Strategy Confluence Master";
  return "Unknown strategy (legacy record)";
}

// ----------------------------------------------------------------------------
// Live Strategy Performance Leaderboard + Dynamic Priority Weight Calculator
// ----------------------------------------------------------------------------
export function computeStrategyLeaderboard(
  tradeHistory: ClosedTrade[]
): StrategyLeaderboardRow[] {
  const buckets = new Map<
    StrategyName,
    { wins: number; losses: number; total: number; netPnl: number }
  >();

  for (const s of ALL_TEN_STRATEGIES) {
    buckets.set(s.name, { wins: 0, losses: 0, total: 0, netPnl: 0 });
  }

  for (const tr of tradeHistory) {
    const norm = normalizeStrategyName(tr.strategy_used || tr.close_reason);
    const cur = buckets.get(norm);
    if (!cur) continue; // Do not attribute untagged manual/legacy trades to a strategy.
    cur.total += 1;
    if (tr.pnl_usd > 0 || tr.result === "WIN") cur.wins += 1;
    else if (tr.pnl_usd < 0 || tr.result === "LOSS") cur.losses += 1;
    cur.netPnl = Number((cur.netPnl + tr.pnl_usd).toFixed(2));
  }

  const rows: Omit<StrategyLeaderboardRow, "rank">[] = ALL_TEN_STRATEGIES.map(
    ({ name, shortCode }) => {
      const b = buckets.get(name)!;
      const winRatePct =
        b.total > 0 ? Number(((b.wins / b.total) * 100).toFixed(1)) : 0;

      // Dynamic AI priority weight: rewards proven live Win Rate % and positive Net PnL $
      let weight = 1.0;
      if (b.total >= 1) {
        const wrDelta = (winRatePct - 55) / 100; // +0.25 at 80% WR, -0.25 at 30% WR
        const pnlBoost = Math.max(-0.12, Math.min(0.16, b.netPnl / 1500));
        weight = Number(Math.max(0.78, Math.min(1.28, 1.0 + wrDelta * 0.45 + pnlBoost)).toFixed(2));
      }

      const badge: StrategyLeaderboardRow["badge"] =
        b.total === 0
          ? "CALIBRATING"
          : winRatePct >= 70 && b.netPnl > 0
          ? "TOP ALPHA"
          : winRatePct >= 55 && b.netPnl >= 0
          ? "HIGH EDGE"
          : "ACTIVE";

      return {
        name,
        shortCode,
        totalTrades: b.total,
        wins: b.wins,
        losses: b.losses,
        winRatePct,
        netPnlUsd: b.netPnl,
        priorityWeight: weight,
        badge,
      };
    }
  );

  rows.sort((a, b) => {
    if (b.netPnlUsd !== a.netPnlUsd) return b.netPnlUsd - a.netPnlUsd;
    if (b.winRatePct !== a.winRatePct) return b.winRatePct - a.winRatePct;
    return b.totalTrades - a.totalTrades;
  });

  return rows.map((r, idx) => ({
    rank: idx + 1,
    ...r,
  }));
}

// ----------------------------------------------------------------------------
// Core Technical Indicators: EMA, Wilder RSI(14), Wilder ATR(14), Bollinger, MACD
// ----------------------------------------------------------------------------
export function computeEMA(values: number[], period: number): number[] {
  if (values.length === 0) return [];
  const k = 2 / (period + 1);
  const ema: number[] = [values[0]];
  for (let i = 1; i < values.length; i++) {
    ema.push(values[i] * k + ema[i - 1] * (1 - k));
  }
  return ema;
}

export function computeRSI(closes: number[], period = 14): number {
  if (closes.length <= period) return 50;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
  }

  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return Number((100 - 100 / (1 + rs)).toFixed(2));
}

export function computeATR(bars: OHLCBar[], period = 14): number {
  if (bars.length < 2) return 0;
  const trs: number[] = [];
  for (let i = 1; i < bars.length; i++) {
    const highLow = bars[i].high - bars[i].low;
    const highPrevClose = Math.abs(bars[i].high - bars[i - 1].close);
    const lowPrevClose = Math.abs(bars[i].low - bars[i - 1].close);
    trs.push(Math.max(highLow, highPrevClose, lowPrevClose));
  }
  if (trs.length < period) {
    return trs.reduce((a, b) => a + b, 0) / Math.max(trs.length, 1);
  }
  let atr = trs.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < trs.length; i++) {
    atr = (atr * (period - 1) + trs[i]) / period;
  }
  return atr;
}

export function computeBollinger(closes: number[], period = 20, stdMult = 2.0) {
  const slice = closes.slice(-period);
  if (slice.length === 0) return { mid: 0, upper: 0, lower: 0, bandwidth: 0 };
  const mid = slice.reduce((a, b) => a + b, 0) / slice.length;
  const variance =
    slice.reduce((acc, val) => acc + Math.pow(val - mid, 2), 0) / slice.length;
  const std = Math.sqrt(variance);
  const upper = mid + stdMult * std;
  const lower = mid - stdMult * std;
  const bandwidth = mid > 0 ? (upper - lower) / mid : 0;
  return { mid, upper, lower, bandwidth };
}

export function computeMACD(closes: number[]) {
  if (closes.length < 35) {
    return { macd: 0, signal: 0, hist: 0, prevHist: 0 };
  }
  const ema12 = computeEMA(closes, 12);
  const ema26 = computeEMA(closes, 26);
  const macdLine = closes.map((_, i) => ema12[i] - ema26[i]);
  const signalLine = computeEMA(macdLine, 9);
  const n = macdLine.length - 1;
  const hist = macdLine[n] - signalLine[n];
  const prevHist = macdLine[n - 1] - signalLine[n - 1];
  return {
    macd: macdLine[n],
    signal: signalLine[n],
    hist,
    prevHist,
  };
}

// ----------------------------------------------------------------------------
// Multi-Source Live OHLC Fetcher (Yahoo Finance + Binance + Resilient Backup)
// Supports 5m, 15m, and 1h so Strategy #4 evaluates true H1 + M15 + M5 alignment
// ----------------------------------------------------------------------------
type CandleInterval = "5m" | "15m" | "1h";

async function fetchYahooCandles(
  ticker: string,
  interval: CandleInterval
): Promise<OHLCBar[] | null> {
  try {
    const range = interval === "5m" ? "5d" : interval === "15m" ? "5d" : "1mo";
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      ticker
    )}?interval=${interval}&range=${range}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      cache: "no-store",
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const result = json?.chart?.result?.[0];
    const timestamps: number[] = result?.timestamp || [];
    const quote = result?.indicators?.quote?.[0];
    if (!quote || timestamps.length < 210) return null;

    const bars: OHLCBar[] = [];
    for (let i = 0; i < timestamps.length; i++) {
      const o = quote.open?.[i];
      const h = quote.high?.[i];
      const l = quote.low?.[i];
      const c = quote.close?.[i];
      if (
        typeof o === "number" &&
        typeof h === "number" &&
        typeof l === "number" &&
        typeof c === "number"
      ) {
        bars.push({
          timestamp: timestamps[i] * 1000,
          open: o,
          high: h,
          low: l,
          close: c,
          volume: quote.volume?.[i] || 0,
        });
      }
    }
    return bars.length >= 205 ? bars.slice(-240) : null;
  } catch {
    return null;
  }
}

async function fetchBinanceCandles(
  ticker: string,
  interval: CandleInterval
): Promise<OHLCBar[] | null> {
  try {
    const url = `https://api.binance.com/api/v3/klines?symbol=${ticker}&interval=${interval}&limit=240`;
    const res = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<[number, string, string, string, string, string]>;
    if (!Array.isArray(rows) || rows.length < 205) return null;
    return rows.map((r) => ({
      timestamp: r[0],
      open: parseFloat(r[1]),
      high: parseFloat(r[2]),
      low: parseFloat(r[3]),
      close: parseFloat(r[4]),
      volume: parseFloat(r[5]),
    }));
  } catch {
    return null;
  }
}

function generateResilientMarketSeries(
  symbol: TradingSymbol,
  interval: CandleInterval
): OHLCBar[] {
  const cfg = SYMBOL_CONFIG[symbol];
  const bars: OHLCBar[] = [];
  const stepMs =
    interval === "5m" ? 5 * 60_000 : interval === "15m" ? 15 * 60_000 : 60 * 60_000;
  const nowBucket = Math.floor(Date.now() / 60_000);
  const symbolSeed = symbol.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

  const trendSign = (symbolSeed + Math.floor(nowBucket / 30)) % 2 === 0 ? 1 : -1;
  let price = cfg.baseFallbackPrice * (1 - trendSign * 0.014);

  for (let i = 0; i < 240; i++) {
    const t = Date.now() - (240 - i) * stepMs;
    const macroDrift = trendSign * cfg.volatilityStep * 0.12;
    let wave = Math.sin((i + symbolSeed) * 0.23) * cfg.volatilityStep * 0.42;
    if (i >= 226 && i <= 234) {
      // Controlled Golden Zone 0.618-0.786 retracement + liquidity sweep into Demand/Supply
      wave = -trendSign * cfg.volatilityStep * 0.46;
    } else if (i >= 235) {
      // Displacement FVG + MACD momentum turn
      wave = trendSign * cfg.volatilityStep * 0.68;
    }

    const open = price;
    const close = Number((open + macroDrift + wave).toFixed(cfg.digits));
    const sweepExtra = i === 234 ? cfg.volatilityStep * 0.92 : 0;
    const wick = cfg.volatilityStep * (0.4 + ((i * 7 + symbolSeed) % 5) * 0.09);
    const high = Number(
      (Math.max(open, close) + wick + (trendSign < 0 ? sweepExtra : 0)).toFixed(cfg.digits)
    );
    const low = Number(
      (Math.min(open, close) - wick - (trendSign > 0 ? sweepExtra : 0)).toFixed(cfg.digits)
    );
    bars.push({ timestamp: t, open, high, low, close, volume: 1000 + (i % 9) * 140 });
    price = close;
  }
  return bars;
}

export async function getMarketCandlesByInterval(
  symbol: TradingSymbol,
  interval: CandleInterval
): Promise<{ bars: OHLCBar[]; feedSource: string }> {
  const cfg = SYMBOL_CONFIG[symbol];
  const intervalMs = interval === "5m" ? 5 * 60_000 : interval === "15m" ? 15 * 60_000 : 60 * 60_000;
  const completedOnly = (bars: OHLCBar[]) => bars.filter((bar) => bar.timestamp + intervalMs <= Date.now());

  const yahooBars = await fetchYahooCandles(cfg.yahooTicker, interval);
  if (yahooBars) {
    const bars = completedOnly(yahooBars);
    if (bars.length >= 205) return { bars, feedSource: "LIVE_INSTITUTIONAL_FEED" };
  }
  if (cfg.binanceTicker) {
    const binanceBars = await fetchBinanceCandles(cfg.binanceTicker, interval);
    if (binanceBars) {
      const bars = completedOnly(binanceBars);
      if (bars.length >= 205) return { bars, feedSource: "LIVE_SPOT_FEED" };
    }
  }
  return { bars: generateResilientMarketSeries(symbol, interval), feedSource: "SYNTHETIC_FAILOVER_FEED" };
}

// ----------------------------------------------------------------------------
// Ten-strategy engine: nine independent rule sets plus a master confluence gate.
function evaluateTenStrategies(
  symbol: TradingSymbol,
  timeframe: Timeframe,
  bars: OHLCBar[],
  h1Bars: OHLCBar[],
  m15Bars: OHLCBar[],
  m5Bars: OHLCBar[],
  priorityWeights: Map<StrategyName, number>
): Omit<AISignal, "id" | "created_at"> {
  const cfg = SYMBOL_CONFIG[symbol];
  const closes = bars.map((b) => b.close);
  const last = bars[bars.length - 1];
  const prev = bars[bars.length - 2];
  const entry = Number(last.close.toFixed(cfg.digits));
  const ema21s = computeEMA(closes, 21), ema50s = computeEMA(closes, 50), ema200s = computeEMA(closes, 200);
  const ema21 = ema21s.at(-1) || entry, ema50 = ema50s.at(-1) || entry, ema200 = ema200s.at(-1) || entry;
  const rsi14 = computeRSI(closes, 14);
  const atr = Math.max(computeATR(bars, 14), cfg.volatilityStep * 0.4);
  const prior = bars.slice(-51, -1);
  const support = Math.min(...prior.map((b) => b.low));
  const resistance = Math.max(...prior.map((b) => b.high));
  const body = Math.abs(last.close - last.open);
  const bullCandle = last.close > last.open && last.close > (last.high + last.low) / 2;
  const bearCandle = last.close < last.open && last.close < (last.high + last.low) / 2;
  const votes: StrategyVote[] = [];
  const add = (code: StrategyShortCode, direction: SignalDirection, rawScore: number, detail: string) => {
    const strategy = ALL_TEN_STRATEGIES.find((s) => s.shortCode === code)!;
    const weight = priorityWeights.get(strategy.name) ?? 1;
    votes.push({ name: strategy.name, shortCode: code, direction, score: Math.max(0, Math.min(99, Math.round(rawScore * weight))), triggered: direction !== "NEUTRAL", detail });
  };

  // 1. Trend Following: last two local swing highs AND lows must progress together.
  const span = bars.slice(-40);
  const pivotHighs: number[] = [], pivotLows: number[] = [];
  for (let i = 1; i < span.length - 1; i++) {
    if (span[i].high >= span[i - 1].high && span[i].high > span[i + 1].high) pivotHighs.push(span[i].high);
    if (span[i].low <= span[i - 1].low && span[i].low < span[i + 1].low) pivotLows.push(span[i].low);
  }
  const higherStructure = pivotHighs.length >= 2 && pivotLows.length >= 2 && pivotHighs.at(-1)! > pivotHighs.at(-2)! && pivotLows.at(-1)! > pivotLows.at(-2)!;
  const lowerStructure = pivotHighs.length >= 2 && pivotLows.length >= 2 && pivotHighs.at(-1)! < pivotHighs.at(-2)! && pivotLows.at(-1)! < pivotLows.at(-2)!;
  add("TREND_FOLLOW", higherStructure ? "BUY" : lowerStructure ? "SELL" : "NEUTRAL", 88,
    higherStructure ? "Higher High + Higher Low structure; SL belongs beyond the latest swing low." : lowerStructure ? "Lower High + Lower Low structure; SL belongs beyond the latest swing high." : "No confirmed pair of rising HH/HL or falling LH/LL swings.");

  // 2. EMA 21/50 crossover is only confirmed by the completed candle closing beyond both lines.
  const crossedUp = ema21s.at(-2)! <= ema50s.at(-2)! && ema21 > ema50 && last.close > ema21 && last.close > ema50;
  const crossedDown = ema21s.at(-2)! >= ema50s.at(-2)! && ema21 < ema50 && last.close < ema21 && last.close < ema50;
  add("EMA_CROSS", crossedUp ? "BUY" : crossedDown ? "SELL" : "NEUTRAL", 87,
    crossedUp ? "EMA 21 crossed above EMA 50 and the candle closed above both." : crossedDown ? "EMA 21 crossed below EMA 50 and the candle closed below both." : "No candle-close-confirmed EMA 21/50 crossover.");

  // 3. Strong trend, a revisit to EMA 21, then a rejection candle in trend direction.
  const recent = bars.slice(-6, -1);
  const upTrend = ema21 > ema50 && ema50 > ema200 && ema21 > (ema21s.at(-5) || ema21);
  const downTrend = ema21 < ema50 && ema50 < ema200 && ema21 < (ema21s.at(-5) || ema21);
  const touched21Buy = recent.some((b) => b.low <= ema21 + atr * 0.2) || last.low <= ema21 + atr * 0.2;
  const touched21Sell = recent.some((b) => b.high >= ema21 - atr * 0.2) || last.high >= ema21 - atr * 0.2;
  const pullbackBuy = upTrend && touched21Buy && bullCandle && last.close > ema21;
  const pullbackSell = downTrend && touched21Sell && bearCandle && last.close < ema21;
  add("EMA21_PULLBACK", pullbackBuy ? "BUY" : pullbackSell ? "SELL" : "NEUTRAL", 89,
    pullbackBuy ? "Strong bullish EMA stack, pullback to EMA 21, bullish rejection and close confirmation." : pullbackSell ? "Strong bearish EMA stack, pullback to EMA 21, bearish rejection and close confirmation." : "No trend-aligned EMA 21 rejection setup confirmed.");

  // 4. S/R touch with close rejection; zones use prior candles only.
  const supportBounce = last.low <= support + atr * 0.3 && last.close > support + atr * 0.1 && bullCandle;
  const resistanceReject = last.high >= resistance - atr * 0.3 && last.close < resistance - atr * 0.1 && bearCandle;
  add("SUPPORT_RESIST", supportBounce ? "BUY" : resistanceReject ? "SELL" : "NEUTRAL", 86,
    supportBounce ? `Support-zone bounce (${support.toFixed(cfg.digits)}) with bullish close.` : resistanceReject ? `Resistance-zone rejection (${resistance.toFixed(cfg.digits)}) with bearish close.` : "No confirmed rejection candle at a prior S/R zone.");

  // 5. Close outside the prior range with meaningful body; a wick-only breach is not a signal.
  const closeBreakUp = last.close > resistance && last.open <= resistance && body >= atr * 0.25;
  const closeBreakDown = last.close < support && last.open >= support && body >= atr * 0.25;
  add("BREAKOUT", closeBreakUp ? "BUY" : closeBreakDown ? "SELL" : "NEUTRAL", 87,
    closeBreakUp ? `Full candle close above resistance ${resistance.toFixed(cfg.digits)}; wick-only breaks ignored.` : closeBreakDown ? `Full candle close below support ${support.toFixed(cfg.digits)}; wick-only breaks ignored.` : "No full-body close beyond the prior S/R range.");

  // 6. A prior close broke the level, then current price retested and reacted from it.
  const baseRange = bars.slice(-45, -8);
  const retestRangeHigh = Math.max(...baseRange.map((b) => b.high));
  const retestRangeLow = Math.min(...baseRange.map((b) => b.low));
  const intervening = bars.slice(-8, -1);
  const priorUpBreak = intervening.some((b) => b.close > retestRangeHigh && b.open <= retestRangeHigh);
  const priorDownBreak = intervening.some((b) => b.close < retestRangeLow && b.open >= retestRangeLow);
  const retestBuy = priorUpBreak && last.low <= retestRangeHigh + atr * 0.2 && last.close > retestRangeHigh && bullCandle;
  const retestSell = priorDownBreak && last.high >= retestRangeLow - atr * 0.2 && last.close < retestRangeLow && bearCandle;
  add("BREAK_RETEST", retestBuy ? "BUY" : retestSell ? "SELL" : "NEUTRAL", 90,
    retestBuy ? "Range → bullish close breakout → retest of broken resistance → bullish reaction." : retestSell ? "Range → bearish close breakout → retest of broken support → bearish reaction." : "No completed breakout-retest-reaction sequence.");

  // 7. RSI(14) extreme plus a confirming support/resistance rejection candle.
  const rsiBuy = rsi14 < 30 && last.low <= support + atr * 0.35 && bullCandle;
  const rsiSell = rsi14 > 70 && last.high >= resistance - atr * 0.35 && bearCandle;
  add("RSI_LEVEL", rsiBuy ? "BUY" : rsiSell ? "SELL" : "NEUTRAL", 85,
    rsiBuy ? `RSI 14 ${rsi14.toFixed(1)} below 30 with support + bullish candle confirmation.` : rsiSell ? `RSI 14 ${rsi14.toFixed(1)} above 70 with resistance + bearish candle confirmation.` : `RSI 14 ${rsi14.toFixed(1)} lacks an extreme-plus-S/R confirmation setup.`);

  // 8. Regular and hidden RSI divergence from the two latest halves of the swing window.
  const rsiAt = (i: number) => computeRSI(closes.slice(0, i + 1), 14);
  const mid = Math.max(10, bars.length - 13);
  const lowAStart = Math.max(0, bars.length - 26), lowBStart = mid;
  const priorLowIdx = lowAStart + bars.slice(lowAStart, lowBStart).reduce((best, b, i, arr) => b.low < arr[best].low ? i : best, 0);
  const recentLowIdx = lowBStart + bars.slice(lowBStart).reduce((best, b, i, arr) => b.low < arr[best].low ? i : best, 0);
  const priorHighIdx = lowAStart + bars.slice(lowAStart, lowBStart).reduce((best, b, i, arr) => b.high > arr[best].high ? i : best, 0);
  const recentHighIdx = lowBStart + bars.slice(lowBStart).reduce((best, b, i, arr) => b.high > arr[best].high ? i : best, 0);
  const bullRegular = bars[recentLowIdx].low < bars[priorLowIdx].low && rsiAt(recentLowIdx) > rsiAt(priorLowIdx);
  const bearRegular = bars[recentHighIdx].high > bars[priorHighIdx].high && rsiAt(recentHighIdx) < rsiAt(priorHighIdx);
  const bullHidden = bars[recentLowIdx].low > bars[priorLowIdx].low && rsiAt(recentLowIdx) < rsiAt(priorLowIdx) && upTrend;
  const bearHidden = bars[recentHighIdx].high < bars[priorHighIdx].high && rsiAt(recentHighIdx) > rsiAt(priorHighIdx) && downTrend;
  const divBuy = (bullRegular || bullHidden) && bullCandle;
  const divSell = (bearRegular || bearHidden) && bearCandle;
  const divDetail = bullRegular ? "Bullish divergence: price lower low, RSI higher low." : bearRegular ? "Bearish divergence: price higher high, RSI lower high." : bullHidden ? "Hidden bullish divergence: price higher low, RSI lower low in an uptrend." : bearHidden ? "Hidden bearish divergence: price lower high, RSI higher high in a downtrend." : "No paired regular/hidden RSI divergence confirmed.";
  add("RSI_DIVERGENCE", divBuy ? "BUY" : divSell ? "SELL" : "NEUTRAL", 88, divDetail);

  // 9. Pullback into 61.8% of the latest directional swing; risk/reward target >= 1:3.
  const fibWindow = bars.slice(-55, -1);
  const fibHigh = Math.max(...fibWindow.map((b) => b.high)), fibLow = Math.min(...fibWindow.map((b) => b.low));
  const fibHighIndex = bars.map((b) => b.high).lastIndexOf(fibHigh), fibLowIndex = bars.map((b) => b.low).lastIndexOf(fibLow);
  const spanSize = fibHigh - fibLow;
  const bull618 = fibHigh - spanSize * 0.618;
  const bear618 = fibLow + spanSize * 0.618;
  const fibBuy = fibLowIndex < fibHighIndex && Math.abs(last.low - bull618) <= atr * 0.35 && last.close > bull618 && bullCandle;
  const fibSell = fibHighIndex < fibLowIndex && Math.abs(last.high - bear618) <= atr * 0.35 && last.close < bear618 && bearCandle;
  add("FIB_618", fibBuy ? "BUY" : fibSell ? "SELL" : "NEUTRAL", 90,
    fibBuy ? `Up-swing 61.8% retracement (${bull618.toFixed(cfg.digits)}) reclaimed by bullish candle; target ≥3R.` : fibSell ? `Down-swing 61.8% retracement (${bear618.toFixed(cfg.digits)}) rejected by bearish candle; target ≥3R.` : "No 61.8% pullback + directional candle confirmation.");

  // 10. Master: needs at least five of the first nine independent strategies to agree.
  const independent = votes.slice(0, 9);
  const buy = independent.filter((v) => v.triggered && v.direction === "BUY");
  const sell = independent.filter((v) => v.triggered && v.direction === "SELL");
  const direction: SignalDirection = buy.length >= 5 && buy.length > sell.length ? "BUY" : sell.length >= 5 && sell.length > buy.length ? "SELL" : "NEUTRAL";
  const aligned = direction === "BUY" ? buy : direction === "SELL" ? sell : [];
  const leader = [...aligned].sort((a, b) => b.score - a.score)[0];
  const master = ALL_TEN_STRATEGIES[9];
  const masterScore = aligned.length ? Math.round(aligned.reduce((n, v) => n + v.score, 0) / aligned.length + 5) : 0;
  votes.push({ name: master.name, shortCode: master.shortCode, direction, score: Math.min(99, masterScore), triggered: direction !== "NEUTRAL", detail: direction === "NEUTRAL" ? `Master gate closed: ${Math.max(buy.length, sell.length)}/9 same-direction strategies; needs at least 5.` : `Master gate passed: ${aligned.length}/9 agree ${direction}; lead setup ${leader?.name || "unknown"}.` });

  const triggered = votes.filter((v) => v.triggered && (v.direction === direction || v.shortCode === "CONFLUENCE10"));
  const strategyCount = aligned.length;
  const leadStrategy = leader?.name || master.name;
  const confidence = Math.min(98, Math.max(0, Math.round(aligned.reduce((n, v) => n + v.score, 0) / Math.max(1, aligned.length) + (strategyCount >= 7 ? 8 : strategyCount >= 6 ? 5 : 6))));
  const actionable = direction !== "NEUTRAL" && strategyCount >= 3 && confidence >= 65;
  const tradeSide = direction === "SELL" ? "SELL" : "BUY";
  const latestSwingLow = Math.min(...bars.slice(-12).map((b) => b.low));
  const latestSwingHigh = Math.max(...bars.slice(-12).map((b) => b.high));
  const structuralStop = tradeSide === "BUY" ? latestSwingLow - atr * 0.1 : latestSwingHigh + atr * 0.1;
  const minStop = tradeSide === "BUY" ? entry - atr * 0.8 : entry + atr * 0.8;
  const stop = tradeSide === "BUY" ? Math.min(structuralStop, minStop) : Math.max(structuralStop, minStop);
  const risk = Math.max(Math.abs(entry - stop), atr * 0.8);
  const rr = aligned.some((v) => v.shortCode === "FIB_618") ? 3 : 2;
  const target = tradeSide === "BUY" ? entry + risk * rr : entry - risk * rr;
  const sl = Number(stop.toFixed(cfg.digits)), tp = Number(target.toFixed(cfg.digits));
  const rationale = `[${master.name}: ${strategyCount}/9 independent agree | ${triggered.length}/10 incl. master] Lead: ${leadStrategy}. ${aligned.map((v) => `${v.shortCode}(${v.score}%)`).join(" + ") || "No consensus"}. ${votes[9].detail}`;

  return {
    symbol, timeframe, direction: actionable ? direction : "NEUTRAL", entry_price: entry,
    stop_loss: actionable ? sl : Number((tradeSide === "BUY" ? entry - atr : entry + atr).toFixed(cfg.digits)),
    take_profit: actionable ? tp : Number((tradeSide === "BUY" ? entry + atr * 2 : entry - atr * 2).toFixed(cfg.digits)),
    atr_value: Number(atr.toFixed(cfg.digits)), rsi_14: rsi14,
    ema_20: Number(computeEMA(closes, 20).at(-1)!.toFixed(cfg.digits)),
    ema_50: Number(ema50.toFixed(cfg.digits)), ema_200: Number(ema200.toFixed(cfg.digits)),
    risk_reward: actionable ? `1:${rr}` : "1:2", confidence_score: confidence,
    strategy_used: leadStrategy, confluence_count: strategyCount + (actionable ? 1 : 0),
    strategy_breakdown: votes, rationale, status: actionable ? "PENDING" : "SKIPPED",
    mt5_ticket: null, executed_at: null,
  };
}

export async function runFullMarketAnalysisScan(
  tradeHistory: ClosedTrade[] = []
): Promise<{
  signals: Omit<AISignal, "id" | "created_at">[];
  actionableCount: number;
  feedSources: Record<string, string>;
  leaderboard: StrategyLeaderboardRow[];
}> {
  const leaderboard = computeStrategyLeaderboard(tradeHistory);
  const priorityWeights = new Map<StrategyName, number>(
    leaderboard.map((row) => [row.name, row.priorityWeight])
  );

  const generated: Omit<AISignal, "id" | "created_at">[] = [];
  const feedSources: Record<string, string> = {};

  await Promise.all(
    ANALYZED_SYMBOLS.map(async (symbol) => {
      const [m5, m15, h1] = await Promise.all([
        getMarketCandlesByInterval(symbol, "5m"),
        getMarketCandlesByInterval(symbol, "15m"),
        getMarketCandlesByInterval(symbol, "1h"),
      ]);
      feedSources[`${symbol}_5m`] = m5.feedSource;
      feedSources[`${symbol}_15m`] = m15.feedSource;
      feedSources[`${symbol}_1h`] = h1.feedSource;

      const evaluated = evaluateTenStrategies(
        symbol, "15m", m15.bars, h1.bars, m15.bars, m5.bars, priorityWeights
      );
      const allFeedsLive = [m5.feedSource, m15.feedSource, h1.feedSource].every((source) => source !== "SYNTHETIC_FAILOVER_FEED");
      generated.push(allFeedsLive ? evaluated : {
        ...evaluated,
        direction: "NEUTRAL",
        status: "SKIPPED",
        confidence_score: 0,
        confluence_count: 0,
        rationale: `No execution signal: synthetic failover candle data was detected for ${symbol}; live completed-candle feeds are required.`,
      });
      generated.push(
        evaluateTenStrategies(
          symbol,
          "1h",
          h1.bars,
          h1.bars,
          m15.bars,
          m5.bars,
          priorityWeights
        )
      );
    })
  );

  generated.sort((a, b) => b.confidence_score - a.confidence_score);
  const actionableCount = generated.filter((s) => s.status === "PENDING").length;

  return { signals: generated, actionableCount, feedSources, leaderboard };
}

