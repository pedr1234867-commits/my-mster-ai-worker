"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, BookOpen, CheckCircle2, Circle, ListTodo, LoaderCircle, Plus, RefreshCw, ShieldCheck, ShoppingBag, Sparkles, TrendingUp, Search, MessageSquare } from "lucide-react";

type Memory = { id: string; entry_type: string; title: string; content: string; tags: string[]; ai_counter_view?: string; created_at: string };
type Task = { id: string; title: string; horizon: "TODAY" | "WEEK" | "MONTH"; project_name: string; completed: boolean; tags?: string[]; created_at: string };
type Journal = { id: string; position_id: number; symbol: string; side: string; volume: number; entry_price: number; exit_price?: number | null; stop_loss?: number | null; take_profit?: number | null; strategy_used: string; pnl_usd: number; result: string; rule_compliance: boolean; ai_lesson?: string; opened_at: string; closed_at?: string | null };
type Product = { id: string; product_name: string; product_link?: string; landed_cost?: number; unit_product_cost?: number; selling_price: number; ads_fees_total?: number; units_sold?: number; ai_warning?: string; created_at: string };
type Lesson = { id: string; symbol: string; side: string; result: string; pnl: number; future_rule: string; is_active_rule: boolean; created_at: string };
type Snapshot = { ok: true; storageMode: "SUPABASE_CONNECTED"; memories: Memory[]; lifeTasks: Task[]; tradingJournal: Journal[]; ecomProducts: Product[]; lessons: Lesson[] };
type AskMetrics = {
  asOf: string;
  today: { pnl: number; closedTrades: number; wins: number; losses: number };
  week: { pnl: number; closedTrades: number };
  month: { pnl: number; closedTrades: number };
  total: { closedTrades: number; wins: number; losses: number; winRatePct: number; openTrades: number; floatingPnl: number };
  strategies: { best: { strategy: string; trades: number; winRatePct: number; netPnl: number } | null; worst: { strategy: string; netPnl: number } | null };
  mentality: { activeRules: number; repeatedMistakes: Array<{ signature: string; count: number; rule: string; symbol: string }> };
  tasks: { open: number; total: number };
  products: { investment: number; revenue: number; profit: number; productCount: number };
  account: { fresh: boolean; capturedAt: string | null; heartbeatAgeMinutes: number | null; balance: number | null; equity: number | null; todaysPnlFromBroker: number | null };
  workerHealth: { enabled: boolean; demoModeLocked: boolean; circuitBreakerTripped: boolean; heartbeatAt: string | null; heartbeatAgeMinutes: number | null; heartbeatFresh: boolean; lastScanAt: string | null; lastScanAgeMinutes: number | null; latestLogAt: string | null };
};
type AskChatMessage = { role: "user" | "assistant"; content: string };
type AskResult = { ok: true; answer: string; provider: string; metrics: AskMetrics; source: "live_supabase" };
type View = "MEMORY" | "TRADING" | "PRODUCTS" | "ASK";
const input = "w-full rounded-xl border border-slate-700 bg-[#080c15] px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-violet-400";
const btn = "inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50";
const money = (n: number) => `$${(Number(n) || 0).toFixed(2)}`;

