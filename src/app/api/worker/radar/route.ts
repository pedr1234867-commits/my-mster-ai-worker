import { NextRequest, NextResponse } from "next/server";
import { OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import { getServerSupabase } from "@/lib/store";

export const dynamic = "force-dynamic";

const PAIRS = [
  { symbol: "XAUUSD", ticker: "GC=F", digits: 2, reference: "Gold futures" },
  { symbol: "EURUSD", ticker: "EURUSD=X", digits: 5, reference: "Yahoo FX" },
  { symbol: "GBPUSD", ticker: "GBPUSD=X", digits: 5, reference: "Yahoo FX" },
  { symbol: "USDJPY", ticker: "JPY=X", digits: 3, reference: "Yahoo FX" },
  { symbol: "GBPJPY", ticker: "GBPJPY=X", digits: 3, reference: "Yahoo FX" },
  { symbol: "AUDUSD", ticker: "AUDUSD=X", digits: 5, reference: "Yahoo FX" },
  { symbol: "USDCAD", ticker: "CAD=X", digits: 5, reference: "Yahoo FX" },
  { symbol: "BTCUSD", ticker: "BTC-USD", digits: 2, reference: "Yahoo spot index" },
  { symbol: "ETHUSD", ticker: "ETH-USD", digits: 2, reference: "Yahoo spot index" },
  { symbol: "US30", ticker: "YM=F", digits: 0, reference: "Dow futures proxy" },
  { symbol: "NAS100", ticker: "NQ=F", digits: 2, reference: "Nasdaq futures proxy" },
  { symbol: "USOIL", ticker: "CL=F", digits: 2, reference: "WTI futures proxy" },
] as const;

type Bar = { time: number; open: number; high: number; low: number; close: number };
type Feed = {
  symbol: string; reference: string; source: string; latestAt: string | null; ageSeconds: number | null;
  fresh: boolean; price: number | null; changePct: number | null; bars: Bar[];
  support1: number | null; support2: number | null; resistance1: number | null; resistance2: number | null;
};

let marketCache: { expiresAt: number; value: Feed[] } | null = null;
let marketInFlight: Promise<Feed[]> | null = null;

function pivotLevels(bars: Bar[], price: number, digits: number) {
  const lows: number[] = [];
  const highs: number[] = [];
  const sample = bars.slice(-48);
  for (let i = 2; i < sample.length - 2; i++) {
    const b = sample[i];
    if ([sample[i - 2].low, sample[i - 1].low, sample[i + 1].low, sample[i + 2].low].every((v) => b.low <= v)) lows.push(b.low);
    if ([sample[i - 2].high, sample[i - 1].high, sample[i + 1].high, sample[i + 2].high].every((v) => b.high >= v)) highs.push(b.high);
  }
  const unique = (values: number[]) => Array.from(new Set(values.map((v) => Number(v.toFixed(digits)))));
  const supports = unique(lows).filter((v) => v < price).sort((a, b) => b - a).slice(0, 2);
  const resistances = unique(highs).filter((v) => v > price).sort((a, b) => a - b).slice(0, 2);
  return {
    support1: supports[0] ?? null, support2: supports[1] ?? null,
    resistance1: resistances[0] ?? null, resistance2: resistances[1] ?? null,
  };
}

async function loadMarketFeeds(): Promise<Feed[]> {
  if (marketCache && marketCache.expiresAt > Date.now()) return marketCache.value;
  if (marketInFlight) return marketInFlight;
  marketInFlight = Promise.all(PAIRS.map(async (pair): Promise<Feed> => {
    const blank: Feed = {
      symbol: pair.symbol, reference: pair.reference, source: "Yahoo Finance reference feed",
      latestAt: null, ageSeconds: null, fresh: false, price: null, changePct: null, bars: [],
      support1: null, support2: null, resistance1: null, resistance2: null,
    };
    try {
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(pair.ticker)}?interval=15m&range=5d`;
      const response = await fetch(url, {
        cache: "no-store", headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(4500),
      });
      if (!response.ok) return blank;
      const json = await response.json();
      const result = json?.chart?.result?.[0];
      const timestamps: number[] = result?.timestamp || [];
      const quote = result?.indicators?.quote?.[0];
      if (!quote || timestamps.length < 2) return blank;
      const now = Date.now();
      const bars: Bar[] = [];
      for (let i = 0; i < timestamps.length; i++) {
        const values = [quote.open?.[i], quote.high?.[i], quote.low?.[i], quote.close?.[i]];
        if (values.every((v) => typeof v === "number" && Number.isFinite(v)) && timestamps[i] * 1000 + 15 * 60_000 <= now) {
          bars.push({ time: timestamps[i] * 1000, open: values[0], high: values[1], low: values[2], close: values[3] });
        }
      }
      if (bars.length < 2) return blank;
      const last = bars[bars.length - 1];
      const previous = bars[bars.length - 2];
      const ageSeconds = Math.max(0, Math.round((now - last.time - 15 * 60_000) / 1000));
      return {
        ...blank,
        latestAt: new Date(last.time).toISOString(), ageSeconds, fresh: ageSeconds <= 45 * 60,
        price: last.close,
        changePct: previous.close ? Number(((last.close - previous.close) / previous.close * 100).toFixed(3)) : null,
        bars: bars.slice(-36),
        ...pivotLevels(bars, last.close, pair.digits),
      };
    } catch {
      return blank;
    }
  }));
  try {
    const value = await marketInFlight;
    marketCache = { expiresAt: Date.now() + 20_000, value };
    return value;
  } finally {
    marketInFlight = null;
  }
}

export async function GET(req: NextRequest) {
  const token = req.cookies.get(OWNER_COOKIE_NAME)?.value;
  if (!verifySessionTokenValue(token)) return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  const supabase = getServerSupabase();
  if (!supabase) return NextResponse.json({ error: "SUPABASE_UNAVAILABLE", message: "Live radar requires configured server-side Supabase; sample data is not shown." }, { status: 503 });

  const [signalResult, logResult, controlResult, feeds] = await Promise.all([
    supabase.from("signals").select("id,symbol,timeframe,direction,entry_price,stop_loss,take_profit,atr_value,confidence_score,strategy_used,confluence_count,rationale,status,created_at").order("created_at", { ascending: false }).limit(160),
    supabase.from("worker_logs").select("source,level,message,metadata,created_at").in("source", ["AI_BRAIN", "MT5_EXECUTOR", "MK_MENTALITY"]).order("created_at", { ascending: false }).limit(30),
    supabase.from("worker_control").select("ai_worker_running,demo_mode_locked,mt5_heartbeat_at,ai_last_scan_at,updated_at").eq("id", 1).maybeSingle(),
    loadMarketFeeds(),
  ]);
  if (signalResult.error || logResult.error || controlResult.error) {
    return NextResponse.json({ error: "RADAR_DATA_UNAVAILABLE", message: signalResult.error?.message || logResult.error?.message || controlResult.error?.message }, { status: 503 });
  }

  // The signals/logs are the persisted output of /api/worker/analyze and the remote MT5 worker.
  // This endpoint is read-only: it never invokes analyze, queues trades, or invents missing symbols.
  return NextResponse.json({
    source: "Supabase signals + worker_logs + Yahoo Finance reference candles",
    observedAt: new Date().toISOString(),
    signals: signalResult.data || [],
    logs: logResult.data || [],
    control: controlResult.data,
    feeds,
    scannerCoverage: ["XAUUSD", "EURUSD", "GBPUSD", "BTCUSD"],
  }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
