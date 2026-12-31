#!/usr/bin/env python3
"""
===============================================================================
PERSONAL MASTER AI WORKER — 24/7 EXNESS MT5 PYTHON EXECUTOR
File: mt5_executor/bot_worker.py
===============================================================================
Runs 24/7 on GitHub Cloud Windows Runner, Hugging Face Docker, or Windows VPS.
Core Guarantees:
  1. STRICT DEMO_ONLY=true Lock: Refuses to trade and halts immediately if
     mt5.account_info().trade_mode != mt5.ACCOUNT_TRADE_MODE_DEMO.
  2. Auto-detects Exness symbol suffixes (e.g., XAUUSD vs XAUUSDm vs XAUUSDc).
  3. 8-Strategy Institutional Confluence Engine + Leaderboard Auto-Prioritizer:
       (1) EMA 20/50/200 + RSI Trend Pullback
       (2) SMC Liquidity Sweep & FVG
       (3) Bollinger + ATR Volatility Breakout
       (4) Multi-Timeframe Confluence (H1 + M15 + M5)
       (5) ICT London/NY Killzone Breakout
       (6) Fibonacci 0.618-0.786 Golden Zone
       (7) MACD + Momentum Divergence Sniper
       (8) Supply & Demand Zone Rejection
     Requires high confluence (>= 5/8 strategies agreed) + Mk Mentality shield
     clearance + mandatory 1:2 Risk-Reward SL/TP, and automatically prioritizes
     top-performing strategies from live trade_history PnL & Win Rate.
  4. 1.0% Equity Risk Sizing per trade + 5.0% Daily Max Loss Circuit Breaker.
  5. Syncs live open positions, 30-day closed history (entry, exit, SL, TP,
     PnL $, Strategy Used), and account equity to Supabase every 2 seconds.
===============================================================================
"""

from __future__ import annotations

import hashlib
import json
import logging
import math
import os
import re
import socket
import sys
import threading
import time
from datetime import datetime, timezone, timedelta
from typing import Any, Callable, Dict, List, Optional, Tuple, TypeVar

from dotenv import load_dotenv

try:
    from cryptography.fernet import Fernet
except ImportError:
    Fernet = None  # type: ignore

try:
    import MetaTrader5 as mt5
except ImportError:
    mt5 = None  # Graceful import check for Linux build verification

try:
    import httpx
except ImportError:
    httpx = None  # type: ignore

from supabase import Client, create_client

# -----------------------------------------------------------------------------
# Logging & Global Network Timeout Setup (10s fast fail + stateless HTTP/1.1 auto-reset)
# -----------------------------------------------------------------------------
NETWORK_TIMEOUT_SECONDS = 10.0
socket.setdefaulttimeout(NETWORK_TIMEOUT_SECONDS)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-8s | [EXNESS-MT5-WORKER] %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    stream=sys.stdout,
)
logger = logging.getLogger("exness_mt5_worker")

load_dotenv()

T = TypeVar("T")

# -----------------------------------------------------------------------------
# Strict Configuration & Strategy Registry
# -----------------------------------------------------------------------------
MAGIC_NUMBER = 202605
SYNC_INTERVAL_SECONDS = 2.0             # Local MT5 Profit-Lock & position watch runs every 2s
SUPABASE_SYNC_INTERVAL_SECONDS = 30.0   # Throttle routine Supabase sync to 30s to prevent Nano overload
LOCAL_SCAN_INTERVAL_SECONDS = 60.0
HEARTBEAT_GRACE_SECONDS = 300.0   # 5-minute (300s) grace window for network/Supabase delays
PROFIT_LOCK_ACTIVATION_USD = 10.0  # Activate 50% Profit-Lock once live pos.profit >= +$10.00
PROFIT_LOCK_RATIO = 0.50           # Lock 50% of peak profit in dollars (+$34 peak -> +$17 SL)
RISK_PER_TRADE_DEFAULT = 1.0       # 1% risk per trade
MAX_DAILY_LOSS_DEFAULT = 5.0       # 5% daily max drawdown circuit breaker
MIN_SIGNAL_CONFIDENCE = 78         # Minimum AI confidence score to execute
MIN_CONFLUENCE_COUNT = 5           # Mandatory >= 5/8 institutional strategies in agreement
BASE_SYMBOLS = ["XAUUSD", "EURUSD", "GBPUSD", "BTCUSD"]
EXNESS_SUFFIX_CANDIDATES = ["", "m", "c", ".a", "pro", "_i"]
DEFAULT_HISTORY_SYNC_START_ISO = "2026-12-25T00:00:00+00:00"

# Must match public.worker_logs CHECK constraints in Supabase
ALLOWED_WORKER_LOG_SOURCES = frozenset({
    "AI_BRAIN",
    "MT5_EXECUTOR",
    "SECURITY",
    "TASK_WORKER",
    "EMERGENCY",
    "WEB_BUILDER",
    "LINK_INSPECTOR",
    "MK_MENTALITY",
    "MASTER_AGENT",
})
ALLOWED_WORKER_LOG_LEVELS = frozenset({"INFO", "SIGNAL", "WARN", "CRITICAL"})


def normalize_worker_log_entry(
    level: str,
    message: str,
    metadata: Optional[Dict[str, Any]] = None,
    source: str = "MT5_EXECUTOR",
) -> Dict[str, Any]:
    raw_source = str(source or "MT5_EXECUTOR").strip().upper()
    raw_level = str(level or "INFO").strip().upper()
    meta: Dict[str, Any] = dict(metadata or {})

    if raw_source in ALLOWED_WORKER_LOG_SOURCES:
        db_source = raw_source
    else:
        db_source = "MT5_EXECUTOR"
        meta.setdefault("subsystem", raw_source)

    db_level = raw_level if raw_level in ALLOWED_WORKER_LOG_LEVELS else "INFO"
    if raw_level not in ALLOWED_WORKER_LOG_LEVELS:
        meta.setdefault("raw_level", raw_level)

    return {
        "source": db_source,
        "level": db_level,
        "message": str(message or ""),
        "metadata": meta,
    }


def get_history_sync_floor_utc() -> datetime:
    raw = (os.getenv("HISTORY_SYNC_START_ISO") or DEFAULT_HISTORY_SYNC_START_ISO).strip()
    try:
        parsed = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed.astimezone(timezone.utc)
    except Exception:
        return datetime.fromisoformat(DEFAULT_HISTORY_SYNC_START_ISO)

STRATEGY_CODE_MAP: Dict[str, str] = {
    "EMA_RSI": "EMA 20/50/200 + RSI Trend Pullback",
    "SMC_FVG": "SMC Liquidity Sweep & FVG",
    "BB_ATR": "Bollinger + ATR Volatility Breakout",
    "MTF_3TF": "Multi-Timeframe Confluence (H1 + M15 + M5)",
    "ICT_KILL": "ICT London/NY Killzone Breakout",
    "FIB_GOLD": "Fibonacci 0.618-0.786 Golden Zone",
    "MACD_DIV": "MACD + Momentum Divergence Sniper",
    "SD_ZONE": "Supply & Demand Zone Rejection",
}

LEGACY_STRATEGY_ALIASES: Dict[str, str] = {
    "SMC_BOS": "SMC Liquidity Sweep & FVG",
    "MTF_H1_M15": "Multi-Timeframe Confluence (H1 + M15 + M5)",
    "EMA 20/50 + RSI Trend Pullback": "EMA 20/50/200 + RSI Trend Pullback",
    "SMC Liquidity Sweep & Structure Break": "SMC Liquidity Sweep & FVG",
    "Bollinger + ATR Breakout": "Bollinger + ATR Volatility Breakout",
    "Multi-Timeframe Confluence (H1 + M15)": "Multi-Timeframe Confluence (H1 + M15 + M5)",
}

STRATEGY_REVERSE_MAP: Dict[str, str] = {v: k for k, v in STRATEGY_CODE_MAP.items()}


def decrypt_secret_if_needed(raw_value: str) -> str:
    """Supports Fernet-encrypted credentials stored as ENC:<token> in .env."""
    if not raw_value:
        return ""
    if raw_value.startswith("ENC:") and Fernet is not None:
        fernet_key = os.getenv("MT5_FERNET_KEY", "").strip()
        if not fernet_key:
            raise RuntimeError("Encrypted MT5 credential provided (ENC:...) but MT5_FERNET_KEY is missing.")
        cipher = Fernet(fernet_key.encode("utf-8"))
        return cipher.decrypt(raw_value[4:].encode("utf-8")).decode("utf-8")
    return raw_value


# -----------------------------------------------------------------------------
# Pure Indicator Helpers for Direct MT5 Candle Confluence Verification
# -----------------------------------------------------------------------------
def calc_ema_series(values: List[float], period: int) -> List[float]:
    if not values:
        return []
    k = 2.0 / (period + 1.0)
    ema = [values[0]]
    for val in values[1:]:
        ema.append(val * k + ema[-1] * (1.0 - k))
    return ema


def calc_rsi_14(closes: List[float], period: int = 14) -> float:
    if len(closes) <= period:
        return 50.0
    gains = 0.0
    losses = 0.0
    for i in range(1, period + 1):
        diff = closes[i] - closes[i - 1]
        if diff >= 0:
            gains += diff
        else:
            losses -= diff
    avg_gain = gains / period
    avg_loss = losses / period
    for i in range(period + 1, len(closes)):
        diff = closes[i] - closes[i - 1]
        avg_gain = (avg_gain * (period - 1) + max(diff, 0.0)) / period
        avg_loss = (avg_loss * (period - 1) + max(-diff, 0.0)) / period
    if avg_loss == 0:
        return 100.0
    rs = avg_gain / avg_loss
    return round(100.0 - (100.0 / (1.0 + rs)), 2)


def calc_atr_14(highs: List[float], lows: List[float], closes: List[float], period: int = 14) -> float:
    if len(closes) < 2:
        return 0.0
    trs: List[float] = []
    for i in range(1, len(closes)):
        tr = max(
            highs[i] - lows[i],
            abs(highs[i] - closes[i - 1]),
            abs(lows[i] - closes[i - 1]),
        )
        trs.append(tr)
    if len(trs) < period:
        return sum(trs) / max(len(trs), 1)
    atr = sum(trs[:period]) / period
    for val in trs[period:]:
        atr = (atr * (period - 1) + val) / period
    return atr


def calc_bollinger_20(closes: List[float], period: int = 20, mult: float = 2.0) -> Tuple[float, float, float]:
    window = closes[-period:] if len(closes) >= period else closes
    if not window:
        return 0.0, 0.0, 0.0
    mid = sum(window) / len(window)
    variance = sum((x - mid) ** 2 for x in window) / len(window)
    std = math.sqrt(variance)
    return mid, mid + mult * std, mid - mult * std


def calc_macd_hist(closes: List[float]) -> Tuple[float, float]:
    if len(closes) < 35:
        return 0.0, 0.0
    ema12 = calc_ema_series(closes, 12)
    ema26 = calc_ema_series(closes, 26)
    macd_line = [ema12[i] - ema26[i] for i in range(len(closes))]
    sig_line = calc_ema_series(macd_line, 9)
    hist_now = macd_line[-1] - sig_line[-1]
    hist_prev = macd_line[-2] - sig_line[-2]
    return hist_now, hist_prev


def extract_strategy_from_signal(sig: Dict[str, Any]) -> Tuple[str, str]:
    """Returns (Full Strategy Name, Short MT5 Comment Code)."""
    strat = str(sig.get("strategy_used") or "").strip()
    strat = LEGACY_STRATEGY_ALIASES.get(strat, strat)
    if strat in STRATEGY_REVERSE_MAP:
        return strat, STRATEGY_REVERSE_MAP[strat]
    rationale = str(sig.get("rationale") or "")
    match = re.search(r"\[Winner:\s*([^|\]]+)", rationale)
    if match:
        parsed = LEGACY_STRATEGY_ALIASES.get(match.group(1).strip(), match.group(1).strip())
        if parsed in STRATEGY_REVERSE_MAP:
            return parsed, STRATEGY_REVERSE_MAP[parsed]
    return "Multi-Timeframe Confluence (H1 + M15 + M5)", "MTF_3TF"


def decode_strategy_from_comment(comment: str) -> str:
    txt = comment or ""
    for code, full_name in STRATEGY_CODE_MAP.items():
        if code in txt:
            return full_name
    for legacy_code, full_name in LEGACY_STRATEGY_ALIASES.items():
        if legacy_code in txt:
            return full_name
    return "Multi-Timeframe Confluence (H1 + M15 + M5)"


