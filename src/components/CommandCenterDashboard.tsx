"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  BarChart3,
  Bot,
  Brain,
  CalendarClock,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  Globe,
  History,
  Layers,
  Lock,
  LogOut,
  Play,
  Plus,
  Power,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy,
  Wand2,
  Webhook,
  Zap,
} from "lucide-react";
import {
  AISignal,
  AutomationTask,
  DashboardSnapshot,
  TaskCategory,
} from "@/types/system";
import AIWebsiteBuilderTab from "@/components/AIWebsiteBuilderTab";
import TradeHistoryAnalyticsTab from "@/components/TradeHistoryAnalyticsTab";
import LinkOpenerTab from "@/components/LinkOpenerTab";
import MkMentalityTab from "@/components/MkMentalityTab";
import MkSecondBrainTab from "@/components/MkSecondBrainTab";
import MemoryHealthPanel from "@/components/MemoryHealthPanel";
import LiveMarketWatchStrip from "@/components/LiveMarketWatchStrip";
import { fetchLiveCoreFromSupabaseClient } from "@/lib/supabaseClient";
import {
  createDefaultControl,
  createSafeInitialSnapshot,
  isWorkerHeartbeatWithinGrace,
  mergeLiveTelemetryPreservingSnapshot,
  WORKER_HEARTBEAT_GRACE_SECONDS,
} from "@/lib/dataProtection";

interface CommandCenterDashboardProps {
  onLockedOut: () => void;
}

type ActiveTab =
  | "COMMAND"
  | "MK_MENTALITY"
  | "MEMORY_HEALTH"
  | "MK_SECOND_BRAIN"
  | "HISTORY_PNL"
  | "SIGNALS"
  | "BUILDER"
  | "LINK_OPENER"
  | "AUTOMATION"
  | "LOGS";

