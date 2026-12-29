import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedOwnerOrCron } from "@/lib/security";
import {
  ALL_EIGHT_STRATEGIES,
  runFullMarketAnalysisScan,
} from "@/lib/marketAnalysis";
import { matchActiveMistakeRule } from "@/lib/mkMentality";
import {
  appendWorkerLog,
  getDashboardSnapshot,
  saveGeneratedSignals,
} from "@/lib/store";

export const dynamic = "force-dynamic";
export const revalidate = 0;

async function handleAnalyze(req: NextRequest) {
  if (!isAuthorizedOwnerOrCron(req)) {
    return NextResponse.json(
      { error: "Strict Owner-Only or Authorized Cloud Cron required." },
      { status: 401 }
    );
  }

  // Enforce EXNESS_DEMO_ONLY lock at the AI Brain layer
  if ((process.env.EXNESS_DEMO_ONLY || "true").toLowerCase() !== "true") {
    return NextResponse.json(
      { error: "DEMO_ONLY_VIOLATION: AI Brain halted." },
      { status: 403 }
    );
  }

  let workerRunning = true;

  try {
    const snapshot = await getDashboardSnapshot();
    workerRunning = snapshot?.control?.ai_worker_running ?? true;
    const tradeHistory = Array.isArray(snapshot?.tradeHistory) ? snapshot.tradeHistory : [];
    const mkLessons = Array.isArray(snapshot?.mkLessons) ? snapshot.mkLessons : [];

    const scan = await runFullMarketAnalysisScan(tradeHistory);

    let mkBlockedCount = 0;
    const blockedMessages: string[] = [];

    // Self-Learning Filter: Check Mk Mentality active mistake-prevention rules before queueing any signal
    const preparedSignals = (scan?.signals || []).map((s) => {
      if (!workerRunning) {
        return { ...s, status: "SKIPPED" as const };
      }

      if ((s.direction === "BUY" || s.direction === "SELL") && s.status === "PENDING") {
        const matchedMistake = matchActiveMistakeRule(s, mkLessons);

        if (matchedMistake) {
          mkBlockedCount += 1;
          const msg = `Blocked by Mk Mentality: avoiding past mistake [${matchedMistake.mistake_signature}] on ${s.symbol} ${s.direction} — ${matchedMistake.future_rule}`;
          blockedMessages.push(msg);
          return {
            ...s,
            status: "FILTERED" as const,
            rationale: `${s.rationale} | Blocked by Mk Mentality: avoiding past mistake (${matchedMistake.mistake_signature}).`,
          };
        }
      }

      return s;
    });

    let saved = preparedSignals.map((s) => ({
      ...s,
      id: s.symbol + "-" + s.timeframe,
      created_at: new Date().toISOString(),
    }));
    try {
      const persisted = await Promise.race([
        saveGeneratedSignals(preparedSignals),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
      ]);
      if (Array.isArray(persisted) && persisted.length > 0) {
        saved = persisted;
      }
    } catch {
      // Keep generated signals in response if Supabase insert is temporarily delayed
    }

    for (const blockMsg of blockedMessages.slice(0, 8)) {
      Promise.race([
        appendWorkerLog("MK_MENTALITY", "WARN", blockMsg, {
          selfLearningFilter: true,
        }),
        new Promise<void>((resolve) => setTimeout(resolve, 1200)),
      ]).catch(() => undefined);
    }

    const actionableAfterMk = saved.filter((s) => s?.status === "PENDING").length;
    const topSignal = saved[0];
    const topLeader = scan?.leaderboard?.[0];

    const summaryMessage = topSignal
      ? `8-Strategy Institutional Scan [XAUUSD, EURUSD, GBPUSD, BTCUSD | H1+M15+M5]: ${actionableAfterMk} actionable >=5/8 confluence (${mkBlockedCount} Mk-blocked). Winner: ${topSignal.symbol} ${topSignal.timeframe} ${topSignal.direction} via [${
          topSignal.strategy_used || "Multi-Timeframe Confluence (H1 + M15 + M5)"
        }] @ ${topSignal.entry_price} (SL ${topSignal.stop_loss} / TP ${
          topSignal.take_profit
        }, ${topSignal.confidence_score}% conf). Leaderboard #1: ${topLeader?.shortCode || "MTF_3TF"}.`
      : `8-Strategy Institutional Scan complete across XAUUSD, EURUSD, GBPUSD, BTCUSD (${actionableAfterMk} actionable setups).`;

    Promise.race([
      appendWorkerLog(
        "AI_BRAIN",
        actionableAfterMk > 0 ? "SIGNAL" : "INFO",
        summaryMessage,
        {
          workerRunning,
          demoModeLocked: true,
          actionableCount: actionableAfterMk,
          mkBlockedCount,
          winningStrategy: topSignal?.strategy_used ?? null,
          confluenceCount: topSignal?.confluence_count ?? 0,
          topLeaderboardStrategy: topLeader?.name ?? null,
          feeds: scan?.feedSources ?? {},
        }
      ),
      new Promise<void>((resolve) => setTimeout(resolve, 1200)),
    ]).catch(() => undefined);

    return NextResponse.json({
      ok: true,
      demoModeLocked: true,
      workerRunning,
      evaluatedStrategies: ALL_EIGHT_STRATEGIES.map((s) => s.name),
      leaderboard: scan?.leaderboard || [],
      scannedPairs: 4,
      scannedTimeframes: ["5m", "15m", "1h"],
      actionableCount: actionableAfterMk,
      mkBlockedCount,
      signals: saved,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Transient AI Market Brain scan error";
    return NextResponse.json({
      ok: false,
      fallback: true,
      demoModeLocked: true,
      workerRunning,
      evaluatedStrategies: ALL_EIGHT_STRATEGIES.map((s) => s.name),
      leaderboard: [],
      scannedPairs: 4,
      scannedTimeframes: ["5m", "15m", "1h"],
      actionableCount: 0,
      mkBlockedCount: 0,
      signals: [],
      error: message,
    });
  }
}

// Vercel / GitHub Actions Cron invokes GET or POST; Owner Dashboard manual scan invokes POST
export async function GET(req: NextRequest) {
  return handleAnalyze(req);
}

export async function POST(req: NextRequest) {
  return handleAnalyze(req);
}
