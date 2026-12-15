import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedOwnerOrCron } from "@/lib/security";
import {
  ALL_TEN_STRATEGIES,
  runFullMarketAnalysisScan,
} from "@/lib/marketAnalysis";
import { matchActiveMistakeRule } from "@/lib/mkMentality";
import {
  appendWorkerLog,
  getDashboardSnapshot,
  saveGeneratedSignals,
} from "@/lib/store";

export const dynamic = "force-dynamic";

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

  const snapshot = await getDashboardSnapshot();
  const scan = await runFullMarketAnalysisScan(snapshot.tradeHistory);

  let mkBlockedCount = 0;
  const blockedMessages: string[] = [];

  // Self-Learning Filter: Check Mk Mentality active mistake-prevention rules before queueing any signal
  const preparedSignals = scan.signals.map((s) => {
    if (!snapshot.control.ai_worker_running) {
      return { ...s, status: "SKIPPED" as const };
    }

    if ((s.direction === "BUY" || s.direction === "SELL") && s.status === "PENDING") {
      const matchedMistake = matchActiveMistakeRule(s, snapshot.mkLessons);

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

  const saved = await saveGeneratedSignals(preparedSignals);

  for (const blockMsg of blockedMessages) {
    await appendWorkerLog("MK_MENTALITY", "WARN", blockMsg, {
      selfLearningFilter: true,
    });
  }

  const actionableAfterMk = saved.filter((s) => s.status === "PENDING").length;
  const topSignal = saved[0];
  const topLeader = scan.leaderboard[0];

  await appendWorkerLog(
    "AI_BRAIN",
    actionableAfterMk > 0 ? "SIGNAL" : "INFO",
    `10-Strategy Institutional Scan [XAUUSD, EURUSD, GBPUSD, BTCUSD | H1+M15+M5]: ${actionableAfterMk} actionable (>=5/9 independent votes + master, ${mkBlockedCount} Mk-blocked). Winner: ${topSignal.symbol} ${
      topSignal.timeframe
    } ${topSignal.direction} via [${
      topSignal.strategy_used || "Unknown strategy (legacy record)"
    }] @ ${topSignal.entry_price} (SL ${topSignal.stop_loss} / TP ${
      topSignal.take_profit
    }, ${topSignal.confidence_score}% conf). Leaderboard #1: ${topLeader?.shortCode || "NONE"}.`,
    {
      workerRunning: snapshot.control.ai_worker_running,
      demoModeLocked: true,
      actionableCount: actionableAfterMk,
      mkBlockedCount,
      winningStrategy: topSignal.strategy_used,
      confluenceCount: topSignal.confluence_count,
      topLeaderboardStrategy: topLeader?.name,
      feeds: scan.feedSources,
    }
  );

  return NextResponse.json({
    ok: true,
    demoModeLocked: true,
    workerRunning: snapshot.control.ai_worker_running,
    evaluatedStrategies: ALL_TEN_STRATEGIES.map((s) => s.name),
    leaderboard: scan.leaderboard,
    scannedPairs: 4,
    scannedTimeframes: ["5m", "15m", "1h"],
    actionableCount: actionableAfterMk,
    mkBlockedCount,
    signals: saved,
  });
}

// Vercel / GitHub Actions Cron invokes GET or POST; Owner Dashboard manual scan invokes POST
export async function GET(req: NextRequest) {
  return handleAnalyze(req);
}

export async function POST(req: NextRequest) {
  return handleAnalyze(req);
}
