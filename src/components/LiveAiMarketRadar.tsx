"use client";

import { Activity, AlertTriangle, Clock3, Radio, RefreshCw, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

type RadarSignal = {
  id: string; symbol: string; timeframe: string; direction: string; entry_price: number;
  stop_loss: number; take_profit: number; confidence_score: number; strategy_used?: string;
  confluence_count?: number; rationale?: string; status: string; created_at: string;
};
type RadarLog = { source: string; level: string; message: string; metadata?: Record<string, unknown>; created_at: string };
type Feed = {
  symbol: string; reference: string; source: string; latestAt: string | null; ageSeconds: number | null;
  fresh: boolean; price: number | null; changePct: number | null;
  bars: { time: number; open: number; high: number; low: number; close: number }[];
  support1: number | null; support2: number | null; resistance1: number | null; resistance2: number | null;
};
type RadarPayload = {
  source: string; observedAt: string; signals: RadarSignal[]; logs: RadarLog[];
  control: { ai_worker_running: boolean; demo_mode_locked: boolean; mt5_heartbeat_at: string | null; ai_last_scan_at: string | null; updated_at: string } | null;
  feeds: Feed[]; scannerCoverage: string[];
};
type PairView = Feed & { signal: RadarSignal | null; momentum: "BULLISH" | "BEARISH" | "FLAT" | "UNAVAILABLE"; flowTone: string };

const SYMBOL_ORDER = ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "GBPJPY", "AUDUSD", "USDCAD", "BTCUSD", "ETHUSD", "US30", "NAS100", "USOIL"];
const fmt = (n: number | null, digits = 5) => n == null || !Number.isFinite(n) ? "—" : n.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: digits });
const ageLabel = (seconds: number | null) => seconds == null ? "NO QUOTE" : seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m`;

function MiniSparkline({ feed, color }: { feed: Feed; color: string }) {
  const values = feed.bars.map((b) => b.close).filter(Number.isFinite);
  if (values.length < 2) return <div className="flex h-9 items-center justify-center text-[9px] text-slate-600">Awaiting candle history</div>;
  const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const points = values.map((v, i) => `${(i / (values.length - 1)) * 100},${30 - ((v - min) / span) * 25}`).join(" ");
  return <svg viewBox="0 0 100 32" className="h-9 w-full overflow-visible" aria-label={`${feed.symbol} 15 minute candle close sparkline`}>
    <polyline points={points} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="100" cy={30 - ((values[values.length - 1] - min) / span) * 25} r="2.3" fill={color} />
  </svg>;
}

function PulseWave({ active }: { active: boolean }) {
  return <svg viewBox="0 0 200 48" className={`h-11 w-40 ${active ? "opacity-100" : "opacity-45"}`} aria-label={active ? "Recent scanner pulse" : "Scanner pulse stale"}>
    <defs><linearGradient id="radar-wave" x1="0" x2="1"><stop stopColor="#10b981" stopOpacity=".15"/><stop offset=".55" stopColor="#34d399"/><stop offset="1" stopColor="#10b981" stopOpacity=".2"/></linearGradient></defs>
    <path d="M0 24 H39 L48 24 L55 15 L64 34 L73 7 L82 39 L91 21 L101 24 H200" fill="none" stroke="url(#radar-wave)" strokeWidth="2.5" strokeLinecap="round" className={active ? "radar-pulse" : ""}/>
    <path d="M0 24 H200" fill="none" stroke="#1e293b" strokeWidth="1" strokeDasharray="3 5"/>
  </svg>;
}

function SignalBadge({ pair }: { pair: PairView }) {
  if (!pair.signal) return <span className="rounded border border-slate-700 px-1.5 py-0.5 text-[8px] tracking-wide text-slate-500">NO SCAN SIGNAL</span>;
  const filtered = pair.signal.status === "FILTERED";
  const bullish = pair.signal.direction === "BUY";
  const className = filtered ? "border-amber-500/40 bg-amber-500/10 text-amber-300" : bullish ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300" : pair.signal.direction === "SELL" ? "border-rose-500/35 bg-rose-500/10 text-rose-300" : "border-slate-700 bg-slate-800/50 text-slate-400";
  return <span className={`max-w-full truncate rounded border px-1.5 py-0.5 text-[8px] tracking-wide ${className}`} title={`${pair.signal.strategy_used || "Unknown strategy"} · ${pair.signal.status}`}>
    {filtered ? "MK FILTERED" : pair.signal.strategy_used || "Unknown strategy"}
  </span>;
}

export default function LiveAiMarketRadar() {
  const [data, setData] = useState<RadarPayload | null>(null);
  const [selectedSymbol, setSelectedSymbol] = useState("XAUUSD");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastPoll, setLastPoll] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/worker/radar", { cache: "no-store" });
      if (response.status === 401) { setError("Owner session expired. Sign in again to view live radar."); return; }
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.message || body.error || `Radar API returned ${response.status}`);
      }
      const payload = await response.json() as RadarPayload;
      setData(payload);
      setError(null);
      setLastPoll(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Live radar feed unavailable.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 2000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const pairs = useMemo<PairView[]>(() => {
    const feeds = new Map((data?.feeds || []).map((f) => [f.symbol, f]));
    const signalsBySymbol = new Map<string, RadarSignal[]>();
    for (const signal of data?.signals || []) {
      const rows = signalsBySymbol.get(signal.symbol) || [];
      rows.push(signal);
      signalsBySymbol.set(signal.symbol, rows);
    }
    return SYMBOL_ORDER.map((symbol) => {
      const blank: Feed = { symbol, reference: "Not covered", source: "No live reference feed", latestAt: null, ageSeconds: null, fresh: false, price: null, changePct: null, bars: [], support1: null, support2: null, resistance1: null, resistance2: null };
      const feed = feeds.get(symbol) || blank;
      const recent = (signalsBySymbol.get(symbol) || []).filter((s) => Date.now() - Date.parse(s.created_at) <= 10 * 60_000).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
      const signal = recent.find((s) => s.direction === "BUY" || s.direction === "SELL") || recent[0] || null;
      const pct = feed.fresh ? feed.changePct : null;
      const momentum: PairView["momentum"] = pct == null ? "UNAVAILABLE" : pct > 0.015 ? "BULLISH" : pct < -0.015 ? "BEARISH" : "FLAT";
      const flowTone = signal?.status === "FILTERED" ? "#fbbf24" : signal?.direction === "BUY" ? "#10b981" : signal?.direction === "SELL" ? "#f43f5e" : momentum === "BULLISH" ? "#10b981" : momentum === "BEARISH" ? "#f43f5e" : "#475569";
      return { ...feed, signal, momentum, flowTone };
    }).sort((a, b) => Math.abs(b.changePct ?? 0) - Math.abs(a.changePct ?? 0));
  }, [data]);

  const selected = pairs.find((pair) => pair.symbol === selectedSymbol) || pairs[0];
  const freshFeeds = pairs.filter((pair) => pair.fresh && pair.changePct != null);
  const bullCount = freshFeeds.filter((pair) => (pair.changePct || 0) > 0.015).length;
  const bearCount = freshFeeds.filter((pair) => (pair.changePct || 0) < -0.015).length;
  const freshHeartbeat = !!data?.control?.mt5_heartbeat_at && Date.now() - Date.parse(data.control.mt5_heartbeat_at) <= 15_000;
  const freshScan = !!data?.control?.ai_last_scan_at && Date.now() - Date.parse(data.control.ai_last_scan_at) <= 180_000;
  const latestBrainLog = data?.logs.find((log) => log.source === "AI_BRAIN") || null;
  const scannerActive = !!data?.control?.ai_worker_running && !!data?.control?.demo_mode_locked && freshHeartbeat && freshScan;
  const signalCoverage = data?.scannerCoverage?.length || 0;

  return <section className="overflow-hidden rounded-2xl border border-emerald-900/50 bg-[#070B14] shadow-[0_0_40px_rgba(16,185,129,.07)]" aria-label="Live AI Market Radar and Neural Flow Visualizer">
    <style jsx>{`
      @keyframes radarPulse { 0% { stroke-dashoffset: 60; opacity: .35; } 50% { opacity: 1; } 100% { stroke-dashoffset: 0; opacity: .35; } }
      @keyframes radarGlow { 0%,100% { box-shadow: 0 0 0 rgba(16,185,129,0); } 50% { box-shadow: 0 0 16px rgba(16,185,129,.18); } }
      .radar-pulse { stroke-dasharray: 6 5; animation: radarPulse 1.6s linear infinite; }
      .radar-card-live { animation: radarGlow 2.4s ease-in-out infinite; }
      .flow-line { stroke-dasharray: 3 7; animation: radarPulse 2.4s linear infinite; }
      @media (prefers-reduced-motion: reduce) { .radar-pulse, .radar-card-live, .flow-line { animation: none; } }
    `}</style>
    <div className="border-b border-slate-800/90 bg-[radial-gradient(ellipse_at_top_left,rgba(16,185,129,.1),transparent_55%)] px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-2.5 text-emerald-300"><Activity className="h-5 w-5"/></div>
          <div className="min-w-0"><div className="flex flex-wrap items-center gap-x-2 gap-y-1"><h2 className="text-base font-black tracking-wide text-white sm:text-lg">LIVE AI MARKET RADAR</h2><span className="rounded-full border border-cyan-500/25 bg-cyan-500/10 px-2 py-0.5 text-[8px] font-bold tracking-[.16em] text-cyan-300">NEURAL FLOW</span></div><p className="mt-1 text-[10px] text-slate-500">Read-only Supabase analyzer output · 15m Yahoo reference candles · polling every 2s</p></div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 rounded-xl border border-emerald-500/20 bg-black/30 px-2.5 py-1.5"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#10b981]"/><span className="text-[9px] font-bold tracking-wider text-slate-400">▲ BULLISH</span><b className="font-mono text-sm text-emerald-300">{bullCount}</b></div>
          <div className="flex items-center gap-1.5 rounded-xl border border-rose-500/20 bg-black/30 px-2.5 py-1.5"><span className="h-1.5 w-1.5 rounded-full bg-rose-400 shadow-[0_0_8px_#f43f5e]"/><span className="text-[9px] font-bold tracking-wider text-slate-400">▼ BEARISH</span><b className="font-mono text-sm text-rose-300">{bearCount}</b></div>
          <PulseWave active={freshScan}/>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-[9px]">
        <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 ${scannerActive ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-amber-500/25 bg-amber-500/5 text-amber-300"}`}><Radio className="h-3 w-3"/>{scannerActive ? "REMOTE HEARTBEAT FRESH" : "REMOTE HEARTBEAT NOT VERIFIED"}</span>
        <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 ${freshScan ? "border-cyan-500/25 bg-cyan-500/5 text-cyan-300" : "border-slate-700 bg-slate-900 text-slate-400"}`}><Clock3 className="h-3 w-3"/>{freshScan ? "ANALYZER SCAN FRESH" : "WAITING FOR FRESH ANALYZER SCAN"}</span>
        <span className="text-slate-500">Reference feeds fresh: {freshFeeds.length}/12 · Strategy analyzer coverage: {signalCoverage}/12 (current backend: 4)</span>
        <span className="ml-auto inline-flex items-center gap-1 text-slate-600"><RefreshCw className="h-2.5 w-2.5"/>{lastPoll ? `Updated ${new Date(lastPoll).toLocaleTimeString()}` : "Connecting…"}</span>
      </div>
      {error && <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-700/30 bg-amber-950/20 px-3 py-2 text-[10px] text-amber-200"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0"/><span>Radar data warning: {error}. No sample values are substituted.</span></div>}
      {data && !data.feeds.some((f) => f.fresh) && <div className="mt-3 rounded-lg border border-slate-700/70 bg-slate-900/40 px-3 py-2 text-[10px] text-slate-400">No fresh reference candles are available right now. Existing saved analyzer signals and worker logs remain visible where present.</div>}
    </div>

    <div className="grid grid-cols-1 gap-3 p-3 xl:grid-cols-[190px_minmax(230px,.8fr)_minmax(330px,1.25fr)_minmax(285px,1fr)] sm:p-4">
      {/* Column 1: ranked universe */}
      <div className="min-w-0 rounded-xl border border-slate-800/90 bg-[#090E18] p-3">
        <div className="mb-2 flex items-center justify-between"><h3 className="text-[9px] font-black tracking-[.15em] text-slate-400">RANKED UNIVERSE</h3><span className="text-[8px] text-slate-600">15m Δ</span></div>
        <div className="space-y-1.5">
          {pairs.map((pair, index) => <button key={pair.symbol} onClick={() => setSelectedSymbol(pair.symbol)} className={`w-full rounded-lg border px-2 py-2 text-left transition ${pair.symbol === selected?.symbol ? "border-emerald-500/35 bg-emerald-500/[.08]" : "border-transparent bg-slate-900/35 hover:border-slate-700"}`}>
            <div className="flex items-center justify-between gap-1"><span className="flex min-w-0 items-center gap-1.5"><span className="font-mono text-[8px] text-slate-600">{String(index + 1).padStart(2,"0")}</span><b className="truncate font-mono text-[10px] text-slate-200">{pair.symbol}</b></span><span className={`whitespace-nowrap font-mono text-[9px] font-bold ${pair.changePct == null || !pair.fresh ? "text-slate-600" : pair.changePct >= 0 ? "text-emerald-300" : "text-rose-300"}`}>{pair.changePct == null || !pair.fresh ? "—" : `${pair.changePct > 0 ? "+" : ""}${pair.changePct.toFixed(3)}%`}</span></div>
            <div className="mt-1.5 flex min-h-4 items-center justify-between gap-1"><SignalBadge pair={pair}/><span className="text-[8px] text-slate-600">{pair.signal ? `${pair.signal.confluence_count ?? 0}/10` : pair.momentum === "UNAVAILABLE" ? "NO FEED" : `${pair.momentum} · price only`}</span></div>
          </button>)}
        </div>
      </div>

      {/* Column 2: animated signal routing */}
      <div className="min-w-0 rounded-xl border border-slate-800/90 bg-[#090E18] p-3">
        <div className="mb-2 flex items-center justify-between"><h3 className="text-[9px] font-black tracking-[.15em] text-slate-400">NEURAL FLOW ROUTER</h3><span className="text-[8px] text-emerald-500/80">LIVE ROUTING</span></div>
        <div className="relative h-[448px] overflow-hidden rounded-lg border border-slate-800/70 bg-[#070b14]">
          <svg viewBox="0 0 260 448" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-label="Animated neural flow connections from symbol list to market signal cards">
            <defs><filter id="radar-blur"><feGaussianBlur stdDeviation="2.4" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
            {pairs.map((pair, index) => {
              const y1 = 12 + index * 35.5;
              const y2 = 20 + (((index * 7) % 12) * 34.5);
              const path = `M 2 ${y1} C 92 ${y1}, 105 ${y2}, 248 ${y2}`;
              return <g key={pair.symbol} opacity={pair.symbol === selected?.symbol ? 1 : pair.signal ? .55 : .24}>
                <path d={path} fill="none" stroke={pair.flowTone} strokeWidth={pair.symbol === selected?.symbol ? 1.5 : .8} className="flow-line"/>
                {pair.fresh && <circle r="2" fill={pair.flowTone} filter="url(#radar-blur)"><animateMotion dur={`${2.4 + (index % 4) * .45}s`} repeatCount="indefinite" path={path}/></circle>}
              </g>;
            })}
            <line x1="4" y1="0" x2="4" y2="448" stroke="#1e293b"/><line x1="250" y1="0" x2="250" y2="448" stroke="#1e293b"/>
            {pairs.map((pair, index) => <g key={`${pair.symbol}-nodes`}><circle cx="4" cy={12 + index * 35.5} r={pair.symbol === selected?.symbol ? 3 : 1.7} fill={pair.flowTone}/><circle cx="250" cy={20 + (((index * 7) % 12) * 34.5)} r={pair.symbol === selected?.symbol ? 3 : 1.5} fill={pair.flowTone}/></g>)}
          </svg>
          <div className="absolute bottom-2 left-2 right-2 flex justify-between text-[7px] font-bold tracking-[.12em] text-slate-600"><span>SYMBOL INPUT</span><span>SCAN OUTPUT</span></div>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-1.5 text-[8px] text-slate-500"><div className="flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-emerald-400"/>BUY / bullish</div><div className="flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-rose-400"/>SELL / bearish</div><div className="flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-amber-300"/>Mk filtered</div><div className="flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-slate-600"/>No scan record</div></div>
      </div>

      {/* Column 3: real candle mini-cards */}
      <div className="min-w-0 rounded-xl border border-slate-800/90 bg-[#090E18] p-3">
        <div className="mb-2 flex items-center justify-between"><h3 className="text-[9px] font-black tracking-[.15em] text-slate-400">PAIR MOMENTUM GRID</h3><span className="text-[8px] text-slate-600">15m completed candles</span></div>
        <div className="grid max-h-[482px] grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3 2xl:grid-cols-2">
          {pairs.map((pair) => {
            const directionColor = pair.flowTone;
            const selectedCard = pair.symbol === selected?.symbol;
            const buildUp = pair.momentum === "UNAVAILABLE" ? "NO LIVE FEED" : pair.momentum === "FLAT" ? "NEUTRAL / RANGE" : `${pair.momentum} BUILD-UP`;
            return <button key={pair.symbol} onClick={() => setSelectedSymbol(pair.symbol)} className={`min-w-0 rounded-lg border p-2 text-left transition ${selectedCard ? "border-cyan-500/40 bg-cyan-500/[.06]" : "border-slate-800 bg-[#070B13] hover:border-slate-600"}`}>
              <div className="flex items-center justify-between gap-1"><b className="font-mono text-[9px] text-slate-200">{pair.symbol}</b><span className="text-[7px] text-slate-600">{ageLabel(pair.ageSeconds)}</span></div>
              <MiniSparkline feed={pair} color={directionColor}/>
              <div className="mt-0.5 flex items-center justify-between gap-1"><span className="font-mono text-[9px] font-bold" style={{ color: pair.fresh ? directionColor : "#64748b" }}>{pair.changePct == null || !pair.fresh ? "—" : `${pair.changePct > 0 ? "+" : ""}${pair.changePct.toFixed(3)}%`}</span><span className="truncate text-[7px] font-bold tracking-wide" style={{ color: pair.fresh ? directionColor : "#64748b" }}>{buildUp}</span></div>
              <div className="mt-1 truncate"><SignalBadge pair={pair}/></div>
            </button>;
          })}
        </div>
      </div>

      {/* Column 4: selected pair detail + actual pivot levels */}
      <div className="min-w-0 rounded-xl border border-slate-800/90 bg-[#090E18] p-3">
        <div className="mb-2 flex items-center justify-between"><h3 className="text-[9px] font-black tracking-[.15em] text-slate-400">FOCUS · S/R MAP</h3><span className="text-[8px] text-slate-600">ACTUAL PIVOTS</span></div>
        {selected && <div className="space-y-3">
          <div className={`radar-card-live rounded-xl border p-3 ${selected.signal?.direction === "BUY" ? "border-emerald-500/35 bg-emerald-950/15" : selected.signal?.direction === "SELL" ? "border-rose-500/35 bg-rose-950/15" : "border-slate-700 bg-slate-950/50"}`}>
            <div className="flex items-start justify-between gap-2"><div><div className="font-mono text-xl font-black tracking-wide text-white">{selected.symbol}</div><div className="mt-1 text-[8px] text-slate-500">{selected.reference} · {selected.source}</div></div>
              <span className={`rounded-md border px-2 py-1 text-[9px] font-black tracking-wider ${selected.signal?.direction === "BUY" ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300" : selected.signal?.direction === "SELL" ? "border-rose-500/35 bg-rose-500/10 text-rose-300" : "border-slate-700 text-slate-400"}`}>{selected.signal?.direction === "BUY" ? "▲ BULLISH" : selected.signal?.direction === "SELL" ? "▼ BEARISH" : selected.momentum === "UNAVAILABLE" ? "NO DATA" : selected.momentum === "FLAT" ? "RANGE" : `${selected.momentum} · PRICE`}</span>
            </div>
            <div className="mt-3 flex items-end justify-between"><div><div className="text-[8px] uppercase tracking-wider text-slate-500">Latest reference close</div><div className="font-mono text-lg font-bold text-white">{fmt(selected.price, 5)}</div></div><div className={`font-mono text-sm font-bold ${selected.changePct == null || !selected.fresh ? "text-slate-500" : selected.changePct >= 0 ? "text-emerald-300" : "text-rose-300"}`}>{selected.changePct == null || !selected.fresh ? "—" : `${selected.changePct > 0 ? "+" : ""}${selected.changePct.toFixed(3)}%`}</div></div>
            <div className="mt-2 rounded-lg bg-black/25 px-2 py-2"><MiniSparkline feed={selected} color={selected.flowTone}/></div>
            <div className="mt-2 flex items-center justify-between text-[8px] text-slate-500"><span>Quote age · {ageLabel(selected.ageSeconds)}</span><span>{selected.latestAt ? new Date(selected.latestAt).toLocaleString() : "No candle timestamp"}</span></div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {[{ label: "RESISTANCE 2", value: selected.resistance2, tone: "text-rose-300" }, { label: "RESISTANCE 1", value: selected.resistance1, tone: "text-rose-200" }, { label: "SUPPORT 1", value: selected.support1, tone: "text-emerald-200" }, { label: "SUPPORT 2", value: selected.support2, tone: "text-emerald-300" }].map((level) => <div key={level.label} className="rounded-lg border border-slate-800 bg-black/20 p-2"><div className="text-[7px] font-bold tracking-[.12em] text-slate-600">{level.label}</div><div className={`mt-1 font-mono text-xs font-bold ${level.tone}`}>{fmt(level.value, 5)}</div></div>)}
          </div>

          <div className="rounded-xl border border-slate-800 bg-black/20 p-3">
            <div className="flex items-center gap-1.5 text-[8px] font-bold tracking-[.14em] text-slate-500"><ShieldCheck className="h-3 w-3 text-cyan-400"/>10-STRATEGY BRAIN CONFIRMATION</div>
            {selected.signal ? <>
              <div className="mt-2 flex flex-wrap items-center gap-1.5"><span className={`rounded px-1.5 py-1 text-[8px] font-bold ${selected.signal.direction === "BUY" ? "bg-emerald-500/10 text-emerald-300" : selected.signal.direction === "SELL" ? "bg-rose-500/10 text-rose-300" : "bg-slate-800 text-slate-300"}`}>{selected.signal.direction} · {selected.signal.status}</span><span className="rounded bg-cyan-500/10 px-1.5 py-1 text-[8px] text-cyan-300">{selected.signal.confluence_count ?? "?"}/10 votes</span><span className="text-[8px] text-slate-500">{selected.signal.confidence_score}%</span></div>
              <p className="mt-2 text-[9px] leading-relaxed text-slate-300">{selected.signal.strategy_used || "Strategy not recorded"}</p>
              <p className="mt-1 text-[8px] leading-relaxed text-slate-500">Persisted analyzer record · {new Date(selected.signal.created_at).toLocaleString()}</p>
            </> : <p className="mt-2 text-[9px] leading-relaxed text-slate-500">No recent Supabase analyzer signal for this pair. The 10-strategy analyzer currently scans {data?.scannerCoverage.join(", ") || "no symbols"}; this card does not invent a strategy verdict.</p>}
          </div>
          {latestBrainLog && <div className="rounded-lg border border-slate-800 bg-black/20 p-2 text-[8px] text-slate-500"><span className="font-bold text-slate-400">LATEST /api/worker/analyze LOG</span><p className="mt-1 line-clamp-3">{latestBrainLog.message}</p><span className="mt-1 block">{new Date(latestBrainLog.created_at).toLocaleString()}</span></div>}
        </div>}
      </div>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 bg-black/15 px-4 py-2 text-[8px] text-slate-600"><span>Reference feeds can differ from broker execution prices. S/R levels are local 15m pivot highs/lows; they are not trade instructions.</span><span>{data?.source || (loading ? "Reading live feeds…" : "No source connected")}</span></div>
  </section>;
}
