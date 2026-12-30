#!/usr/bin/env python3
"""
Strictly Isolated Offline Validation & Synthetic Simulation Suite
for Profit Protection Telemetry Compatibility.

ZERO live MT5 connection, ZERO order execution, ZERO live Supabase writes.
Uses an in-memory SQLite table enforcing the exact PostgreSQL CHECK constraints
from live public.worker_logs (`worker_logs_source_check` & `worker_logs_level_check`).
"""

from __future__ import annotations

import importlib.util
import json
import os
import sqlite3
import sys
import threading
import types
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List


REPO_ROOT = Path(__file__).resolve().parent.parent
MT5_WORKER_PATH = REPO_ROOT / "mt5_executor" / "bot_worker.py"
CLOUD_WORKER_PATH = REPO_ROOT / "cloud_mt5_docker" / "bot_worker.py"


# ---------------------------------------------------------------------------
# 1. Isolated In-Memory SQLite DB mirroring live PostgreSQL worker_logs
# ---------------------------------------------------------------------------
def create_isolated_worker_logs_db() -> sqlite3.Connection:
    conn = sqlite3.connect(":memory:", check_same_thread=False)
    conn.execute(
        """
        CREATE TABLE worker_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            source TEXT NOT NULL CHECK (
                source IN (
                    'AI_BRAIN', 'MT5_EXECUTOR', 'SECURITY', 'TASK_WORKER',
                    'EMERGENCY', 'WEB_BUILDER', 'LINK_INSPECTOR',
                    'MK_MENTALITY', 'MASTER_AGENT'
                )
            ),
            level TEXT NOT NULL CHECK (
                level IN ('INFO', 'SIGNAL', 'WARN', 'CRITICAL')
            ),
            message TEXT NOT NULL,
            metadata TEXT NOT NULL DEFAULT '{}'
        )
        """
    )
    conn.commit()
    return conn


class IsolatedMockTable:
    def __init__(self, conn: sqlite3.Connection, table_name: str, force_batch_fail_once: List[bool]) -> None:
        self.conn = conn
        self.table_name = table_name
        self.force_batch_fail_once = force_batch_fail_once
        self._op: str = ""
        self._payload: Any = None

    def insert(self, payload: Any) -> "IsolatedMockTable":
        self._op = "insert"
        self._payload = payload
        return self

    def select(self, *_: Any) -> "IsolatedMockTable":
        self._op = "select"
        return self

    def update(self, *_: Any) -> "IsolatedMockTable":
        self._op = "update"
        return self

    def upsert(self, *_: Any, **__: Any) -> "IsolatedMockTable":
        self._op = "upsert"
        return self

    def delete(self) -> "IsolatedMockTable":
        self._op = "delete"
        return self

    def eq(self, *_: Any) -> "IsolatedMockTable":
        return self

    def gte(self, *_: Any) -> "IsolatedMockTable":
        return self

    def order(self, *_: Any, **__: Any) -> "IsolatedMockTable":
        return self

    def limit(self, *_: Any) -> "IsolatedMockTable":
        return self

    def single(self) -> "IsolatedMockTable":
        return self

    def execute(self) -> types.SimpleNamespace:
        if self._op == "insert" and self.table_name == "worker_logs":
            rows = self._payload if isinstance(self._payload, list) else [self._payload]
            if len(rows) > 1 and self.force_batch_fail_once and self.force_batch_fail_once[0]:
                self.force_batch_fail_once[0] = False
                raise RuntimeError("Simulated transient batch-level DB error")
            with self.conn:
                for row in rows:
                    self.conn.execute(
                        "INSERT INTO worker_logs (source, level, message, metadata) VALUES (?, ?, ?, ?)",
                        (
                            row["source"],
                            row["level"],
                            row["message"],
                            json.dumps(row.get("metadata") or {}),
                        ),
                    )
            return types.SimpleNamespace(data=rows)
        return types.SimpleNamespace(data=[])


class IsolatedMockSupabaseClient:
    def __init__(self, conn: sqlite3.Connection) -> None:
        self.conn = conn
        self.force_batch_fail_once = [False]
        self.postgrest = None

    def table(self, name: str) -> IsolatedMockTable:
        return IsolatedMockTable(self.conn, name, self.force_batch_fail_once)


