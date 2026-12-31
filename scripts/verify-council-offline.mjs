import fs from "fs";
import path from "path";
import assert from "assert";
import ts from "typescript";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const rootDir = process.cwd();

function loadTsModule(relPath, extraStubs = {}) {
  const fullPath = path.join(rootDir, relPath);
  const src = fs.readFileSync(fullPath, "utf8");
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: fullPath,
  });

  const mod = { exports: {} };
  const customRequire = (spec) => {
    if (spec in extraStubs) return extraStubs[spec];
    if (spec === "server-only") return {};
    if (spec.startsWith("@/")) {
      const target = path.join(rootDir, "src", `${spec.slice(2)}.ts`);
      if (fs.existsSync(target)) {
        return loadTsModule(path.relative(rootDir, target), extraStubs);
      }
    }
    return require(spec);
  };

  const fn = new Function("exports", "require", "module", "__filename", "__dirname", outputText);
  fn(mod.exports, customRequire, mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

async function main() {
  let supabaseCallsCount = 0;
  const supabaseFailStub = {
    getMemoryHealthReport: async () => {
      supabaseCallsCount += 1;
      throw new Error("UNEXPECTED_SUPABASE_CALL_IN_OFFLINE_COUNCIL_TEST");
    },
    retrieveRelevantMemories: async () => {
      supabaseCallsCount += 1;
      throw new Error("UNEXPECTED_SUPABASE_CALL_IN_OFFLINE_COUNCIL_TEST");
    },
  };

  const councilMod = loadTsModule("src/lib/aiCouncil.ts", {
    "@/lib/cognitiveMemory": supabaseFailStub,
    "@/lib/memoryAi": { runMemoryAiResearch: async () => { throw new Error("UNEXPECTED_CALL"); } },
    "@/lib/marketResearchAi": { runMarketResearchAi: async () => { throw new Error("UNEXPECTED_CALL"); } },
    "@/lib/criticAi": { runCriticAiAudit: async () => { throw new Error("UNEXPECTED_CALL"); } },
  });
  const modulesMod = loadTsModule("src/lib/masterBrainModules.ts");

  // 1. Verify Phase 9 active and Phase 10 Meta-Learning AI NOT started
  const councilSlot = modulesMod.MASTER_BRAIN_MODULE_SLOTS.find((s) => s.id === "AI_COUNCIL");
  const metaSlot = modulesMod.MASTER_BRAIN_MODULE_SLOTS.find((s) => s.id === "META_LEARNING_AI");
  assert.strictEqual(councilSlot.status, "ACTIVE_READ_ONLY");
  assert.strictEqual(metaSlot, undefined, "Phase 10 Meta-Learning AI must NOT be started");

  // 2. Run Offline Synthetic Only deliberation (runs Simulation + Learning + 5 unseen scenarios)
  const offlineReport = await councilMod.runAiCouncilDeliberation({
    researchMode: "OFFLINE_SYNTHETIC_ONLY",
    syntheticSeed: 9090,
  });
  assert.strictEqual(supabaseCallsCount, 0);
  assert.strictEqual(offlineReport.mode, "READ_ONLY_MULTI_AGENT_COUNCIL");
  assert.strictEqual(offlineReport.demoModeLocked, true);
  assert.strictEqual(offlineReport.autoActivationBlocked, true);
  assert.strictEqual(offlineReport.researchReport.nonActionableGuardrailPassed, true);
  assert.strictEqual(offlineReport.unseenSyntheticTests.length, 5);
  assert.ok(
    offlineReport.unseenSyntheticTests.every((t) => t.passed),
    `All 5 unseen synthetic scenarios must pass: ${JSON.stringify(offlineReport.unseenSyntheticTests)}`
  );
  // In OFFLINE_SYNTHETIC_ONLY mode only 2/7 modules (Simulation + Learning) are active -> INSUFFICIENT_EVIDENCE
  assert.strictEqual(offlineReport.consensus.verdict, "INSUFFICIENT_EVIDENCE");
  assert.strictEqual(offlineReport.consensus.activeModulesCount, 2);

  // 3. Direct blind-agreement / independent-reasoning test on 7/7 mocked bundle
  const unseenSuite = councilMod.runUnseenSyntheticCouncilSuite(9090);
  assert.strictEqual(unseenSuite.length, 5);
  assert.ok(unseenSuite.every((t) => t.passed));

  console.log(
    JSON.stringify(
      {
        ok: true,
        phase9Status: councilSlot.status,
        phase10MetaLearningStarted: Boolean(metaSlot),
        supabaseCallsInOfflineTests: supabaseCallsCount,
        offlineOnlyDeliberation: {
          verdict: offlineReport.consensus.verdict,
          activeModules: offlineReport.consensus.activeModulesCount,
          unavailableModules: offlineReport.consensus.unavailableModulesCount,
          guardrailPassed: offlineReport.researchReport.nonActionableGuardrailPassed,
        },
        unseenSyntheticScenarios: unseenSuite.map((t) => ({
          id: t.scenarioId,
          verdict: t.observedVerdict,
          score: t.evidenceWeightedScore,
          disagreementPct: t.disagreementScorePct,
          passed: t.passed,
        })),
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error("PHASE 9 AI COUNCIL OFFLINE TEST FAILED:", err);
  process.exit(1);
});
