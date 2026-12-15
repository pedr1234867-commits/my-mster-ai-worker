import React from "react";

type Strategy = {
  id: number; name: string; code: string; roman: string; english: string;
  buy: string; sell: string; stop: string; target: string;
  visual: "trend" | "cross" | "pullback" | "zones" | "breakout" | "retest" | "rsi" | "divergence" | "fib" | "master";
};

const STRATEGIES: Strategy[] = [
  { id: 1, name: "Trend Following Strategy", code: "TREND_FOLLOW", visual: "trend", roman: "Kaam: HH/HL uptrend aur LH/LL downtrend follow karo.", english: "Trade structure only after two swing highs and lows confirm direction.", buy: "Higher High + Higher Low; bullish close ke baad BUY.", sell: "Lower High + Lower Low; bearish close ke baad SELL.", stop: "BUY: latest swing low ke neeche. SELL: latest swing high ke upar.", target: "Next structure zone; planned risk/reward at least 1:2." },
  { id: 2, name: "EMA Crossover Strategy", code: "EMA_CROSS", visual: "cross", roman: "Kaam: EMA 21/50 cross ko candle close se confirm karo.", english: "Ignore intrabar crosses; confirm the close beyond both averages.", buy: "EMA 21, EMA 50 ke upar cross + candle dono ke upar close.", sell: "EMA 21, EMA 50 ke neeche cross + candle dono ke neeche close.", stop: "Recent opposite swing ke bahar.", target: "Next S/R zone, minimum 2R plan." },
  { id: 3, name: "EMA 21 Pullback Strategy", code: "EMA21_PULLBACK", visual: "pullback", roman: "Strong trend mein EMA 21 pullback aur rejection candle ka wait.", english: "Use only with aligned EMA 21/50/200 trend and a confirmed rejection.", buy: "Uptrend; price EMA 21 ko test kare aur bullish rejection close de.", sell: "Downtrend; price EMA 21 ko test kare aur bearish rejection close de.", stop: "Pullback swing ke paar.", target: "Trend structure target; minimum 2R." },
  { id: 4, name: "Support & Resistance Strategy", code: "SUPPORT_RESIST", visual: "zones", roman: "Key support/resistance zone par confirmation candle ka wait.", english: "Use a confirmed bounce/rejection, not a blind limit entry.", buy: "Support zone touch + bullish close/rejection.", sell: "Resistance zone touch + bearish close/rejection.", stop: "Zone ke bahar with a small volatility buffer.", target: "Opposite zone or a preplanned 2R+ target." },
  { id: 5, name: "Breakout Strategy", code: "BREAKOUT", visual: "breakout", roman: "Sirf full candle close beyond S/R; wick-only fakeout reject.", english: "Require a meaningful candle body closing outside the prior range.", buy: "Resistance ke upar candle body close ho; wick-only cross nahi.", sell: "Support ke neeche candle body close ho; wick-only cross nahi.", stop: "Breakout candle / broken level ke doosri taraf.", target: "Next structure; at least 2R." },
  { id: 6, name: "Breakout Retest Strategy", code: "BREAK_RETEST", visual: "retest", roman: "Range → breakout → broken level retest → reaction confirmation.", english: "Enter only after the level holds on a retest and price reacts.", buy: "Close above resistance, retest as support, bullish reaction candle.", sell: "Close below support, retest as resistance, bearish reaction candle.", stop: "Retest swing ke bahar.", target: "Next zone or minimum 2R." },
  { id: 7, name: "RSI Strategy", code: "RSI_LEVEL", visual: "rsi", roman: "RSI 14 <30 / >70 ko S/R aur candle confirmation ke saath use karo.", english: "An extreme alone is not an entry; require location and price confirmation.", buy: "RSI <30 + support + bullish confirmation close.", sell: "RSI >70 + resistance + bearish confirmation close.", stop: "Confirmed support/resistance ke paar.", target: "Opposite zone; plan at least 2R." },
  { id: 8, name: "RSI Divergence Strategy", code: "RSI_DIVERGENCE", visual: "divergence", roman: "Price aur RSI ke regular/hidden divergence ko candle se confirm karo.", english: "Regular and hidden bullish/bearish divergence are shown; wait for price confirmation.", buy: "Regular: price LL, RSI HL. Hidden: price HL, RSI LL. Bullish candle confirm.", sell: "Regular: price HH, RSI LH. Hidden: price LH, RSI HH. Bearish candle confirm.", stop: "Divergence pivot ke bahar.", target: "Next S/R zone; minimum 2R." },
  { id: 9, name: "Fibonacci Retracement Strategy", code: "FIB_618", visual: "fib", roman: "Swing high/low mark karo; 61.8% pullback + reversal candle ka wait.", english: "Measure the latest completed impulse and wait for a 61.8% reaction.", buy: "Up-swing ka 61.8% retrace, bullish rejection close.", sell: "Down-swing ka 61.8% retrace, bearish rejection close.", stop: "Impulse swing ke beyond; invalidate setup if broken.", target: "Risk/reward target at least 1:3." },
  { id: 10, name: "Multi-Strategy Confluence Master", code: "CONFLUENCE10", visual: "master", roman: "Strategies 1–9 mein kam az kam 5 same-direction votes + Mk guard.", english: "Master gate requires 5/9 aligned independent setups before any demo order.", buy: "At least 5 bullish votes, confidence/risk gates and Mk clearance.", sell: "At least 5 bearish votes, confidence/risk gates and Mk clearance.", stop: "Structure-based swing stop with the worker's risk cap.", target: "At least 2R; Fibonacci-led entries target 3R. Demo-only execution." },
];