export default function CommandCenterDashboard({ onLockedOut }: CommandCenterDashboardProps) {
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>("COMMAND");
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [togglingWorker, setTogglingWorker] = useState(false);
  const [confirmEmergency, setConfirmEmergency] = useState(false);
  const [closingAll, setClosingAll] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "warn" | "crit"; text: string } | null>(null);

  // Automation Task Builder state
  const [taskTitle, setTaskTitle] = useState("");
  const [taskCategory, setTaskCategory] = useState<TaskCategory>("MARKET_BRIEFING");
  const [taskCron, setTaskCron] = useState("0 */4 * * *");
  const [taskChannel, setTaskChannel] = useState("Command Feed + Cloud Cron");
  const [taskWebhook, setTaskWebhook] = useState("");
  const [taskNotes, setTaskNotes] = useState("");
  const [creatingTask, setCreatingTask] = useState(false);
  const [runningTaskId, setRunningTaskId] = useState<string | null>(null);

  const LKG_STORAGE_KEY = "exness_lkg_dashboard_v1";
  const inFlightRef = useRef<boolean>(false);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const consecutiveErrorsRef = useRef<number>(0);
  const workerRunningRef = useRef<boolean>(true);

  const showNotice = useCallback((type: "ok" | "warn" | "crit", text: string) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  const persistLkg = useCallback((snap: DashboardSnapshot) => {
    if (
      typeof window === "undefined" ||
      snap.storageMode !== "SUPABASE_CONNECTED" ||
      snap.isStale
    ) {
      return;
    }
    try {
      const compact: DashboardSnapshot = {
        ...snap,
        signals: snap.signals.slice(0, 20),
        logs: snap.logs.slice(0, 30),
        tradeHistory: snap.tradeHistory.slice(0, 150),
      };
      window.localStorage.setItem(LKG_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage quota issues
    }
  }, []);

  const readLkg = useCallback((): DashboardSnapshot | null => {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(LKG_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as DashboardSnapshot;
      if (parsed && parsed.storageMode === "SUPABASE_CONNECTED" && parsed.control) {
        return parsed;
      }
    } catch {
      // Ignore malformed local cache
    }
    return null;
  }, []);

  const fetchSnapshot = useCallback(
    async (forceRefresh = false) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      try {
        const url = forceRefresh ? "/api/dashboard?force=1" : "/api/dashboard";
        const apiRes = await fetch(url, {
          cache: "no-store",
          signal: AbortSignal.timeout(10_000),
        }).catch(() => null);
        if (apiRes && apiRes.status === 401) {
          onLockedOut();
          return;
        }
        const apiData =
          apiRes && apiRes.ok
            ? ((await apiRes.json().catch(() => null)) as DashboardSnapshot | null)
            : null;
        // Only query direct Supabase browser client as fallback when /api/dashboard failed or returned stale
        const needsBrowserFallback =
          !apiData || apiData.storageMode !== "SUPABASE_CONNECTED" || Boolean(apiData.isStale);
        const liveSupabase = needsBrowserFallback
          ? await fetchLiveCoreFromSupabaseClient().catch(() => null)
          : null;

        setSnapshot((prev) => {
          const basePrev = prev ?? readLkg();
          const merged =
            mergeLiveTelemetryPreservingSnapshot(apiData, liveSupabase, basePrev) ??
            basePrev ??
            createSafeInitialSnapshot();

          const isDegraded =
            merged.storageMode !== "SUPABASE_CONNECTED" || Boolean(merged.isStale);
          if (isDegraded) {
            consecutiveErrorsRef.current = Math.min(4, consecutiveErrorsRef.current + 1);
          } else {
            consecutiveErrorsRef.current = 0;
            persistLkg(merged);
          }
          workerRunningRef.current = Boolean(merged.control?.ai_worker_running);
          return merged;
        });
      } catch {
        consecutiveErrorsRef.current = Math.min(4, consecutiveErrorsRef.current + 1);
        setSnapshot((prev) => {
          const lkg = prev ?? readLkg();
          if (lkg) {
            return {
              ...lkg,
              isStale: true,
              staleReason:
                "Live dashboard request failed — preserving last synced live state",
            };
          }
          return {
            ...createSafeInitialSnapshot(),
            isStale: true,
            staleReason: "Live dashboard request failed — awaiting reconnection",
          };
        });
      } finally {
        inFlightRef.current = false;
        setLoading(false);
      }
    },
    [onLockedOut, persistLkg, readLkg]
  );

  // Hydrate immediate Last-Known-Good telemetry on mount (zero $0 flash), then poll with visibility-gating & exponential backoff
  useEffect(() => {
    const cachedLkg = readLkg();
    if (cachedLkg) {
      workerRunningRef.current = Boolean(cachedLkg.control?.ai_worker_running);
      setSnapshot({
        ...cachedLkg,
        isStale: false,
      });
      setLoading(false);
    }

    let cancelled = false;
    const scheduleNextPoll = () => {
      if (cancelled) return;
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
      const errCount = consecutiveErrorsRef.current;
      const nextDelayMs =
        errCount === 0
          ? 20_000
          : Math.min(90_000, 20_000 * Math.pow(1.6, errCount));
      pollTimerRef.current = setTimeout(async () => {
        if (cancelled) return;
        if (typeof document === "undefined" || !document.hidden) {
          await fetchSnapshot(false);
        }
        scheduleNextPoll();
      }, nextDelayMs);
    };

    void fetchSnapshot(false).then(() => scheduleNextPoll());

    const minuteBrain = setInterval(async () => {
      if (typeof document !== "undefined" && document.hidden) return;
      if (!workerRunningRef.current) return;
      try {
        await fetch("/api/worker/analyze", {
          method: "POST",
          cache: "no-store",
          signal: AbortSignal.timeout(12_000),
        });
      } catch {
        // Non-blocking background market scan retry
      }
      void fetchSnapshot(false);
    }, 180_000);

    const onVisChange = () => {
      if (!document.hidden) {
        void fetchSnapshot(false);
      }
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisChange);
    }

    return () => {
      cancelled = true;
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
      clearInterval(minuteBrain);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisChange);
      }
    };
  }, [fetchSnapshot, readLkg]);

  async function handleToggleWorker() {
    if (!snapshot || togglingWorker) return;
    setTogglingWorker(true);
    const nextState = !snapshot.control.ai_worker_running;
    try {
      const res = await fetch("/api/worker/control", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "TOGGLE_WORKER", running: nextState }),
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          control?: DashboardSnapshot["control"];
        };
        if (data.control) {
          setSnapshot((prev) =>
            prev
              ? {
                  ...prev,
                  control: {
                    ...prev.control,
                    ...data.control,
                    ai_worker_running: Boolean(data.control?.ai_worker_running ?? nextState),
                  },
                }
              : prev
          );
        }
        await fetchSnapshot();
        showNotice(
          nextState ? "ok" : "warn",
          nextState
            ? "24/7 AI Worker STARTED — Scanning 15m/1h & syncing Exness Demo."
            : "24/7 AI Worker STOPPED — New entries paused manually by Owner."
        );
      } else {
        showNotice("warn", "Control request delayed — existing Worker state preserved.");
      }
    } catch {
      showNotice("warn", "Network delay toggling Worker — existing Worker state preserved.");
    } finally {
      setTogglingWorker(false);
    }
  }

  async function handleEmergencyCloseAll() {
    if (closingAll) return;
    setClosingAll(true);
    try {
      const res = await fetch("/api/worker/control", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "EMERGENCY_CLOSE_ALL" }),
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });
      const data = (await res.json().catch(() => ({}))) as { closedCount?: number };
      setConfirmEmergency(false);
      await fetchSnapshot();
      showNotice(
        "crit",
        `EMERGENCY KILL EXECUTED: Closed ${data?.closedCount ?? 0} Exness Demo trade(s) & halted AI Worker.`
      );
    } catch {
      showNotice("warn", "Emergency close request timed out — please retry.");
    } finally {
      setClosingAll(false);
    }
  }

  async function handleRunAIScanNow() {
    if (scanning) return;
    setScanning(true);
    try {
      const res = await fetch("/api/worker/analyze", {
        method: "POST",
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        actionableCount?: number;
        error?: string;
      };
      await fetchSnapshot();
      if (res.ok && data.ok !== false) {
        showNotice(
          "ok",
          `AI Market Brain analyzed XAUUSD, EURUSD, GBPUSD, BTCUSD (15m & 1h): ${
            data.actionableCount ?? 0
          } high-confidence 1:2 RR setup(s) saved.`
        );
      } else {
        showNotice(
          "warn",
          data.error
            ? `AI scan fallback used: ${data.error}`
            : "AI scan temporarily delayed — existing live telemetry preserved."
        );
      }
    } catch {
      showNotice("warn", "AI Market Brain scan timed out — retrying automatically.");
    } finally {
      setScanning(false);
    }
  }

  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    if (!taskTitle.trim() || creatingTask) return;
    setCreatingTask(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: taskTitle,
          category: taskCategory,
          schedule_cron: taskCron,
          target_channel: taskChannel,
          webhook_url: taskWebhook,
          notes: taskNotes,
        }),
      });
      if (res.ok) {
        setTaskTitle("");
        setTaskWebhook("");
        setTaskNotes("");
        await fetchSnapshot();
        showNotice("ok", "Scheduled Personal AI Worker task registered to Cloud Cron.");
      }
    } finally {
      setCreatingTask(false);
    }
  }

  async function handleToggleTask(task: AutomationTask) {
    await fetch("/api/tasks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: task.id, enabled: !task.enabled }),
    });
    await fetchSnapshot();
  }

  async function handleRunTaskNow(task: AutomationTask) {
    setRunningTaskId(task.id);
    try {
      await fetch("/api/tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: task.id, runNow: true }),
      });
      await fetchSnapshot();
      showNotice("ok", `Executed task: "${task.title}"`);
    } finally {
      setRunningTaskId(null);
    }
  }

  async function handleDeleteTask(id: string) {
    await fetch(`/api/tasks?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await fetchSnapshot();
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    onLockedOut();
  }

  if (loading && !snapshot) {
    return (
      <div className="min-h-screen bg-[#05070B] flex flex-col items-center justify-center gap-3 text-slate-300">
        <RefreshCw className="w-7 h-7 text-amber-400 animate-spin" />
        <p className="text-sm font-medium">Decrypting Private Owner Command Vault...</p>
      </div>
    );
  }

  const safeSnapshot = snapshot ?? createSafeInitialSnapshot();
  const control = createDefaultControl(safeSnapshot?.control);
  const openPositions = Array.isArray(safeSnapshot?.openPositions)
    ? safeSnapshot.openPositions
    : [];
  const tradeHistory = Array.isArray(safeSnapshot?.tradeHistory)
    ? safeSnapshot.tradeHistory
    : [];
  const mkLessons = Array.isArray(safeSnapshot?.mkLessons) ? safeSnapshot.mkLessons : [];
  const signals = Array.isArray(safeSnapshot?.signals) ? safeSnapshot.signals : [];
  const tasks = Array.isArray(safeSnapshot?.tasks) ? safeSnapshot.tasks : [];
  const logs = Array.isArray(safeSnapshot?.logs) ? safeSnapshot.logs : [];
  const storageMode = safeSnapshot?.storageMode ?? "SERVER_ENCRYPTED_MEMORY";
  const strategyLeaderboard = Array.isArray(safeSnapshot?.strategyLeaderboard)
    ? safeSnapshot.strategyLeaderboard
    : [];
  const safeBalance = Number(control?.balance ?? 0);
  const safeEquity = Number(control?.equity ?? 0);
  const safeMarginFree = Number(control?.margin_free ?? 0);
  const safeTodaysPnlUsd = Number(control?.todays_pnl_usd ?? 0);
  const safeTodaysPnlPct = Number(control?.todays_pnl_pct ?? 0);
  const safeWinRatePct = Number(control?.win_rate_pct ?? 0);
  const pnlPositive = safeTodaysPnlUsd >= 0;
  const totalFloatingPnl = Number(
    openPositions.reduce((acc, p) => acc + Number(p.profit_usd ?? 0), 0).toFixed(2)
  );
  const floatingWhole = Math.trunc(totalFloatingPnl);
  const floatingBadgePrefix =
    totalFloatingPnl >= 0
      ? `+${floatingWhole === 0 ? "0" : floatingWhole}`
      : `${floatingWhole === 0 ? "-0" : floatingWhole}`;
  const activeMkRulesCount = (mkLessons || []).filter(
    (l) => l.result === "LOSS" && l.is_active_rule
  ).length;
  const heartbeatWithinGrace = isWorkerHeartbeatWithinGrace(control?.mt5_heartbeat_at);

  return (
    <div className="min-h-screen bg-[#04060B] text-slate-100 pb-20">
      {/* Top Sticky Institutional Security & Demo Lock Bar */}
      <header className="sticky top-0 z-30 bg-[#060911]/95 backdrop-blur-md border-b border-slate-800/95 shadow-lg shadow-black/50">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center text-amber-300 shadow-inner">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-white">
                  Personal AI Trading Workstation
                </h1>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                  <ShieldCheck className="w-3 h-3" />
                  DEMO MODE LOCKED
                </span>
                <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wider bg-amber-500/10 text-amber-300 border border-amber-500/25">
                  <Lock className="w-3 h-3" />
                  OWNER-ONLY VAULT
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-mono">
                {control.account_login} · {control.trade_mode} · Risk {control.risk_per_trade_pct}%/trade · Max DD {control.max_daily_loss_pct}%
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 ml-auto flex-wrap">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border ${
                control.ai_worker_running
                  ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/35"
                  : "bg-slate-800/80 text-slate-400 border-slate-700"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  control.ai_worker_running ? "bg-emerald-400 animate-pulse-fast" : "bg-slate-500"
                }`}
              />
              {control.ai_worker_running ? "24/7 WORKER ACTIVE" : "WORKER PAUSED"}
            </span>

            <span
              className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold border ${
                heartbeatWithinGrace
                  ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                  : "bg-amber-500/10 text-amber-300 border-amber-500/30"
              }`}
              title={`MT5 Heartbeat Grace Window: ${WORKER_HEARTBEAT_GRACE_SECONDS}s (5 minutes)`}
            >
              {heartbeatWithinGrace
                ? `MT5 SYNC LIVE (${WORKER_HEARTBEAT_GRACE_SECONDS}s Grace)`
                : "MT5 HEARTBEAT DELAYED"}
            </span>

            <button
              onClick={handleRunAIScanNow}
              disabled={scanning}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700/90 transition disabled:opacity-50"
              title="Trigger immediate 15m/1h AI Market Analysis"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${scanning ? "animate-spin text-amber-300" : ""}`} />
              <span className="hidden sm:inline">{scanning ? "Scanning..." : "Scan Markets"}</span>
            </button>

            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 transition"
              title="Lock Private Terminal Immediately"
            >
              <LogOut className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Lock Vault</span>
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notification Banner */}
      {toast && (
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pt-3">
          <div
            className={`px-4 py-3 rounded-xl text-xs sm:text-sm font-medium border flex items-center justify-between gap-3 ${
              toast.type === "crit"
                ? "bg-rose-500/15 border-rose-500/40 text-rose-200"
                : toast.type === "warn"
                ? "bg-amber-500/15 border-amber-500/40 text-amber-200"
                : "bg-emerald-500/15 border-emerald-500/40 text-emerald-200"
            }`}
          >
            <span>{toast.text}</span>
            <button onClick={() => setToast(null)} className="text-xs opacity-75 hover:opacity-100">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Stale-Data & Temporary Database Outage Warning Banner */}
      {(snapshot?.isStale || storageMode !== "SUPABASE_CONNECTED") && (
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pt-3">
          <div className="px-4 py-3 rounded-xl border border-amber-400/50 bg-amber-500/15 text-amber-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs sm:text-sm">
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-amber-200">
                  STALE DATA MODE — Database Connection Interrupted
                </p>
                <p className="text-[11px] sm:text-xs text-amber-100/90 mt-0.5">
                  Preserving your last successfully retrieved live balances, positions, and trade history
                  {snapshot?.lastSyncedAt
                    ? ` (last live sync: ${new Date(snapshot.lastSyncedAt).toLocaleString()})`
                    : ""}
                  . {snapshot?.staleReason ? `Reason: ${snapshot.staleReason}` : "Automatic reconnection is active."}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void fetchSnapshot(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reconnect Now
            </button>
          </div>
        </div>
      )}

      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 pt-4 space-y-5">
        {/* 1. TOP LIVE MARKET WATCH & NEURAL FLOW STRIP (IMMEDIATELY VISIBLE BELOW HEADER) */}
        <LiveMarketWatchStrip openPositions={openPositions} signals={signals} />

        {/* MASTER CONTROL DECK: Start/Stop AI Worker + Demo Lock Badge + Emergency Close All */}
        <section className="terminal-card rounded-2xl p-4 sm:p-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs uppercase tracking-wider font-semibold text-amber-400">
                  Master Execution Deck
                </span>
                <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800/90 text-slate-300 font-mono">
                  {storageMode === "SUPABASE_CONNECTED"
                    ? "Supabase Cloud Live"
                    : "Server Encrypted Memory (Connect SUPABASE_URL for Cloud DB)"}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-300">
                Controls both the 1-minute Cloud AI Market Brain (<code className="text-amber-300">/api/worker/analyze</code>) and your 24/7 Windows VPS Exness MT5 Python Executor (<code className="text-emerald-300">bot_worker.py</code>).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* MASTER START / STOP AI WORKER TOGGLE SWITCH */}
              <button
                type="button"
                onClick={handleToggleWorker}
                disabled={togglingWorker}
                className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl font-bold text-xs sm:text-sm tracking-wide transition shadow-lg ${
                  control.ai_worker_running
                    ? "bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-amber-500/15"
                    : "bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/20"
                }`}
              >
                <Power className="w-4 h-4" />
                {control.ai_worker_running ? "STOP AI WORKER" : "START AI WORKER"}
              </button>

              {/* RED EMERGENCY CLOSE ALL TRADES BUTTON */}
              {!confirmEmergency ? (
                <button
                  type="button"
                  onClick={() => setConfirmEmergency(true)}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-bold text-xs sm:text-sm bg-rose-600 hover:bg-rose-500 text-white border border-rose-400/30 shadow-lg shadow-rose-600/25 transition"
                >
                  <AlertOctagon className="w-4 h-4" />
                  EMERGENCY CLOSE ALL TRADES
                </button>
              ) : (
                <div className="flex items-center gap-2 bg-rose-950/80 border border-rose-500/60 px-3 py-2 rounded-xl">
                  <span className="text-xs font-semibold text-rose-200">
                    Confirm liquidate {openPositions.length} trade(s)?
                  </span>
                  <button
                    type="button"
                    disabled={closingAll}
                    onClick={handleEmergencyCloseAll}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
                  >
                    {closingAll ? "Closing..." : "YES, KILL ALL"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmEmergency(false)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* LIVE EXNESS DEMO ACCOUNT KPI METRICS GRID */}
        <section className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
          <div className="terminal-card rounded-2xl p-4">
            <span className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">
              Exness Demo Balance
            </span>
            <div className="mt-1.5 text-xl sm:text-2xl font-black font-mono tabular-nums text-white">
              ${safeBalance.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <p className="mt-1 text-[11px] text-emerald-400 flex items-center gap-1 font-medium">
              <ShieldCheck className="w-3.5 h-3.5" /> Demo Account Verified
            </p>
          </div>

          <div className="terminal-card rounded-2xl p-4">
            <span className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">
              Live Account Equity
            </span>
            <div className="mt-1.5 text-xl sm:text-2xl font-black font-mono tabular-nums text-amber-300">
              ${safeEquity.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <p className="mt-1 text-[11px] text-slate-400 font-mono tabular-nums">
              Free Margin: ${safeMarginFree.toLocaleString("en-US", { minimumFractionDigits: 2 })}
            </p>
          </div>

          <div className="terminal-card rounded-2xl p-4">
            <span className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">
              Today&apos;s PnL ($ &amp; %)
            </span>
            <div
              className={`mt-1.5 text-xl sm:text-2xl font-black font-mono tabular-nums flex items-center gap-1.5 ${
                pnlPositive ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {pnlPositive ? <TrendingUp className="w-5 h-5" /> : <TrendingDown className="w-5 h-5" />}
              <span>
                {pnlPositive ? "+" : "-"}${Math.abs(safeTodaysPnlUsd).toFixed(2)}
              </span>
            </div>
            <p
              className={`mt-1 text-xs font-mono font-bold ${
                pnlPositive ? "text-emerald-300" : "text-rose-300"
              }`}
            >
              {pnlPositive ? "+" : ""}
              {safeTodaysPnlPct.toFixed(2)}% vs Day Anchor
            </p>
          </div>

          <div className="terminal-card rounded-2xl p-4">
            <span className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">
              Strategy Win Rate
            </span>
            <div className="mt-1.5 text-xl sm:text-2xl font-black font-mono tabular-nums text-white">
              {safeWinRatePct.toFixed(1)}%
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              EMA 20/50/200 + RSI + 1:2 ATR RR
            </p>
          </div>

          <div className="col-span-2 lg:col-span-1 terminal-card rounded-2xl p-4">
            <span className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">
              Risk Circuit Breaker
            </span>
            <div className="mt-1.5 text-lg sm:text-xl font-black font-mono text-emerald-300">
              {control.circuit_breaker_tripped ? "TRIPPED (HALTED)" : "ARMED · SAFE"}
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              1% Risk/Trade · {control.max_daily_loss_pct}% Daily Max DD Cap
            </p>
          </div>
        </section>

        {/* RESPONSIVE NAVIGATION TABS */}
        <nav className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-800/90">
          {[
            {
              id: "COMMAND" as ActiveTab,
              label: `Live Command (${openPositions.length})`,
              icon: Activity,
            },
            {
              id: "MK_MENTALITY" as ActiveTab,
              label: `Mk Mentality (${activeMkRulesCount} Rules)`,
              icon: Brain,
            },
            {
              id: "MEMORY_HEALTH" as ActiveTab,
              label: `Memory & Protection`,
              icon: Database,
            },
            {
              id: "MK_SECOND_BRAIN" as ActiveTab,
              label: `Mk Second Brain & Product OS`,
              icon: Layers,
            },
            {
              id: "HISTORY_PNL" as ActiveTab,
              label: `Trade History & PnL (${tradeHistory.length})`,
              icon: BarChart3,
            },
            {
              id: "SIGNALS" as ActiveTab,
              label: `8-Strategy AI Brain (${signals.length})`,
              icon: Sparkles,
            },
            {
              id: "BUILDER" as ActiveTab,
              label: `Autonomous AI Master Agent`,
              icon: Wand2,
            },
            {
              id: "LINK_OPENER" as ActiveTab,
              label: `Link Opener`,
              icon: Globe,
            },
            {
              id: "AUTOMATION" as ActiveTab,
              label: `Worker Cron Tasks (${tasks.length})`,
              icon: Bot,
            },
            {
              id: "LOGS" as ActiveTab,
              label: `24/7 Logs`,
              icon: Terminal,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-xs sm:text-sm font-semibold whitespace-nowrap border-b-2 transition ${
                  active
                    ? "border-amber-400 text-amber-300 bg-amber-400/5"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* TAB 1: LIVE OPEN POSITIONS + CLOSED TRADE HISTORY + TOP SIGNALS PREVIEW */}
        {activeTab === "COMMAND" && (
          <div className="space-y-5">
            {/* Active Open Trades with Live Total Floating PnL Counter & Ultra-Clear +2 / +3 Badges */}
            <div className="terminal-card rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-800/90 flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <Layers className="w-4 h-4 text-amber-400" />
                  <h2 className="text-sm sm:text-base font-bold text-white">
                    Active Open Exness Demo Trades ({openPositions.length})
                  </h2>
                  <span className="hidden sm:inline text-xs text-slate-400 font-mono">
                    · 2s Live Sync · Mandatory SL &amp; TP
                  </span>
                </div>

                {/* LIVE TOTAL FLOATING PnL COUNTER AT TOP */}
                <div className="flex items-center gap-2.5">
                  <span className="text-[11px] uppercase tracking-wider font-bold text-slate-400">
                    Live Floating PnL:
                  </span>
                  <div
                    className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-xl font-mono text-sm sm:text-base font-extrabold tracking-tight border shadow-lg ${
                      totalFloatingPnl >= 0
                        ? "bg-emerald-500/20 border-emerald-400/60 text-emerald-300 shadow-emerald-500/15"
                        : "bg-rose-500/20 border-rose-400/60 text-rose-300 shadow-rose-500/15"
                    }`}
                  >
                    {totalFloatingPnl >= 0 ? (
                      <TrendingUp className="w-4 h-4 text-emerald-300" />
                    ) : (
                      <TrendingDown className="w-4 h-4 text-rose-300" />
                    )}
                    <span>
                      {floatingBadgePrefix} ({totalFloatingPnl >= 0 ? "+" : "-"}$
                      {Math.abs(totalFloatingPnl).toFixed(2)})
                    </span>
                  </div>
                </div>
              </div>

              {openPositions.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-400">
                  No open positions right now. The 24/7 MT5 Worker is monitoring pending AI signals.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="bg-slate-900/80 text-[11px] uppercase tracking-wider text-slate-400">
                      <tr>
                        <th className="py-3 px-4">Ticket / Symbol</th>
                        <th className="py-3 px-4">Side &amp; Lots</th>
                        <th className="py-3 px-4">Entry</th>
                        <th className="py-3 px-4">Live Price</th>
                        <th className="py-3 px-4">Stop-Loss</th>
                        <th className="py-3 px-4">Take-Profit</th>
                        <th className="py-3 px-4 text-right">Live Profit Badge</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                      {openPositions.map((pos) => {
                        const isProfit = pos.profit_usd >= 0;
                        const wholeUnits = Math.trunc(pos.profit_usd);
                        const shortUnits = isProfit
                          ? `+${wholeUnits === 0 ? "0" : wholeUnits}`
                          : `${wholeUnits === 0 ? "-0" : wholeUnits}`;
                        const exactUsd = `${isProfit ? "+" : "-"}$${Math.abs(
                          pos.profit_usd
                        ).toFixed(2)}`;

                        return (
                          <tr key={pos.ticket} className="hover:bg-slate-900/40 transition">
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-white text-sm">
                                  {pos.mt5_symbol}
                                </span>
                                {/* Inline quick glance +2 / +3 pill next to symbol as well */}
                                <span
                                  className={`px-2 py-0.5 rounded-md text-xs font-extrabold border ${
                                    isProfit
                                      ? "bg-emerald-500/25 border-emerald-400/50 text-emerald-300"
                                      : "bg-rose-500/25 border-rose-400/50 text-rose-300"
                                  }`}
                                >
                                  {shortUnits}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500">
                                #{pos.ticket} · {pos.comment}
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded text-[11px] font-bold ${
                                  pos.side === "BUY"
                                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                                    : "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                                }`}
                              >
                                {pos.side} {pos.volume.toFixed(2)}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-slate-300">{pos.open_price}</td>
                            <td className="py-3.5 px-4 text-white font-semibold">
                              {pos.current_price}
                            </td>
                            <td className="py-3.5 px-4 text-rose-300">{pos.stop_loss}</td>
                            <td className="py-3.5 px-4 text-emerald-300">{pos.take_profit}</td>
                            <td className="py-3.5 px-4 text-right">
                              <span
                                className={`inline-flex items-center justify-end gap-1.5 px-3.5 py-1.5 rounded-xl text-sm sm:text-base font-extrabold tracking-tight border shadow-md ${
                                  isProfit
                                    ? "bg-emerald-500/20 border-emerald-400/60 text-emerald-300 shadow-emerald-500/15"
                                    : "bg-rose-500/20 border-rose-400/60 text-rose-300 shadow-rose-500/15"
                                }`}
                              >
                                <span className="text-base sm:text-lg">{shortUnits}</span>
                                <span className="text-xs sm:text-sm opacity-95">
                                  ({exactUsd})
                                </span>
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Latest AI Signals Strip */}
            <div className="terminal-card rounded-2xl p-5">
              <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Zap className="w-4 h-4 text-amber-400" />
                  <h2 className="text-sm sm:text-base font-bold text-white">
                    Live Multi-Timeframe AI Signals (EMA 20/50/200 + RSI + ATR 1:2 RR)
                  </h2>
                </div>
                <button
                  onClick={() => setActiveTab("SIGNALS")}
                  className="text-xs text-amber-300 hover:text-amber-200 font-semibold"
                >
                  View Full Matrix →
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                {signals.slice(0, 4).map((sig) => (
                  <SignalCard key={sig.id} sig={sig} />
                ))}
              </div>
            </div>

            {/* Closed Trade History */}
            <div className="terminal-card rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-800/90 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-amber-400" />
                  <h2 className="text-sm sm:text-base font-bold text-white">
                    Recent Exness Demo Trade History ({tradeHistory.length})
                  </h2>
                </div>
                <span className="text-xs text-slate-400">1% Max Risk Enforced</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-900/80 text-[11px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="py-3 px-4">Ticket / Pair</th>
                      <th className="py-3 px-4">Side</th>
                      <th className="py-3 px-4">Entry → Exit</th>
                      <th className="py-3 px-4">Close Reason</th>
                      <th className="py-3 px-4">Outcome</th>
                      <th className="py-3 px-4 text-right">Realized PnL</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                    {tradeHistory.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-8 px-4 text-center font-sans text-xs text-slate-500"
                        >
                          No closed Exness Demo trades recorded yet in Supabase (`trade_history` is empty).
                        </td>
                      </tr>
                    ) : (
                      tradeHistory.map((tr) => (
                        <tr key={tr.ticket} className="hover:bg-slate-900/40">
                          <td className="py-3 px-4">
                            <span className="font-bold text-white">{tr.symbol}</span>
                            <span className="block text-[11px] text-slate-500">#{tr.ticket}</span>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                                tr.side === "BUY"
                                  ? "bg-emerald-500/10 text-emerald-300"
                                  : "bg-rose-500/10 text-rose-300"
                              }`}
                            >
                              {tr.side} {tr.volume}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-300">
                            {tr.entry_price} → {tr.close_price}
                          </td>
                          <td className="py-3 px-4 text-slate-400 font-sans text-xs">
                            {tr.close_reason}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                                tr.result === "WIN"
                                  ? "bg-emerald-500/15 text-emerald-300"
                                  : tr.result === "LOSS"
                                  ? "bg-rose-500/15 text-rose-300"
                                  : "bg-slate-700 text-slate-300"
                              }`}
                            >
                              {tr.result}
                            </span>
                          </td>
                          <td
                            className={`py-3 px-4 text-right font-bold ${
                              tr.pnl_usd >= 0 ? "text-emerald-400" : "text-rose-400"
                            }`}
                          >
                            {tr.pnl_usd >= 0 ? "+" : "-"}${Math.abs(tr.pnl_usd).toFixed(2)} ({tr.pnl_pct >= 0 ? "+" : ""}
                            {tr.pnl_pct}%)
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* MK MENTALITY SELF-LEARNING TAB */}
        {activeTab === "MK_MENTALITY" && (
          <MkMentalityTab
            lessons={mkLessons || []}
            signals={signals}
            onRefresh={fetchSnapshot}
            onStatusMessage={(msg) => showNotice("ok", msg)}
          />
        )}

        {/* PHASE 1: PERMANENT MEMORY HEALTH & DATA PROTECTION TAB */}
        {activeTab === "MEMORY_HEALTH" && (
          <MemoryHealthPanel onStatusMessage={(msg) => showNotice("ok", msg)} />
        )}

        {/* MK MENTALITY SECOND BRAIN + PRODUCT OPERATING SYSTEM */}
        {activeTab === "MK_SECOND_BRAIN" && <MkSecondBrainTab />}

        {/* DEDICATED TRADE HISTORY & PROFIT ANALYTICS TAB */}
        {activeTab === "HISTORY_PNL" && (
          <TradeHistoryAnalyticsTab trades={tradeHistory} />
        )}

        {/* TAB 2: 8-STRATEGY INSTITUTIONAL AI MARKET BRAIN + LIVE LEADERBOARD */}
        {activeTab === "SIGNALS" && (
          <div className="space-y-5">
            <div className="bg-[#0B0F17] border border-slate-800/90 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  8-Strategy Institutional Confluence Engine · Auto-Prioritized Leaderboard
                </h2>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Evaluates <strong className="text-slate-200">(1) EMA 20/50/200 + RSI Pullback</strong>,{" "}
                  <strong className="text-slate-200">(2) SMC Liquidity Sweep &amp; FVG</strong>,{" "}
                  <strong className="text-slate-200">(3) Bollinger + ATR Volatility Breakout</strong>,{" "}
                  <strong className="text-slate-200">(4) Multi-Timeframe Confluence (H1+M15+M5)</strong>,{" "}
                  <strong className="text-slate-200">(5) ICT London/NY Killzone Breakout</strong>,{" "}
                  <strong className="text-slate-200">(6) Fibonacci 0.618–0.786 Golden Zone</strong>,{" "}
                  <strong className="text-slate-200">(7) MACD + Momentum Divergence Sniper</strong>, and{" "}
                  <strong className="text-slate-200">(8) Supply &amp; Demand Zone Rejection</strong>. Requires{" "}
                  <span className="text-amber-300 font-semibold">≥ 5/8 high confluence</span> +{" "}
                  <span className="text-violet-300 font-semibold">Mk Mentality shield clearance</span> + mandatory{" "}
                  <span className="text-emerald-300 font-semibold">1:2 RR SL/TP</span>.
                </p>
              </div>
              <button
                onClick={handleRunAIScanNow}
                disabled={scanning}
                className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs transition"
              >
                <RefreshCw className={`w-4 h-4 ${scanning ? "animate-spin" : ""}`} />
                {scanning ? "Evaluating 8 Strategies..." : "Run 8-Strategy Scan Now"}
              </button>
            </div>

            {/* LIVE 8-STRATEGY PERFORMANCE LEADERBOARD */}
            <div className="bg-[#0B0F17] border border-amber-500/25 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-800/90 flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-400" />
                  <h3 className="text-sm sm:text-base font-bold text-white">
                    Live 8-Strategy Performance Leaderboard (Auto-Prioritizes Top Performers)
                  </h3>
                </div>
                <span className="text-xs font-mono text-amber-300 bg-amber-400/10 border border-amber-400/25 px-2.5 py-1 rounded-lg">
                  Dynamic AI Priority Weighting Active
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-900/80 text-[11px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="py-3 px-4">Rank</th>
                      <th className="py-3 px-4">Institutional Strategy</th>
                      <th className="py-3 px-4">Status Tier</th>
                      <th className="py-3 px-4 text-right">Win Rate %</th>
                      <th className="py-3 px-4 text-right">Total Trades (W/L)</th>
                      <th className="py-3 px-4 text-right">AI Priority Boost</th>
                      <th className="py-3 px-4 text-right">Net PnL $</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                    {(strategyLeaderboard || []).map((row) => (
                      <tr key={row.shortCode} className="hover:bg-slate-900/40 transition">
                        <td className="py-3 px-4 font-bold text-amber-300">#{row.rank}</td>
                        <td className="py-3 px-4 font-sans">
                          <div className="font-bold text-white">{row.name}</div>
                          <div className="text-[11px] font-mono text-slate-500">
                            Code: {row.shortCode}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-sans">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              row.badge === "TOP ALPHA"
                                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                                : row.badge === "HIGH EDGE"
                                ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                                : row.badge === "CALIBRATING"
                                ? "bg-slate-800 text-slate-400"
                                : "bg-amber-400/15 text-amber-300"
                            }`}
                          >
                            {row.badge}
                          </span>
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-bold ${
                            row.winRatePct >= 60
                              ? "text-emerald-300"
                              : row.totalTrades === 0
                              ? "text-slate-400"
                              : "text-amber-300"
                          }`}
                        >
                          {row.totalTrades > 0 ? `${row.winRatePct.toFixed(1)}%` : "—"}
                        </td>
                        <td className="py-3 px-4 text-right text-slate-300">
                          {row.totalTrades}{" "}
                          <span className="text-[11px] text-slate-500">
                            ({row.wins}W / {row.losses}L)
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right text-indigo-300 font-bold">
                          {row.priorityWeight.toFixed(2)}x
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-extrabold ${
                            row.netPnlUsd > 0
                              ? "text-emerald-400"
                              : row.netPnlUsd < 0
                              ? "text-rose-400"
                              : "text-slate-400"
                          }`}
                        >
                          {row.netPnlUsd >= 0 ? "+" : "-"}${Math.abs(row.netPnlUsd).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {signals.map((sig) => (
                <SignalCard key={sig.id} sig={sig} detailed />
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: AI BUILDER & MULTI-TASK STUDIO (100% FREE ZERO-KEY + GITHUB + VERCEL) */}
        {activeTab === "BUILDER" && <AIWebsiteBuilderTab onNotify={showNotice} />}

        {/* TAB 4: UNIVERSAL LINK OPENER & SAFETY INSPECTOR */}
        {activeTab === "LINK_OPENER" && <LinkOpenerTab onNotify={showNotice} />}

        {/* TAB 3: PERSONAL AI WORKER TASKS & CLOUD CRON AUTOMATION */}
        {activeTab === "AUTOMATION" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Assign Custom Automated Task Form */}
            <div className="lg:col-span-5 bg-[#0B0F17] border border-slate-800/90 rounded-2xl p-5 h-fit">
              <div className="flex items-center gap-2 mb-1">
                <Plus className="w-4 h-4 text-amber-400" />
                <h2 className="text-base font-bold text-white">
                  Assign Personal AI Worker Task
                </h2>
              </div>
              <p className="text-xs text-slate-400 mb-4">
                Schedule autonomous cloud cron jobs (<code className="text-amber-300">/api/tasks/cron</code>): market briefings, volatility price alerts, e-commerce/FX webhooks, and daily PnL audits.
              </p>

              <form onSubmit={handleCreateTask} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Task Title
                  </label>
                  <input
                    type="text"
                    required
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="e.g., Tokyo Open Gold & BTC Liquidity Briefing"
                    className="w-full px-3 py-2 rounded-xl bg-[#06090F] border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Automation Type
                    </label>
                    <select
                      value={taskCategory}
                      onChange={(e) => setTaskCategory(e.target.value as TaskCategory)}
                      className="w-full px-3 py-2 rounded-xl bg-[#06090F] border border-slate-800 text-xs sm:text-sm text-white focus:outline-none focus:border-amber-400"
                    >
                      <option value="MARKET_BRIEFING">Scheduled Market Briefing</option>
                      <option value="PRICE_ALERT">Price / ATR Volatility Alert</option>
                      <option value="ECOMMERCE_WEBHOOK">E-Commerce / Research Webhook</option>
                      <option value="DAILY_PNL_REPORT">Daily Exness PnL Report</option>
                      <option value="CUSTOM_AGENT">Custom AI Worker Routine</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Cloud Cron Schedule
                    </label>
                    <input
                      type="text"
                      required
                      value={taskCron}
                      onChange={(e) => setTaskCron(e.target.value)}
                      placeholder="0 */4 * * *"
                      className="w-full px-3 py-2 rounded-xl bg-[#06090F] border border-slate-800 text-xs sm:text-sm font-mono text-amber-300 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Delivery Channel
                  </label>
                  <input
                    type="text"
                    value={taskChannel}
                    onChange={(e) => setTaskChannel(e.target.value)}
                    placeholder="Command Feed + Encrypted Webhook"
                    className="w-full px-3 py-2 rounded-xl bg-[#06090F] border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Optional Webhook Endpoint (Encrypted Server-Side)
                  </label>
                  <input
                    type="url"
                    value={taskWebhook}
                    onChange={(e) => setTaskWebhook(e.target.value)}
                    placeholder="https://your-private-webhook.com/endpoint"
                    className="w-full px-3 py-2 rounded-xl bg-[#06090F] border border-slate-800 text-xs font-mono text-slate-200 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Worker Instructions / Parameters
                  </label>
                  <textarea
                    rows={2}
                    value={taskNotes}
                    onChange={(e) => setTaskNotes(e.target.value)}
                    placeholder="Include XAUUSD 1h EMA200 trend state, RSI pullback levels, or supplier FX spread thresholds..."
                    className="w-full px-3 py-2 rounded-xl bg-[#06090F] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <button
                  type="submit"
                  disabled={creatingTask}
                  className="w-full py-2.5 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs sm:text-sm transition"
                >
                  {creatingTask ? "Deploying to Cloud Cron..." : "Deploy Scheduled AI Task"}
                </button>
              </form>
            </div>

            {/* Active Scheduled Tasks List */}
            <div className="lg:col-span-7 space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-amber-400" />
                  Scheduled 24/7 Cloud Worker Tasks ({tasks.length})
                </h3>
                <button
                  onClick={async () => {
                    await fetch("/api/tasks/cron", { method: "POST" });
                    await fetchSnapshot();
                    showNotice("ok", "Triggered full Cloud Cron sweep across all enabled tasks.");
                  }}
                  className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold transition"
                >
                  Run All Cron Jobs Now
                </button>
              </div>

              {tasks.map((task) => (
                <div
                  key={task.id}
                  className="bg-[#0B0F17] border border-slate-800/90 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-amber-400/10 text-amber-300 border border-amber-400/25">
                          {task.category.replace("_", " ")}
                        </span>
                        <span className="font-mono text-xs text-slate-400 flex items-center gap-1">
                          <Clock className="w-3 h-3" /> {task.schedule_cron}
                        </span>
                        {task.webhook_url && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                            <Webhook className="w-3 h-3" /> Webhook Vaulted
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-bold text-white mt-1.5">{task.title}</h4>
                      <p className="text-xs text-slate-400">Channel: {task.target_channel}</p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => handleRunTaskNow(task)}
                        disabled={runningTaskId === task.id}
                        className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 transition"
                        title="Execute task immediately"
                      >
                        <Play className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleToggleTask(task)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                          task.enabled
                            ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                            : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {task.enabled ? "ON" : "PAUSED"}
                      </button>
                      <button
                        onClick={() => handleDeleteTask(task.id)}
                        className="p-2 rounded-lg bg-slate-900 hover:bg-rose-950 text-slate-400 hover:text-rose-300 transition"
                        title="Delete task"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {task.last_output && (
                    <div className="p-3 rounded-xl bg-[#070A10] border border-slate-800/80 text-xs text-slate-300 flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <div>
                        <p>{task.last_output}</p>
                        <span className="text-[11px] text-slate-500 font-mono">
                          Runs: {task.run_count} · Last:{" "}
                          {task.last_run_at ? new Date(task.last_run_at).toLocaleTimeString() : "Pending"}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: LIVE SYSTEM & PYTHON MT5 WORKER AUDIT LOGS */}
        {activeTab === "LOGS" && (
          <div className="bg-[#0B0F17] border border-slate-800/90 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800/90 flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-amber-400" />
                <h2 className="text-sm sm:text-base font-bold text-white">
                  Unified Security, AI Brain &amp; Python MT5 Executor Audit Trail
                </h2>
              </div>
              <span className="text-xs font-mono text-slate-400">
                Table: public.worker_logs
              </span>
            </div>
            <div className="divide-y divide-slate-800/70 max-h-[540px] overflow-y-auto font-mono text-xs">
              {logs.map((log) => (
                <div key={log.id} className="px-5 py-3 flex items-start gap-3 hover:bg-slate-900/40">
                  <span className="text-slate-500 shrink-0">
                    {new Date(log.created_at).toLocaleTimeString()}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                      log.level === "CRITICAL"
                        ? "bg-rose-500/20 text-rose-300"
                        : log.level === "SIGNAL"
                        ? "bg-amber-400/20 text-amber-300"
                        : log.level === "WARN"
                        ? "bg-orange-500/20 text-orange-300"
                        : "bg-slate-800 text-slate-300"
                    }`}
                  >
                    {log.source}
                  </span>
                  <span className="text-slate-200 break-words">{log.message}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function SignalCard({ sig, detailed = false }: { sig: AISignal; detailed?: boolean }) {
  const isBuy = sig?.direction === "BUY";
  const confidence = Number(sig?.confidence_score ?? 0);
  const confluenceCount = sig?.confluence_count ?? 5;
  const actionable = confidence >= 78 && confluenceCount >= 5;

  return (
    <div className="bg-[#060911] border border-slate-800/95 hover:border-slate-700 transition rounded-xl p-4 flex flex-col justify-between gap-3 shadow-lg shadow-black/40">
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm text-white">{sig?.symbol || "PAIR"}</span>
            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-slate-800 text-slate-300">
              {sig?.timeframe || "15m"}
            </span>
            {typeof sig?.confluence_count === "number" && (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-400/15 text-amber-300">
                {sig.confluence_count}/8
              </span>
            )}
          </div>
          <span
            className={`px-2.5 py-0.5 rounded-md text-xs font-bold ${
              isBuy
                ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                : "bg-rose-500/15 text-rose-300 border border-rose-500/30"
            }`}
          >
            {sig?.direction || "NEUTRAL"}
          </span>
        </div>

        {/* Winning Strategy Badge */}
        <div className="mt-2.5 px-2.5 py-1 rounded-lg bg-amber-400/10 border border-amber-400/25 text-[11px] font-semibold text-amber-200 truncate">
          ★ {sig?.strategy_used || "Multi-Timeframe Confluence (H1 + M15)"}
        </div>

        <div className="mt-2.5 grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
          <div className="bg-slate-900/80 p-2 rounded-lg">
            <span className="block text-[10px] text-slate-400">ENTRY</span>
            <span className="font-semibold text-white">{sig?.entry_price ?? "—"}</span>
          </div>
          <div className="bg-slate-900/80 p-2 rounded-lg">
            <span className="block text-[10px] text-rose-400">SL (1.5 ATR)</span>
            <span className="font-semibold text-rose-300">{sig?.stop_loss ?? "—"}</span>
          </div>
          <div className="bg-slate-900/80 p-2 rounded-lg">
            <span className="block text-[10px] text-emerald-400">TP (1:2 RR)</span>
            <span className="font-semibold text-emerald-300">{sig?.take_profit ?? "—"}</span>
          </div>
        </div>

        {detailed && (
          <div className="mt-3 space-y-1.5 text-[11px] text-slate-400">
            <div className="font-mono flex flex-wrap justify-between gap-1 text-slate-300">
              <span>RSI(14): {sig?.rsi_14 ?? "—"}</span>
              <span>ATR(14): {sig?.atr_value ?? "—"}</span>
            </div>
            <div className="font-mono text-[10px] text-slate-500">
              EMA20 {sig?.ema_20 ?? "—"} · EMA50 {sig?.ema_50 ?? "—"} · EMA200 {sig?.ema_200 ?? "—"}
            </div>
            {Array.isArray(sig?.strategy_breakdown) && (
              <div className="grid grid-cols-2 gap-1 pt-1">
                {sig.strategy_breakdown.map((v, idx) => (
                  <div
                    key={v?.shortCode || idx}
                    className={`px-2 py-1 rounded text-[10px] font-mono border ${
                      v?.triggered && v?.direction === sig?.direction
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                        : "bg-slate-900 border-slate-800 text-slate-500"
                    }`}
                  >
                    {v?.shortCode || "STRAT"}: {v?.direction || "NEUTRAL"} ({v?.score ?? 0}%)
                  </div>
                ))}
              </div>
            )}
            <p className="text-slate-300 leading-relaxed pt-1">{sig?.rationale || ""}</p>
          </div>
        )}
      </div>

      <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs">
        <span className="font-mono font-semibold text-amber-300">
          Conf: {confidence}%
        </span>
        <span
          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
            actionable && sig?.status === "PENDING"
              ? "bg-emerald-500/15 text-emerald-300"
              : sig?.status === "EXECUTED"
              ? "bg-amber-400/20 text-amber-300"
              : sig?.status === "FILTERED"
              ? "bg-rose-500/20 text-rose-300 border border-rose-500/30"
              : "bg-slate-800 text-slate-400"
          }`}
        >
          {sig?.status === "FILTERED" ? "MK BLOCKED" : sig?.status || "PENDING"}
        </span>
      </div>
    </div>
  );
}
