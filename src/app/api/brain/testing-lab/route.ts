import { NextRequest, NextResponse } from "next/server";
import { OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import {
  runAiIntelligenceTestingLab,
  runManualIntelligenceTest,
  runOfflineIntelligenceSuite,
  runSingleModuleIntelligenceTest,
} from "@/lib/aiTestingLab";
import type { TestableAiModuleId } from "@/types/system";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const token = req.cookies.get(OWNER_COOKIE_NAME)?.value;
  if (!verifySessionTokenValue(token)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }

  try {
    const sp = req.nextUrl.searchParams;
    const mode = sp.get("mode") === "OFFLINE_ONLY" ? "OFFLINE_ONLY" : "LIVE_AND_OFFLINE";
    const force = sp.get("force") === "1";

    const report = await runAiIntelligenceTestingLab({
      mode,
      forceRefresh: force,
      recordHistory: false,
    });

    return NextResponse.json(report, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("[/api/brain/testing-lab GET] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "AI Intelligence Testing Lab read failed",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const token = req.cookies.get(OWNER_COOKIE_NAME)?.value;
  if (!verifySessionTokenValue(token)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      action?:
        | "RUN_MANUAL_TEST"
        | "TEST_SINGLE_MODULE"
        | "TEST_ALL_MODULES"
        | "RUN_OFFLINE_SUITE"
        | "RUN_SYSTEM_AUDIT";
      question?: string;
      scenario?: string;
      symbol?: string;
      moduleId?: TestableAiModuleId;
      mode?: "LIVE_AND_OFFLINE" | "OFFLINE_ONLY";
    };

    const action = body.action || "TEST_ALL_MODULES";
    const mode: "LIVE_AND_OFFLINE" | "OFFLINE_ONLY" =
      body.mode === "LIVE_AND_OFFLINE" ? "LIVE_AND_OFFLINE" : "OFFLINE_ONLY";

    if (action === "RUN_MANUAL_TEST") {
      const manualResult = await runManualIntelligenceTest({
        question: body.question || "",
        scenario: body.scenario,
        symbol: body.symbol,
        mode,
      });
      const report = await runAiIntelligenceTestingLab({
        mode,
        forceRefresh: false,
        recordHistory: false,
      });
      return NextResponse.json({
        ok: manualResult.verdict !== "FAIL",
        action,
        mode,
        manualResult,
        report,
      });
    }

    if (action === "TEST_SINGLE_MODULE") {
      if (!body.moduleId) {
        return NextResponse.json(
          { error: "moduleId is required for TEST_SINGLE_MODULE" },
          { status: 400 }
        );
      }
      const singleModuleResult = await runSingleModuleIntelligenceTest(
        body.moduleId,
        mode === "OFFLINE_ONLY" ? { skipSupabaseIo: true } : {}
      );
      const report = await runAiIntelligenceTestingLab({
        mode,
        forceRefresh: false,
        recordHistory: false,
      });
      return NextResponse.json({
        ok: singleModuleResult.verdict !== "FAIL",
        action,
        mode,
        singleModuleResult,
        report,
      });
    }

    if (action === "RUN_OFFLINE_SUITE") {
      const offlineTests = await runOfflineIntelligenceSuite();
      const report = await runAiIntelligenceTestingLab({
        mode: "OFFLINE_ONLY",
        forceRefresh: true,
        recordHistory: true,
      });
      return NextResponse.json({
        ok: offlineTests.every((t) => t.verdict === "PASS"),
        action,
        mode: "OFFLINE_ONLY",
        offlineTests,
        report,
      });
    }

    if (action === "TEST_ALL_MODULES" || action === "RUN_SYSTEM_AUDIT") {
      const report = await runAiIntelligenceTestingLab({
        mode,
        forceRefresh: true,
        recordHistory: true,
      });
      return NextResponse.json({
        ok: report.systemAudit.overallVerdict !== "FAIL",
        action,
        mode,
        report,
      });
    }

    return NextResponse.json(
      { error: `Unsupported Testing Lab action: ${action}` },
      { status: 400 }
    );
  } catch (err) {
    console.error("[/api/brain/testing-lab POST] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "AI Intelligence Testing Lab operation failed",
      },
      { status: 500 }
    );
  }
}
