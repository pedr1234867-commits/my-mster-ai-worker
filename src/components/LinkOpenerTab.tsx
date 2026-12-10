"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clipboard,
  Code2,
  Eye,
  ExternalLink,
  FileText,
  Globe,
  Link2,
  Loader2,
  Lock,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { LinkInspectionReport } from "@/types/system";

export default function LinkOpenerTab({
  onNotify,
}: {
  onNotify: (type: "ok" | "warn" | "crit", text: string) => void;
}) {
  const [urlInput, setUrlInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<LinkInspectionReport | null>(null);
  const [recentReports, setRecentReports] = useState<LinkInspectionReport[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [contentSearch, setContentSearch] = useState("");
  const [showPreview, setShowPreview] = useState(false);
  const [copied, setCopied] = useState(false);
  const visibleRenderedLines = useMemo(() => {
    if (!report) return [];
    const lines = report.renderedMarkdown.split("\n");
    const query = contentSearch.trim().toLowerCase();
    return query ? lines.filter((line) => line.toLowerCase().includes(query)) : lines;
  }, [report, contentSearch]);

  async function copyFullData() {
    if (!report) return;
    try { await navigator.clipboard.writeText(report.renderedMarkdown); setCopied(true); setTimeout(() => setCopied(false), 1800); onNotify("ok", "Full rendered page content copied."); }
    catch { onNotify("warn", "Clipboard access was blocked by the browser."); }
  }

  async function handleInspect(e?: React.FormEvent, overrideUrl?: string) {
    if (e) e.preventDefault();
    const target = (overrideUrl ?? urlInput).trim();
    if (!target || loading) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/tools/inspect-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: target }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        report?: LinkInspectionReport;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.report) {
        setError(data.error || "Unable to inspect that URL.");
        return;
      }

      setReport(data.report);
      setRecentReports((prev) =>
        [data.report!, ...prev.filter((r) => r.finalUrl !== data.report!.finalUrl)].slice(0, 4)
      );
      onNotify(
        data.report.isHttps ? "ok" : "warn",
        `Inspected ${data.report.finalUrl} -> HTTP ${data.report.httpStatus} (${data.report.sslSafety.grade})`
      );
    } catch {
      setError("Network error contacting server-side Link Inspector.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & URL Input Box */}
      <div className="bg-[#0B0F17] border border-slate-800/90 rounded-2xl p-5 space-y-4">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                <ShieldCheck className="w-3.5 h-3.5" />
                SERVER-SIDE LINK INSPECTION
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-slate-800 text-slate-300">
                <Lock className="w-3 h-3 text-amber-400" />
Optional preview loads directly
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white mt-2">
              Universal Link Opener &amp; Safety Inspector (`/api/tools/inspect-link`)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Fetches raw HTML plus JavaScript-rendered Markdown/HTML through Jina Reader, then audits headings, links, buttons, images, SEO, and security headers. Optional sandboxed iframe preview loads directly in your browser; target sites may see your IP or block embedding.
            </p>
          </div>
        </div>

        <form onSubmit={(e) => handleInspect(e)} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Globe className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              required
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Paste any URL to open & inspect safely (e.g. https://news.ycombinator.com or example.com)"
              className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#06090F] border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shrink-0 transition"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Inspecting...
              </>
            ) : (
              <>
                <Search className="w-4 h-4" />
                Safely Open &amp; Inspect
              </>
            )}
          </button>
        </form>

        {/* Quick Test Pills */}
        <div className="flex items-center gap-2 flex-wrap text-xs">
          <span className="text-slate-500">Quick test:</span>
          {["https://example.com", "https://www.exness.com", "https://news.ycombinator.com"].map(
            (sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => {
                  setUrlInput(sample);
                  handleInspect(undefined, sample);
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 font-mono text-[11px]"
              >
                {sample}
              </button>
            )
          )}
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Inspection Report Output */}
      {report && (
        <div className="space-y-5">
          <section className="rounded-2xl border border-violet-500/25 bg-[#0B0F17] p-5">
            <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-bold uppercase tracking-wider text-violet-200">AI Summary &amp; Improvement Audit</h3><span className="text-[10px] text-slate-500">{report.aiAudit.provider}</span></div>
            <p className="mt-3 text-sm leading-6 text-slate-200">{report.aiAudit.summary}</p><p className="mt-1 text-[10px] text-slate-500">AI audit sends extracted page text to the provider shown above. The interactive iframe loads the target directly in your browser.</p>
            {report.aiAudit.error&&<p className="mt-2 text-xs text-amber-300">{report.aiAudit.error}</p>}
            <div className="mt-4 grid gap-4 md:grid-cols-2"><div><h4 className="text-xs font-bold text-rose-200">Observed issues</h4>{report.aiAudit.issues.length?<ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-300">{report.aiAudit.issues.map((item,i)=><li key={i}>{item}</li>)}</ul>:<p className="mt-2 text-xs text-slate-500">No evidence-based issues returned.</p>}</div><div><h4 className="text-xs font-bold text-emerald-200">Improvements</h4>{report.aiAudit.improvements.length?<ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-300">{report.aiAudit.improvements.map((item,i)=><li key={i}>{item}</li>)}</ul>:<p className="mt-2 text-xs text-slate-500">No improvement items returned.</p>}</div></div>
          </section>
          <div className="grid gap-3 lg:grid-cols-3"><AuditList title="Detected tech stack" items={report.techStack}/><AuditList title="SEO audit" items={report.seoAudit}/><AuditList title="Security headers & transport" items={report.securityAudit}/></div>
          {/* Status & SSL Safety Row */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
            <div className="bg-[#0B0F17] border border-slate-800/90 rounded-2xl p-4">
              <span className="text-[11px] uppercase tracking-wider text-slate-400">
                HTTP Status
              </span>
              <div
                className={`mt-1.5 text-xl font-bold font-mono ${
                  report.httpStatus >= 200 && report.httpStatus < 300
                    ? "text-emerald-400"
                    : "text-amber-300"
                }`}
              >
                {report.httpStatus} {report.statusText}
              </div>
              <p className="mt-1 text-[11px] text-slate-500 font-mono">
                Latency: {report.responseTimeMs} ms
              </p>
            </div>

            <div className="bg-[#0B0F17] border border-slate-800/90 rounded-2xl p-4">
              <span className="text-[11px] uppercase tracking-wider text-slate-400">
                SSL / HTTPS Safety
              </span>
              <div
                className={`mt-1.5 text-sm sm:text-base font-bold flex items-center gap-1.5 ${
                  report.isHttps ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {report.isHttps ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                )}
                <span>{report.sslSafety.grade.replace(/_/g, " ")}</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">{report.sslSafety.summary}</p>
            </div>

            <div className="bg-[#0B0F17] border border-slate-800/90 rounded-2xl p-4">
              <span className="text-[11px] uppercase tracking-wider text-slate-400">
                Discovered Links
              </span>
              <div className="mt-1.5 text-xl font-bold font-mono text-white">
                {report.linksCount.total}
              </div>
              <p className="mt-1 text-[11px] text-slate-400 font-mono">
                {report.linksCount.internal} internal · {report.linksCount.external} external
              </p>
            </div>

            <div className="bg-[#0B0F17] border border-slate-800/90 rounded-2xl p-4">
              <span className="text-[11px] uppercase tracking-wider text-slate-400">
                Extracted Words
              </span>
              <div className="mt-1.5 text-xl font-bold font-mono text-amber-300">
                {report.wordCount.toLocaleString()}
              </div>
              <p className="mt-1 text-[11px] text-slate-400 truncate">{report.contentType}</p>
            </div>
            <div className="bg-[#0B0F17] border border-slate-800/90 rounded-2xl p-4">
              <span className="text-[11px] uppercase tracking-wider text-slate-400">Images</span>
              <div className="mt-1.5 text-xl font-bold font-mono text-white">{report.imageCount}</div>
              <p className="mt-1 text-[11px] text-slate-400">raw HTML + rendered Markdown</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={()=>setShowPreview(v=>!v)} className="inline-flex items-center gap-2 rounded-xl border border-cyan-700/50 bg-cyan-950/20 px-3 py-2 text-xs font-bold text-cyan-100"><Eye className="h-4 w-4"/>{showPreview?"Hide live preview":"Show live preview"}</button>
            <span className="self-center text-[10px] text-amber-300">Preview loads directly in your browser and can expose your browser IP; some sites block iframe embedding.</span>
          </div>
          {showPreview&&<div className="overflow-hidden rounded-2xl border border-slate-800 bg-white"><div className="flex items-center justify-between bg-[#0B0F17] px-4 py-2 text-xs text-slate-400"><span>Interactive preview · {report.finalUrl}</span><Code2 className="h-4 w-4"/></div><iframe title={`Live preview of ${report.title}`} src={report.finalUrl} sandbox="allow-scripts allow-forms allow-popups" referrerPolicy="no-referrer" className="h-[560px] w-full bg-white" loading="lazy"/></div>}

          {/* Page Metadata, Redirect Chain & Open Externally Option */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-[#0B0F17] border border-slate-800/90 rounded-2xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-amber-400 font-semibold">
                    Page Title &amp; Summary
                  </span>
                  <h3 className="text-base sm:text-lg font-bold text-white mt-1">
                    {report.title}
                  </h3>
                  <p className="text-xs font-mono text-emerald-300 break-all mt-1">
                    {report.finalUrl}
                  </p>
                </div>
                <a
                  href={report.finalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white border border-slate-700"
                >
                  Open in New Tab <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              <div className="p-3.5 rounded-xl bg-[#070A10] border border-slate-800/80">
                <span className="block text-[10px] uppercase tracking-wider text-slate-500 mb-1">
                  Meta Description
                </span>
                <p className="text-xs text-slate-300 leading-relaxed">{report.metaDescription}</p>
              </div>

              {report.redirectChain.length > 0 && (
                <div className="space-y-1.5">
                  <span className="block text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                    Redirect Chain ({report.redirectChain.length} hop
                    {report.redirectChain.length > 1 ? "s" : ""})
                  </span>
                  <div className="p-3 rounded-xl bg-[#070A10] border border-slate-800/80 space-y-1.5 text-xs font-mono">
                    {report.redirectChain.map((hop, idx) => (
                      <div key={idx} className="flex items-center gap-2 text-slate-300 break-all">
                        <span className="px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-300 text-[10px]">
                          {hop.status}
                        </span>
                        <span>{hop.url}</span>
                        <ArrowRight className="w-3 h-3 text-slate-500 shrink-0" />
                      </div>
                    ))}
                    <div className="flex items-center gap-2 text-emerald-300 break-all">
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px]">
                        {report.httpStatus}
                      </span>
                      <span>{report.finalUrl}</span>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><span className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-slate-300 font-semibold"><FileText className="w-3.5 h-3.5 text-amber-400"/>Full Rendered Page Content <span className="text-[9px] text-slate-500">{report.renderedSource==="jina_browser"?"Jina browser-rendered":"raw HTML fallback"} · {report.wordCount.toLocaleString()} words{report.renderedTruncated?" · capped":""}</span></span><button type="button" onClick={()=>void copyFullData()} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-[11px] font-bold text-white"><Clipboard className="h-3.5 w-3.5"/>{copied?"Copied":"Copy Full Data"}</button></div>
                <div className="relative mb-2"><Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500"/><input value={contentSearch} onChange={e=>setContentSearch(e.target.value)} placeholder="Search extracted page text…" className="w-full rounded-lg border border-slate-800 bg-[#06090F] py-2 pl-9 pr-3 text-xs text-white outline-none focus:border-amber-400"/><span className="absolute right-3 top-2.5 text-[10px] text-slate-500">{visibleRenderedLines.length} lines</span></div>
                {report.renderedError&&<p className="mb-2 text-[10px] text-amber-300">Rendered reader warning: {report.renderedError}.</p>}
                <pre className="max-h-[620px] overflow-auto rounded-xl border border-slate-800 bg-[#06090F] p-4 text-xs leading-6 text-slate-200 whitespace-pre-wrap break-words">{visibleRenderedLines.join("\n")||"No matching rendered page content."}</pre>
              </div>
            </div>

            {/* Right Column: Headings & Discovered Links */}
            <div className="lg:col-span-5 space-y-4">
              {report.headings.length > 0 && (
                <div className="bg-[#0B0F17] border border-slate-800/90 rounded-2xl p-4 space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    All Headings (H1–H3)
                  </h4>
                  <ul className="space-y-1.5 text-xs text-slate-300">
                    {report.headings.map((h, i) => (
                      <li
                        key={i}
                        className="px-2.5 py-1.5 rounded-lg bg-[#070A10] border border-slate-800/70"
                      >
                        <span className="mr-2 text-[9px] font-bold text-amber-300">H{h.level}</span>{h.text}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="bg-[#0B0F17] border border-slate-800/90 rounded-2xl p-4 space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-amber-400" />
                  All Links &amp; Buttons ({report.allLinks.length})
                </h4>
                {report.allLinks.length === 0 ? (
                  <p className="text-xs text-slate-500">No outbound links found on this page.</p>
                ) : (
                  <div className="space-y-1.5 max-h-80 overflow-y-auto">
                    {report.allLinks.map((lnk, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-[#070A10] border border-slate-800/80 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-200 truncate">{lnk.text}</div>
                          <div className="text-[11px] font-mono text-slate-500 truncate">
                            {lnk.href}
                          </div>
                        </div>
                        <span className="shrink-0 rounded-md bg-slate-800 px-2 py-1 text-[9px] font-bold uppercase text-slate-400">{lnk.kind}</span>
                        {lnk.kind === "link" && /^https?:/i.test(lnk.href) && <button type="button" onClick={() => { setUrlInput(lnk.href); handleInspect(undefined, lnk.href); }} className="shrink-0 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold text-[11px]">Inspect</button>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Recent Inspection History */}
      {recentReports.length > 1 && (
        <div className="bg-[#0B0F17] border border-slate-800/90 rounded-2xl p-4">
          <span className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
            Recently Inspected Links in This Session
          </span>
          <div className="flex flex-wrap gap-2">
            {recentReports.map((r) => (
              <button
                key={r.finalUrl}
                type="button"
                onClick={() => setReport(r)}
                className="px-3 py-1.5 rounded-xl bg-[#070A10] hover:bg-slate-900 border border-slate-800 text-xs font-mono text-slate-300 flex items-center gap-2"
              >
                <span className="text-emerald-400">{r.httpStatus}</span>
                <span className="truncate max-w-[240px]">{r.finalUrl}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function AuditList({ title, items }: { title: string; items: string[] }) {
  return <section className="rounded-2xl border border-slate-800 bg-[#0B0F17] p-4"><h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">{title}</h3><ul className="mt-3 space-y-2">{items.map((item,index)=><li key={index} className="flex gap-2 text-[11px] leading-5 text-slate-400"><span className="text-amber-300">•</span><span>{item}</span></li>)}</ul></section>;
}
