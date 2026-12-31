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

async function runTests() {
  const resilience = loadTsModule("src/lib/resilienceEngine.ts");
  const dataProtection = loadTsModule("src/lib/dataProtection.ts", {
    "@/lib/supabaseClient": {
      normalizeClosedTrade: (r) => r,
      normalizeMkLesson: (r) => r,
      normalizeOpenPosition: (r) => r,
      normalizeWorkerControl: (r) => ({ ...r }),
    },
  });

  resilience.resetResilienceRegistryForTests();

  // --------------------------------------------------------------------------
  // TEST 1: Exponential Retry Backoff & Recovery on Attempt #3
  // --------------------------------------------------------------------------
  let retryCalls = 0;
  const retryTimestamps = [];
  const retryResult = await resilience.retryWithExponentialBackoff(
    async () => {
      retryCalls += 1;
      retryTimestamps.push(Date.now());
      if (retryCalls < 3) {
        throw new Error(`TRANSIENT_SUPABASE_503_${retryCalls}`);
      }
      return "RECOVERED_ON_ATTEMPT_3";
    },
    { maxAttempts: 4, baseDelayMs: 60, maxDelayMs: 500 }
  );
  assert.strictEqual(retryResult, "RECOVERED_ON_ATTEMPT_3");
  assert.strictEqual(retryCalls, 3);
  const gap1 = retryTimestamps[1] - retryTimestamps[0];
  const gap2 = retryTimestamps[2] - retryTimestamps[1];
  assert.ok(gap1 >= 45, `Expected first backoff >= 45ms, got ${gap1}ms`);
  assert.ok(gap2 >= 95, `Expected second exponential backoff >= 95ms, got ${gap2}ms`);

  // --------------------------------------------------------------------------
  // TEST 2: Circuit Breaker Trip -> Short-Circuit -> Half-Open Auto-Reconnect
  // --------------------------------------------------------------------------
  const breakerName = "test_breaker";
  resilience.recordCircuitFailure(breakerName, "timeout_1", { failureThreshold: 3, baseCooldownMs: 80 });
  resilience.recordCircuitFailure(breakerName, "timeout_2", { failureThreshold: 3, baseCooldownMs: 80 });
  assert.strictEqual(resilience.getCircuitBreaker(breakerName).state, "CLOSED");

  resilience.recordCircuitFailure(breakerName, "timeout_3", { failureThreshold: 3, baseCooldownMs: 80 });
  assert.strictEqual(resilience.getCircuitBreaker(breakerName).state, "OPEN");
  assert.strictEqual(resilience.canAttemptCircuit(breakerName), false);
  assert.strictEqual(resilience.getCircuitBreaker(breakerName).totalShortCircuited, 1);

  await new Promise((r) => setTimeout(r, 95));
  assert.strictEqual(resilience.canAttemptCircuit(breakerName), true);
  assert.strictEqual(resilience.getCircuitBreaker(breakerName).state, "HALF_OPEN");
  resilience.recordCircuitSuccess(breakerName);
  assert.strictEqual(resilience.getCircuitBreaker(breakerName).state, "CLOSED");

  // --------------------------------------------------------------------------
  // TEST 3: Extended Multi-Wave Outage & Recovery + In-Flight Deduplication + LKG
  // --------------------------------------------------------------------------
  resilience.resetResilienceRegistryForTests();
  let dbHealthy = true;
  let dbCallCount = 0;
  let waveBalance = 10482.55;

  const makeLiveSnapshot = (bal) => ({
    storageMode: "SUPABASE_CONNECTED",
    control: {
      id: 1,
      ai_worker_running: true,
      demo_mode_locked: true,
      account_login: "Exness Demo #475060612",
      balance: bal,
      equity: bal + 24.1,
      margin_free: bal - 180,
      todays_pnl_usd: 112.4,
      todays_pnl_pct: 1.08,
      win_rate_pct: 64.5,
      emergency_close_all: false,
      circuit_breaker_tripped: false,
      mt5_heartbeat_at: new Date().toISOString(),
      ai_last_scan_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    openPositions: [{ ticket: 901, symbol: "XAUUSD", side: "BUY", volume: 0.02, open_price: 2650, current_price: 2656, sl: 2642, tp: 2666, profit_usd: 24.1, opened_at: new Date().toISOString() }],
    tradeHistory: Array.from({ length: 64 }, (_, i) => ({ ticket: 1000 + i, symbol: "XAUUSD", side: "BUY", pnl_usd: 15.2, result: "WIN" })),
    signals: [{ id: "sig-1", symbol: "XAUUSD" }],
    tasks: [],
    logs: [],
    mkLessons: [{ id: "l-1", symbol: "XAUUSD", is_active_rule: true }],
    isStale: false,
    staleReason: null,
    lastSyncedAt: new Date().toISOString(),
    circuitState: "CLOSED",
  });

  const readSnapshotResilient = (force = false) => {
    if (force) resilience.invalidateCachePrefixes(["test_dash"]);
    return resilience.resilientCachedRead(
      {
        key: "test_dash",
        lkgKey: "test_dash_lkg",
        ttlMs: 40,
        breakerName: "test_dash_breaker",
        timeoutMs: 250,
        isHealthyResult: (s) => s.storageMode === "SUPABASE_CONNECTED",
        onStaleFallback: (lkg, reason, breaker) => ({
          ...lkg.value,
          isStale: true,
          staleReason: reason,
          lastSyncedAt: lkg.syncedAt,
          circuitState: breaker.state,
        }),
      },
      async () => {
        dbCallCount += 1;
        if (!dbHealthy) {
          throw new Error("SIMULATED_SUPABASE_IO_EXHAUSTION_544");
        }
        return makeLiveSnapshot(waveBalance);
      }
    );
  };

  // Wave 1: 20 concurrent calls -> must deduplicate to 1 DB hit
  const w1 = await Promise.all(Array.from({ length: 20 }, () => readSnapshotResilient()));
  assert.strictEqual(dbCallCount, 1, `Expected 1 DB call from 20 concurrent reads, got ${dbCallCount}`);
  assert.strictEqual(w1[0].control.balance, 10482.55);
  assert.strictEqual(w1[0].tradeHistory.length, 64);
  assert.strictEqual(w1[0].isStale, false);

  // Waves 2..5: Repeated DB outages (4 consecutive outage waves) -> ZERO $0 flashes, LKG preserved!
  for (let wave = 2; wave <= 5; wave += 1) {
    await new Promise((r) => setTimeout(r, 50)); // expire 40ms TTL
    dbHealthy = false;
    const batch = await Promise.all(Array.from({ length: 10 }, () => readSnapshotResilient()));
    for (const snap of batch) {
      assert.strictEqual(snap.storageMode, "SUPABASE_CONNECTED");
      assert.strictEqual(snap.isStale, true);
      assert.strictEqual(snap.control.balance, 10482.55, "Balance must NEVER drop to $0 during outage");
      assert.strictEqual(snap.tradeHistory.length, 64, "Trade history must NEVER empty during outage");
      assert.strictEqual(snap.openPositions.length, 1);
      assert.strictEqual(snap.control.ai_worker_running, true);
      const clientMerged = dataProtection.mergeLiveTelemetryPreservingSnapshot(
        { ...snap, storageMode: "SERVER_ENCRYPTED_MEMORY", control: { balance: 0, equity: 0, ai_worker_running: false }, tradeHistory: [] },
        null,
        snap
      );
      assert.strictEqual(clientMerged.control.balance, 10482.55);
      assert.strictEqual(clientMerged.tradeHistory.length, 64);
      assert.strictEqual(clientMerged.isStale, true);
    }
  }

  // Wave 6: DB comes back online -> force recovery resets stale banner and updates balance
  dbHealthy = true;
  waveBalance = 10599.25;
  // Reset breaker cooldown simulation via waiting or explicit probe
  resilience.getCircuitBreaker("test_dash_breaker").openUntilMs = Date.now() - 1;
  const recovered = await readSnapshotResilient(true);
  assert.strictEqual(recovered.isStale, false);
  assert.strictEqual(recovered.control.balance, 10599.25);
  assert.strictEqual(recovered.circuitState, "CLOSED");

  // --------------------------------------------------------------------------
  // TEST 4: Per-Module Fault Isolation (1 failing module never freezes others)
  // --------------------------------------------------------------------------
  const [m1, m2, m3, m4] = await Promise.all([
    resilience.runIsolatedModule("MEMORY_AI", 200, async () => ({ status: "OK", count: 64 }), { status: "FALLBACK", count: 0 }),
    resilience.runIsolatedModule("CRITIC_AI", 200, async () => { throw new Error("CRITIC_DB_DROP"); }, { status: "FALLBACK", score: 0 }),
    resilience.runIsolatedModule("STRATEGY_AI", 50, async () => new Promise((r) => setTimeout(() => r({ status: "LATE" }), 180)), { status: "TIMEOUT_FALLBACK" }),
    resilience.runIsolatedModule("SIMULATION_AI", 200, async () => ({ status: "OK", runs: 300 }), { status: "FALLBACK", runs: 0 }),
  ]);
  assert.strictEqual(m1.ok, true);
  assert.strictEqual(m1.value.count, 64);
  assert.strictEqual(m2.ok, false);
  assert.ok(m2.error.includes("CRITIC_DB_DROP"));
  assert.strictEqual(m3.ok, false);
  assert.ok(m3.error.includes("TIMEOUT"));
  assert.strictEqual(m4.ok, true);
  assert.strictEqual(m4.value.runs, 300);

  console.log(
    JSON.stringify(
      {
        ok: true,
        retryTest: { attempts: retryCalls, backoffMs: [gap1, gap2] },
        circuitBreaker: "TRIPPED_OPEN -> HALF_OPEN -> CLOSED",
        outageWavesTested: 4,
        concurrentDedup: { concurrentRequests: 20, dbCallsExecuted: 1 },
        lkgPreservedDuringOutages: { balance: 10482.55, historyRows: 64, zeroFlashCount: 0 },
        recoveredBalance: recovered.control.balance,
        faultIsolation: {
          MEMORY_AI: m1.ok,
          CRITIC_AI_FAILED_ISOLATED: !m2.ok,
          STRATEGY_AI_TIMEOUT_ISOLATED: !m3.ok,
          SIMULATION_AI: m4.ok,
        },
      },
      null,
      2
    )
  );
}

runTests().catch((err) => {
  console.error("OFFLINE RESILIENCE TEST FAILED:", err);
  process.exit(1);
});
