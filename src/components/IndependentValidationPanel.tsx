"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type {
  IndependentValidationAiReport,
  ValidationClassification,
} from "@/types/system";

interface IndependentValidationPanelProps {
  selectedSymbol: string;
  initialReport?: IndependentValidationAiReport | null;
}

type ValidationSubView =
  | "MODULE_AUDITS"
  | "ANOMALIES_INTEGRITY"
  | "BLIND_TESTS_REPORT";

function classificationBadge(cls: ValidationClassification): string {
  if (cls === "VERIFIED") {
    return "bg-emerald-500/20 text-emerald-300 border-emerald-500/45";
  }
  if (cls === "REJECTED") {
    return "bg-rose-500/20 text-rose-200 border-rose-500/45";
  }
  return "bg-amber-400/20 text-amber-200 border-amber-400/45";
}

export default function IndependentValidationPanel({
  selectedSymbol,
  initialReport = null,
}: IndependentValidationPanelProps) {
  const [subView, setSubView] = useState<ValidationSubView>("MODULE_AUDITS");
  const [report, setReport] = useState<IndependentValidationAiReport | null>(initialReport);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const inFlightRef = useRef<boolean>(false);

  useEffect(() => {
    if (initialReport) {
      setReport(initialReport);
    }
  }, [initialReport]);

  const fetchValidation = useCallback(
    async (
      mode: "LIVE_AND_SYNTHETIC" | "OFFLINE_SYNTHETIC_ONLY",
      forceRefresh = false
    ) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      setLoading(true);
      setErrorText(null);
      try {
        const params = new URLSearchParams();
        if (selectedSymbol && selectedSymbol !== "ALL") {
          params.set("symbol", selectedSymbol);
        }
        params.set("mode", mode);
        if (forceRefresh) params.set("force", "1");
        const res = await fetch(`/api/brain/validation?${params.toString()}`, {
          cache: "no-store",
          signal: AbortSignal.timeout(15_000),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err?.error || `HTTP ${res.status}`);
        }
        const data = (await res.json()) as IndependentValidationAiReport;
        setReport(data);
      } catch (err) {
        setErrorText(
          err instanceof Error
            ? err.message
            : "Independent Validation request failed — preserving last loaded audit."
        );
      } finally {
        inFlightRef.current = false;
        setLoading(false);
      }
    },
    [selectedSymbol]
  );

  const ov = report?.overallVerdict;
  const mods = report?.moduleValidations ?? [];
  const anomalies = report?.anomaliesDetected ?? [];
  const blind = report?.blindValidationTests ?? [];
  const rpt = report?.transparentValidationReport;

  return (
    <div className="relative z-10 mt-5 rounded-2xl border border-emerald-400/45 bg-[#050912]/95 p-4 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 pb-3.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider border ${
                loading && !ov
                  ? "bg-cyan-500/20 text-cyan-300 border-cyan-400/45"
                  : ov
                  ? classificationBadge(ov.classification)
                  : "bg-amber-400/20 text-amber-200 border-amber-400/45"
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              PHASE 11 · INDEPENDENT VALIDATION AI:{" "}
              {loading && !ov
                ? "VERIFYING..."
                : ov
                ? `${ov.classification} (${ov.confidenceScore}%)`
                : "AWAITING AUDIT"}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/35">
              <Lock className="w-3 h-3" />
              BLIND-TESTED · INDEPENDENT OF AI COUNCIL · READ-ONLY
            </span>
          </div>
          <h3 className="text-sm sm:text-base font-extrabold text-white mt-1.5">
            Independent Evidence, Integrity &amp; Blind Holdout Validation Engine
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5 max-w-3xl">
            Audits Phases 2–10 completely independently of AI Council consensus, checking for
            fabricated evidence, train/test data leakage, overfitting, statistical bias, and
            classifying claims as <strong className="text-emerald-300">VERIFIED</strong>,{" "}
            <strong className="text-rose-300">REJECTED</strong>, or{" "}
            <strong className="text-amber-300">INSUFFICIENT EVIDENCE</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchValidation("OFFLINE_SYNTHETIC_ONLY", false)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border border-emerald-400/40 transition disabled:opacity-50"
          >
            <FlaskConical className="w-3.5 h-3.5" />
            Run Blind Offline Validation
          </button>
          <button
            type="button"
            onClick={() => void fetchValidation("LIVE_AND_SYNTHETIC", true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-slate-900 hover:bg-slate-800 text-cyan-200 border border-cyan-500/35 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-emerald-300" : ""}`} />
            {loading ? "Validating..." : "Re-Run Independent Audit"}
          </button>
        </div>
      </div>

      {errorText && (
        <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-100 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
          <span>{errorText}</span>
        </div>
      )}

      {/* Overall Classification Banner */}
      {ov && (
        <div className="rounded-xl bg-[#070b16]/90 border border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                Independent Verdict:
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-extrabold border ${classificationBadge(
                  ov.classification
                )}`}
              >
                {ov.classification}
              </span>
              <span className="text-[11px] font-mono text-cyan-300">
                Confidence: {ov.confidenceScore}/100
              </span>
            </div>
            <p className="text-xs text-slate-300">{ov.councilDivergenceNote}</p>
          </div>
          <div className="text-[11px] font-mono text-slate-400">
            Verified: <strong className="text-emerald-300">{ov.verifiedModulesCount}</strong> ·
            Rejected: <strong className="text-rose-300">{ov.rejectedModulesCount}</strong> ·
            Insufficient: <strong className="text-amber-300">{ov.insufficientModulesCount}</strong>
          </div>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-2.5">
        <div className="rounded-xl bg-[#070b16]/90 border border-emerald-500/30 p-3">
          <div className="text-[10px] font-mono uppercase text-emerald-300">Evidence Acc.</div>
          <div className="text-xl font-black font-mono text-white mt-0.5">
            {ov ? `${ov.evidenceAccuracyAvg}/100` : "—"}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">Mean across modules</div>
        </div>

        <div className="rounded-xl bg-[#070b16]/90 border border-cyan-500/30 p-3">
          <div className="text-[10px] font-mono uppercase text-cyan-300">Data Integrity</div>
          <div className="text-xl font-black font-mono text-cyan-300 mt-0.5">
            {ov ? `${ov.dataIntegrityAvg}/100` : "—"}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">Anti-leakage check</div>
        </div>

        <div className="rounded-xl bg-[#070b16]/90 border border-amber-400/30 p-3">
          <div className="text-[10px] font-mono uppercase text-amber-300">Reasoning Cons.</div>
          <div className="text-xl font-black font-mono text-amber-300 mt-0.5">
            {ov ? `${ov.reasoningConsistencyAvg}/100` : "—"}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">Council-independent</div>
        </div>

        <div className="rounded-xl bg-[#070b16]/90 border border-rose-500/30 p-3">
          <div className="text-[10px] font-mono uppercase text-rose-300">Anomalies</div>
          <div className="text-xl font-black font-mono text-rose-300 mt-0.5">
            {anomalies.length}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">Bias / leak / overfit</div>
        </div>

        <div className="rounded-xl bg-[#070b16]/90 border border-emerald-500/30 p-3">
          <div className="text-[10px] font-mono uppercase text-emerald-300">Blind Tests</div>
          <div className="text-xl font-black font-mono text-emerald-300 mt-0.5">
            {blind.filter((b) => b.passed).length}/{blind.length}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">Holdout + unseen</div>
        </div>

        <div className="rounded-xl bg-[#070b16]/90 border border-emerald-500/30 p-3">
          <div className="text-[10px] font-mono uppercase text-emerald-300">Guardrails</div>
          <div className="text-xl font-black font-mono text-emerald-300 mt-0.5">
            {rpt?.nonActionableGuardrailPassed ? "VERIFIED" : "CHECK"}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">Read-only demo lock</div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSubView("MODULE_AUDITS")}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
            subView === "MODULE_AUDITS"
              ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/50"
              : "bg-slate-900/70 text-slate-400 border-slate-800 hover:text-white"
          }`}
        >
          1. Independent Module Audits ({mods.length})
        </button>
        <button
          type="button"
          onClick={() => setSubView("ANOMALIES_INTEGRITY")}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
            subView === "ANOMALIES_INTEGRITY"
              ? "bg-rose-500/20 text-rose-200 border-rose-400/50"
              : "bg-slate-900/70 text-slate-400 border-slate-800 hover:text-white"
          }`}
        >
          2. Integrity Anomalies &amp; Limitations ({anomalies.length})
        </button>
        <button
          type="button"
          onClick={() => setSubView("BLIND_TESTS_REPORT")}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
            subView === "BLIND_TESTS_REPORT"
              ? "bg-cyan-500/20 text-cyan-200 border-cyan-400/50"
              : "bg-slate-900/70 text-slate-400 border-slate-800 hover:text-white"
          }`}
        >
          3. Blind Holdout &amp; Unseen Validation ({blind.length}) + Report
        </button>
      </div>

      {/* View 1: Independent Module Audits */}
      {subView === "MODULE_AUDITS" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {mods.map((m) => (
            <div
              key={m.moduleId}
              className="rounded-xl bg-[#070b16]/90 border border-slate-800 p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-extrabold text-white">{m.moduleName}</span>
                  <span className="ml-2 text-[10px] font-mono text-slate-400">{m.phaseLabel}</span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${classificationBadge(
                    m.classification
                  )}`}
                >
                  {m.classification}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono">
                <div className="px-2 py-1 rounded bg-slate-900/80 border border-slate-800">
                  Ev: <strong className="text-emerald-300">{m.evidenceAccuracyScore}</strong>
                </div>
                <div className="px-2 py-1 rounded bg-slate-900/80 border border-slate-800">
                  Int: <strong className="text-cyan-300">{m.dataIntegrityScore}</strong>
                </div>
                <div className="px-2 py-1 rounded bg-slate-900/80 border border-slate-800">
                  Conf: <strong className="text-amber-300">{m.confidenceScore}</strong>
                </div>
              </div>

              {m.evidenceRefs.length > 0 && (
                <div className="text-[11px] text-slate-300 space-y-0.5">
                  {m.evidenceRefs.map((ref, i) => (
                    <div key={i}>• {ref}</div>
                  ))}
                </div>
              )}

              {m.detectedIssues.length > 0 && (
                <div className="text-[11px] text-rose-200/90 space-y-0.5">
                  {m.detectedIssues.map((iss, i) => (
                    <div key={i}>⚑ {iss}</div>
                  ))}
                </div>
              )}

              {m.limitations.length > 0 && (
                <div className="text-[10px] font-mono text-slate-500">
                  Limit: {m.limitations[0]}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* View 2: Integrity Anomalies & Limitations */}
      {subView === "ANOMALIES_INTEGRITY" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2.5">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              Detected Integrity Anomalies ({anomalies.length})
            </h4>
            {anomalies.length === 0 ? (
              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-400">
                No fabricated evidence, data leakage, or critical inconsistencies detected.
              </div>
            ) : (
              anomalies.map((a) => (
                <div
                  key={a.anomalyId}
                  className="rounded-xl bg-[#070b16]/90 border border-rose-500/25 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                    <span className="font-bold text-rose-300">{a.category}</span>
                    <span className="text-slate-400">
                      {a.severity} · {a.affectedModules.join(", ")}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">{a.detail}</p>
                  <div className="text-[10px] font-mono text-slate-500">
                    Evidence: {a.evidenceRef}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-2.5">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
              Identified Research Limitations
            </h4>
            <div className="rounded-xl bg-[#070b16]/90 border border-amber-400/25 p-3.5 space-y-2">
              {(rpt?.identifiedLimitations ?? []).map((lim, idx) => (
                <div key={idx} className="text-xs text-slate-300 flex items-start gap-2">
                  <span className="text-amber-300 font-mono">•</span>
                  <span>{lim}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* View 3: Blind Validation & Report */}
      {subView === "BLIND_TESTS_REPORT" && (
        <div className="space-y-4">
          <div className="space-y-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <FlaskConical className="w-4 h-4" />
              Blind Historical Holdout &amp; Unseen Adversarial Synthetic Tests ({blind.length})
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {blind.map((t) => (
                <div
                  key={t.testId}
                  className="rounded-xl bg-[#070b16]/90 border border-emerald-500/30 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{t.testLabel}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-extrabold ${
                        t.passed
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                          : "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                      }`}
                    >
                      {t.passed ? "PASS" : "FAIL"}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-slate-400">
                    {t.originType} · Class:{" "}
                    <strong className="text-white">{t.observedClassification}</strong> · Anomaly:{" "}
                    {t.anomalyDetected}
                  </div>
                  <p className="text-[11px] text-slate-300">{t.summary}</p>
                </div>
              ))}
            </div>
          </div>

          {rpt && (
            <div className="rounded-xl bg-[#070b16]/95 border border-emerald-400/35 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  {rpt.title}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                  <CheckCircle2 className="w-3 h-3" />
                  Guardrail: {rpt.nonActionableGuardrailPassed ? "READ-ONLY VERIFIED" : "CHECK"}
                </span>
              </div>
              <p className="text-xs text-slate-300">{rpt.executiveSummary}</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {rpt.sections.map((sec, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-white">{sec.sectionTitle}</span>
                      <span className="text-[9px] font-mono text-emerald-300">
                        {sec.classification} ({sec.confidenceScore})
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">{sec.body}</p>
                  </div>
                ))}
              </div>
              <div className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{report?.epistemicBreakdown.policyNote}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
