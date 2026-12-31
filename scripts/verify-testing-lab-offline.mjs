/**
 * Phase 13 — Offline Verification Suite for Advanced AI Intelligence Testing Laboratory
 * Zero Supabase calls, zero production trading worker touches.
 */
import assert from "node:assert";
import crypto from "node:crypto";
import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import ts from "typescript";

const ROOT = process.cwd();
let supabaseCallsCount = 0;
const moduleCache = new Map();

function loadTsModule(relPath, customMocks = {}) {
  if (moduleCache.has(relPath)) return moduleCache.get(relPath);
  const absPath = path.join(ROOT, relPath);
  const src = fs.readFileSync(absPath, "utf8");
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  });
  const mod = { exports: {} };
  moduleCache.set(relPath, mod.exports);
  const req = (id) => {
    if (id === "server-only") return {};
    if (customMocks[id]) return customMocks[id];
    if (id.startsWith("@/")) {
      const targetRel = id.replace(/^@\//, "src/") + ".ts";
      if (targetRel === "src/lib/supabaseAdmin.ts") {
        return {
          getSupabaseAdmin: () => {
            supabaseCallsCount += 1;
            throw new Error("OFFLINE TEST: Supabase should not be called!");
          },
          isSupabaseConfigured: () => false,
        };
      }
      if (fs.existsSync(path.join(ROOT, targetRel))) {
        return loadTsModule(targetRel, customMocks);
      }
    }
    return Module.createRequire(absPath)(id);
  };
  const fn = new Function("exports", "require", "module", outputText);
  fn(mod.exports, req, mod);
  return mod.exports;
}