const candleCloses = [148, 138, 144, 128, 132, 116, 120, 106, 112, 96, 104, 86, 94, 80, 88, 68, 76, 62, 73, 54];

function StrategyDiagram({ strategy }: { strategy: Strategy }) {
  const bullish = ["trend", "pullback", "zones", "breakout", "retest", "rsi", "divergence", "fib", "master"].includes(strategy.visual);
  const candleColor = (i: number) => (i % 4 === 1 ? "#fb7185" : "#34d399");
  const candles = candleCloses.map((close, i) => {
    const x = 20 + i * 16;
    const open = i === 0 ? close + 8 : candleCloses[i - 1];
    const high = Math.min(open, close) - (i % 3 === 0 ? 8 : 4);
    const low = Math.max(open, close) + (i % 4 === 0 ? 10 : 6);
    return <g key={i} opacity={0.96}><line x1={x + 4} x2={x + 4} y1={high} y2={low} stroke={candleColor(i)} strokeWidth="1.5"/><rect x={x} y={Math.min(open, close)} width="8" height={Math.max(4, Math.abs(open - close))} rx="1" fill={candleColor(i)}/></g>;
  });
  const ema21 = candleCloses.map((v, i) => `${24 + i * 16},${v + 19}`).join(" ");
  const ema50 = candleCloses.map((v, i) => `${24 + i * 16},${v + 40}`).join(" ");
  return <svg viewBox="0 0 360 210" role="img" aria-label={`${strategy.name} custom candlestick chart`} className="w-full rounded-xl border border-slate-700 bg-[#090e18]">
    <defs><marker id={`arrow-${strategy.id}`} markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L7,3 z" fill="#fbbf24"/></marker></defs>
    <rect x="0" y="0" width="360" height="210" rx="14" fill="#0b1220"/>
    {[30,65,100,135,170].map(y=><line key={y} x1="12" x2="348" y1={y} y2={y} stroke="#1e293b" strokeDasharray="3 5"/>)}
    {(strategy.visual === "zones" || strategy.visual === "breakout" || strategy.visual === "retest" || strategy.visual === "rsi" || strategy.visual === "master") && <>
      <rect x="12" y="49" width="336" height="18" fill="#fb7185" opacity=".11"/><line x1="12" x2="348" y1="58" y2="58" stroke="#fb7185" strokeDasharray="5 4"/><text x="16" y="45" fill="#fda4af" fontSize="8">RESISTANCE / SUPPLY</text>
      <rect x="12" y="130" width="336" height="18" fill="#34d399" opacity=".1"/><line x1="12" x2="348" y1="139" y2="139" stroke="#34d399" strokeDasharray="5 4"/><text x="16" y="160" fill="#6ee7b7" fontSize="8">SUPPORT / DEMAND</text>
    </>}
    {candles}
    <polyline points={ema21} fill="none" stroke="#38bdf8" strokeWidth="2" opacity=".9"/>
    <polyline points={ema50} fill="none" stroke="#c084fc" strokeWidth="2" opacity=".82"/>
    <text x="254" y="184" fill="#7dd3fc" fontSize="8">EMA 21</text><text x="302" y="184" fill="#d8b4fe" fontSize="8">EMA 50</text>
    <line x1="230" x2="347" y1="83" y2="83" stroke="#34d399" strokeDasharray="3 3"/><text x="315" y="78" fill="#6ee7b7" fontSize="8">TP</text>
    <line x1="230" x2="347" y1="117" y2="117" stroke="#fb7185" strokeDasharray="3 3"/><text x="315" y="113" fill="#fda4af" fontSize="8">SL</text>
    {strategy.visual === "cross" && <><circle cx="165" cy="96" r="12" fill="none" stroke="#fbbf24" strokeWidth="2"/><text x="112" y="28" fill="#fde68a" fontSize="9">EMA 21 crosses 50 + close</text></>}
    {strategy.visual === "pullback" && <><line x1="208" y1="78" x2="240" y2="108" stroke="#fbbf24" strokeWidth="2" markerEnd={`url(#arrow-${strategy.id})`}/><text x="172" y="48" fill="#fde68a" fontSize="9">EMA 21 pullback</text></>}
    {(strategy.visual === "breakout" || strategy.visual === "retest") && <><line x1="226" y1="106" x2="272" y2="54" stroke="#fbbf24" strokeWidth="2" markerEnd={`url(#arrow-${strategy.id})`}/><text x="206" y="36" fill="#fde68a" fontSize="9">{strategy.visual === "retest" ? "BREAK → RETEST" : "CLOSE beyond level"}</text></>}
    {strategy.visual === "fib" && <><line x1="110" x2="348" y1="92" y2="92" stroke="#fbbf24" strokeDasharray="4 4"/><text x="294" y="88" fill="#fde68a" fontSize="9">61.8%</text><line x1="92" y1="44" x2="246" y2="104" stroke="#fbbf24" strokeWidth="1.5" markerEnd={`url(#arrow-${strategy.id})`}/></>}
    {(strategy.visual === "rsi" || strategy.visual === "divergence") && <><rect x="12" y="168" width="336" height="31" fill="#101827"/><line x1="20" x2="345" y1="183" y2="183" stroke="#a78bfa" strokeDasharray="4 3"/><polyline points="25,190 60,193 95,184 130,191 165,176 200,182 235,170 270,181 305,174 340,179" fill="none" stroke="#c4b5fd" strokeWidth="2"/><text x="16" y="178" fill="#c4b5fd" fontSize="8">RSI 14 · 30 / 70 confirmation</text></>}
    {strategy.visual === "divergence" && <><line x1="74" y1="137" x2="175" y2="145" stroke="#fbbf24" strokeWidth="1.5" markerEnd={`url(#arrow-${strategy.id})`}/><text x="75" y="124" fill="#fde68a" fontSize="8">Price LL / RSI HL</text></>}
    {strategy.visual === "master" && <><rect x="237" y="12" width="107" height="24" rx="8" fill="#172554" stroke="#818cf8"/><text x="247" y="28" fill="#c7d2fe" fontSize="9">5 / 9 votes + Mk</text></>}
    <text x="16" y="18" fill={bullish ? "#6ee7b7" : "#fda4af"} fontSize="9" fontWeight="700">{strategy.code}</text>
  </svg>;
}

