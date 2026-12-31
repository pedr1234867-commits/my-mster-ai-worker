#!/usr/bin/env node
/**
 * Automated Data-Protection Guardrail Check (runs on `npm run prebuild` and `npm run test:protection`).
 * Enforces:
 *   1. No auto-delete, truncate, or seed/overwrite of protected Supabase tables in src/ or SQL schema.
 *   2. No hardcoded fake/simulated trades or fake MK Mentality rules in src/.
 *   3. Live Exness MT5 Supabase sync (`balance`, `equity`, `openPositions`, `tradeHistory`, `mkLessons`) remains intact.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, "src");
const PROTECTED_TABLES = [
  "trade_history",
  "mk_mentality_lessons",
  "mk_trading_journal",
  "open_positions",
  "worker_control",
  "ai_memory_experiences",
  "ai_memory_long_term",
  "ai_memory_short_term",
  "ai_memory_backups",
  "ai_knowledge_bank_entries",
  "ai_knowledge_bank_versions",
];

function walkFiles(dir, exts) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

const failures = [];
const srcFiles = walkFiles(SRC_DIR, [".ts", ".tsx", ".js", ".jsx"]);

// ---------------------------------------------------------------------------
// Rule 1: Never auto-delete, truncate, or seed/overwrite protected tables
// ---------------------------------------------------------------------------
for (const file of srcFiles) {
  const rel = path.relative(ROOT, file);
  const content = fs.readFileSync(file, "utf8");

  for (const table of PROTECTED_TABLES) {
    const deletePattern = new RegExp(`\\.from\\(\\s*["']${table}["']\\s*\\)[\\s\\S]{0,120}?\\.delete\\s*\\(`, "m");
    if (deletePattern.test(content)) {
      failures.push(`[Rule 1] Forbidden .delete() on protected Supabase table "${table}" in ${rel}`);
    }

    const codeOnly = content.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    const sqlDestructive = new RegExp(`\\b(TRUNCATE\\s+(?:TABLE\\s+)?(?:public\\.)?${table}|DELETE\\s+FROM\\s+(?:public\\.)?${table})\\b`, "i");
    if (sqlDestructive.test(codeOnly)) {
      failures.push(`[Rule 1] Forbidden SQL TRUNCATE/DELETE on protected table "${table}" in ${rel}`);
    }
  }

  // Ensure mk_mentality_lessons auto-analysis in store.ts never overwrites existing rows
  if (rel === "src/lib/store.ts") {
    const upsertBlocks = content.match(/\.from\(\s*["']mk_mentality_lessons["']\s*\)[\s\S]{0,180}?\.upsert\([^\)]*\)/g) || [];
    for (const block of upsertBlocks) {
      if (!block.includes("ignoreDuplicates: true")) {
        failures.push(`[Rule 1] mk_mentality_lessons upsert in ${rel} must set ignoreDuplicates: true so existing rows are never overwritten`);
      }
    }
  }
}

const schemaPath = path.join(ROOT, "supabase_schema.sql");
if (fs.existsSync(schemaPath)) {
  const schema = fs.readFileSync(schemaPath, "utf8");
  for (const table of PROTECTED_TABLES) {
    const sqlDestructive = new RegExp(`\\b(TRUNCATE|DELETE\\s+FROM)\\b[\\s\\S]{0,60}?\\b${table}\\b`, "i");
    if (sqlDestructive.test(schema)) {
      failures.push(`[Rule 1] Forbidden TRUNCATE/DELETE on "${table}" in supabase_schema.sql`);
    }
  }
  if (/INSERT\s+INTO\s+public\.worker_control[\s\S]{0,220}ON\s+CONFLICT\s*\(\s*id\s*\)\s*DO\s+UPDATE/i.test(schema)) {
    failures.push("[Rule 1] supabase_schema.sql must use ON CONFLICT (id) DO NOTHING on worker_control, never DO UPDATE");
  }
  for (const table of ["trade_history", "mk_mentality_lessons", "mk_trading_journal", "open_positions"]) {
    if (new RegExp(`INSERT\\s+INTO\\s+public\\.${table}\\b`, "i").test(schema)) {
      failures.push(`[Rule 1] supabase_schema.sql must never seed rows into ${table}`);
    }
  }
}

// ---------------------------------------------------------------------------
// Rule 2: Never re-enable hardcoded fake/simulated trades or fake MK rules
// ---------------------------------------------------------------------------
const forbiddenSeedPatterns = [
  { regex: /\bhydrateInitialMemoryLessons\b/, label: "hydrateInitialMemoryLessons helper" },
  { regex: /\b88491\d{3}\b/, label: "hardcoded fake ticket 88491xxx" },
  { regex: /10482\.5\b/, label: "hardcoded fake $10,482.50 demo balance" },
];

for (const file of srcFiles) {
  const rel = path.relative(ROOT, file);
  const content = fs.readFileSync(file, "utf8");
  for (const { regex, label } of forbiddenSeedPatterns) {
    if (regex.test(content)) {
      failures.push(`[Rule 2] Forbidden simulated/seed artifact (${label}) detected in ${rel}`);
    }
  }
}

const storePath = path.join(SRC_DIR, "lib/store.ts");
if (fs.existsSync(storePath)) {
  const storeContent = fs.readFileSync(storePath, "utf8");
  for (const field of ["openPositions", "tradeHistory", "signals", "mkLessons"]) {
    if (!new RegExp(`${field}:\\s*\\[\\s*\\]`).test(storeContent)) {
      failures.push(`[Rule 2] MemoryVault default in src/lib/store.ts must initialize ${field}: []`);
    }
  }
}

// ---------------------------------------------------------------------------
// Rule 3: Always preserve live Exness MT5 Supabase sync intact
// ---------------------------------------------------------------------------
const supabaseClientPath = path.join(SRC_DIR, "lib/supabaseClient.ts");
const dashboardPath = path.join(SRC_DIR, "components/CommandCenterDashboard.tsx");

if (!fs.existsSync(supabaseClientPath)) {
  failures.push("[Rule 3] Missing src/lib/supabaseClient.ts live Supabase telemetry client");
} else {
  const sc = fs.readFileSync(supabaseClientPath, "utf8");
  for (const required of [
    "SUPABASE_PUBLIC_URL",
    "SUPABASE_PUBLIC_ANON_KEY",
    "noStoreFetch",
    "fetchLiveCoreFromSupabaseClient",
    "worker_control",
    "open_positions",
    "trade_history",
    "mk_mentality_lessons",
  ]) {
    if (!sc.includes(required)) {
      failures.push(`[Rule 3] src/lib/supabaseClient.ts missing required live sync symbol: ${required}`);
    }
  }
}

if (fs.existsSync(storePath)) {
  const storeContent = fs.readFileSync(storePath, "utf8");
  for (const required of ["getDashboardReadSupabase", "noStoreFetch", "normalizeWorkerControl"]) {
    if (!storeContent.includes(required)) {
      failures.push(`[Rule 3] src/lib/store.ts missing required live sync symbol: ${required}`);
    }
  }
}

if (fs.existsSync(dashboardPath)) {
  const dash = fs.readFileSync(dashboardPath, "utf8");
  for (const required of [
    "fetchLiveCoreFromSupabaseClient",
    "mergeLiveTelemetryPreservingSnapshot",
    "safeBalance",
    "safeEquity",
    "openPositions",
    "tradeHistory",
    "mkLessons",
  ]) {
    if (!dash.includes(required)) {
      failures.push(`[Rule 3] src/components/CommandCenterDashboard.tsx missing required live telemetry sync: ${required}`);
    }
  }
}

for (const workerRel of ["mt5_executor/bot_worker.py", "cloud_mt5_docker/bot_worker.py"]) {
  const workerPath = path.join(ROOT, workerRel);
  if (fs.existsSync(workerPath)) {
    const py = fs.readFileSync(workerPath, "utf8");
    if (!py.includes("get_history_sync_floor_utc") || !py.includes("DEFAULT_HISTORY_SYNC_START_ISO")) {
      failures.push(`[Rule 3] ${workerRel} missing closed history floor guard`);
    }
  }
}

if (failures.length > 0) {
  console.error("\n❌ DATA-PROTECTION GUARDRAIL FAILED:\n");
  for (const f of failures) {
    console.error("  - " + f);
  }
  console.error("");
  process.exit(1);
}

console.log(`✓ Data-Protection Guardrail passed (${PROTECTED_TABLES.length} protected tables guarded, 0 fake seed artifacts, live Exness MT5 Supabase sync verified).`);