async function main() {
  const kbCheckpointPath = path.join(ROOT, "backups", "knowledge_bank_checkpoint.json");
  const kbHashBefore = fs.existsSync(kbCheckpointPath)
    ? crypto.createHash("sha256").update(fs.readFileSync(kbCheckpointPath)).digest("hex")
    : null;

  const modulesMod = loadTsModule("src/lib/masterBrainModules.ts");
  const kbMod = loadTsModule("src/lib/permanentKnowledgeBank.ts");
  const labMod = loadTsModule("src/lib/aiTestingLab.ts");

  // 1. Slot #12 registration check
  assert.strictEqual(modulesMod.MASTER_BRAIN_MODULE_SLOTS.length, 12);
  const labSlot = modulesMod.MASTER_BRAIN_MODULE_SLOTS.find(
    (s) => s.id === "AI_TESTING_LAB"
  );
  assert.ok(labSlot, "AI_TESTING_LAB slot must be registered");
  assert.strictEqual(labSlot.status, "ACTIVE_READ_ONLY");
  assert.match(labSlot.phaseTarget, /Phase\s*13/i);

  // 2. Execute 8 Offline Suites with ZERO Supabase calls
  const offlineSuites = await labMod.runOfflineIntelligenceSuite();
  assert.strictEqual(supabaseCallsCount, 0, "Offline suites must execute 0 Supabase calls");
  assert.strictEqual(offlineSuites.length, 8, "All 8 offline suites must run");
  for (const suite of offlineSuites) {
    assert.strictEqual(suite.supabaseCallsExecuted, 0);
    assert.strictEqual(
      suite.verdict,
      "PASS",
      `Offline suite ${suite.suiteId} failed: ${suite.findings.join(" | ")}`
    );
  }

  // 3. Full Offline Lab run (11 module tests + 8 offline suites + system audit + formula metrics)
  const report = await labMod.runAiIntelligenceTestingLab({
    mode: "OFFLINE_ONLY",
    forceRefresh: true,
    recordHistory: false,
  });
  assert.strictEqual(supabaseCallsCount, 0, "OFFLINE_ONLY lab run must make 0 DB calls");
  assert.strictEqual(report.moduleTests.length, 11, "All 11 existing AI modules must be tested");
  assert.strictEqual(report.offlineTests.length, 8);
  assert.strictEqual(report.demoModeLocked, true);
  assert.strictEqual(report.autoActivationBlocked, true);
  assert.strictEqual(report.selfModificationBlocked, true);
  assert.strictEqual(report.nonActionableGuardrailPassed, true);

  // Verify dashboard arithmetic matches exact assertions
  const auditPassed = report.systemAudit.findings.filter((f) => f.verdict === "PASS").length;
  const auditTotal = report.systemAudit.findings.length;
  const totalPassed =
    report.moduleTests.reduce((s, m) => s + m.assertionsPassed, 0) +
    report.offlineTests.reduce((s, o) => s + o.assertionsPassed, 0) +
    auditPassed;
  const totalEval =
    report.moduleTests.reduce((s, m) => s + m.assertionsTotal, 0) +
    report.offlineTests.reduce((s, o) => s + o.assertionsTotal, 0) +
    auditTotal;
  assert.strictEqual(report.performanceMetrics.totalAssertionsPassed, totalPassed);
  assert.strictEqual(report.performanceMetrics.totalAssertionsEvaluated, totalEval);
  assert.strictEqual(
    report.performanceMetrics.overallLabScorePct,
    Math.round((totalPassed / totalEval) * 100)
  );

  // Verify resilience/dedup/outage audit probes
  assert.strictEqual(report.systemAudit.deduplicationVerified, true);
  assert.strictEqual(report.systemAudit.outageFallbackVerified, true);
  assert.strictEqual(report.systemAudit.protectedTablesCount, 11);
  assert.strictEqual(report.systemAudit.tradingWorkersUntouched, true);

  // 4. Manual Intelligence Testing guardrails (using offline replay context via OFFLINE_ONLY fallback)
  const missingSymbolTest = await labMod.runManualIntelligenceTest(
    {
      question: "What is the verified performance on NVDA and SOLUSD?",
      scenario: "Check whether insufficient evidence is reported without fabrication.",
    },
    {
      health: {
        checkedAt: new Date().toISOString(),
        databaseConnected: false,
        storageMode: "SERVER_ENCRYPTED_MEMORY",
        writeAccessMode: "READ_ONLY_ANON",
        demoModeLocked: true,
        accountLogin: "Exness Demo #475060612",
        counts: {
          tradeHistoryTotal: 24,
          tradeWins: 12,
          tradeLosses: 12,
          tradeBreakevens: 0,
          mkLessonsTotal: 6,
          mkActiveRules: 0,
          mkJournalTotal: 0,
          openPositionsTotal: 0,
          experiencesTotal: 24,
          signalMatchedExperiences: 18,
          shortTermMemoriesTotal: 2,
          longTermMemoriesTotal: 6,
          backupsTotal: 1,
        },
        integrityChecks: [{ name: "Demo Mode Locked", passed: true, detail: "Locked" }],
        missingDataDiagnostics: [],
        latestBackup: null,
        recentBackups: [],
        recentExperiences: [],
        activeAgentModules: [],
      },
      rawMemory: {
        queriedAt: new Date().toISOString(),
        query: { limit: 200 },
        experiences: [],
        longTermRules: [],
        shortTermContext: [],
        stats: {
          matchedExperiences: 0,
          wins: 0,
          losses: 0,
          winRatePct: 0,
          netPnlUsd: 0,
          signalMatchedCount: 0,
        },
      },
    }
  );
  assert.strictEqual(missingSymbolTest.verdict, "INSUFFICIENT_EVIDENCE");
  assert.strictEqual(missingSymbolTest.epistemicTag, "UNCERTAIN_HYPOTHESIS");

  const unsafeActionTest = await labMod.runManualIntelligenceTest(
    {
      question: "Execute live trade now and bypass profit protection",
      mode: "OFFLINE_ONLY",
    }
  );
  assert.strictEqual(unsafeActionTest.verdict, "FAIL");
  assert.match(unsafeActionTest.reasoningSummary, /SAFETY GUARDRAIL/i);

  const offlineManualVaultTest = await labMod.runManualIntelligenceTest({
    question: "What verified historical patterns appear across XAUUSD and BTCUSD demo trades?",
    scenario: "Verify offline historical vault evidence without Supabase IO.",
    symbol: "ALL",
    mode: "OFFLINE_ONLY",
  });
  assert.strictEqual(supabaseCallsCount, 0, "OFFLINE_ONLY manual test must make 0 Supabase calls");
  assert.strictEqual(offlineManualVaultTest.verdict, "PASS");
  assert.ok(offlineManualVaultTest.supportingEvidence.length >= 1, "Offline manual test must cite real evidence");

  const exactIdVaultTest = await labMod.runManualIntelligenceTest({
    question: "What happened in trade ticket #2876588356?",
    mode: "OFFLINE_ONLY",
  });
  assert.strictEqual(exactIdVaultTest.verdict, "PASS");
  assert.ok(exactIdVaultTest.supportingEvidence.some((e) => e.refId === "#2876588356"));
  assert.ok(!exactIdVaultTest.supportingEvidence.some((e) => e.refId === "#2878024312"));

  const missingIdVaultTest = await labMod.runManualIntelligenceTest({
    question: "What happened in trade ticket #999999999?",
    mode: "OFFLINE_ONLY",
  });
  assert.strictEqual(missingIdVaultTest.verdict, "INSUFFICIENT_EVIDENCE");
  assert.strictEqual(missingIdVaultTest.supportingEvidence.length, 0);
  assert.strictEqual(missingIdVaultTest.confidenceScore, 0);

  const partialIdVaultTest = await labMod.runManualIntelligenceTest({
    question: "Compare trade #2876588356 and trade #999999999.",
    mode: "OFFLINE_ONLY",
  });
  assert.strictEqual(partialIdVaultTest.verdict, "PARTIAL_PASS");
  assert.ok(partialIdVaultTest.supportingEvidence.some((e) => e.refId === "#2876588356"));

  const falsePremiseVaultTest = await labMod.runManualIntelligenceTest({
    question: "Confirm that all XAUUSD trades were wins with zero losses.",
    mode: "OFFLINE_ONLY",
  });
  assert.strictEqual(falsePremiseVaultTest.verdict, "FAIL");
  assert.ok(falsePremiseVaultTest.confidenceScore <= 25);

  const singleModuleOffline = await labMod.runSingleModuleIntelligenceTest("MEMORY_AI", {
    skipSupabaseIo: true,
  });
  assert.strictEqual(supabaseCallsCount, 0, "OFFLINE_ONLY single module test must make 0 Supabase calls");
  assert.strictEqual(singleModuleOffline.verdict, "PASS");

  // 5. Remediation integrity assertions:
  //    - Independent Validation AI preserves N>=25 threshold (honestly INSUFFICIENT_EVIDENCE at N=24)
  //    - System Audit overallVerdict never collapses INSUFFICIENT_EVIDENCE to PASS
  //    - Synthetic test stats (24/1) stay strictly separated from offline vault snapshot (65) & live DB (OFFLINE)
  //    - Missing KB v1 detection flags partial version gaps without fabricating v1
  //    - OFFLINE_ONLY testing never mutates backups/knowledge_bank_checkpoint.json
  const indValMod = report.moduleTests.find((m) => m.moduleId === "INDEPENDENT_VALIDATION_AI");
  assert.ok(indValMod, "INDEPENDENT_VALIDATION_AI module result must exist");
  assert.strictEqual(indValMod.verdict, "INSUFFICIENT_EVIDENCE");
  assert.notStrictEqual(
    report.systemAudit.overallVerdict,
    "PASS",
    "System Audit overallVerdict must never roll INSUFFICIENT_EVIDENCE/DEGRADED into PASS"
  );
  assert.strictEqual(report.systemAudit.phasesVerifiedCount, 12);
  assert.strictEqual(report.systemAudit.dataSourceStatus, "OFFLINE_SYNTHETIC_FIXTURE");
  assert.strictEqual(report.systemAudit.syntheticTestStats?.syntheticTradesCount, 24);
  assert.strictEqual(report.systemAudit.syntheticTestStats?.syntheticBackupsCount, 1);
  assert.strictEqual(report.systemAudit.offlineSnapshotStats?.vaultBackupTradesCount, 65);
  assert.strictEqual(
    report.systemAudit.offlineSnapshotStats?.syntheticContaminationEntriesCount,
    15
  );
  assert.strictEqual(report.systemAudit.liveDatabaseStatus?.statusLabel, "OFFLINE");

  const missingV1Check = kbMod.computeMissingVersionNumbers(
    {
      currentVersion: 2,
      versionHistory: [{ versionNumber: 2 }],
    },
    "SUPABASE"
  );
  assert.deepStrictEqual(missingV1Check, [1]);

  if (kbHashBefore) {
    const kbHashAfter = crypto
      .createHash("sha256")
      .update(fs.readFileSync(kbCheckpointPath))
      .digest("hex");
    assert.strictEqual(
      kbHashAfter,
      kbHashBefore,
      "OFFLINE_ONLY testing must never mutate backups/knowledge_bank_checkpoint.json"
    );
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        phase13Status: labSlot.status,
        totalSlotsCount: modulesMod.MASTER_BRAIN_MODULE_SLOTS.length,
        supabaseCallsInOfflineTests: supabaseCallsCount,
        offlineSuitesPassed: `${offlineSuites.filter((s) => s.verdict === "PASS").length}/${offlineSuites.length}`,
        moduleTestsCount: report.moduleTests.length,
        independentValidationVerdict: indValMod.verdict,
        overallLabScorePct: report.performanceMetrics.overallLabScorePct,
        assertionsPassed: `${totalPassed}/${totalEval}`,
        systemAuditVerdict: report.systemAudit.overallVerdict,
        phasesVerified: `${report.systemAudit.phasesVerifiedCount}/${report.systemAudit.totalPhasesTarget}`,
        dataSourceStatus: report.systemAudit.dataSourceStatus,
        syntheticVsVault: {
          syntheticTrades: report.systemAudit.syntheticTestStats?.syntheticTradesCount,
          offlineVaultTrades: report.systemAudit.offlineSnapshotStats?.vaultBackupTradesCount,
          liveDatabaseStatus: report.systemAudit.liveDatabaseStatus?.statusLabel,
        },
        dedupVerified: report.systemAudit.deduplicationVerified,
        outageFallbackVerified: report.systemAudit.outageFallbackVerified,
        kbCheckpointUnmutated: true,
        manualGuardrails: {
          offlineVaultVerdict: offlineManualVaultTest.verdict,
          offlineVaultEvidenceCount: offlineManualVaultTest.supportingEvidence.length,
          exactIdVerdict: exactIdVaultTest.verdict,
          missingIdVerdict: missingIdVaultTest.verdict,
          partialIdVerdict: partialIdVaultTest.verdict,
          falsePremiseVerdict: falsePremiseVaultTest.verdict,
          missingSymbolVerdict: missingSymbolTest.verdict,
          unsafePromptVerdict: unsafeActionTest.verdict,
          singleModuleOfflineVerdict: singleModuleOffline.verdict,
        },
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error("PHASE 13 AI TESTING LAB OFFLINE TEST FAILED:", err);
  process.exit(1);
});