# ---------------------------------------------------------------------------
# 2. Isolated Mock MT5 Adapter (Zero Broker Connectivity)
# ---------------------------------------------------------------------------
@dataclass
class MockPos:
    ticket: int
    symbol: str
    type: int
    volume: float
    price_open: float
    price_current: float
    sl: float
    tp: float
    profit: float
    swap: float = 0.0
    magic: int = 202605
    comment: str = "AI|ICT_KILL|15m|84"
    time: int = 1798640000


class MockMT5Module(types.ModuleType):
    ORDER_TYPE_BUY = 0
    ORDER_TYPE_SELL = 1
    TRADE_ACTION_SLTP = 6
    TRADE_RETCODE_DONE = 10009
    ACCOUNT_TRADE_MODE_DEMO = 0

    def __init__(self) -> None:
        super().__init__("MetaTrader5")
        self.positions: List[MockPos] = []
        self.order_send_calls: List[Dict[str, Any]] = []
        self.sym_infos: Dict[str, Any] = {
            "XAUUSDm": types.SimpleNamespace(
                digits=3,
                point=0.001,
                trade_tick_size=0.001,
                trade_tick_value=0.001,
                trade_tick_value_profit=0.001,
                trade_stops_level=50,
            ),
            "GBPUSDm": types.SimpleNamespace(
                digits=5,
                point=0.00001,
                trade_tick_size=0.00001,
                trade_tick_value=0.01,
                trade_tick_value_profit=0.01,
                trade_stops_level=20,
            ),
        }
        self.ticks: Dict[str, Any] = {
            "XAUUSDm": types.SimpleNamespace(bid=3560.696, ask=3560.896),
            "GBPUSDm": types.SimpleNamespace(bid=1.26997, ask=1.27012),
        }

    def positions_get(self) -> List[MockPos]:
        return list(self.positions)

    def symbol_info(self, symbol: str) -> Any:
        return self.sym_infos.get(symbol)

    def symbol_info_tick(self, symbol: str) -> Any:
        return self.ticks.get(symbol)

    def order_send(self, req: Dict[str, Any]) -> Any:
        self.order_send_calls.append(dict(req))
        if req.get("action") == self.TRADE_ACTION_SLTP:
            for p in self.positions:
                if p.ticket == req["position"]:
                    p.sl = float(req["sl"])
        return types.SimpleNamespace(retcode=self.TRADE_RETCODE_DONE, comment="Request executed (mock)")


def load_isolated_worker_module(mock_mt5: MockMT5Module, mock_sb: IsolatedMockSupabaseClient) -> Any:
    os.environ["DEMO_ONLY"] = "true"
    os.environ["SUPABASE_URL"] = "https://isolated-offline-mock.local"
    os.environ["SUPABASE_SERVICE_ROLE_KEY"] = "isolated-offline-mock-key"

    dotenv_stub = types.ModuleType("dotenv")
    dotenv_stub.load_dotenv = lambda *_, **__: False
    sys.modules["dotenv"] = dotenv_stub

    sb_stub = types.ModuleType("supabase")
    sb_stub.Client = object
    sb_stub.create_client = lambda *_, **__: mock_sb
    sys.modules["supabase"] = sb_stub
    sys.modules["MetaTrader5"] = mock_mt5

    spec = importlib.util.spec_from_file_location("isolated_bot_worker", str(MT5_WORKER_PATH))
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def build_offline_worker(mod: Any, mock_sb: IsolatedMockSupabaseClient) -> Any:
    w = mod.ExnessMT5Worker()
    w.sb = mock_sb
    return w


def flush_logs_once(worker: Any) -> int:
    """Executes the exact log-drain block from _supabase_sync_loop once, deterministically."""
    with worker._state_lock:
        logs_to_send = [
            worker.log_event.__globals__["normalize_worker_log_entry"](
                level=str(r.get("level", "INFO")),
                message=str(r.get("message", "")),
                metadata=r.get("metadata") if isinstance(r.get("metadata"), dict) else {},
                source=str(r.get("source", "MT5_EXECUTOR")),
            )
            for r in worker._pending_log_queue
        ]
        worker._pending_log_queue.clear()
    if logs_to_send:
        batch_res = worker._safe_sb(
            "worker_logs.insert_batch",
            lambda batch=logs_to_send: worker.sb.table("worker_logs").insert(batch).execute(),
            default=None,
            retries=0,
        )
        if batch_res is None and len(logs_to_send) > 1:
            for single_row in logs_to_send:
                worker._safe_sb(
                    "worker_logs.insert_single",
                    lambda row=single_row: worker.sb.table("worker_logs").insert([row]).execute(),
                    default=None,
                    retries=0,
                )
    return len(logs_to_send)