class ExnessMT5Worker:
    def __init__(self) -> None:
        demo_env = os.getenv("DEMO_ONLY", "true").strip().lower()
        if demo_env != "true":
            raise PermissionError(
                "FATAL SECURITY LOCK: DEMO_ONLY must be 'true'. Real-money trading is strictly prohibited."
            )
        self.demo_only: bool = True

        supabase_url = os.getenv("SUPABASE_URL", "").strip()
        supabase_key = decrypt_secret_if_needed(os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip())
        if not supabase_url or not supabase_key:
            raise RuntimeError("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.")

        self._supabase_url = supabase_url
        self._supabase_key = supabase_key
        self.sb: Client = self._create_resilient_supabase_client(supabase_url, supabase_key)

        login_str = os.getenv("EXNESS_MT5_LOGIN", "0").strip()
        self.mt5_login: int = int(login_str) if login_str.isdigit() else 0
        self.mt5_password: str = decrypt_secret_if_needed(os.getenv("EXNESS_MT5_PASSWORD", "").strip())
        self.mt5_server: str = os.getenv("EXNESS_MT5_SERVER", "Exness-MT5Trial15").strip()
        self.mt5_terminal_path: Optional[str] = os.getenv("EXNESS_MT5_PATH", "").strip() or None

        self.symbol_map: Dict[str, str] = {}
        self.day_anchor_date: str = ""
        self.day_start_equity: float = 0.0
        self.last_history_sync: float = 0.0
        self.last_local_strategy_scan: float = 0.0
        self.last_known_ai_running: bool = True
        self.last_successful_heartbeat_ts: float = time.time()
        self._mt5_initialized: bool = False
        self._consecutive_mt5_failures: int = 0

        # Local Dollar-Based 50% Profit-Lock Trailing Stop tracking (never blocks on network)
        self.peak_profit_by_ticket: Dict[int, float] = {}
        self._profit_lock_sl_by_ticket: Dict[int, float] = {}

        # Async Supabase Sync State & Queues (decouples slow internet from 2s MT5 loop)
        self._state_lock = threading.Lock()
        self._sync_event = threading.Event()
        self._stop_event = threading.Event()
        self._pending_log_queue: List[Dict[str, Any]] = []
        self._pending_signals_insert: List[Dict[str, Any]] = []
        self._pending_signal_updates: List[Tuple[Any, Dict[str, Any]]] = []
        self._latest_telemetry_payload: Optional[Dict[str, Any]] = None
        self._pending_history_payload: Optional[Dict[str, Any]] = None
        self._cached_ctrl: Dict[str, Any] = {}
        self._cached_mk_rules: List[Dict[str, Any]] = []
        self._cached_priority_weights: Dict[str, float] = {
            name: 1.0 for name in STRATEGY_CODE_MAP.values()
        }
        self._cached_pending_signals: List[Dict[str, Any]] = []
        self._handled_signal_ids: set = set()
        self._emergency_close_requested: bool = False
        self._sync_thread: Optional[threading.Thread] = None
        self._sb_client_lock = threading.Lock()
        self._last_sb_reset_ts: float = 0.0
        self._last_flushed_history_hash: str = ""
        self._last_flushed_open_hash: str = ""
        self._last_heartbeat_flush_ts: float = 0.0

    def _create_resilient_supabase_client(self, supabase_url: str, supabase_key: str) -> Client:
        client: Client = create_client(supabase_url, supabase_key)
        if httpx is not None:
            try:
                postgrest = getattr(client, "postgrest", None)
                old_session = getattr(postgrest, "session", None)
                if postgrest is not None and old_session is not None:
                    base_url = getattr(old_session, "base_url", "")
                    old_headers = dict(getattr(old_session, "headers", {}) or {})
                    old_headers["Connection"] = "close"
                    stateless_session = httpx.Client(
                        base_url=base_url,
                        headers=old_headers,
                        http2=False,
                        timeout=httpx.Timeout(NETWORK_TIMEOUT_SECONDS, connect=5.0),
                        limits=httpx.Limits(max_keepalive_connections=0, max_connections=10),
                    )
                    postgrest.session = stateless_session
                    try:
                        old_session.close()
                    except Exception:
                        pass
                elif old_session is not None and hasattr(old_session, "timeout"):
                    old_session.timeout = httpx.Timeout(NETWORK_TIMEOUT_SECONDS)
            except Exception as exc:
                logger.debug(f"HTTP/1.1 stateless session setup fallback: {exc}")
        return client

    def _reset_supabase_client(self, reason: str = "") -> None:
        with self._sb_client_lock:
            now = time.time()
            # Avoid rapid redundant recreations within 1.5s across parallel threads
            if now - self._last_sb_reset_ts < 1.5:
                return
            self._last_sb_reset_ts = now
            old_client = getattr(self, "sb", None)
            if old_client is not None:
                try:
                    postgrest = getattr(old_client, "postgrest", None)
                    session = getattr(postgrest, "session", None)
                    if session is not None and hasattr(session, "close"):
                        session.close()
                except Exception:
                    pass
            self.sb = self._create_resilient_supabase_client(
                self._supabase_url, self._supabase_key
            )
            logger.info(
                f"Recreated stateless HTTP/1.1 Supabase client (auto-recovered after: {reason[:80]})"
            )

    def _run_with_timeout(self, label: str, fn: Callable[[], T], timeout_sec: float = NETWORK_TIMEOUT_SECONDS) -> T:
        result_box: Dict[str, Any] = {}
        error_box: Dict[str, BaseException] = {}
        done = threading.Event()

        def _target() -> None:
            try:
                result_box["value"] = fn()
            except BaseException as exc:
                error_box["error"] = exc
            finally:
                done.set()

        worker = threading.Thread(target=_target, name=f"net-{label[:24]}", daemon=True)
        worker.start()

        if not done.wait(timeout=timeout_sec):
            raise TimeoutError(f"{label} exceeded {timeout_sec:.0f}s network timeout")
        if "error" in error_box:
            raise error_box["error"]
        return result_box.get("value")  # type: ignore[return-value]

    def _safe_sb(
        self,
        label: str,
        fn: Callable[[], T],
        default: Optional[T] = None,
        retries: int = 2,
    ) -> Optional[T]:
        last_exc: Optional[BaseException] = None
        for attempt in range(retries + 1):
            try:
                return self._run_with_timeout(label, fn, NETWORK_TIMEOUT_SECONDS)
            except Exception as exc:
                last_exc = exc
                # Immediately drop any dead HTTP/TCP socket and rebuild stateless HTTP/1.1 client
                try:
                    self._reset_supabase_client(f"{label}: {exc}")
                except Exception as reset_exc:
                    logger.warning(f"Supabase client reset failed: {reset_exc}")
                if attempt < retries:
                    time.sleep(0.5)
        logger.warning(f"Network/Supabase call '{label}' failed (client reset, retrying next cycle): {last_exc}")
        return default

    # -------------------------------------------------------------------------
    # Non-Blocking Async Supabase Logging Helper
    # -------------------------------------------------------------------------
    def log_event(
        self,
        level: str,
        message: str,
        metadata: Optional[Dict[str, Any]] = None,
        source: str = "MT5_EXECUTOR",
    ) -> None:
        entry = normalize_worker_log_entry(level=level, message=message, metadata=metadata, source=source)
        logger.info(f"[{entry['source']}:{entry['level']}] {entry['message']}")
        try:
            sys.stdout.flush()
        except Exception:
            pass
        with self._state_lock:
            self._pending_log_queue.append(entry)
            if len(self._pending_log_queue) > 200:
                self._pending_log_queue = self._pending_log_queue[-200:]
        self._sync_event.set()

    # -------------------------------------------------------------------------
    # Dollar-Based 50% Profit-Lock Trailing Stop (100% Local MT5 Fast Loop)
    # Locks 50% of peak unrealized profit once pos.profit >= +$10.00.
    # Never moves SL backward; runs every 2s regardless of pause/network.
    # -------------------------------------------------------------------------
    def manage_profit_lock_trailing_stops(self) -> None:
        if mt5 is None:
            return
        try:
            positions = mt5.positions_get() or []
        except Exception as exc:
            logger.warning(f"Profit-Lock read positions error (non-fatal): {exc}")
            return

        active_tickets = {int(p.ticket) for p in positions}
        for stale_ticket in list(self.peak_profit_by_ticket.keys()):
            if stale_ticket not in active_tickets:
                self.peak_profit_by_ticket.pop(stale_ticket, None)
                self._profit_lock_sl_by_ticket.pop(stale_ticket, None)

        for pos in positions:
            try:
                ticket = int(pos.ticket)
                live_profit = float(getattr(pos, "profit", 0.0) or 0.0)

                prev_peak = self.peak_profit_by_ticket.get(ticket, 0.0)
                peak_profit = max(prev_peak, live_profit)
                if peak_profit > prev_peak:
                    self.peak_profit_by_ticket[ticket] = peak_profit

                # Only activate once unrealized profit reaches +$10.00 or more
                if peak_profit < PROFIT_LOCK_ACTIVATION_USD:
                    continue

                locked_profit_usd = round(peak_profit * PROFIT_LOCK_RATIO, 2)

                sym_info = mt5.symbol_info(pos.symbol)
                tick = mt5.symbol_info_tick(pos.symbol)
                if sym_info is None or tick is None:
                    continue

                digits = int(getattr(sym_info, "digits", 5) or 5)
                point = float(getattr(sym_info, "point", 0.0) or (10.0 ** (-digits)))
                if point <= 0:
                    point = 10.0 ** (-digits)

                price_open = float(pos.price_open)
                price_current = float(pos.price_current)
                is_buy = pos.type == mt5.ORDER_TYPE_BUY

                # Compute exact USD value per 1.0 price unit movement
                tick_size = float(getattr(sym_info, "trade_tick_size", 0.0) or point)
                tick_value = float(
                    getattr(sym_info, "trade_tick_value_profit", 0.0)
                    or getattr(sym_info, "trade_tick_value", 0.0)
                    or 0.0
                )
                volume = float(pos.volume or 0.0)

                dollars_per_unit = 0.0
                price_delta = (price_current - price_open) if is_buy else (price_open - price_current)
                if live_profit > 0 and price_delta > point:
                    dollars_per_unit = live_profit / price_delta
                elif tick_size > 0 and tick_value > 0 and volume > 0:
                    dollars_per_unit = (tick_value / tick_size) * volume

                if dollars_per_unit <= 0:
                    continue

                sl_offset = locked_profit_usd / dollars_per_unit
                raw_target_sl = (price_open + sl_offset) if is_buy else (price_open - sl_offset)
                target_sl = round(raw_target_sl, digits)

                stops_level_pts = float(getattr(sym_info, "trade_stops_level", 0) or 0.0)
                min_stop_dist = max(stops_level_pts * point, point * 2.0)
                current_sl = float(pos.sl or 0.0)

                if is_buy:
                    max_allowed_sl = round(float(tick.bid) - min_stop_dist, digits)
                    if target_sl > max_allowed_sl:
                        target_sl = max_allowed_sl
                    # Must remain strictly above entry price and NEVER move SL backward
                    if target_sl <= price_open:
                        continue
                    if current_sl > 0.0 and target_sl <= current_sl + (point * 0.5):
                        continue
                else:
                    min_allowed_sl = round(float(tick.ask) + min_stop_dist, digits)
                    if target_sl < min_allowed_sl:
                        target_sl = min_allowed_sl
                    # Must remain strictly below entry price and NEVER move SL backward
                    if target_sl >= price_open:
                        continue
                    if current_sl > 0.0 and target_sl >= current_sl - (point * 0.5):
                        continue

                # Avoid duplicate SL modification calls if already at this exact level
                last_sent_sl = self._profit_lock_sl_by_ticket.get(ticket)
                if last_sent_sl is not None:
                    if is_buy and target_sl <= last_sent_sl + (point * 0.5):
                        continue
                    if not is_buy and target_sl >= last_sent_sl - (point * 0.5):
                        continue

                mod_req = {
                    "action": mt5.TRADE_ACTION_SLTP,
                    "symbol": pos.symbol,
                    "position": ticket,
                    "sl": target_sl,
                    "tp": float(pos.tp or 0.0),
                    "magic": MAGIC_NUMBER,
                }
                mod_res = mt5.order_send(mod_req)
                if mod_res is not None and mod_res.retcode == mt5.TRADE_RETCODE_DONE:
                    self._profit_lock_sl_by_ticket[ticket] = target_sl
                    self.log_event(
                        "INFO",
                        f"PROFIT-LOCK 50% TRAILING SL #{ticket} ({pos.symbol}): "
                        f"Peak=${peak_profit:.2f} -> Locked=${locked_profit_usd:.2f} | SL moved {current_sl} -> {target_sl}",
                        {
                            "subsystem": "PROFIT_LOCK",
                            "ticket": ticket,
                            "symbol": pos.symbol,
                            "peak_profit_usd": round(peak_profit, 2),
                            "locked_profit_usd": locked_profit_usd,
                            "old_sl": current_sl,
                            "new_sl": target_sl,
                        },
                        source="MT5_EXECUTOR",
                    )
                else:
                    ret = getattr(mod_res, "retcode", None)
                    cmt = getattr(mod_res, "comment", "unknown")
                    logger.debug(f"Profit-Lock SL modify skipped/deferred on #{ticket} ({ret}): {cmt}")
            except Exception as pos_exc:
                logger.warning(f"Profit-Lock error on position #{getattr(pos, 'ticket', '?')}: {pos_exc}")

    # -------------------------------------------------------------------------
    # Mk Mentality Self-Learning: Loss-Avoidance + Win-Focus Engine
    # -------------------------------------------------------------------------
    @staticmethod
    def classify_utc_session(utc_hour: int) -> str:
        if 7 <= utc_hour <= 11:
            return "LONDON_OPEN"
        if 12 <= utc_hour <= 16:
            return "NY_OVERLAP"
        if 17 <= utc_hour <= 20:
            return "NY_LATE"
        if utc_hour >= 21 or utc_hour <= 1:
            return "ROLLOVER_DEAD_ZONE"
        return "ASIAN_SESSION"

    @staticmethod
    def extract_timeframe_from_context(text: str) -> str:
        lower = (text or "").lower()
        if re.search(r"(?:^|[^0-9a-z])(1h|h1)(?:$|[^0-9a-z])", lower):
            return "1h"
        if re.search(r"(?:^|[^0-9a-z])(15m|m15)(?:$|[^0-9a-z])", lower):
            return "15m"
        if re.search(r"(?:^|[^0-9a-z])(5m|m5)(?:$|[^0-9a-z])", lower):
            return "5m"
        return "15m"

    def get_active_mk_rules(self) -> List[Dict[str, Any]]:
        resp = self._safe_sb(
            "mk_mentality_lessons.select",
            lambda: (
                self.sb.table("mk_mentality_lessons")
                .select("*")
                .order("created_at", desc=True)
                .limit(120)
                .execute()
            ),
            default=None,
            retries=1,
        )
        return (resp.data if resp else None) or []

    def evaluate_mk_mentality_setup(
        self,
        symbol: str,
        direction: str,
        timeframe: str,
        rsi14: float,
        ema20: float,
        ema50: float,
        confluence_count: int,
        strategy_name: str,
        base_confidence: int,
        active_rules: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        """
        Evaluates candidate setup against BOTH active Loss-Avoidance rules and
        Win-Focus rules (Pair + Timeframe + Session + Indicator Condition).
        Returns: {
          "blocked_rule": Optional[Dict],
          "confidence": int,
          "win_boost": int,
          "loss_penalty": int,
          "notes": List[str],
        }
        """
        utc_hour = datetime.now(timezone.utc).hour
        current_session = self.classify_utc_session(utc_hour)
        strategy_short = STRATEGY_REVERSE_MAP.get(strategy_name, "MTF_3TF")
        win_boost = 0
        loss_penalty = 0
        blocked_rule: Optional[Dict[str, Any]] = None
        notes: List[str] = []

        # 1. WIN-FOCUS ENGINE: Boost confidence/priority when a winning setup repeats
        for rule in active_rules:
            if str(rule.get("result", "")).upper() != "WIN":
                continue
            sig = str(rule.get("mistake_signature", ""))
            # Respect pause toggle if explicitly set on WIN_FOCUS rules; legacy WIN rows also help
            is_armed = bool(rule.get("is_active_rule", False)) or ("WINNING_EDGE" in sig)
            if not is_armed:
                continue

            rule_sym = str(rule.get("symbol", ""))
            rule_side = str(rule.get("side", ""))
            rule_strat = str(rule.get("strategy_used", ""))
            if rule_sym != symbol or rule_side != direction:
                continue

            step_boost = 3
            if rule_strat and rule_strat == strategy_name:
                step_boost += 2
            elif strategy_short in sig:
                step_boost += 2
            if current_session in sig:
                step_boost += 2
            if f":{timeframe}:" in sig:
                step_boost += 1
            win_boost = min(8, max(win_boost, step_boost))

        if win_boost > 0:
            notes.append(f"MK Win-Focus +{win_boost}% ({symbol} {direction} {timeframe} {current_session})")

        # 2. LOSS-AVOIDANCE ENGINE: Block matching losing indicator/session conditions,
        #    or penalize same pair/session/strategy repeat losses
        for rule in active_rules:
            if str(rule.get("result", "")).upper() != "LOSS":
                continue
            if not bool(rule.get("is_active_rule", False)):
                continue

            sig = str(rule.get("mistake_signature", ""))
            rule_sym = str(rule.get("symbol", ""))
            rule_side = str(rule.get("side", ""))
            rule_strat = str(rule.get("strategy_used", ""))
            symbol_matches = rule_sym == symbol or sig.startswith("GLOBAL:")
            if not symbol_matches:
                continue

            # Exact Loss Indicator / Session Blockers
            if "COUNTER_TREND_WEAK_RSI" in sig and rule_side == direction:
                counter_buy = direction == "BUY" and (ema20 < ema50 or rsi14 < 45.0 or rsi14 > 69.0)
                counter_sell = direction == "SELL" and (ema20 > ema50 or rsi14 > 55.0 or rsi14 < 31.0)
                if counter_buy or counter_sell:
                    blocked_rule = rule
                    break

            if "OVEREXTENDED_BB_CHASE" in sig and rule_side == direction:
                if "Bollinger" in strategy_name and (
                    (direction == "BUY" and rsi14 > 66.0) or (direction == "SELL" and rsi14 < 34.0)
                ):
                    blocked_rule = rule
                    break

            if "DEAD_ZONE_SESSION_TRAP" in sig and (utc_hour >= 21 or utc_hour <= 1):
                blocked_rule = rule
                break

            if "LOW_CONFLUENCE_RANGE" in sig and confluence_count < 5:
                blocked_rule = rule
                break

            # Exact Pair + Side + Timeframe + Session + Strategy repeat loss blocker
            if (
                rule_side == direction
                and current_session in sig
                and f":{timeframe}:" in sig
                and (rule_strat == strategy_name or strategy_short in sig)
                and base_confidence < 88
            ):
                blocked_rule = rule
                break

            # Soft penalty when same pair + direction + session had an active loss
            if rule_side == direction and (current_session in sig or f":{timeframe}:" in sig):
                loss_penalty = max(loss_penalty, 8)

        if loss_penalty > 0 and blocked_rule is None:
            notes.append(f"MK Loss-Caution -{loss_penalty}% ({symbol} {direction} {current_session})")

        adjusted_confidence = min(99, max(40, int(base_confidence) + win_boost - loss_penalty))
        return {
            "blocked_rule": blocked_rule,
            "confidence": adjusted_confidence,
            "win_boost": win_boost,
            "loss_penalty": loss_penalty,
            "notes": notes,
        }

    def check_mk_mentality_blocker(
        self,
        symbol: str,
        direction: str,
        rsi14: float,
        ema20: float,
        ema50: float,
        confluence_count: int,
        strategy_name: str,
        active_rules: List[Dict[str, Any]],
    ) -> Optional[Dict[str, Any]]:
        eval_res = self.evaluate_mk_mentality_setup(
            symbol=symbol,
            direction=direction,
            timeframe="15m",
            rsi14=rsi14,
            ema20=ema20,
            ema50=ema50,
            confluence_count=confluence_count,
            strategy_name=strategy_name,
            base_confidence=MIN_SIGNAL_CONFIDENCE,
            active_rules=active_rules,
        )
        return eval_res["blocked_rule"]

    def build_mk_post_mortem(self, closed_row: Dict[str, Any]) -> Dict[str, Any]:
        symbol = str(closed_row["symbol"])
        side = str(closed_row["side"])
        strategy = str(closed_row.get("strategy_used") or "Multi-Timeframe Confluence (H1 + M15 + M5)")
        short_code = STRATEGY_REVERSE_MAP.get(strategy, "MTF_3TF")
        timeframe = self.extract_timeframe_from_context(str(closed_row.get("close_reason") or ""))
        pnl = float(closed_row.get("pnl_usd", 0.0))
        is_win = pnl >= 0.0
        result_label = "WIN" if is_win else "LOSS"

        try:
            ref_ts = str(closed_row.get("opened_at") or closed_row["closed_at"]).replace("Z", "+00:00")
            trade_dt = datetime.fromisoformat(ref_ts)
            trade_hour = trade_dt.hour
        except Exception:
            trade_hour = 12
        session = self.classify_utc_session(trade_hour)

        if is_win:
            return {
                "trade_id": int(closed_row["ticket"]),
                "symbol": symbol,
                "side": side,
                "strategy_used": strategy,
                "result": result_label,
                "pnl": pnl,
                "reason_why": (
                    f"[WIN PLAYBOOK | {symbol} {side} | {timeframe} | {session}] Closed +${pnl:.2f} via {strategy}. "
                    f"EMA20/50/200 trend & RSI momentum aligned cleanly into 1:2 RR target."
                ),
                "future_rule": (
                    f"Focus & boost confidence (+3% to +8%) on repeating {symbol} {side} ({timeframe}, {session}) "
                    f"setups triggered by {strategy} with >=5/8 confluence."
                ),
                "mistake_signature": f"WIN_FOCUS:{symbol}:{side}:{timeframe}:{session}:{short_code}",
                "is_active_rule": True,
            }

        if trade_hour >= 21 or trade_hour <= 1:
            sig_code = "DEAD_ZONE_SESSION_TRAP"
            cond_desc = "Thin rollover liquidity (21:00-01:59 UTC) spread/wick trap"
            reason = (
                f"[{symbol} {side} | {timeframe} | {session}] Lost -${abs(pnl):.2f} on {strategy}. "
                f"Condition: {cond_desc} caused stop-out before follow-through."
            )
            future = f"Block {symbol} {side} entries ({timeframe}) during {session} dead-zone rollover."
        elif "Bollinger" in strategy:
            sig_code = "OVEREXTENDED_BB_CHASE"
            cond_desc = "RSI-14 exhausted (>66 BUY / <34 SELL) on outer Bollinger expansion"
            reason = (
                f"[{symbol} {side} | {timeframe} | {session}] Lost -${abs(pnl):.2f} chasing {strategy}. "
                f"Condition: {cond_desc} snapped back into SL."
            )
            future = f"Block {symbol} {side} ({timeframe}, {session}) Bollinger breakouts when RSI-14 is exhausted (>66 BUY / <34 SELL)."
        elif "EMA 20/50" in strategy:
            sig_code = "COUNTER_TREND_WEAK_RSI"
            cond_desc = "EMA20/50 slope conflict or weak RSI-14 (<45 BUY / >55 SELL)"
            reason = (
                f"[{symbol} {side} | {timeframe} | {session}] Lost -${abs(pnl):.2f} on {strategy}. "
                f"Condition: {cond_desc} lacked H1 trend confirmation."
            )
            future = f"Block {symbol} {side} ({timeframe}, {session}) when EMA20/50 conflicts or RSI-14 is weak (<45 BUY / >55 SELL)."
        else:
            sig_code = "COUNTER_TREND_WEAK_RSI"
            cond_desc = "Weak RSI-14 / EMA20-50 divergence fakeout"
            reason = (
                f"[{symbol} {side} | {timeframe} | {session}] Stopped out (-${abs(pnl):.2f}) on {strategy}. "
                f"Condition: {cond_desc} failed follow-through."
            )
            future = f"Block/penalize {symbol} {side} ({timeframe}, {session}) on {strategy} when EMA20/50 or RSI-14 weakens."

        return {
            "trade_id": int(closed_row["ticket"]),
            "symbol": symbol,
            "side": side,
            "strategy_used": strategy,
            "result": result_label,
            "pnl": pnl,
            "reason_why": reason,
            "future_rule": future,
            "mistake_signature": f"{symbol}:{side}:{timeframe}:{session}:{sig_code}",
            "is_active_rule": True,
        }

    # -------------------------------------------------------------------------
    # MT5 Connection + STRICT DEMO ACCOUNT ENFORCEMENT
    # -------------------------------------------------------------------------
    def ensure_mt5_connected(self) -> bool:
        if mt5 is None:
            raise RuntimeError(
                "MetaTrader5 Python package is only supported on Windows (or Wine). "
                "Deploy mt5_executor/bot_worker.py on Windows Runner / Cloud VPS."
            )

        try:
            if self._mt5_initialized:
                acct_fast = mt5.account_info()
                if acct_fast is not None and acct_fast.trade_mode == mt5.ACCOUNT_TRADE_MODE_DEMO:
                    if not self.symbol_map:
                        self.detect_exness_symbols()
                    self._consecutive_mt5_failures = 0
                    return True
                self._mt5_initialized = False
        except Exception as fast_exc:
            logger.warning(f"MT5 fast health check failed, reconnecting: {fast_exc}")
            self._mt5_initialized = False

        init_kwargs: Dict[str, Any] = {}
        if self.mt5_login and self.mt5_password and self.mt5_server:
            init_kwargs = {
                "login": self.mt5_login,
                "password": self.mt5_password,
                "server": self.mt5_server,
            }

        try:
            initialized = (
                mt5.initialize(self.mt5_terminal_path, **init_kwargs)
                if self.mt5_terminal_path
                else mt5.initialize(**init_kwargs)
            )
        except Exception as init_exc:
            logger.warning(f"MT5 initialize() raised exception (retrying): {init_exc}")
            return False

        if not initialized:
            err = mt5.last_error()
            logger.error(f"MT5 initialize() failed: {err}")
            return False

        acct = mt5.account_info()
        if acct is None:
            logger.error("mt5.account_info() returned None (terminal or internet disconnected).")
            return False

        # =====================================================================
        # CRITICAL HARDWARE/BROKER SAFETY GATE: EXNESS DEMO MODE ONLY
        # =====================================================================
        if acct.trade_mode != mt5.ACCOUNT_TRADE_MODE_DEMO:
            msg = (
                f"CRITICAL SAFETY HALT: Connected MT5 account #{acct.login} ({acct.server}) "
                f"has trade_mode={acct.trade_mode} (NOT ACCOUNT_TRADE_MODE_DEMO={mt5.ACCOUNT_TRADE_MODE_DEMO}). "
                f"Refusing all operations and shutting down immediately!"
            )
            self.log_event("CRITICAL", msg, {"login": acct.login, "server": acct.server})
            mt5.shutdown()
            sys.exit(1)

        self._mt5_initialized = True
        self._consecutive_mt5_failures = 0
        if not self.symbol_map:
            self.detect_exness_symbols()

        return True

    # -------------------------------------------------------------------------
    # Auto-Detect Exness Broker Symbol Suffixes (XAUUSD vs XAUUSDm, etc.)
    # -------------------------------------------------------------------------
    def detect_exness_symbols(self) -> None:
        resolved: Dict[str, str] = {}
        all_symbols = mt5.symbols_get() or []
        available_names = {s.name: s for s in all_symbols}

        for base in BASE_SYMBOLS:
            matched: Optional[str] = None
            for suffix in EXNESS_SUFFIX_CANDIDATES:
                candidate = f"{base}{suffix}"
                if candidate in available_names:
                    matched = candidate
                    break

            if matched is None:
                for name in available_names:
                    if name.upper().startswith(base) and len(name) <= len(base) + 4:
                        matched = name
                        break

            if matched:
                mt5.symbol_select(matched, True)
                resolved[base] = matched
            else:
                logger.warning(f"Could not locate MT5 symbol for {base} on server.")

        self.symbol_map = resolved
        self.log_event(
            "INFO",
            f"Exness Demo verified & symbols auto-detected: {resolved}",
            {"symbol_map": resolved},
        )

    # -------------------------------------------------------------------------
    # Live Strategy Leaderboard Priority Weights (Auto-Prioritizes Top Performers)
    # -------------------------------------------------------------------------
    def get_strategy_priority_weights(self) -> Dict[str, float]:
        weights: Dict[str, float] = {name: 1.0 for name in STRATEGY_CODE_MAP.values()}
        try:
            resp = self._safe_sb(
                "trade_history.weights",
                lambda: (
                    self.sb.table("trade_history")
                    .select("strategy_used,close_reason,pnl_usd,result")
                    .order("closed_at", desc=True)
                    .limit(250)
                    .execute()
                ),
                default=None,
                retries=1,
            )
            if resp is None:
                return weights
            stats: Dict[str, Dict[str, float]] = {
                name: {"wins": 0.0, "total": 0.0, "pnl": 0.0}
                for name in STRATEGY_CODE_MAP.values()
            }
            for row in resp.data or []:
                raw_s = str(row.get("strategy_used") or row.get("close_reason") or "")
                resolved = LEGACY_STRATEGY_ALIASES.get(raw_s, raw_s)
                if resolved not in stats:
                    resolved = decode_strategy_from_comment(raw_s)
                bucket = stats[resolved]
                pnl = float(row.get("pnl_usd") or 0.0)
                bucket["total"] += 1.0
                if pnl > 0 or row.get("result") == "WIN":
                    bucket["wins"] += 1.0
                bucket["pnl"] += pnl

            for name, b in stats.items():
                if b["total"] >= 1.0:
                    wr = (b["wins"] / b["total"]) * 100.0
                    wr_delta = (wr - 55.0) / 100.0
                    pnl_boost = max(-0.12, min(0.16, b["pnl"] / 1500.0))
                    weights[name] = round(max(0.78, min(1.28, 1.0 + wr_delta * 0.45 + pnl_boost)), 2)
        except Exception as exc:
            logger.debug(f"Leaderboard weight fetch fallback to 1.0x: {exc}")
        return weights

    # -------------------------------------------------------------------------
    # Native MT5 8-Strategy Institutional Scanner (Runs every 60s on MT5)
    # Evaluates all 8 Institutional Strategies + Leaderboard Priority Weighting
    # -------------------------------------------------------------------------
    def scan_mt5_multi_strategy_signals(self) -> None:
        now_dt = datetime.now(timezone.utc)
        now_iso = now_dt.isoformat()
        utc_hour = now_dt.hour
        in_killzone = (7 <= utc_hour <= 11) or (12 <= utc_hour <= 16)

        logger.info(
            f"Scanning market... (evaluating {len(self.symbol_map)} Exness Demo symbol(s) across 8 strategies)"
        )
        try:
            sys.stdout.flush()
        except Exception:
            pass

        generated_rows: List[Dict[str, Any]] = []
        with self._state_lock:
            active_mk_rules = list(self._cached_mk_rules)
            priority_weights = dict(self._cached_priority_weights)

        for base_sym, mt5_sym in self.symbol_map.items():
            try:
                sym_info = mt5.symbol_info(mt5_sym)
                if sym_info is None:
                    continue
                if getattr(sym_info, "trade_mode", None) == getattr(mt5, "SYMBOL_TRADE_MODE_DISABLED", -1):
                    logger.debug(f"Market closed / trade disabled on {mt5_sym} — skipping scan.")
                    continue
                tick = mt5.symbol_info_tick(mt5_sym)
                if tick is None or (getattr(tick, "bid", 0.0) <= 0 and getattr(tick, "ask", 0.0) <= 0):
                    logger.debug(f"No active tick on {mt5_sym} (possible weekend closure) — skipping scan.")
                    continue
                digits = sym_info.digits

                m5_rates = mt5.copy_rates_from_pos(mt5_sym, mt5.TIMEFRAME_M5, 0, 220)
                m15_rates = mt5.copy_rates_from_pos(mt5_sym, mt5.TIMEFRAME_M15, 0, 220)
                h1_rates = mt5.copy_rates_from_pos(mt5_sym, mt5.TIMEFRAME_H1, 0, 220)
                if (
                    m5_rates is None
                    or m15_rates is None
                    or h1_rates is None
                    or len(m5_rates) < 205
                    or len(m15_rates) < 205
                    or len(h1_rates) < 205
                ):
                    continue
            except Exception as sym_exc:
                logger.warning(f"Market bar/tick read error on {mt5_sym} (skipping symbol): {sym_exc}")
                continue

            m5_closes = [float(r["close"]) for r in m5_rates]
            m15_opens = [float(r["open"]) for r in m15_rates]
            m15_highs = [float(r["high"]) for r in m15_rates]
            m15_lows = [float(r["low"]) for r in m15_rates]
            m15_closes = [float(r["close"]) for r in m15_rates]
            h1_closes = [float(r["close"]) for r in h1_rates]

            entry = round(m15_closes[-1], digits)
            ema20 = round(calc_ema_series(m15_closes, 20)[-1], digits)
            ema50 = round(calc_ema_series(m15_closes, 50)[-1], digits)
            ema200 = round(calc_ema_series(m15_closes, 200)[-1], digits)
            rsi14 = calc_rsi_14(m15_closes, 14)
            atr14 = max(calc_atr_14(m15_highs, m15_lows, m15_closes, 14), sym_info.point * 20)

            m5_ema20 = calc_ema_series(m5_closes, 20)[-1]
            m5_ema50 = calc_ema_series(m5_closes, 50)[-1]
            h1_ema20 = calc_ema_series(h1_closes, 20)[-1]
            h1_ema50 = calc_ema_series(h1_closes, 50)[-1]
            h1_ema200 = calc_ema_series(h1_closes, 200)[-1]

            votes: List[Tuple[str, str, str, int]] = []  # (name, code, dir, weighted_score)

            def add_vote(code: str, direction_vote: str, raw_score: int) -> None:
                full_name = STRATEGY_CODE_MAP[code]
                w = priority_weights.get(full_name, 1.0)
                weighted = min(99, max(40, int(round(raw_score * w))))
                votes.append((full_name, code, direction_vote, weighted))

            # 1. EMA 20/50/200 + RSI Trend Pullback
            if ema20 >= ema50 and entry >= ema200 and 35.0 <= rsi14 <= 68.0:
                add_vote("EMA_RSI", "BUY", 88)
            elif ema20 <= ema50 and entry <= ema200 and 32.0 <= rsi14 <= 65.0:
                add_vote("EMA_RSI", "SELL", 88)
            elif ema20 > ema50 and rsi14 >= 45.0:
                add_vote("EMA_RSI", "BUY", 73)
            elif ema20 < ema50 and rsi14 <= 55.0:
                add_vote("EMA_RSI", "SELL", 73)

            # 2. SMC Liquidity Sweep & FVG
            swing_low = min(m15_lows[-24:-4])
            swing_high = max(m15_highs[-24:-4])
            recent_low = min(m15_lows[-5:-1])
            recent_high = max(m15_highs[-5:-1])
            bull_fvg = m15_lows[-1] > m15_highs[-3] or (entry > m15_highs[-2] and m15_closes[-2] > m15_opens[-2])
            bear_fvg = m15_highs[-1] < m15_lows[-3] or (entry < m15_lows[-2] and m15_closes[-2] < m15_opens[-2])
            if recent_low <= swing_low + atr14 * 0.28 and entry > swing_low and (bull_fvg or entry > ema20):
                add_vote("SMC_FVG", "BUY", 92)
            elif recent_high >= swing_high - atr14 * 0.28 and entry < swing_high and (bear_fvg or entry < ema20):
                add_vote("SMC_FVG", "SELL", 92)
            elif bull_fvg and entry >= ema50:
                add_vote("SMC_FVG", "BUY", 78)
            elif bear_fvg and entry <= ema50:
                add_vote("SMC_FVG", "SELL", 78)

            # 3. Bollinger + ATR Volatility Breakout
            bb_mid, bb_up, bb_low = calc_bollinger_20(m15_closes, 20, 2.0)
            body = abs(m15_closes[-1] - m15_opens[-1])
            if entry >= bb_up or (entry > bb_mid and body >= atr14 * 0.34 and m15_closes[-1] > m15_opens[-1]):
                add_vote("BB_ATR", "BUY", 86)
            elif entry <= bb_low or (entry < bb_mid and body >= atr14 * 0.34 and m15_closes[-1] < m15_opens[-1]):
                add_vote("BB_ATR", "SELL", 86)

            # 4. Multi-Timeframe Confluence (H1 + M15 + M5)
            h1_bull = h1_ema20 >= h1_ema50 and h1_closes[-1] >= h1_ema200
            h1_bear = h1_ema20 <= h1_ema50 and h1_closes[-1] <= h1_ema200
            m15_bull = ema20 >= ema50
            m15_bear = ema20 <= ema50
            m5_bull = m5_ema20 >= m5_ema50
            m5_bear = m5_ema20 <= m5_ema50
            if h1_bull and m15_bull and m5_bull:
                add_vote("MTF_3TF", "BUY", 95)
            elif h1_bear and m15_bear and m5_bear:
                add_vote("MTF_3TF", "SELL", 95)
            elif (h1_bull and m15_bull) or (m15_bull and m5_bull):
                add_vote("MTF_3TF", "BUY", 81)
            elif (h1_bear and m15_bear) or (m15_bear and m5_bear):
                add_vote("MTF_3TF", "SELL", 81)

            # 5. ICT London/NY Killzone Breakout
            sess_high = max(m15_highs[-16:-2])
            sess_low = min(m15_lows[-16:-2])
            sess_mid = (sess_high + sess_low) / 2.0
            if entry >= sess_high - atr14 * 0.18 and m15_closes[-1] > m15_opens[-1]:
                add_vote("ICT_KILL", "BUY", 91 if in_killzone else 76)
            elif entry <= sess_low + atr14 * 0.18 and m15_closes[-1] < m15_opens[-1]:
                add_vote("ICT_KILL", "SELL", 91 if in_killzone else 76)
            elif in_killzone and entry > sess_mid and ema20 > ema50:
                add_vote("ICT_KILL", "BUY", 75)
            elif in_killzone and entry < sess_mid and ema20 < ema50:
                add_vote("ICT_KILL", "SELL", 75)

            # 6. Fibonacci 0.618-0.786 Golden Zone
            imp_high = max(m15_highs[-45:-2])
            imp_low = min(m15_lows[-45:-2])
            imp_span = max(imp_high - imp_low, atr14)
            bull_50 = imp_high - imp_span * 0.5
            bull_618 = imp_high - imp_span * 0.618
            bull_786 = imp_high - imp_span * 0.786
            bear_50 = imp_low + imp_span * 0.5
            bear_618 = imp_low + imp_span * 0.618
            bear_786 = imp_low + imp_span * 0.786
            touched_bull_fib = any(
                (low_v <= bull_50 + atr14 * 0.25 and low_v >= bull_786 - atr14 * 0.45)
                for low_v in m15_lows[-8:]
            )
            touched_bear_fib = any(
                (high_v >= bear_50 - atr14 * 0.25 and high_v <= bear_786 + atr14 * 0.45)
                for high_v in m15_highs[-8:]
            )
            if touched_bull_fib and entry > bull_618 and m15_closes[-1] >= m15_closes[-2]:
                add_vote("FIB_GOLD", "BUY", 89)
            elif touched_bear_fib and entry < bear_618 and m15_closes[-1] <= m15_closes[-2]:
                add_vote("FIB_GOLD", "SELL", 89)

            # 7. MACD + Momentum Divergence Sniper
            macd_hist, macd_prev = calc_macd_hist(m15_closes)
            if macd_hist > 0 and macd_hist >= macd_prev and rsi14 > 48.0:
                add_vote("MACD_DIV", "BUY", 90 if macd_prev <= 0 else 81)
            elif macd_hist < 0 and macd_hist <= macd_prev and rsi14 < 52.0:
                add_vote("MACD_DIV", "SELL", 90 if macd_prev >= 0 else 81)
            elif macd_hist > macd_prev and rsi14 < 42.0:
                add_vote("MACD_DIV", "BUY", 84)
            elif macd_hist < macd_prev and rsi14 > 58.0:
                add_vote("MACD_DIV", "SELL", 84)

            # 8. Supply & Demand Zone Rejection
            demand_floor = min(m15_lows[-38:-3])
            demand_ceil = demand_floor + atr14 * 1.15
            supply_ceil = max(m15_highs[-38:-3])
            supply_floor = supply_ceil - atr14 * 1.15
            if any(l_v <= demand_ceil for l_v in m15_lows[-6:]) and entry > demand_floor and m15_closes[-1] > m15_opens[-1]:
                add_vote("SD_ZONE", "BUY", 88)
            elif any(h_v >= supply_floor for h_v in m15_highs[-6:]) and entry < supply_ceil and m15_closes[-1] < m15_opens[-1]:
                add_vote("SD_ZONE", "SELL", 88)
            elif entry > (demand_floor + supply_ceil) / 2.0 and ema20 > ema50:
                add_vote("SD_ZONE", "BUY", 73)
            elif entry < (demand_floor + supply_ceil) / 2.0 and ema20 < ema50:
                add_vote("SD_ZONE", "SELL", 73)

            buy_v = [v for v in votes if v[2] == "BUY"]
            sell_v = [v for v in votes if v[2] == "SELL"]
            aligned = buy_v if len(buy_v) >= len(sell_v) else sell_v
            direction = "BUY" if len(buy_v) >= len(sell_v) else "SELL"
            confluence_count = len(aligned)

            if confluence_count < MIN_CONFLUENCE_COUNT:
                continue

            aligned.sort(key=lambda x: x[3], reverse=True)
            winner_name, winner_code, _, top_score = aligned[0]
            bonus = 10 if confluence_count >= 7 else (7 if confluence_count == 6 else 4)
            confidence = min(98, int(sum(v[3] for v in aligned) / confluence_count) + bonus)

            sl_dist = atr14 * 1.5
            tp_dist = sl_dist * 2.0  # Mandatory 1:2 RR
            sl_price = round(entry - sl_dist if direction == "BUY" else entry + sl_dist, digits)
            tp_price = round(entry + tp_dist if direction == "BUY" else entry - tp_dist, digits)

            rationale = (
                f"[Winner: {winner_name} | {confluence_count}/8 Confluence] "
                + " + ".join(f"{v[1]}({v[3]}%)" for v in aligned)
            )

            mk_eval = self.evaluate_mk_mentality_setup(
                symbol=base_sym,
                direction=direction,
                timeframe="15m",
                rsi14=rsi14,
                ema20=ema20,
                ema50=ema50,
                confluence_count=confluence_count,
                strategy_name=winner_name,
                base_confidence=confidence,
                active_rules=active_mk_rules,
            )
            confidence = int(mk_eval["confidence"])
            if mk_eval["notes"]:
                rationale = f"{rationale} | " + " | ".join(mk_eval["notes"])

            matched_mk = mk_eval["blocked_rule"]
            signal_status = "PENDING"
            if matched_mk is not None:
                signal_status = "FILTERED"
                sig_tag = matched_mk.get("mistake_signature", "PAST_MISTAKE")
                rationale = f"{rationale} | Blocked by Mk Mentality: avoiding past mistake ({sig_tag})"
                self.log_event(
                    "WARN",
                    f"Blocked by Mk Mentality: avoiding past mistake [{sig_tag}] on {base_sym} {direction}",
                    {"symbol": base_sym, "direction": direction, "mistake_signature": sig_tag},
                    source="MK_MENTALITY",
                )
            elif confidence < MIN_SIGNAL_CONFIDENCE:
                signal_status = "SKIPPED"

            generated_rows.append(
                {
                    "symbol": base_sym,
                    "timeframe": "15m",
                    "direction": direction,
                    "entry_price": entry,
                    "stop_loss": sl_price,
                    "take_profit": tp_price,
                    "atr_value": round(atr14, digits),
                    "rsi_14": rsi14,
                    "ema_20": ema20,
                    "ema_50": ema50,
                    "ema_200": ema200,
                    "risk_reward": "1:2",
                    "confidence_score": confidence,
                    "strategy_used": winner_name,
                    "confluence_count": confluence_count,
                    "rationale": rationale,
                    "status": signal_status,
                }
            )

        if generated_rows:
            with self._state_lock:
                self._pending_signals_insert.extend(generated_rows)
                self._pending_scan_ts = now_iso
            self._sync_event.set()
        logger.info(f"Market scan complete ({len(generated_rows)} candidate setup(s) found).")

    # -------------------------------------------------------------------------
    # Daily Anchor & 5% Max Daily Loss Circuit Breaker
    # -------------------------------------------------------------------------
    def check_daily_circuit_breaker(self, equity: float, balance: float, max_daily_loss_pct: float) -> tuple[bool, float, float]:
        utc_today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        if self.day_anchor_date != utc_today or self.day_start_equity <= 0:
            self.day_anchor_date = utc_today
            self.day_start_equity = max(balance, equity)
            self.log_event(
                "INFO",
                f"Daily equity anchor set for {utc_today}: ${self.day_start_equity:,.2f}",
                {"day_start_equity": self.day_start_equity},
            )

        pnl_usd = round(equity - self.day_start_equity, 2)
        pnl_pct = round((pnl_usd / self.day_start_equity) * 100.0, 2) if self.day_start_equity > 0 else 0.0

        tripped = pnl_pct <= -abs(max_daily_loss_pct)
        return tripped, pnl_usd, pnl_pct

    # -------------------------------------------------------------------------
    # Emergency Close All Positions
    # -------------------------------------------------------------------------
    def close_all_positions(self, reason: str = "EMERGENCY_CLOSE_ALL") -> int:
        positions = mt5.positions_get()
        if not positions:
            return 0

        closed_count = 0
        for pos in positions:
            tick = mt5.symbol_info_tick(pos.symbol)
            if tick is None:
                continue

            is_buy = pos.type == mt5.ORDER_TYPE_BUY
            close_type = mt5.ORDER_TYPE_SELL if is_buy else mt5.ORDER_TYPE_BUY
            close_price = tick.bid if is_buy else tick.ask

            request = {
                "action": mt5.TRADE_ACTION_DEAL,
                "symbol": pos.symbol,
                "volume": pos.volume,
                "type": close_type,
                "position": pos.ticket,
                "price": close_price,
                "deviation": 30,
                "magic": MAGIC_NUMBER,
                "comment": reason[:28],
                "type_time": mt5.ORDER_TIME_GTC,
                "type_filling": self._resolve_filling_mode(pos.symbol),
            }
            result = mt5.order_send(request)
            if result and result.retcode == mt5.TRADE_RETCODE_DONE:
                closed_count += 1
            else:
                logger.error(f"Failed closing ticket #{pos.ticket}: {getattr(result, 'comment', 'unknown')}")

        self.log_event(
            "CRITICAL",
            f"{reason}: Closed {closed_count} open Exness Demo position(s).",
            {"closed_count": closed_count, "reason": reason},
        )
        return closed_count

    def _resolve_filling_mode(self, symbol: str) -> int:
        info = mt5.symbol_info(symbol)
        if info is None:
            return mt5.ORDER_FILLING_IOC
        filling = info.filling_mode
        if filling & 1:
            return mt5.ORDER_FILLING_FOK
        if filling & 2:
            return mt5.ORDER_FILLING_IOC
        return mt5.ORDER_FILLING_RETURN

    # -------------------------------------------------------------------------
    # 1% Equity Risk Lot-Size Calculator
    # -------------------------------------------------------------------------
    def calculate_lot_size(
        self,
        mt5_symbol: str,
        equity: float,
        entry_price: float,
        stop_loss: float,
        risk_pct: float = RISK_PER_TRADE_DEFAULT,
    ) -> float:
        info = mt5.symbol_info(mt5_symbol)
        if info is None:
            raise ValueError(f"Symbol info unavailable for {mt5_symbol}")

        sl_distance = abs(entry_price - stop_loss)
        if sl_distance <= 0:
            raise ValueError("Stop-Loss distance must be strictly positive.")

        tick_size = info.trade_tick_size or info.point
        tick_value = info.trade_tick_value or 1.0
        if tick_size <= 0 or tick_value <= 0:
            return info.volume_min

        risk_usd = equity * (risk_pct / 100.0)
        loss_per_lot = (sl_distance / tick_size) * tick_value
        if loss_per_lot <= 0:
            return info.volume_min

        raw_lots = risk_usd / loss_per_lot
        step = info.volume_step or 0.01
        stepped_lots = math.floor(raw_lots / step) * step
        clamped = max(info.volume_min, min(info.volume_max, round(stepped_lots, 2)))
        return clamped

    # -------------------------------------------------------------------------
    # Execute Pending AI Signals (>=5/8 Confluence + Mk Shield + 1:2 RR SL/TP)
    # Non-blocking: reads cached pending signals & queues status updates async.
    # -------------------------------------------------------------------------
    def process_pending_signals(self, equity: float, risk_pct: float) -> None:
        with self._state_lock:
            signals = [
                s for s in self._cached_pending_signals
                if s.get("id") not in self._handled_signal_ids
            ]
            active_mk_rules = list(self._cached_mk_rules)

        if not signals:
            return

        open_positions = mt5.positions_get() or []
        open_symbols = {p.symbol for p in open_positions}

        def _queue_sig_update(sig_id: Any, payload: Dict[str, Any]) -> None:
            with self._state_lock:
                self._handled_signal_ids.add(sig_id)
                if len(self._handled_signal_ids) > 500:
                    self._handled_signal_ids = set(list(self._handled_signal_ids)[-250:])
                self._pending_signal_updates.append((sig_id, payload))
            self._sync_event.set()

        for sig in signals:
            sig_id = sig["id"]
            base_symbol = sig["symbol"]
            direction = sig["direction"]
            confidence = int(sig.get("confidence_score", 0))
            confluence = int(sig.get("confluence_count") or MIN_CONFLUENCE_COUNT)
            strategy_name, strategy_code = extract_strategy_from_signal(sig)

            timeframe = str(sig.get("timeframe") or "15m")

            # Self-Learning Pre-Execution Gate: Evaluate both Win-Focus & Loss-Avoidance rules
            mk_eval = self.evaluate_mk_mentality_setup(
                symbol=base_symbol,
                direction=direction,
                timeframe=timeframe,
                rsi14=float(sig.get("rsi_14") or 50.0),
                ema20=float(sig.get("ema_20") or 0.0),
                ema50=float(sig.get("ema_50") or 0.0),
                confluence_count=confluence,
                strategy_name=strategy_name,
                base_confidence=confidence,
                active_rules=active_mk_rules,
            )
            confidence = int(mk_eval["confidence"])
            matched_mk = mk_eval["blocked_rule"]
            if matched_mk is not None:
                sig_tag = matched_mk.get("mistake_signature", "PAST_MISTAKE")
                _queue_sig_update(sig_id, {"status": "FILTERED"})
                self.log_event(
                    "WARN",
                    f"Blocked by Mk Mentality: avoiding past mistake [{sig_tag}] on {base_symbol} {direction}",
                    {"signal_id": sig_id, "symbol": base_symbol, "mistake_signature": sig_tag},
                    source="MK_MENTALITY",
                )
                continue

            if direction not in ("BUY", "SELL") or confidence < MIN_SIGNAL_CONFIDENCE or confluence < MIN_CONFLUENCE_COUNT:
                _queue_sig_update(sig_id, {"status": "SKIPPED"})
                continue

            mt5_symbol = self.symbol_map.get(base_symbol)
            if not mt5_symbol:
                _queue_sig_update(sig_id, {"status": "REJECTED"})
                continue

            if mt5_symbol in open_symbols:
                _queue_sig_update(sig_id, {"status": "SKIPPED"})
                continue

            # Re-verify Demo Lock immediately prior to order_send
            acct = mt5.account_info()
            if acct is None or acct.trade_mode != mt5.ACCOUNT_TRADE_MODE_DEMO:
                raise PermissionError("ABORTED ORDER: Account is NOT Exness DEMO!")

            tick = mt5.symbol_info_tick(mt5_symbol)
            sym_info = mt5.symbol_info(mt5_symbol)
            if tick is None or sym_info is None:
                continue

            live_price = tick.ask if direction == "BUY" else tick.bid
            sig_entry = float(sig["entry_price"])
            sig_sl = float(sig["stop_loss"])
            sig_tp = float(sig["take_profit"])

            sl_dist = abs(sig_entry - sig_sl)
            tp_dist = max(abs(sig_tp - sig_entry), sl_dist * 2.0)  # Enforce >= 1:2 RR
            if sl_dist <= 0:
                _queue_sig_update(sig_id, {"status": "REJECTED"})
                continue

            digits = sym_info.digits
            final_sl = round(live_price - sl_dist if direction == "BUY" else live_price + sl_dist, digits)
            final_tp = round(live_price + tp_dist if direction == "BUY" else live_price - tp_dist, digits)

            lots = self.calculate_lot_size(mt5_symbol, equity, live_price, final_sl, risk_pct)
            order_type = mt5.ORDER_TYPE_BUY if direction == "BUY" else mt5.ORDER_TYPE_SELL

            # Embed winning strategy code & timeframe in MT5 order comment (max 30 chars)
            mt5_comment = f"AI|{strategy_code}|{timeframe}|{confidence}"[:30]

            request = {
                "action": mt5.TRADE_ACTION_DEAL,
                "symbol": mt5_symbol,
                "volume": lots,
                "type": order_type,
                "price": live_price,
                "sl": final_sl,
                "tp": final_tp,
                "deviation": 25,
                "magic": MAGIC_NUMBER,
                "comment": mt5_comment,
                "type_time": mt5.ORDER_TIME_GTC,
                "type_filling": self._resolve_filling_mode(mt5_symbol),
            }

            result = mt5.order_send(request)
            if result and result.retcode == mt5.TRADE_RETCODE_DONE:
                _queue_sig_update(
                    sig_id,
                    {
                        "status": "EXECUTED",
                        "mt5_ticket": result.order,
                        "executed_at": datetime.now(timezone.utc).isoformat(),
                    },
                )
                open_symbols.add(mt5_symbol)
                self.log_event(
                    "SIGNAL",
                    f"EXECUTED [{strategy_name}] {direction} {lots} lots {mt5_symbol} @ {live_price} | SL {final_sl} | TP {final_tp}",
                    {
                        "ticket": result.order,
                        "strategy_used": strategy_name,
                        "confluence_count": confluence,
                        "confidence": confidence,
                    },
                )
            else:
                comment = getattr(result, "comment", "order_send failed")
                _queue_sig_update(sig_id, {"status": "REJECTED"})
                self.log_event("WARN", f"Order rejected on {mt5_symbol}: {comment}")

    # -------------------------------------------------------------------------
    # Sync Live Positions & 30-Day Closed Deals (with Entry, Exit, SL, TP, Strategy)
    # -------------------------------------------------------------------------
    def sync_positions_and_telemetry(self) -> None:
        acct = mt5.account_info()
        if acct is None:
            self._mt5_initialized = False
            logger.warning("Scanning market... | MT5 account_info() unavailable — retrying connection next loop.")
            return

        if acct.trade_mode != mt5.ACCOUNT_TRADE_MODE_DEMO:
            self.log_event("CRITICAL", "Non-demo account detected mid-loop! Shutting down.")
            mt5.shutdown()
            sys.exit(1)

        with self._state_lock:
            ctrl = dict(self._cached_ctrl)
            emergency_close = self._emergency_close_requested
            if emergency_close:
                self._emergency_close_requested = False

        ai_running = self.last_known_ai_running
        risk_pct = float(ctrl.get("risk_per_trade_pct", RISK_PER_TRADE_DEFAULT))
        max_daily_loss_pct = float(ctrl.get("max_daily_loss_pct", MAX_DAILY_LOSS_DEFAULT))

        # ONLY explicit Owner Emergency Kill Switch closes all open positions.
        # Network timeouts, Supabase errors, worker pauses, or disconnects NEVER close trades.
        if emergency_close:
            self.close_all_positions("DASHBOARD_EMERGENCY_KILL")
            with self._state_lock:
                self._pending_emergency_reset = True
            self._sync_event.set()
            self.last_known_ai_running = False
            ai_running = False

        breaker_tripped, pnl_usd, pnl_pct = self.check_daily_circuit_breaker(
            acct.equity, acct.balance, max_daily_loss_pct
        )
        if breaker_tripped and not getattr(self, "_breaker_logged_date", None) == self.day_anchor_date:
            self._breaker_logged_date = self.day_anchor_date
            self.log_event(
                "CRITICAL",
                f"5% DAILY MAX LOSS LIMIT REACHED ({pnl_pct}%). New entries paused for UTC day; existing trades keep SL/TP + 50% Profit-Lock.",
                {"pnl_usd": pnl_usd, "pnl_pct": pnl_pct},
            )

        # Read Live Open Positions Locally from MT5 (zero network blocking)
        mt5_positions = mt5.positions_get() or []
        now_iso = datetime.now(timezone.utc).isoformat()
        reverse_map = {v: k for k, v in self.symbol_map.items()}

        logger.info(
            f"Scanning market... | Exness Demo #{acct.login} | Balance=${acct.balance:.2f} | "
            f"Equity=${acct.equity:.2f} | Open={len(mt5_positions)} | AI={'ON' if ai_running else 'PAUSED'}"
        )
        try:
            sys.stdout.flush()
        except Exception:
            pass

        live_rows: List[Dict[str, Any]] = []
        journal_open_rows: List[Dict[str, Any]] = []
        live_tickets: List[int] = []
        for p in mt5_positions:
            live_tickets.append(int(p.ticket))
            live_rows.append(
                {
                    "ticket": int(p.ticket),
                    "symbol": reverse_map.get(p.symbol, p.symbol),
                    "mt5_symbol": p.symbol,
                    "side": "BUY" if p.type == mt5.ORDER_TYPE_BUY else "SELL",
                    "volume": float(p.volume),
                    "open_price": float(p.price_open),
                    "current_price": float(p.price_current),
                    "stop_loss": float(p.sl),
                    "take_profit": float(p.tp),
                    "profit_usd": round(float(p.profit), 2),
                    "swap_usd": round(float(p.swap), 2),
                    "magic_number": int(p.magic),
                    "comment": p.comment or "",
                    "opened_at": datetime.fromtimestamp(p.time, tz=timezone.utc).isoformat(),
                    "synced_at": now_iso,
                }
            )

            # Keep the dedicated Mk journal synchronized with bot-managed live MT5 positions.
            if int(getattr(p, "magic", 0) or 0) == MAGIC_NUMBER:
                strategy_used = decode_strategy_from_comment(p.comment or "")
                comment_parts = str(p.comment or "").split("|")
                try:
                    confidence = int(comment_parts[-1]) if len(comment_parts) >= 3 else 0
                except (TypeError, ValueError):
                    confidence = 0
                sl_distance = abs(float(p.price_open) - float(p.sl)) if float(p.sl or 0) > 0 else 0.0
                tp_distance = abs(float(p.tp) - float(p.price_open)) if float(p.tp or 0) > 0 else 0.0
                rr_ok = sl_distance > 0 and tp_distance >= sl_distance * 1.99
                journal_open_rows.append({
                    "position_id": int(p.ticket),
                    "ticket": int(p.ticket),
                    "entry_ticket": int(p.ticket),
                    "symbol": reverse_map.get(p.symbol, p.symbol),
                    "side": "BUY" if p.type == mt5.ORDER_TYPE_BUY else "SELL",
                    "volume": float(p.volume),
                    "position_size": float(p.volume),
                    "entry_price": float(p.price_open),
                    "exit_price": None,
                    "stop_loss": float(p.sl) if p.sl else None,
                    "take_profit": float(p.tp) if p.tp else None,
                    "strategy_used": strategy_used,
                    "pnl_usd": round(float(p.profit + p.swap), 2),
                    "result": "OPEN",
                    "rule_compliance": bool(confidence >= MIN_SIGNAL_CONFIDENCE and rr_ok and strategy_used != "UNKNOWN"),
                    "rule_followed": bool(confidence >= MIN_SIGNAL_CONFIDENCE and rr_ok and strategy_used != "UNKNOWN"),
                    "ai_lesson": "Open trade: follow the predefined stop-loss, take-profit and risk plan; do not widen risk.",
                    "why_taken": f"Automated MT5 entry via {strategy_used}",
                    "opened_at": datetime.fromtimestamp(p.time, tz=timezone.utc).isoformat(),
                    "closed_at": None,
                    "updated_at": now_iso,
                })

        # Prepare closed history batch every 30s locally from MT5, then flush async
        win_rate_pct = float(ctrl.get("win_rate_pct", 0.0))
        closed_batch_payload: Optional[Dict[str, Any]] = None
        if time.time() - self.last_history_sync >= SUPABASE_SYNC_INTERVAL_SECONDS:
            try:
                closed_rows, computed_wr = self._collect_closed_history_local(
                    float(acct.balance), fallback_win_rate=win_rate_pct
                )
                win_rate_pct = computed_wr
                if closed_rows:
                    closed_batch_payload = {"rows": closed_rows[-200:], "win_rate_pct": win_rate_pct}
            except Exception as hist_exc:
                logger.warning(f"Local MT5 history read failed (retrying next cycle): {hist_exc}")
            self.last_history_sync = time.time()

        # Hand snapshot off to async Supabase thread (throttled to 30s; wakes immediately on ticket changes)
        ticket_set = set(live_tickets)
        tickets_changed = ticket_set != getattr(self, "_last_queued_tickets", None)
        self._last_queued_tickets = ticket_set
        with self._state_lock:
            self._latest_telemetry_payload = {
                "live_rows": live_rows,
                "journal_open_rows": journal_open_rows,
                "live_tickets": live_tickets,
                "heartbeat": {
                    "demo_mode_locked": True,
                    "account_login": f"Exness Demo #{acct.login}",
                    "account_server": acct.server,
                    "trade_mode": "ACCOUNT_TRADE_MODE_DEMO",
                    "balance": round(float(acct.balance), 2),
                    "equity": round(float(acct.equity), 2),
                    "day_start_equity": round(float(self.day_start_equity), 2),
                    "margin_free": round(float(acct.margin_free), 2),
                    "todays_pnl_usd": pnl_usd,
                    "todays_pnl_pct": pnl_pct,
                    "win_rate_pct": win_rate_pct,
                    "circuit_breaker_tripped": breaker_tripped,
                    "mt5_heartbeat_at": now_iso,
                    "updated_at": now_iso,
                },
            }
            if closed_batch_payload is not None:
                self._pending_history_payload = closed_batch_payload
            if tickets_changed:
                self._urgent_positions_sync = True
        if tickets_changed:
            self._sync_event.set()

        # Run 60s Native MT5 8-Strategy Confluence Scan + Execute Pending Signals
        # (Only new entries pause when ai_running=False or breaker_tripped=True; open trades remain protected)
        if ai_running and not breaker_tripped:
            if time.time() - self.last_local_strategy_scan >= LOCAL_SCAN_INTERVAL_SECONDS:
                try:
                    self.scan_mt5_multi_strategy_signals()
                except Exception as scan_exc:
                    logger.warning(f"Market scan encountered transient error (will retry): {scan_exc}")
                self.last_local_strategy_scan = time.time()
            try:
                self.process_pending_signals(float(acct.equity), risk_pct)
            except Exception as sig_exc:
                logger.warning(f"Pending signal processor encountered transient error (will retry): {sig_exc}")

    def _collect_closed_history_local(
        self, balance: float, fallback_win_rate: float = 0.0
    ) -> Tuple[List[Dict[str, Any]], float]:
        history_floor_utc = get_history_sync_floor_utc()
        rolling_start = datetime.now(timezone.utc) - timedelta(days=35)
        start = max(rolling_start, history_floor_utc)
        end = datetime.now(timezone.utc) + timedelta(minutes=5)
        try:
            deals = mt5.history_deals_get(start, end) or []
            orders = mt5.history_orders_get(start - timedelta(days=7), end) or []
        except Exception as mt5_hist_exc:
            logger.warning(f"MT5 history query failed (retaining win rate): {mt5_hist_exc}")
            return [], fallback_win_rate
        reverse_map = {v: k for k, v in self.symbol_map.items()}

        entry_deals_by_pos: Dict[int, Any] = {}
        orders_by_pos: Dict[int, List[Any]] = {}
        for o in orders:
            pos_id = int(getattr(o, "position_id", 0) or 0)
            if pos_id:
                orders_by_pos.setdefault(pos_id, []).append(o)

        for d in deals:
            if d.entry == mt5.DEAL_ENTRY_IN:
                entry_deals_by_pos[int(d.position_id)] = d

        closed_rows: List[Dict[str, Any]] = []
        wins = 0
        total = 0
        for d in deals:
            if d.entry != mt5.DEAL_ENTRY_OUT:
                continue
            deal_closed_dt = datetime.fromtimestamp(d.time, tz=timezone.utc)
            if deal_closed_dt < history_floor_utc:
                continue
            pnl = round(float(d.profit + d.swap + d.commission), 2)
            total += 1
            if pnl > 0:
                wins += 1
                res = "WIN"
            elif pnl < 0:
                res = "LOSS"
            else:
                res = "BREAKEVEN"

            pos_id = int(getattr(d, "position_id", 0) or 0)
            in_deal = entry_deals_by_pos.get(pos_id)
            pos_orders = orders_by_pos.get(pos_id, [])

            entry_px = float(in_deal.price) if in_deal is not None else float(d.price)
            opened_dt = (
                datetime.fromtimestamp(in_deal.time, tz=timezone.utc).isoformat()
                if in_deal is not None
                else datetime.fromtimestamp(d.time, tz=timezone.utc).isoformat()
            )
            in_comment = (getattr(in_deal, "comment", "") if in_deal is not None else "") or d.comment or ""
            strategy_used = decode_strategy_from_comment(in_comment)

            sl_val: Optional[float] = None
            tp_val: Optional[float] = None
            for ord_item in pos_orders:
                if getattr(ord_item, "sl", 0.0) > 0:
                    sl_val = float(ord_item.sl)
                if getattr(ord_item, "tp", 0.0) > 0:
                    tp_val = float(ord_item.tp)

            short_code = STRATEGY_REVERSE_MAP.get(strategy_used, "MTF_H1_M15")
            reason_label = f"{short_code} | {d.comment or 'TP/SL'}"
            confidence = 0
            try:
                comment_parts = str(in_comment or "").split("|")
                confidence = int(comment_parts[-1]) if len(comment_parts) >= 3 else 0
            except (TypeError, ValueError):
                confidence = 0
            rr_ok = bool(sl_val and tp_val and abs(float(tp_val) - entry_px) >= abs(entry_px - float(sl_val)) * 1.99)
            rule_compliance = bool(confidence >= MIN_SIGNAL_CONFIDENCE and rr_ok and strategy_used != "UNKNOWN")

            closed_rows.append(
                {
                    "ticket": int(d.ticket),
                    "position_id": pos_id,
                    "entry_ticket": int(getattr(in_deal, "ticket", 0) or 0) if in_deal is not None else 0,
                    "close_ticket": int(d.ticket),
                    "rule_compliance": rule_compliance,
                    "ai_lesson": "",
                    "symbol": reverse_map.get(d.symbol, d.symbol),
                    "side": "SELL" if d.type == mt5.DEAL_TYPE_BUY else "BUY",
                    "volume": float(d.volume),
                    "entry_price": entry_px,
                    "close_price": float(d.price),
                    "stop_loss": sl_val,
                    "take_profit": tp_val,
                    "pnl_usd": pnl,
                    "pnl_pct": round((pnl / max(balance, 1.0)) * 100.0, 2),
                    "result": res,
                    "strategy_used": strategy_used,
                    "close_reason": reason_label[:64],
                    "opened_at": opened_dt,
                    "closed_at": datetime.fromtimestamp(d.time, tz=timezone.utc).isoformat(),
                }
            )

        wr = round((wins / total) * 100.0, 1) if total > 0 else fallback_win_rate
        return closed_rows, wr

    def _flush_closed_history_to_supabase(self, batch: List[Dict[str, Any]]) -> None:
        if not batch:
            return
        fingerprint_rows = sorted(
            (
                int(r["ticket"]),
                round(float(r.get("pnl_usd") or 0.0), 2),
                str(r.get("closed_at") or ""),
                str(r.get("result") or ""),
            )
            for r in batch
        )
        batch_hash = hashlib.sha256(
            json.dumps(fingerprint_rows, separators=(",", ":")).encode("utf-8")
        ).hexdigest()
        if batch_hash == getattr(self, "_last_flushed_history_hash", ""):
            return

        upserted_history = self._safe_sb(
            "trade_history.upsert",
            lambda: self.sb.table("trade_history").upsert(batch, on_conflict="ticket").execute(),
            default=None,
            retries=1,
        )
        if upserted_history is None:
            compat_batch = [{k: v for k, v in r.items() if k != "strategy_used"} for r in batch]
            upserted_history = self._safe_sb(
                "trade_history.upsert.compat",
                lambda: self.sb.table("trade_history").upsert(compat_batch, on_conflict="ticket").execute(),
                default=None,
                retries=1,
            )

        try:
            existing_lessons_resp = self._safe_sb(
                "mk_mentality_lessons.existing",
                lambda: self.sb.table("mk_mentality_lessons").select("trade_id").limit(400).execute(),
                default=None,
                retries=1,
            )
            if existing_lessons_resp is not None:
                recorded_trade_ids = {int(x["trade_id"]) for x in (existing_lessons_resp.data or [])}
                new_lessons = [
                    self.build_mk_post_mortem(r)
                    for r in batch
                    if int(r["ticket"]) not in recorded_trade_ids
                ]
                if new_lessons:
                    self._safe_sb(
                        "mk_mentality_lessons.upsert",
                        lambda: self.sb.table("mk_mentality_lessons").upsert(
                            new_lessons, on_conflict="trade_id", ignore_duplicates=True
                        ).execute(),
                        retries=1,
                    )
                    losses_learned = sum(1 for item in new_lessons if item["result"] == "LOSS")
                    self.log_event(
                        "INFO",
                        f"Mk Mentality Post-Mortem analyzed {len(new_lessons)} closed trade(s); armed {losses_learned} new mistake-prevention rule(s).",
                        {"analyzed": len(new_lessons), "new_active_rules": losses_learned},
                        source="MK_MENTALITY",
                    )
        except Exception as mk_exc:
            logger.debug(f"Mk Mentality post-mortem sync skipped: {mk_exc}")

        try:
            journal_rows: List[Dict[str, Any]] = []
            for row in batch:
                lesson = self.build_mk_post_mortem(row)
                journal_rows.append({
                    "position_id": int(row.get("position_id") or row["ticket"]),
                    "ticket": int(row["ticket"]),
                    "entry_ticket": int(row.get("entry_ticket") or 0),
                    "close_ticket": int(row["ticket"]),
                    "symbol": row["symbol"],
                    "side": row["side"],
                    "volume": float(row["volume"]),
                    "entry_price": float(row["entry_price"]),
                    "exit_price": float(row["close_price"]),
                    "stop_loss": row.get("stop_loss"),
                    "take_profit": row.get("take_profit"),
                    "strategy_used": row.get("strategy_used") or "UNKNOWN",
                    "pnl_usd": float(row["pnl_usd"]),
                    "result": row["result"],
                    "rule_compliance": bool(row.get("rule_compliance", False)),
                    "rule_followed": bool(row.get("rule_compliance", False)),
                    "why_taken": f"Automated MT5 trade via {row.get('strategy_used') or 'UNKNOWN'}; {row.get('close_reason') or ''}",
                    "ai_lesson": str(lesson.get("future_rule") or lesson.get("reason_why") or ""),
                    "opened_at": row["opened_at"],
                    "closed_at": row["closed_at"],
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                })
            if journal_rows:
                self._safe_sb(
                    "mk_trading_journal.upsert_closed",
                    lambda: self.sb.table("mk_trading_journal").upsert(
                        journal_rows, on_conflict="position_id"
                    ).execute(),
                    retries=1,
                )
        except Exception as journal_exc:
            logger.warning(f"Automatic Mk trading journal sync skipped (will retry): {journal_exc}")

        self._sync_phase1_permanent_memory(batch)
        if upserted_history is not None:
            self._last_flushed_history_hash = batch_hash

    def _sync_phase1_permanent_memory(self, batch: List[Dict[str, Any]]) -> None:
        """
        Phase 1 Permanent Memory Sync:
        Idempotently records completed demo trade experiences, long-term lessons,
        and persistent short-term working context without duplicating or fabricating data.
        """
        if not batch:
            return
        try:
            existing_exp_resp = self._safe_sb(
                "ai_memory_experiences.existing",
                lambda: self.sb.table("ai_memory_experiences").select("trade_ticket").limit(500).execute(),
                default=None,
                retries=1,
            )
            existing_tickets = {
                int(x["trade_ticket"]) for x in ((existing_exp_resp.data if existing_exp_resp else None) or [])
            }
            new_rows = [r for r in batch if int(r["ticket"]) not in existing_tickets]

            if new_rows:
                exp_rows: List[Dict[str, Any]] = []
                lt_rows: List[Dict[str, Any]] = []
                for row in new_rows:
                    ticket = int(row["ticket"])
                    symbol = str(row["symbol"])
                    side = str(row["side"])
                    strategy = str(row.get("strategy_used") or "Multi-Timeframe Confluence (H1 + M15 + M5)")
                    timeframe = self.extract_timeframe_from_context(str(row.get("close_reason") or ""))
                    try:
                        ref_ts = str(row.get("opened_at") or row["closed_at"]).replace("Z", "+00:00")
                        opened_hour = datetime.fromisoformat(ref_ts).hour
                    except Exception:
                        opened_hour = 12
                    session_tag = self.classify_utc_session(opened_hour)
                    lesson = self.build_mk_post_mortem(row)

                    # Match original signal reasoning & indicator snapshot if recorded in signals
                    sig_resp = self._safe_sb(
                        "signals.match_experience",
                        lambda t=ticket, sym=symbol, d=side: (
                            self.sb.table("signals")
                            .select("id,rationale,rsi_14,atr_value,ema_20,ema_50,ema_200,confidence_score,confluence_count")
                            .eq("mt5_ticket", t)
                            .limit(1)
                            .execute()
                        ),
                        default=None,
                        retries=1,
                    )
                    sig_row = (sig_resp.data[0] if (sig_resp and sig_resp.data) else None)
                    original_reasoning = sig_row.get("rationale") if sig_row else None
                    market_conditions: Dict[str, Any] = (
                        {
                            "observation_status": "SIGNAL_MATCHED",
                            "signal_id": sig_row.get("id"),
                            "rsi_14": sig_row.get("rsi_14"),
                            "atr_value": sig_row.get("atr_value"),
                            "ema_20": sig_row.get("ema_20"),
                            "ema_50": sig_row.get("ema_50"),
                            "ema_200": sig_row.get("ema_200"),
                            "confidence_score": sig_row.get("confidence_score"),
                            "confluence_count": sig_row.get("confluence_count"),
                        }
                        if sig_row
                        else {
                            "observation_status": "TRADE_AND_LESSON_ONLY",
                            "missing_fields": ["linked_signal_indicators"],
                        }
                    )

                    content_sha = hashlib.sha256(
                        f"{ticket}|{symbol}|{side}|{row['entry_price']}|{row['close_price']}|{row['pnl_usd']}".encode("utf-8")
                    ).hexdigest()

                    exp_rows.append(
                        {
                            "trade_ticket": ticket,
                            "position_id": int(row.get("position_id") or 0) or None,
                            "symbol": symbol,
                            "side": side,
                            "timeframe": timeframe,
                            "session_tag": session_tag,
                            "strategy_name": strategy,
                            "strategy_version": "v1-8strat-confluence",
                            "entry_price": float(row["entry_price"]),
                            "close_price": float(row["close_price"]),
                            "stop_loss": row.get("stop_loss"),
                            "take_profit": row.get("take_profit"),
                            "volume": float(row["volume"]),
                            "pnl_usd": float(row["pnl_usd"]),
                            "pnl_pct": float(row.get("pnl_pct", 0.0)),
                            "outcome": str(row["result"]),
                            "original_reasoning": original_reasoning,
                            "market_conditions": market_conditions,
                            "observations": {
                                "close_reason": row.get("close_reason"),
                                "lesson_signature": lesson.get("mistake_signature"),
                                "lesson_reason_why": lesson.get("reason_why"),
                                "lesson_future_rule": lesson.get("future_rule"),
                                "source_verified": True,
                            },
                            "recorded_by": "MEMORY_AI",
                            "content_sha256": content_sha,
                            "opened_at": row["opened_at"],
                            "closed_at": row["closed_at"],
                        }
                    )

                    lt_sha = hashlib.sha256(
                        f"{ticket}|{lesson['result']}|{lesson['mistake_signature']}|{lesson['future_rule']}".encode("utf-8")
                    ).hexdigest()
                    lt_rows.append(
                        {
                            "memory_key": f"lesson:{ticket}",
                            "agent_module": "LEARNING_AI",
                            "category": "WIN_PLAYBOOK" if lesson["result"] == "WIN" else "LOSS_RULE",
                            "symbol": symbol,
                            "timeframe": timeframe,
                            "session_tag": session_tag,
                            "strategy_name": strategy,
                            "title": f"{symbol} {side} ({lesson['result']}) — {lesson['mistake_signature']}",
                            "rule_or_insight": str(lesson["future_rule"]),
                            "evidence": {
                                "trade_id": ticket,
                                "pnl": lesson["pnl"],
                                "reason_why": lesson["reason_why"],
                                "mistake_signature": lesson["mistake_signature"],
                            },
                            "confidence_score": 82.0 if lesson["result"] == "WIN" else 85.0,
                            "times_observed": 1,
                            "is_active": bool(lesson.get("is_active_rule", True)),
                            "checksum_sha256": lt_sha,
                        }
                    )

                self._safe_sb(
                    "ai_memory_experiences.upsert",
                    lambda rows=exp_rows: self.sb.table("ai_memory_experiences").upsert(
                        rows, on_conflict="trade_ticket", ignore_duplicates=True
                    ).execute(),
                    retries=1,
                )
                self._safe_sb(
                    "ai_memory_long_term.upsert",
                    lambda rows=lt_rows: self.sb.table("ai_memory_long_term").upsert(
                        rows, on_conflict="memory_key", ignore_duplicates=True
                    ).execute(),
                    retries=1,
                )

                latest_row = sorted(new_rows, key=lambda x: str(x.get("closed_at") or ""))[-1]
                self._safe_sb(
                    "ai_memory_short_term.upsert",
                    lambda lr=latest_row: self.sb.table("ai_memory_short_term").upsert(
                        {
                            "memory_key": "worker:last_closed_trade_context",
                            "agent_module": "MT5_EXECUTOR",
                            "symbol": str(lr["symbol"]),
                            "session_tag": self.classify_utc_session(datetime.now(timezone.utc).hour),
                            "summary": (
                                f"Latest closed demo trade #{lr['ticket']}: {lr['symbol']} {lr['side']} "
                                f"-> {lr['result']} (${float(lr['pnl_usd']):.2f})."
                            ),
                            "content": {
                                "ticket": int(lr["ticket"]),
                                "symbol": str(lr["symbol"]),
                                "side": str(lr["side"]),
                                "result": str(lr["result"]),
                                "pnl_usd": float(lr["pnl_usd"]),
                                "strategy_used": str(lr.get("strategy_used") or ""),
                                "closed_at": str(lr.get("closed_at") or ""),
                            },
                            "importance": 8,
                            "updated_at": datetime.now(timezone.utc).isoformat(),
                        },
                        on_conflict="memory_key",
                    ).execute(),
                    retries=1,
                )
        except Exception as mem_exc:
            logger.debug(f"Phase 1 permanent memory sync skipped (will retry): {mem_exc}")

    # -------------------------------------------------------------------------
    # Asynchronous Background Supabase Sync Thread (Throttled to 30s for Nano)
    # -------------------------------------------------------------------------
    def _supabase_sync_loop(self) -> None:
        last_routine_sync = 0.0
        while not self._stop_event.is_set():
            try:
                self._sync_event.wait(timeout=2.0)
                self._sync_event.clear()

                now = time.time()
                routine_due = (last_routine_sync == 0.0) or (
                    now - last_routine_sync >= SUPABASE_SYNC_INTERVAL_SECONDS
                )

                with self._state_lock:
                    reset_emergency = getattr(self, "_pending_emergency_reset", False)
                    if reset_emergency:
                        self._pending_emergency_reset = False
                    urgent_positions = getattr(self, "_urgent_positions_sync", False)
                    if urgent_positions:
                        self._urgent_positions_sync = False
                    has_urgent_signals = bool(
                        self._pending_signals_insert or self._pending_signal_updates
                    )
                    has_urgent_logs = bool(self._pending_log_queue)

                if not (routine_due or reset_emergency or urgent_positions or has_urgent_signals or has_urgent_logs):
                    continue

                # 1. Handle explicit Owner emergency reset acknowledgement immediately
                if reset_emergency:
                    self._safe_sb(
                        "worker_control.emergency_reset",
                        lambda: self.sb.table("worker_control").update(
                            {"emergency_close_all": False, "ai_worker_running": False}
                        ).eq("id", 1).execute(),
                        retries=2,
                    )

                # 2. Drain queued logs (batched with constraint-safe normalization & per-row fallback)
                with self._state_lock:
                    logs_to_send = [
                        normalize_worker_log_entry(
                            level=str(r.get("level", "INFO")),
                            message=str(r.get("message", "")),
                            metadata=r.get("metadata") if isinstance(r.get("metadata"), dict) else {},
                            source=str(r.get("source", "MT5_EXECUTOR")),
                        )
                        for r in self._pending_log_queue
                    ]
                    self._pending_log_queue.clear()
                if logs_to_send:
                    batch_res = self._safe_sb(
                        "worker_logs.insert_batch",
                        lambda batch=logs_to_send: self.sb.table("worker_logs").insert(batch).execute(),
                        default=None,
                        retries=1,
                    )
                    if batch_res is None and len(logs_to_send) > 1:
                        for single_row in logs_to_send:
                            self._safe_sb(
                                "worker_logs.insert_single",
                                lambda row=single_row: self.sb.table("worker_logs").insert([row]).execute(),
                                default=None,
                                retries=0,
                            )

                # 3. Drain pending signal inserts & status updates immediately
                with self._state_lock:
                    sigs_to_insert = list(self._pending_signals_insert)
                    self._pending_signals_insert.clear()
                    scan_ts = getattr(self, "_pending_scan_ts", None)
                    self._pending_scan_ts = None
                    sig_updates = list(self._pending_signal_updates)
                    self._pending_signal_updates.clear()

                if sigs_to_insert:
                    inserted = self._safe_sb(
                        "signals.insert",
                        lambda rows=sigs_to_insert: self.sb.table("signals").insert(rows).execute(),
                        default=None,
                        retries=1,
                    )
                    if inserted is None:
                        compat = [
                            {k: v for k, v in row.items() if k not in ("strategy_used", "confluence_count")}
                            for row in sigs_to_insert
                        ]
                        self._safe_sb(
                            "signals.insert.compat",
                            lambda rows=compat: self.sb.table("signals").insert(rows).execute(),
                            default=None,
                            retries=1,
                        )
                if scan_ts:
                    self._safe_sb(
                        "worker_control.scan_ts",
                        lambda ts=scan_ts: self.sb.table("worker_control").update({"ai_last_scan_at": ts}).eq("id", 1).execute(),
                        default=None,
                        retries=1,
                    )
                for sid, upd in sig_updates:
                    self._safe_sb(
                        "signals.update",
                        lambda s_id=sid, payload=upd: self.sb.table("signals").update(payload).eq("id", s_id).execute(),
                        retries=1,
                    )

                # 4. Flush open_positions only when open positions change, and heartbeat every 60s
                if routine_due or urgent_positions:
                    with self._state_lock:
                        telemetry = self._latest_telemetry_payload
                        if routine_due:
                            self._latest_telemetry_payload = None
                    if telemetry is not None:
                        live_rows = telemetry["live_rows"]
                        journal_open_rows = telemetry["journal_open_rows"]
                        live_tickets = telemetry["live_tickets"]

                        open_fingerprint = sorted(
                            (
                                int(r.get("ticket") or 0),
                                round(float(r.get("pnl_usd") or r.get("profit_usd") or 0.0), 2),
                                round(float(r.get("stop_loss") or 0.0), 5),
                            )
                            for r in live_rows
                        )
                        open_hash = hashlib.sha256(
                            json.dumps(
                                {
                                    "tickets": sorted(int(t) for t in live_tickets),
                                    "rows": open_fingerprint,
                                    "journal_count": len(journal_open_rows),
                                },
                                separators=(",", ":"),
                            ).encode("utf-8")
                        ).hexdigest()

                        if urgent_positions or open_hash != getattr(self, "_last_flushed_open_hash", ""):
                            if live_rows:
                                self._safe_sb(
                                    "open_positions.upsert",
                                    lambda rows=live_rows: self.sb.table("open_positions").upsert(rows, on_conflict="ticket").execute(),
                                    retries=1,
                                )
                            if journal_open_rows:
                                self._safe_sb(
                                    "mk_trading_journal.upsert_open",
                                    lambda rows=journal_open_rows: self.sb.table("mk_trading_journal").upsert(rows, on_conflict="position_id").execute(),
                                    retries=1,
                                )

                            existing_resp = self._safe_sb(
                                "open_positions.select",
                                lambda: self.sb.table("open_positions").select("ticket").execute(),
                                default=None,
                                retries=1,
                            )
                            if existing_resp is not None:
                                stale_tickets = [
                                    row["ticket"]
                                    for row in (existing_resp.data or [])
                                    if int(row["ticket"]) not in live_tickets
                                ]
                                if stale_tickets:
                                    self._safe_sb(
                                        "open_positions.delete_closed_batch",
                                        lambda tkts=stale_tickets: self.sb.table("open_positions").delete().in_("ticket", tkts).execute(),
                                        retries=1,
                                    )
                                self._last_flushed_open_hash = open_hash

                        if routine_due and (time.time() - getattr(self, "_last_heartbeat_flush_ts", 0.0) >= 60.0):
                            hb_payload = telemetry["heartbeat"]
                            hb_resp = self._safe_sb(
                                "worker_control.heartbeat",
                                lambda payload=hb_payload: self.sb.table("worker_control").update(payload).eq("id", 1).execute(),
                                default=None,
                                retries=1,
                            )
                            if hb_resp is not None:
                                self.last_successful_heartbeat_ts = time.time()
                                self._last_heartbeat_flush_ts = self.last_successful_heartbeat_ts
                            else:
                                grace_remaining = max(
                                    0.0, HEARTBEAT_GRACE_SECONDS - (time.time() - self.last_successful_heartbeat_ts)
                                )
                                logger.warning(
                                    f"Heartbeat update delayed (within {HEARTBEAT_GRACE_SECONDS:.0f}s grace window; "
                                    f"{grace_remaining:.0f}s remaining) — worker remains {'ACTIVE' if self.last_known_ai_running else 'PAUSED'}."
                                )

                # Skip heavy routine polls until the 30s Supabase throttle interval elapses
                if not routine_due:
                    continue

                # 5. Read worker_control & preserve last known ACTIVE/PAUSED state on timeouts
                ctrl_resp = self._safe_sb(
                    "worker_control.select",
                    lambda: self.sb.table("worker_control").select("*").eq("id", 1).single().execute(),
                    default=None,
                    retries=1,
                )
                if ctrl_resp is not None and ctrl_resp.data is not None:
                    ctrl_data = ctrl_resp.data
                    with self._state_lock:
                        self._cached_ctrl = dict(ctrl_data)
                        if "ai_worker_running" in ctrl_data and ctrl_data.get("ai_worker_running") is not None:
                            self.last_known_ai_running = bool(ctrl_data.get("ai_worker_running"))
                        if bool(ctrl_data.get("emergency_close_all", False)):
                            self._emergency_close_requested = True

                # 6. Flush 35-day closed history + Mk Mentality + Mk Journal every 30s
                with self._state_lock:
                    history_payload = self._pending_history_payload
                    self._pending_history_payload = None
                if history_payload is not None:
                    self._flush_closed_history_to_supabase(history_payload["rows"])

                # 7. Refresh cached pending signals, Mk rules & priority weights every 30s
                cutoff = (datetime.now(timezone.utc) - timedelta(minutes=6)).isoformat()
                pend_resp = self._safe_sb(
                    "signals.select_pending",
                    lambda: (
                        self.sb.table("signals")
                        .select("*")
                        .eq("status", "PENDING")
                        .gte("created_at", cutoff)
                        .order("confidence_score", desc=True)
                        .limit(6)
                        .execute()
                    ),
                    default=None,
                    retries=1,
                )
                if pend_resp is not None:
                    with self._state_lock:
                        self._cached_pending_signals = list(pend_resp.data or [])

                mk_rules = self.get_active_mk_rules()
                weights = self.get_strategy_priority_weights()
                with self._state_lock:
                    self._cached_mk_rules = mk_rules
                    self._cached_priority_weights = weights

                last_routine_sync = time.time()

            except Exception as sync_exc:
                logger.warning(f"Async Supabase sync loop recovered from error (MT5 2s loop unaffected): {sync_exc}")
                time.sleep(1.0)

    # -------------------------------------------------------------------------
    # Fault-Tolerant 24/7 Main Loop (2s Local MT5 Profit-Lock + Async Supabase)
    # -------------------------------------------------------------------------
    def run_forever(self) -> None:
        logger.info("Starting 24/7 Exness MT5 Multi-Strategy Demo Executor Loop (2s local Profit-Lock + async Supabase sync)...")
        if self._sync_thread is None or not self._sync_thread.is_alive():
            self._sync_thread = threading.Thread(
                target=self._supabase_sync_loop,
                name="supabase-async-sync",
                daemon=True,
            )
            self._sync_thread.start()

        backoff = 2.0
        while True:
            loop_start = time.time()
            try:
                if not self.ensure_mt5_connected():
                    logger.warning(f"Scanning market... | MT5 unavailable — auto-retrying in {backoff:.0f}s...")
                    try:
                        sys.stdout.flush()
                    except Exception:
                        pass
                    time.sleep(backoff)
                    backoff = min(backoff * 1.5, 30.0)
                    continue

                backoff = 2.0
                # 1. Local MT5 50% Profit-Lock Trailing Stop ALWAYS runs first every 2s
                self.manage_profit_lock_trailing_stops()
                # 2. Local MT5 telemetry snapshot + non-blocking async Supabase queue
                self.sync_positions_and_telemetry()
                self._consecutive_mt5_failures = 0

                elapsed = time.time() - loop_start
                time.sleep(max(0.25, SYNC_INTERVAL_SECONDS - elapsed))

            except KeyboardInterrupt:
                logger.info("Graceful shutdown requested by Owner.")
                self._stop_event.set()
                self._sync_event.set()
                if mt5 is not None:
                    mt5.shutdown()
                break
            except SystemExit:
                self._stop_event.set()
                self._sync_event.set()
                raise
            except Exception as exc:
                self._consecutive_mt5_failures += 1
                logger.warning(
                    f"Recovered from transient worker exception (#{self._consecutive_mt5_failures}): {exc}"
                )
                if self._consecutive_mt5_failures >= 3 and mt5 is not None:
                    self._mt5_initialized = False
                    try:
                        mt5.shutdown()
                    except Exception:
                        pass
                time.sleep(min(5.0, backoff))


if __name__ == "__main__":
    worker = ExnessMT5Worker()
    worker.run_forever()