export default function MkSecondBrainTab() {
  const [view, setView] = useState<View>("MEMORY");
  const [data, setData] = useState<Snapshot | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [quickText, setQuickText] = useState("");
  const [productIdentity, setProductIdentity] = useState("");
  const [landedCost, setLandedCost] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [adsFees, setAdsFees] = useState("");
  const [account, setAccount] = useState("1000");
  const [riskPct, setRiskPct] = useState("1");
  const [entry, setEntry] = useState("");
  const [stop, setStop] = useState("");
  const [notice, setNotice] = useState("");
  const [askQuestion, setAskQuestion] = useState("");
  const [askLoading, setAskLoading] = useState(false);
  const [askError, setAskError] = useState("");
  const [askResult, setAskResult] = useState<AskResult | null>(null);
  const [askMessages, setAskMessages] = useState<AskChatMessage[]>([]);
  const loadInFlightRef = useRef<boolean>(false);

  const load = useCallback(async () => {
    if (loadInFlightRef.current) return;
    loadInFlightRef.current = true;
    try {
      const res = await fetch("/api/mk-mentality/os", {
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Supabase connection required.");
      setData(body as Snapshot); setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not connect to Supabase.");
    } finally {
      loadInFlightRef.current = false;
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); const timer = setInterval(() => { if (typeof document !== "undefined" && document.hidden) return; void load(); }, 30000); return () => clearInterval(timer); }, [load]);

  const post = async (body: Record<string, unknown>) => {
    setSaving(true); setNotice("");
    try {
      const res = await fetch("/api/mk-mentality/os", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Save failed.");
      setData(result as Snapshot); setNotice("Saved to Supabase."); return true;
    } catch (e) { setNotice(e instanceof Error ? e.message : "Save failed."); return false; }
    finally { setSaving(false); }
  };
  const patch = async (target: "TASK" | "PRODUCT", id: string, patchData: Record<string, unknown>) => {
    setSaving(true);
    try {
      const res = await fetch("/api/mk-mentality/os", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ target, id, patch: patchData }) });
      const result = await res.json(); if (!res.ok) throw new Error(result.error || "Update failed.");
      setData(result as Snapshot); setNotice("Updated in Supabase.");
    } catch (e) { setNotice(e instanceof Error ? e.message : "Update failed."); }
    finally { setSaving(false); }
  };

  const ask = async (question: string) => {
    setAskLoading(true); setAskError(""); setAskQuestion(question);
    try {
      const history = askMessages.slice(-10).map(({ role, content }) => ({ role, content }));
      const res = await fetch("/api/brain/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, history }) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Could not query live records.");
      const result = body as AskResult;
      setAskResult(result);
      const userMessage: AskChatMessage = { role: "user", content: question };
      const assistantMessage: AskChatMessage = { role: "assistant", content: result.answer };
      setAskMessages((previous) => [...previous, userMessage, assistantMessage].slice(-20));
    } catch (e) { setAskError(e instanceof Error ? e.message : "Could not query live records."); }
    finally { setAskLoading(false); }
  };
  const riskMoney = (Number(account) || 0) * (Number(riskPct) || 0) / 100;
  const lots = Number(entry) > 0 && Number(stop) > 0 && Number(entry) !== Number(stop) ? riskMoney / (Math.abs(Number(entry) - Number(stop)) * 100) : 0;
  const productMetrics = useMemo(() => (data?.ecomProducts || []).map((p) => {
    const landed = Number(p.landed_cost ?? p.unit_product_cost ?? 0);
    const price = Number(p.selling_price || 0);
    const spent = Number(p.ads_fees_total || 0);
    const sold = Math.max(0, Number(p.units_sold || 0));
    const contribution = price - landed;
    const revenue = sold * price;
    const net = revenue - sold * landed - spent;
    const expenses = sold * landed + spent;
    const margin = revenue > 0 ? net / revenue * 100 : contribution > 0 ? contribution / price * 100 : 0;
    const roi = expenses > 0 ? net / expenses * 100 : 0;
    const breakEven = contribution > 0 ? Math.ceil(spent / contribution) : 0;
    return { p, landed, price, spent, sold, contribution, revenue, net, expenses, margin, roi, breakEven, loss: contribution <= 0 || (sold > 0 && net < 0) };
  }), [data]);

  const views: { id: View; label: string; icon: React.ElementType }[] = [
    { id: "MEMORY", label: "Smart Memory & Tasks", icon: BookOpen },
    { id: "TRADING", label: "Auto Trading Journal", icon: TrendingUp },
    { id: "PRODUCTS", label: "Product Hunter", icon: ShoppingBag },
    { id: "ASK", label: "AI Ask", icon: Search },
  ];

  return <main className="space-y-4">
    <header className="rounded-2xl border border-violet-500/25 bg-[#0c111d] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><div className="text-[11px] font-bold tracking-widest text-violet-300">MK MENTALITY · LIVE SUPABASE SECOND BRAIN</div><h2 className="mt-1 text-xl font-black text-white">Simple. Automatic. Persistent.</h2><p className="mt-1 text-xs text-slate-400">Notes aur tasks ek line mein · trades bot se auto-sync · products ka instant profit math.</p></div><button onClick={() => void load()} className="rounded-xl border border-slate-700 p-2.5 text-slate-300" title="Refresh"><RefreshCw className="h-4 w-4"/></button></div>
      <nav className="mt-4 flex gap-2 overflow-x-auto">{views.map((v) => { const Icon=v.icon; return <button key={v.id} onClick={() => setView(v.id)} className={`flex shrink-0 items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold ${view===v.id?"border-violet-400 bg-violet-500/15 text-violet-200":"border-slate-800 bg-[#080c15] text-slate-400"}`}><Icon className="h-4 w-4"/>{v.label}</button>; })}</nav>
    </header>
    {notice && <div className="rounded-xl border border-slate-700 bg-[#0b0f17] px-3 py-2 text-xs text-slate-300">{notice}</div>}
    {error && <div className="rounded-xl border border-rose-700/50 bg-rose-950/20 p-4 text-sm text-rose-100"><div className="flex items-center gap-2 font-bold"><AlertTriangle className="h-4 w-4"/>Live Supabase required</div><p className="mt-2 break-words text-xs text-rose-200">{error}</p><p className="mt-2 text-[11px] text-slate-400">No sample or memory-fallback records are shown or saved. Configure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the server environment, then refresh.</p><button onClick={() => void load()} className="mt-3 rounded-lg border border-rose-700 px-3 py-2 text-xs">Retry connection</button></div>}
    {loading && !data && <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-800 bg-[#0b0f17] p-10 text-sm text-slate-400"><LoaderCircle className="h-4 w-4 animate-spin"/>Connecting to Supabase…</div>}
    {(data || view === "ASK") && <>
      {view === "MEMORY" && data && <section className="space-y-4">
        <form className="flex gap-2 rounded-2xl border border-slate-800 bg-[#0b0f17] p-3" onSubmit={async e => { e.preventDefault(); if(await post({action:"QUICK_ADD",text:quickText})) setQuickText(""); }}><input value={quickText} onChange={e=>setQuickText(e.target.value)} className={input} placeholder="A note, task, decision, ya lesson likhein — auto-tag & save…"/><button disabled={saving||!quickText.trim()} className={btn}><Plus className="h-4 w-4"/><span className="hidden sm:inline">Quick Add</span></button></form>
        <p className="-mt-2 px-1 text-[10px] text-slate-500">Plain Urdu/English. Basic text rules task/decision tag karte hain; similar past mistakes se match bhi hota hai.</p>
        <div className="grid gap-4 xl:grid-cols-2"><div className="rounded-2xl border border-slate-800 bg-[#0b0f17] p-4"><h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-white"><Sparkles className="h-4 w-4 text-cyan-300"/>Memory & lessons</h3><div className="max-h-[560px] space-y-2 overflow-auto">{data.memories.map(m=><article key={m.id} className="rounded-xl bg-[#080c15] p-3"><div className="flex flex-wrap gap-1"> <span className="rounded bg-violet-500/15 px-2 py-1 text-[9px] text-violet-200">{m.entry_type}</span>{(m.tags||[]).map(t=><span key={t} className="rounded bg-slate-800 px-2 py-1 text-[9px] text-slate-300">{t}</span>)}</div><p className="mt-2 text-xs text-white">{m.content || m.title}</p>{m.ai_counter_view&&<p className="mt-2 text-[10px] text-cyan-200">{m.ai_counter_view}</p>}<time className="mt-2 block text-[9px] text-slate-600">{new Date(m.created_at).toLocaleString()}</time></article>)}{!data.memories.length&&<Empty text="No saved notes yet. Add one line above."/>}</div></div><div className="rounded-2xl border border-slate-800 bg-[#0b0f17] p-4"><h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-white"><ListTodo className="h-4 w-4 text-amber-300"/>Tasks & projects</h3><div className="max-h-[560px] space-y-2 overflow-auto">{data.lifeTasks.map(t=><article key={t.id} className="flex items-start gap-3 rounded-xl bg-[#080c15] p-3"><button disabled={saving} onClick={()=>void patch("TASK",t.id,{completed:!t.completed})} aria-label="Toggle task"><CheckCircle2 className={`h-4 w-4 ${t.completed?"text-emerald-400":"text-slate-600"}`}/></button><div><p className={`text-xs ${t.completed?"text-slate-500 line-through":"text-white"}`}>{t.title}</p><div className="mt-1 flex gap-2 text-[9px] text-slate-500"><span>{t.horizon}</span><span>{t.project_name}</span>{(t.tags||[]).map(tag=><span key={tag}>#{tag}</span>)}</div></div></article>)}{!data.lifeTasks.length&&<Empty text="No open tasks. Type a task in the Quick Add bar."/>}</div></div></div>
      </section>}
      {view === "TRADING" && data && <section className="space-y-4"><div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,1fr)]"><div className="rounded-2xl border border-slate-800 bg-[#0b0f17] p-4"><div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-bold text-white">Bot-synced MT5 journal</h3><span className="text-[10px] text-emerald-300">Auto refresh · 20 sec</span></div><div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-[10px]"><thead className="text-slate-500"><tr>{["Opened / Closed","Pair","Side","Entry → Exit","SL / TP","Strategy","P&L","Rules"].map(x=><th key={x} className="p-2">{x}</th>)}</tr></thead><tbody>{data.tradingJournal.map(t=><tr key={String(t.position_id||t.id)} className="border-t border-slate-800 text-slate-300"><td className="p-2">{new Date(t.opened_at).toLocaleString()}<div className="text-slate-600">{t.closed_at?new Date(t.closed_at).toLocaleString():"OPEN"}</div></td><td className="p-2 font-bold text-white">{t.symbol}</td><td className="p-2">{t.side} · {Number(t.volume).toFixed(2)}</td><td className="p-2">{t.entry_price} → {t.exit_price||"—"}</td><td className="p-2">{t.stop_loss||"—"} / {t.take_profit||"—"}</td><td className="p-2">{t.strategy_used}</td><td className={`p-2 ${Number(t.pnl_usd)>=0?"text-emerald-300":"text-rose-300"}`}>{t.result} · {money(Number(t.pnl_usd))}</td><td className="p-2">{t.rule_compliance?<span className="text-emerald-300">PASS</span>:<span className="text-amber-300">CHECK</span>}<div className="max-w-48 text-[9px] text-slate-500">{t.ai_lesson}</div></td></tr>)}</tbody></table></div>{!data.tradingJournal.length&&<Empty text="No bot trades have synced yet. This table fills from MT5 positions and closed deals."/>}</div>
        <div className="space-y-4"><div className="rounded-2xl border border-cyan-900/60 bg-cyan-950/10 p-4"><h3 className="text-sm font-bold text-cyan-100">Quick risk & lot-size calculator</h3><p className="mt-1 text-[10px] text-slate-400">XAUUSD estimate, assumes $100 P&amp;L per $1 price move per 1.00 lot. Confirm the contract spec in MT5.</p><div className="mt-3 grid grid-cols-2 gap-2"><label className="text-[10px] text-slate-400">Account balance ($)<input type="number" value={account} onChange={e=>setAccount(e.target.value)} className={`${input} mt-1`}/></label><label className="text-[10px] text-slate-400">Risk (%)<input type="number" value={riskPct} onChange={e=>setRiskPct(e.target.value)} className={`${input} mt-1`}/></label><label className="text-[10px] text-slate-400">Entry<input type="number" step="any" value={entry} onChange={e=>setEntry(e.target.value)} className={`${input} mt-1`}/></label><label className="text-[10px] text-slate-400">Stop loss<input type="number" step="any" value={stop} onChange={e=>setStop(e.target.value)} className={`${input} mt-1`}/></label></div><div className="mt-3 rounded-xl bg-[#080c15] p-3"><span className="text-[10px] text-slate-500">Risk {money(riskMoney)} · Estimated position</span><b className="ml-2 text-lg text-cyan-200">{lots>0?lots.toFixed(3):"—"} lots</b></div></div>
        <div className="rounded-2xl border border-amber-900/50 bg-amber-950/10 p-4"><h3 className="flex items-center gap-2 text-sm font-bold text-amber-100"><ShieldCheck className="h-4 w-4"/>Pinned rules</h3><div className="mt-3 space-y-2 text-[10px] text-slate-300">{["Minimum 5/8 strategy confluence; confidence threshold met.","Mk Mentality blocker cleared before entry.","Stop-loss set and minimum 1:2 risk-reward verified.","Exness demo-only account lock remains enforced."].map(x=><div key={x} className="flex gap-2"><CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400"/>{x}</div>)}{data.lessons.filter(l=>l.result==="LOSS"&&l.is_active_rule).map(l=><div key={l.id} className="flex gap-2 border-t border-amber-900/40 pt-2"><Circle className="h-3.5 w-3.5 shrink-0 text-rose-300"/><span>{l.symbol}: {l.future_rule}</span></div>)}</div></div></div></div></section>}
      {view === "PRODUCTS" && data && <section className="space-y-4"><form className="grid gap-2 rounded-2xl border border-slate-800 bg-[#0b0f17] p-4 sm:grid-cols-2 lg:grid-cols-5" onSubmit={async e=>{e.preventDefault();const identity=productIdentity.trim();const url=/^https?:\/\//i.test(identity)?identity:"";const name=url?new URL(url).hostname.replace(/^www\./,""):identity;const ok=await post({action:"ADD_PRODUCT",product_name:name,product_link:url,landed_cost:Number(landedCost)||0,selling_price:Number(sellingPrice)||0,ads_fees_total:Number(adsFees)||0});if(ok){setProductIdentity("");setLandedCost("");setSellingPrice("");setAdsFees("");}}}><input className={input} required value={productIdentity} onChange={e=>setProductIdentity(e.target.value)} placeholder="Product name or link"/><input className={input} required type="number" min="0" step="any" value={landedCost} onChange={e=>setLandedCost(e.target.value)} placeholder="Landed cost $ / unit"/><input className={input} required type="number" min="0" step="any" value={sellingPrice} onChange={e=>setSellingPrice(e.target.value)} placeholder="Selling price $"/><input className={input} required type="number" min="0" step="any" value={adsFees} onChange={e=>setAdsFees(e.target.value)} placeholder="Ads + fees $ (test total)"/><button className={btn} disabled={saving}><Plus className="h-4 w-4"/>Add & calculate</button></form><p className="text-[10px] text-slate-500">Four inputs only. Ads + fees is treated as fixed test spend. Update sold quantity on each product card; calculations refresh immediately.</p><div className="grid gap-3 xl:grid-cols-2">{productMetrics.map(({p,landed,price,spent,sold,contribution,revenue,net,expenses,margin,roi,breakEven,loss})=><article key={p.id} className={`rounded-2xl border bg-[#0b0f17] p-4 ${loss?"border-rose-600/70":"border-slate-800"}`}><div className="flex items-start justify-between gap-3"><div><h3 className="text-sm font-bold text-white">{p.product_name}</h3>{p.product_link&&<a className="text-[10px] text-cyan-300" href={p.product_link} target="_blank" rel="noreferrer">Open product link</a>}</div><span className={`text-lg font-black ${net>=0?"text-emerald-300":"text-rose-300"}`}>{money(net)} net</span></div><div className="mt-3 grid grid-cols-2 gap-2 text-[10px] text-slate-400 sm:grid-cols-4"><Metric label="Profit / piece" value={money(contribution)}/><Metric label="Margin" value={`${margin.toFixed(1)}%`}/><Metric label="ROI" value={`${roi.toFixed(1)}%`}/><Metric label="Break-even" value={contribution>0?`${breakEven} sales`:"Not viable"}/><Metric label="Sales revenue" value={money(revenue)}/><Metric label="Total cost incl test spend" value={money(expenses)}/><label className="text-[10px] text-slate-500">Units sold<input type="number" min="0" value={sold} onChange={e=>void patch("PRODUCT",p.id,{units_sold:Number(e.target.value)||0})} className={`${input} mt-1`}/></label></div>{loss&&<div className="mt-3 flex items-center gap-2 rounded-xl bg-rose-950/40 p-2 text-xs text-rose-200"><AlertTriangle className="h-4 w-4"/>RED ALERT: per-unit selling price is not covering landed cost or current sales are below break-even.</div>}{p.ai_warning&&<div className="mt-2 rounded-lg bg-slate-900 p-2 text-[10px] text-cyan-200">{p.ai_warning}</div>}</article>)}{!productMetrics.length&&<Empty text="No product records yet. Add one with the four fields above."/>}</div></section>}
      {view === "ASK" && <section className="mx-auto w-full max-w-5xl space-y-5">
        <form className="flex gap-2 rounded-2xl border border-slate-800 bg-[#0b0f17] p-3 shadow-lg" onSubmit={e=>{e.preventDefault();void ask(askQuestion);}}><div className="relative flex-1"><Search className="absolute left-4 top-3.5 h-5 w-5 text-slate-500"/><input value={askQuestion} onChange={e=>setAskQuestion(e.target.value)} className={`${input} py-3 pl-12 text-base`} placeholder="Apna sawal likhein — Urdu ya English…"/></div><button disabled={askLoading||!askQuestion.trim()} className={`${btn} px-5`}>{askLoading?<LoaderCircle className="h-4 w-4 animate-spin"/>:<Search className="h-4 w-4"/>}<span className="hidden sm:inline">Ask live data</span></button></form>
        <div className="flex flex-wrap gap-2">{["Monthly Profit kitna hua?","Best Strategy kaunsi hai?","Aaj ki trades & mistakes?","Product Hunter total profit?"].map(q=><button key={q} onClick={()=>void ask(q)} disabled={askLoading} className="rounded-full border border-violet-500/25 bg-violet-500/5 px-3 py-2 text-xs text-violet-100 hover:bg-violet-500/15 disabled:opacity-50">{q}</button>)}</div>
        {askError&&<div className="rounded-xl border border-rose-700/50 bg-rose-950/20 p-3 text-xs text-rose-200">Live data query failed: {askError}</div>}
        {askLoading&&!askResult&&<div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-[#0b0f17] p-5 text-sm text-slate-400"><LoaderCircle className="h-4 w-4 animate-spin"/>Live Supabase records check ho rahe hain…</div>}
        {askMessages.length>0&&<article className="rounded-2xl border border-cyan-800/40 bg-cyan-950/15 p-4"><div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-200"><MessageSquare className="h-4 w-4"/>Live-data chat · {askResult?.provider||"ready"}</div><div className="max-h-[420px] space-y-3 overflow-y-auto">{askMessages.map((message,index)=><div key={`${index}-${message.role}`} className={`max-w-[92%] rounded-xl px-4 py-3 text-sm leading-6 whitespace-pre-wrap ${message.role==="user"?"ml-auto bg-violet-600/20 text-white":"mr-auto border border-slate-800 bg-[#080c15] text-slate-200"}`}><div className="mb-1 text-[9px] font-bold uppercase tracking-wide text-slate-500">{message.role==="user"?"You":"Mk AI Ask"}</div>{message.content}</div>)}</div>{askResult&&<p className="mt-3 text-[10px] text-slate-500">Live Supabase data · PKT windows · Updated {new Date(askResult.metrics.asOf).toLocaleString("en-PK",{timeZone:"Asia/Karachi"})}</p>}</article>}
        {askResult&&<>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><AskCard label="Aaj · Realized P&L" value={money(askResult.metrics.today.pnl)} note={`${askResult.metrics.today.closedTrades} close · ${askResult.metrics.today.wins}W / ${askResult.metrics.today.losses}L`} positive={askResult.metrics.today.pnl>=0}/><AskCard label="Is hafta · Realized P&L" value={money(askResult.metrics.week.pnl)} note={`${askResult.metrics.week.closedTrades} closed trades`} positive={askResult.metrics.week.pnl>=0}/><AskCard label="Is mahine · Realized P&L" value={money(askResult.metrics.month.pnl)} note={`${askResult.metrics.month.closedTrades} closed trades`} positive={askResult.metrics.month.pnl>=0}/><AskCard label="Total win rate" value={`${askResult.metrics.total.winRatePct.toFixed(1)}%`} note={`${askResult.metrics.total.wins} wins / ${askResult.metrics.total.losses} losses`}/><AskCard label="Best strategy (net P&L)" value={askResult.metrics.strategies.best?.strategy||"No closed data"} note={askResult.metrics.strategies.best?`${money(askResult.metrics.strategies.best.netPnl)} · ${askResult.metrics.strategies.best.trades} trades · ${askResult.metrics.strategies.best.winRatePct.toFixed(1)}% win`:"No real strategy rows yet"}/><AskCard label="Worst strategy (net P&L)" value={askResult.metrics.strategies.worst?.strategy||"No closed data"} note={askResult.metrics.strategies.worst?money(askResult.metrics.strategies.worst.netPnl):"No real strategy rows yet"}/><AskCard label="Active Mentality rules" value={String(askResult.metrics.mentality.activeRules)} note={askResult.metrics.mentality.repeatedMistakes[0]?`Top repeat: ${askResult.metrics.mentality.repeatedMistakes[0].signature} (${askResult.metrics.mentality.repeatedMistakes[0].count})`:"From recorded loss lessons"}/><AskCard label="Open tasks" value={String(askResult.metrics.tasks.open)} note={`${askResult.metrics.tasks.total} saved tasks`}/><AskCard label="Product Hunter · Invested" value={money(askResult.metrics.products.investment)} note={`${askResult.metrics.products.productCount} real product records`}/><AskCard label="Product Hunter · Net profit" value={money(askResult.metrics.products.profit)} note={`Sales ${money(askResult.metrics.products.revenue)}`} positive={askResult.metrics.products.profit>=0}/><AskCard label="MT5 account balance" value={askResult.metrics.account.fresh?money(askResult.metrics.account.balance||0):"Not fresh"} note={askResult.metrics.account.fresh?`Equity ${money(askResult.metrics.account.equity||0)}`:"Heartbeat missing or >5 min old; no default shown"}/><AskCard label="Open trades · Floating P&L" value={String(askResult.metrics.total.openTrades)} note={money(askResult.metrics.total.floatingPnl)} positive={askResult.metrics.total.floatingPnl>=0}/><AskCard label="Cloud MT5 heartbeat" value={askResult.metrics.workerHealth.heartbeatFresh?"FRESH":"STALE / MISSING"} note={`Heartbeat ${askResult.metrics.workerHealth.heartbeatAgeMinutes===null?"not recorded":`${askResult.metrics.workerHealth.heartbeatAgeMinutes} min ago`} · last scan ${askResult.metrics.workerHealth.lastScanAgeMinutes===null?"not recorded":`${askResult.metrics.workerHealth.lastScanAgeMinutes} min ago`}`}/></div>
        <div className="rounded-xl border border-slate-800 bg-[#0b0f17] p-4 text-[10px] text-slate-500">All values are calculated from live Supabase records; no sample/demo rows are added. Conversational answers use the server-side Gemini key when available, otherwise the free Pollinations endpoint; live JSON is sent to the selected provider after secret-like fields are redacted. Trading P&amp;L uses closed MT5 trades. Account balance is shown only with a heartbeat newer than 5 minutes.</div></>}
        {!askResult&&!askLoading&&!askError&&<div className="rounded-2xl border border-dashed border-slate-800 p-8 text-center text-sm text-slate-500">Quick question choose karein ya search box mein apna sawal likhein. Jawab real Supabase records se banega.</div>}
      </section>}
    </>}
  </main>;
}
function Empty({text}:{text:string}) { return <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center text-xs text-slate-500">{text}</div>; }
function Metric({label,value}:{label:string;value:string}) { return <div className="rounded-lg bg-[#080c15] p-2"><span>{label}</span><b className="mt-1 block text-xs text-white">{value}</b></div>; }
function AskCard({label,value,note,positive}:{label:string;value:string;note:string;positive?:boolean}) { return <article className="min-h-28 rounded-2xl border border-slate-800 bg-[#0b0f17] p-4"><div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</div><div className={`mt-2 break-words text-lg font-black ${positive===undefined?"text-white":positive?"text-emerald-300":"text-rose-300"}`}>{value}</div><div className="mt-1 text-[10px] text-slate-500">{note}</div></article>; }