export default function StrategyAcademy() {
  return <section className="space-y-3" aria-label="Ten visual forex strategy cards">
    <div className="flex flex-wrap items-end justify-between gap-2"><div><h3 className="text-lg font-bold text-white">10-Strategy AI Brain · Visual Playbook</h3><p className="mt-1 text-xs text-slate-400">Custom SVG diagrams · candle-close confirmation · demo-only execution gates.</p></div><span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] text-emerald-300">10 rulesets · 1 confluence gate</span></div>
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
      {STRATEGIES.map((s) => <article key={s.code} className="rounded-2xl border border-slate-800 bg-[#0b0f17] p-4 shadow-lg">
        <div className="mb-3 flex items-start justify-between gap-2"><div><span className="text-[10px] font-mono text-amber-300">STRATEGY {String(s.id).padStart(2,"0")} · {s.code}</span><h4 className="mt-1 font-bold text-white">{s.name}</h4></div><span className="rounded-md bg-slate-800 px-2 py-1 text-[10px] text-slate-300">Chart schematic</span></div>
        <StrategyDiagram strategy={s}/>
        <div className="mt-3 grid gap-2 text-xs leading-relaxed sm:grid-cols-2"><div className="rounded-lg bg-slate-900/70 p-3"><strong className="text-amber-200">Kaam kya hai? / What it does</strong><p className="mt-1 text-slate-300">{s.roman}</p><p className="mt-1 text-slate-400">{s.english}</p></div><div className="rounded-lg bg-slate-900/70 p-3"><strong className="text-emerald-200">BUY setup</strong><p className="mt-1 text-slate-300">{s.buy}</p><strong className="mt-2 block text-rose-200">SELL setup</strong><p className="mt-1 text-slate-300">{s.sell}</p></div><div className="rounded-lg bg-slate-900/70 p-3"><strong className="text-rose-200">Stop Loss</strong><p className="mt-1 text-slate-300">{s.stop}</p></div><div className="rounded-lg bg-slate-900/70 p-3"><strong className="text-sky-200">Take Profit</strong><p className="mt-1 text-slate-300">{s.target}</p></div></div>
      </article>)}
    </div>
  </section>;
}