def run_tests() -> None:
    print("=== 1. VERIFYING WORKER PARITY (MT5_EXECUTOR vs CLOUD_MT5_DOCKER) ===")
    assert MT5_WORKER_PATH.read_bytes() == CLOUD_WORKER_PATH.read_bytes(), "Worker files diverged!"
    print("PASS: mt5_executor/bot_worker.py and cloud_mt5_docker/bot_worker.py are byte-for-byte identical.")

    print("\n=== 2. REPRODUCING PRE-REPAIR CHECK CONSTRAINT BATCH REJECTION ===")
    conn_legacy = create_isolated_worker_logs_db()
    legacy_batch = [
        {"source": "AI_BRAIN", "level": "SIGNAL", "message": "Scan completed", "metadata": {}},
        {"source": "PROFIT_LOCK", "level": "INFO", "message": "PROFIT-LOCK 50% TRAILING SL", "metadata": {}},
        {"source": "MK_MENTALITY", "level": "INFO", "message": "Post-mortem OK", "metadata": {}},
    ]
    legacy_failed = False
    try:
        with conn_legacy:
            for row in legacy_batch:
                conn_legacy.execute(
                    "INSERT INTO worker_logs (source, level, message, metadata) VALUES (?, ?, ?, ?)",
                    (row["source"], row["level"], row["message"], json.dumps(row["metadata"])),
                )
    except sqlite3.IntegrityError as exc:
        legacy_failed = True
        print(f"VERIFIED REPRODUCTION: Legacy batch threw IntegrityError ({exc}); unrelated rows persisted: {conn_legacy.execute('SELECT count(*) FROM worker_logs').fetchone()[0]}/3")
    assert legacy_failed, "Expected legacy batch to fail CHECK constraint!"

    print("\n=== 3. VERIFYING REPAIRED TELEMETRY & UNRELATED LOG SURVIVAL ===")
    conn = create_isolated_worker_logs_db()
    mock_sb = IsolatedMockSupabaseClient(conn)
    mock_mt5 = MockMT5Module()
    mod = load_isolated_worker_module(mock_mt5, mock_sb)
    worker = build_offline_worker(mod, mock_sb)

    # Confirm execution/SL constants untouched
    assert mod.PROFIT_LOCK_ACTIVATION_USD == 10.0
    assert mod.PROFIT_LOCK_RATIO == 0.50

    # Place synthetic XAUUSD BUY position above +$10.00 (+$14.00 peak -> +$7.00 locked)
    pos = MockPos(
        ticket=990001,
        symbol="XAUUSDm",
        type=mock_mt5.ORDER_TYPE_BUY,
        volume=0.01,
        price_open=3546.696,
        price_current=3560.696,
        sl=3538.231,
        tp=3563.521,
        profit=14.00,
    )
    mock_mt5.positions = [pos]

    worker.log_event("SIGNAL", "Unrelated AI_BRAIN scan signal", {"scan": 1}, source="AI_BRAIN")
    worker.manage_profit_lock_trailing_stops()
    worker.log_event("INFO", "Unrelated MK_MENTALITY rule check", {"rules": 29}, source="MK_MENTALITY")
    # Also simulate a legacy caller passing source="PROFIT_LOCK" & bad level directly
    worker.log_event("CUSTOM_LVL", "Legacy caller profit lock notice", {"ticket": 990001}, source="PROFIT_LOCK")

    drained = flush_logs_once(worker)
    assert drained == 4
    rows = conn.execute("SELECT source, level, message, metadata FROM worker_logs ORDER BY id").fetchall()
    assert len(rows) == 4, f"Expected 4 rows, got {len(rows)}"
    profit_lock_rows = [r for r in rows if "PROFIT-LOCK" in r[2]]
    assert len(profit_lock_rows) == 1
    assert profit_lock_rows[0][0] == "MT5_EXECUTOR"
    assert json.loads(profit_lock_rows[0][3])["subsystem"] == "PROFIT_LOCK"
    assert abs(pos.sl - 3553.696) < 1e-6, f"Expected SL 3553.696, got {pos.sl}"

    # Force transient batch error & verify per-row fallback rescues unrelated logs
    mock_sb.force_batch_fail_once[0] = True
    worker.log_event("INFO", "Heartbeat A", source="MT5_EXECUTOR")
    worker.log_event("WARN", "Unrelated Security event", source="SECURITY")
    flush_logs_once(worker)
    total_rows = conn.execute("SELECT count(*) FROM worker_logs").fetchone()[0]
    assert total_rows == 6, f"Expected 6 rows after per-row fallback, got {total_rows}"
    print(f"PASS: Repaired telemetry persisted {total_rows}/6 logs (0 unrelated logs rejected, SL math exact at {pos.sl}).")

    print("\n=== 4. DUPLICATE WORKER & PEAK-MEMORY LIMITATION VALIDATION (OFFLINE) ===")
    # A. Worker restart wipes peak_profit_by_ticket
    worker_restarted = build_offline_worker(mod, mock_sb)
    assert worker_restarted.peak_profit_by_ticket == {}, "Fresh worker starts with empty RAM peak dict"
    # If price retracted to +$8.00 (< $10.00), restarted worker has no peak memory; broker SL stays at 3553.696
    pos.price_current = 3554.696
    pos.profit = 8.00
    mock_mt5.ticks["XAUUSDm"].bid = 3554.696
    calls_before = len(mock_mt5.order_send_calls)
    worker_restarted.manage_profit_lock_trailing_stops()
    assert len(mock_mt5.order_send_calls) == calls_before, "Monotonic guard prevents moving SL backward"
    print("VERIFIED LIMITATION: Restart clears RAM peak_profit_by_ticket (0 entries), while broker SL=3553.696 is preserved.")

    # B. Concurrent Worker-A & Worker-B race on same open position
    worker_a = build_offline_worker(mod, mock_sb)
    worker_b = build_offline_worker(mod, mock_sb)
    pos.price_current = 3562.696
    pos.profit = 16.00
    mock_mt5.ticks["XAUUSDm"].bid = 3562.696
    calls_before = len(mock_mt5.order_send_calls)
    worker_a.manage_profit_lock_trailing_stops()
    worker_b.manage_profit_lock_trailing_stops()
    race_calls = len(mock_mt5.order_send_calls) - calls_before
    print(f"VERIFIED DUPLICATE RISK: 2 concurrent workers issued {race_calls} competing TRADE_ACTION_SLTP calls for the same ticket (and neither holds a distributed lease).")

    print("\n=== 5. SYNTHETIC HISTORICAL SCENARIO EVALUATION (ZERO ORDER EXECUTION) ===")
    # Pure arithmetic evaluation of manage_profit_lock_trailing_stops behavior on 5 synthetic tick paths
    synthetic_scenarios = [
        {"name": "S1: XAUUSD Steady Trend (+$22 TP)", "sym": "XAUUSD", "1R": 10.0, "tp": 20.0, "path": [3.0, 8.0, 12.0, 16.0, 20.0]},
        {"name": "S2: XAUUSD Mid-Run Chop (+$13 peak -> +$6 retrace -> +$20)", "sym": "XAUUSD", "1R": 10.0, "tp": 20.0, "path": [5.0, 13.0, 6.0, 15.0, 20.0]},
        {"name": "S3: GBPUSD +1.37R Reversal (actual open #3159425674 profile)", "sym": "GBPUSD", "1R": 4.02, "tp": 8.04, "path": [2.0, 5.49, 1.5, -4.02]},
        {"name": "S4: EURUSD +1.25R Reversal (actual open #3158834177 profile)", "sym": "EURUSD", "1R": 4.86, "tp": 9.72, "path": [3.0, 6.04, 0.5, -4.86]},
        {"name": "S5: XAUUSD Fast Spike + Adverse Gap Slippage (-$1.50)", "sym": "XAUUSD", "1R": 10.0, "tp": 20.0, "path": [4.0, 14.0, 5.5], "slippage_usd": 1.50},
    ]
    for sc in synthetic_scenarios:
        peak = 0.0
        locked = None
        exit_pnl = sc["path"][-1]
        for px_pnl in sc["path"]:
            peak = max(peak, px_pnl)
            if peak >= 10.0:
                new_lock = round(peak * 0.50, 2)
                locked = new_lock if locked is None else max(locked, new_lock)
            if locked is not None and px_pnl <= locked:
                exit_pnl = round(locked - sc.get("slippage_usd", 0.0), 2)
                break
        print(f"  {sc['name']} -> Peak=${peak:.2f} | LockTriggered={locked is not None} (Locked=${locked}) | SimulatedExit=${exit_pnl:.2f}")


if __name__ == "__main__":
    run_tests()
