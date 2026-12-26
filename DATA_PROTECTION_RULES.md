# Strict Data-Protection Rules

All UI, backend, and worker updates in this repository are bound by these three non-negotiable invariants (automatically enforced by `scripts/verify-data-protection.mjs` on every `npm run build` via `prebuild`):

1. **No Auto-Delete, Truncate, or Seed/Overwrite of Live User Tables**:
   - Never run `.delete()`, `DELETE FROM`, `TRUNCATE`, or overwriting `upsert`/`DO UPDATE` against `trade_history`, `mk_mentality_lessons`, `mk_trading_journal`, `open_positions`, or `worker_control` in `src/` or `supabase_schema.sql` on app load, build, or deployment.
   - `mk_mentality_lessons` auto-analysis in `src/lib/store.ts` must remain insert-only (`ignoreDuplicates: true`).

2. **No Hardcoded Fake/Simulated Trades or Fake MK Mentality Rules**:
   - Fallback defaults in `src/lib/store.ts` must keep `openPositions: []`, `tradeHistory: []`, `signals: []`, `mkLessons: []`, and `0` balances when no live rows exist.
   - Never re-add simulated ticket arrays or `hydrateInitialMemoryLessons`.

3. **Preserve Live Exness MT5 Supabase Sync**:
   - Keep `src/lib/supabaseClient.ts` (`fetchLiveCoreFromSupabaseClient`, `noStoreFetch`), `src/lib/store.ts` (`getDashboardReadSupabase`), and `src/components/CommandCenterDashboard.tsx` (`mergeLiveTelemetryPreservingSnapshot`) synchronizing live `balance`, `equity`, `openPositions`, `tradeHistory`, and `mkLessons`.
   - Keep `get_history_sync_floor_utc()` active in `mt5_executor/bot_worker.py` and `cloud_mt5_docker/bot_worker.py`.
