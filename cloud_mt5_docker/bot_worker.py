#!/usr/bin/env python3
"""
===============================================================================
PERSONAL MASTER AI WORKER — 24/7 EXNESS MT5 PYTHON EXECUTOR
File: mt5_executor/bot_worker.py
===============================================================================
Runs 24/7 on GitHub Cloud Windows Runner, Hugging Face Docker, or Windows VPS.
Core Guarantees:
  1. STRICT DEMO_ONLY=true + exact approved account/server lock; refuses other accounts.
  2. Auto-detects Exness symbol suffixes (e.g., XAUUSD vs XAUUSDm vs XAUUSDc).
  3. Ten-strategy ruleset: Trend, EMA cross, EMA21 pullback, S/R, breakout,
     breakout-retest, RSI, RSI divergence, Fibonacci 61.8%, and Confluence Master.
     Requires >=5/9 independent strategies + Master vote + Mk Mentality clearance.
  4. 1.0% Equity Risk Sizing per trade + 5.0% Daily Max Loss Circuit Breaker.
  5. Backfills MT5 close history on startup and durably upserts every close deal,
     post-mortem, and closed-position journal record to Supabase without delete/reset.
===============================================================================
"""

from __future__ import annotations

import logging
import math
import os
import re
import sys
import time
from datetime import datetime, timezone, timedelta
from typing import Any, Dict, List, Optional, Tuple

from dotenv import load_dotenv

try:
    from cryptography.fernet import Fernet
except ImportError:
    Fernet = None  # type: ignore

try:
    import MetaTrader5 as mt5
except ImportError:
    mt5 = None  # Graceful import check for Linux build verification

from supabase import Client, create_client

# -----------------------------------------------------------------------------
# Logging Setup
# -----------------------------------------------------------------------------
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-8s | [EXNESS-MT5-WORKER] %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger("exness_mt5_worker")

load_dotenv()

# -----------------------------------------------------------------------------
# Strict Configuration & Strategy Registry
# -----------------------------------------------------------------------------
MAGIC_NUMBER = 202605
SYNC_INTERVAL_SECONDS = 2.0
LOCAL_SCAN_INTERVAL_SECONDS = 60.0
RISK_PER_TRADE_DEFAULT = 1.0     # 1% risk per trade
MAX_DAILY_LOSS_DEFAULT = 5.0     # 5% daily max drawdown circuit breaker
MIN_SIGNAL_CONFIDENCE = 78       # Minimum AI confidence score to execute
MIN_CONFLUENCE_COUNT = 5         # At least 5 of the first 9 independent strategies + master gate
BASE_SYMBOLS = ["XAUUSD", "EURUSD", "GBPUSD", "BTCUSD"]
EXNESS_SUFFIX_CANDIDATES = ["", "m", "c", ".a", "pro", "_i"]

STRATEGY_CODE_MAP: Dict[str, str] = {
    "TREND_FOLLOW": "Trend Following Strategy",
    "EMA_CROSS": "EMA Crossover Strategy",
    "EMA21_PULLBACK": "EMA 21 Pullback Strategy",
    "SUPPORT_RESIST": "Support & Resistance Strategy",
    "BREAKOUT": "Breakout Strategy",
    "BREAK_RETEST": "Breakout Retest Strategy",
    "RSI_LEVEL": "RSI Strategy",
    "RSI_DIVERGENCE": "RSI Divergence Strategy",
    "FIB_618": "Fibonacci Retracement Strategy",
    "CONFLUENCE10": "Multi-Strategy Confluence Master",
}

LEGACY_STRATEGY_ALIASES: Dict[str, str] = {
    "EMA_RSI": "EMA 21 Pullback Strategy",
    "SMC_FVG": "Breakout Retest Strategy",
    "SMC_BOS": "Breakout Retest Strategy",
    "BB_ATR": "Breakout Strategy",
    "MTF_3TF": "Multi-Strategy Confluence Master",
    "MTF_H1_M15": "Multi-Strategy Confluence Master",
    "ICT_KILL": "Breakout Strategy",
    "FIB_GOLD": "Fibonacci Retracement Strategy",
    "MACD_DIV": "RSI Divergence Strategy",
    "SD_ZONE": "Support & Resistance Strategy",
    "EMA 20/50/200 + RSI Trend Pullback": "EMA 21 Pullback Strategy",
    "SMC Liquidity Sweep & FVG": "Breakout Retest Strategy",
    "Bollinger + ATR Volatility Breakout": "Breakout Strategy",
    "Multi-Timeframe Confluence (H1 + M15 + M5)": "Multi-Strategy Confluence Master",
    "ICT London/NY Killzone Breakout": "Breakout Strategy",
    "Fibonacci 0.618-0.786 Golden Zone": "Fibonacci Retracement Strategy",
    "MACD + Momentum Divergence Sniper": "RSI Divergence Strategy",
    "Supply & Demand Zone Rejection": "Support & Resistance Strategy",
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
    return "Multi-Strategy Confluence Master", "CONFLUENCE10"


def decode_strategy_from_comment(comment: str) -> str:
    txt = comment or ""
    for code, full_name in STRATEGY_CODE_MAP.items():
        if code in txt:
            return full_name
    for legacy_code, full_name in LEGACY_STRATEGY_ALIASES.items():
        if legacy_code in txt:
            return full_name
    return "Unknown strategy (manual/legacy comment)"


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

        self.sb: Client = create_client(supabase_url, supabase_key)

        login_str = os.getenv("EXNESS_MT5_LOGIN", "0").strip()
        self.mt5_login: int = int(login_str) if login_str.isdigit() else 0
        self.mt5_password: str = decrypt_secret_if_needed(os.getenv("EXNESS_MT5_PASSWORD", "").strip())
        self.mt5_server: str = os.getenv("EXNESS_MT5_SERVER", "").strip()
        if self.mt5_login != 475060612 or self.mt5_server != "Exness-MT5Trial15":
            raise PermissionError("Approved Demo identity mismatch: worker requires login 475060612 on Exness-MT5Trial15.")
        self.mt5_terminal_path: Optional[str] = os.getenv("EXNESS_MT5_PATH", "").strip() or None

        self.symbol_map: Dict[str, str] = {}
        self.day_anchor_date: str = ""
        self.day_start_equity: float = 0.0
        self.last_history_sync: float = 0.0
        self.last_local_strategy_scan: float = 0.0
        self.full_history_backfill_done: bool = False

    # -------------------------------------------------------------------------
    # Supabase Logging Helper
    # -------------------------------------------------------------------------
    def log_event(
        self,
        level: str,
        message: str,
        metadata: Optional[Dict[str, Any]] = None,
        source: str = "MT5_EXECUTOR",
    ) -> None:
        logger.info(f"[{source}:{level}] {message}")
        try:
            self.sb.table("worker_logs").insert(
                {
                    "source": source,
                    "level": level,
                    "message": message,
                    "metadata": metadata or {},
                }
            ).execute()
        except Exception as exc:
            logger.warning(f"Failed writing worker_log to Supabase: {exc}")

    # -------------------------------------------------------------------------
    # Mk Mentality Self-Learning: Active Mistake Rules & Auto Post-Mortem Engine
    # -------------------------------------------------------------------------
    def get_active_mk_rules(self) -> List[Dict[str, Any]]:
        try:
            resp = (
                self.sb.table("mk_mentality_lessons")
                .select("*")
                .eq("is_active_rule", True)
                .eq("result", "LOSS")
                .order("created_at", desc=True)
                .limit(60)
                .execute()
            )
            return resp.data or []
        except Exception as exc:
            logger.debug(f"mk_mentality_lessons lookup skipped: {exc}")
            return []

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
        utc_hour = datetime.now(timezone.utc).hour
        for rule in active_rules:
            sig = str(rule.get("mistake_signature", ""))
            rule_sym = str(rule.get("symbol", ""))
            rule_side = str(rule.get("side", ""))
            symbol_matches = rule_sym == symbol or sig.startswith("GLOBAL:")
            if not symbol_matches:
                continue

            if "REVIEW_REPEAT_AFTER_LOSS" in sig and rule_side == direction and str(rule.get("strategy_used", "")) == strategy_name:
                created_at = rule.get("created_at")
                try:
                    created_dt = datetime.fromisoformat(str(created_at).replace("Z", "+00:00"))
                    if datetime.now(timezone.utc) - created_dt.astimezone(timezone.utc) < timedelta(hours=24):
                        return rule
                except Exception:
                    pass

            if "COUNTER_TREND_WEAK_RSI" in sig and rule_side == direction:
                counter_buy = direction == "BUY" and (ema20 < ema50 or rsi14 < 45.0 or rsi14 > 69.0)
                counter_sell = direction == "SELL" and (ema20 > ema50 or rsi14 > 55.0 or rsi14 < 31.0)
                if counter_buy or counter_sell:
                    return rule

            if "OVEREXTENDED_BB_CHASE" in sig and rule_side == direction:
                if "Bollinger" in strategy_name and (
                    (direction == "BUY" and rsi14 > 66.0) or (direction == "SELL" and rsi14 < 34.0)
                ):
                    return rule

            if "DEAD_ZONE_SESSION_TRAP" in sig and utc_hour in (21, 22, 23):
                return rule

            if "LOW_CONFLUENCE_RANGE" in sig and confluence_count < 3:
                return rule

        return None

    def build_mk_post_mortem(self, closed_row: Dict[str, Any]) -> Dict[str, Any]:
        symbol = str(closed_row["symbol"])
        side = str(closed_row["side"])
        strategy = str(closed_row.get("strategy_used") or "Unknown strategy (legacy MT5 comment)")
        pnl = float(closed_row.get("pnl_usd", 0.0))
        result_label = str(closed_row.get("result") or ("WIN" if pnl > 0 else "LOSS"))
        is_win = result_label == "WIN" or pnl > 0
        is_breakeven = result_label == "BREAKEVEN" or pnl == 0
        recorded_reason = str(closed_row.get("close_reason") or "MT5 close trigger not recorded")
        reason = (
            f"{result_label}: {symbol} {side} {pnl:+.2f} USD; entry {closed_row.get('entry_price')} "
            f"and exit {closed_row.get('close_price')}. Recorded MT5 close reason: {recorded_reason}. "
            "Price-action/news context is not available in the stored deal, so no such cause is asserted."
        )
        safe_strategy = re.sub(r"[^A-Z0-9]+", "_", strategy.upper())[:48] or "UNKNOWN"
        if is_breakeven:
            signature = f"{symbol}:{side}:BREAKEVEN_REVIEW_ONLY"
            future_rule = (
                f"No win/loss edge is established by this break-even {symbol} {side} {strategy} trade. Require a fresh "
                "completed-candle setup, at least 5/9 aligned strategies, Mk clearance, and an unchanged hard stop; do not increase risk to force a result."
            )
        elif is_win:
            signature = f"{symbol}:{side}:WIN_REVIEW_ONLY"
            future_rule = f"Winning record only: retain the {strategy} plan and original risk limits; past result is not a predictive guarantee."
        else:
            signature = f"{symbol}:{side}:REVIEW_REPEAT_AFTER_LOSS:{safe_strategy}"
            future_rule = (
                f"For 24 hours, pause another {symbol} {side} {strategy} entry. Afterward require a fresh completed-candle setup, "
                "the full 5/9 independent-strategy agreement, and the original hard stop; never widen risk."
            )
        return {
            "trade_id": int(closed_row["ticket"]),
            "symbol": symbol,
            "side": side,
            "strategy_used": strategy,
            "result": "WIN" if is_win else "BREAKEVEN" if is_breakeven else "LOSS",
            "pnl": pnl,
            "reason_why": reason,
            "future_rule": future_rule,
            "mistake_signature": signature,
            "is_active_rule": not is_win and not is_breakeven,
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

        init_kwargs: Dict[str, Any] = {}
        if self.mt5_login and self.mt5_password and self.mt5_server:
            init_kwargs = {
                "login": self.mt5_login,
                "password": self.mt5_password,
                "server": self.mt5_server,
            }

        initialized = (
            mt5.initialize(self.mt5_terminal_path, **init_kwargs)
            if self.mt5_terminal_path
            else mt5.initialize(**init_kwargs)
        )

        if not initialized:
            err = mt5.last_error()
            logger.error(f"MT5 initialize() failed: {err}")
            return False

        acct = mt5.account_info()
        if acct is None:
            logger.error("mt5.account_info() returned None.")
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
        if int(acct.login) != 475060612 or str(acct.server).strip() != "Exness-MT5Trial15":
            msg = f"CRITICAL IDENTITY HALT: Connected account #{acct.login} on {acct.server}; expected approved Demo only."
            self.log_event("CRITICAL", msg, {"login": acct.login, "server": acct.server})
            mt5.shutdown()
            sys.exit(1)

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
            resp = (
                self.sb.table("trade_history")
                .select("strategy_used,close_reason,pnl_usd,result")
                .order("closed_at", desc=True)
                .limit(250)
                .execute()
            )
            stats: Dict[str, Dict[str, float]] = {
                name: {"wins": 0.0, "total": 0.0, "pnl": 0.0}
                for name in STRATEGY_CODE_MAP.values()
            }
            for row in resp.data or []:
                raw_s = str(row.get("strategy_used") or row.get("close_reason") or "")
                resolved = LEGACY_STRATEGY_ALIASES.get(raw_s, raw_s)
                if resolved not in stats:
                    resolved = decode_strategy_from_comment(raw_s)
                if resolved not in stats:
                    continue  # Preserve unknown/manual trades without falsely crediting a strategy.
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
    # Native MT5 10-Strategy Forex Scanner (Runs every 60s on MT5)
    # Evaluates nine independent rules plus the Master confluence gate.
    # -------------------------------------------------------------------------
    def scan_mt5_multi_strategy_signals(self) -> None:
        now_dt = datetime.now(timezone.utc)
        now_iso = now_dt.isoformat()
        utc_hour = now_dt.hour
        in_killzone = (7 <= utc_hour <= 11) or (12 <= utc_hour <= 16)

        generated_rows: List[Dict[str, Any]] = []
        active_mk_rules = self.get_active_mk_rules()
        priority_weights = self.get_strategy_priority_weights()

        for base_sym, mt5_sym in self.symbol_map.items():
            sym_info = mt5.symbol_info(mt5_sym)
            if sym_info is None:
                continue
            digits = sym_info.digits

            # Start at bar 1 to use completed candles only (bar 0 is still forming).
            m5_rates = mt5.copy_rates_from_pos(mt5_sym, mt5.TIMEFRAME_M5, 1, 220)
            m15_rates = mt5.copy_rates_from_pos(mt5_sym, mt5.TIMEFRAME_M15, 1, 220)
            h1_rates = mt5.copy_rates_from_pos(mt5_sym, mt5.TIMEFRAME_H1, 1, 220)
            if (
                m5_rates is None
                or m15_rates is None
                or h1_rates is None
                or len(m5_rates) < 205
                or len(m15_rates) < 205
                or len(h1_rates) < 205
            ):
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

            votes: List[Tuple[str, str, str, int, str]] = []  # strategy name, code, side, score, evidence

            def add_vote(code: str, direction_vote: str, raw_score: int, detail: str) -> None:
                full_name = STRATEGY_CODE_MAP[code]
                weight = priority_weights.get(full_name, 1.0)
                weighted = min(99, max(40, int(round(raw_score * weight))))
                votes.append((full_name, code, direction_vote, weighted, detail))

            ema21_series = calc_ema_series(m15_closes, 21)
            ema50_series = calc_ema_series(m15_closes, 50)
            ema200_series = calc_ema_series(m15_closes, 200)
            ema21 = ema21_series[-1]
            ema50 = ema50_series[-1]
            ema200 = ema200_series[-1]
            atr14 = max(atr14, sym_info.point * 20)
            last_open, last_high, last_low, last_close = m15_opens[-1], m15_highs[-1], m15_lows[-1], m15_closes[-1]
            prev_close = m15_closes[-2]
            candle_body = abs(last_close - last_open)
            bullish_candle = last_close > last_open and last_close > (last_high + last_low) / 2.0
            bearish_candle = last_close < last_open and last_close < (last_high + last_low) / 2.0
            prior_highs, prior_lows = m15_highs[-51:-1], m15_lows[-51:-1]
            support, resistance = min(prior_lows), max(prior_highs)

            # 1. Trend Following: require successive local swing HH/HL or LH/LL.
            pivot_highs: List[float] = []
            pivot_lows: List[float] = []
            for i in range(max(1, len(m15_rates) - 40), len(m15_rates) - 1):
                if m15_highs[i] >= m15_highs[i - 1] and m15_highs[i] > m15_highs[i + 1]:
                    pivot_highs.append(m15_highs[i])
                if m15_lows[i] <= m15_lows[i - 1] and m15_lows[i] < m15_lows[i + 1]:
                    pivot_lows.append(m15_lows[i])
            higher_structure = len(pivot_highs) >= 2 and len(pivot_lows) >= 2 and pivot_highs[-1] > pivot_highs[-2] and pivot_lows[-1] > pivot_lows[-2]
            lower_structure = len(pivot_highs) >= 2 and len(pivot_lows) >= 2 and pivot_highs[-1] < pivot_highs[-2] and pivot_lows[-1] < pivot_lows[-2]
            if higher_structure:
                add_vote("TREND_FOLLOW", "BUY", 88, "Confirmed higher-high/higher-low structure; structural SL below swing low.")
            elif lower_structure:
                add_vote("TREND_FOLLOW", "SELL", 88, "Confirmed lower-high/lower-low structure; structural SL above swing high.")

            # 2. EMA 21/50 crossover plus completed-candle close beyond both EMAs.
            crossed_up = ema21_series[-2] <= ema50_series[-2] and ema21 > ema50 and last_close > ema21 and last_close > ema50
            crossed_down = ema21_series[-2] >= ema50_series[-2] and ema21 < ema50 and last_close < ema21 and last_close < ema50
            if crossed_up:
                add_vote("EMA_CROSS", "BUY", 87, "EMA21 crossed above EMA50; completed candle closed above both.")
            elif crossed_down:
                add_vote("EMA_CROSS", "SELL", 87, "EMA21 crossed below EMA50; completed candle closed below both.")

            # 3. Strong trend pullback to EMA21 with a directional rejection candle.
            up_trend = ema21 > ema50 > ema200 and ema21 > ema21_series[-5]
            down_trend = ema21 < ema50 < ema200 and ema21 < ema21_series[-5]
            pullback_buy = up_trend and min(m15_lows[-6:]) <= ema21 + atr14 * 0.20 and bullish_candle and last_close > ema21
            pullback_sell = down_trend and max(m15_highs[-6:]) >= ema21 - atr14 * 0.20 and bearish_candle and last_close < ema21
            if pullback_buy:
                add_vote("EMA21_PULLBACK", "BUY", 89, "EMA21 trend pullback held; bullish rejection candle closed above EMA21.")
            elif pullback_sell:
                add_vote("EMA21_PULLBACK", "SELL", 89, "EMA21 trend pullback rejected; bearish candle closed below EMA21.")

            # 4. Support/resistance zone bounce/rejection plus candle close confirmation.
            sr_buy = last_low <= support + atr14 * 0.30 and last_close > support + atr14 * 0.10 and bullish_candle
            sr_sell = last_high >= resistance - atr14 * 0.30 and last_close < resistance - atr14 * 0.10 and bearish_candle
            if sr_buy:
                add_vote("SUPPORT_RESIST", "BUY", 86, f"Bullish S/R bounce confirmed at support {support:.{digits}f}.")
            elif sr_sell:
                add_vote("SUPPORT_RESIST", "SELL", 86, f"Bearish S/R rejection confirmed at resistance {resistance:.{digits}f}.")

            # 5. Breakout only on a completed body close outside the prior range; wick-only is ignored.
            if last_close > resistance and last_open <= resistance and candle_body >= atr14 * 0.25:
                add_vote("BREAKOUT", "BUY", 87, f"Full candle close above resistance {resistance:.{digits}f}; wick-only break rejected.")
            elif last_close < support and last_open >= support and candle_body >= atr14 * 0.25:
                add_vote("BREAKOUT", "SELL", 87, f"Full candle close below support {support:.{digits}f}; wick-only break rejected.")

            # 6. Range -> breakout -> retest -> reaction confirmation.
            range_high, range_low = max(m15_highs[-45:-8]), min(m15_lows[-45:-8])
            interim_indices = range(len(m15_closes) - 8, len(m15_closes) - 1)
            previous_up_break = any(m15_closes[i] > range_high and m15_closes[i - 1] <= range_high for i in interim_indices)
            previous_down_break = any(m15_closes[i] < range_low and m15_closes[i - 1] >= range_low for i in interim_indices)
            retest_buy = previous_up_break and last_low <= range_high + atr14 * 0.20 and last_close > range_high and bullish_candle
            retest_sell = previous_down_break and last_high >= range_low - atr14 * 0.20 and last_close < range_low and bearish_candle
            if retest_buy:
                add_vote("BREAK_RETEST", "BUY", 90, "Range breakout held on retest; bullish reaction close confirmed.")
            elif retest_sell:
                add_vote("BREAK_RETEST", "SELL", 90, "Range breakdown held on retest; bearish reaction close confirmed.")

            # 7. RSI14 extreme must coincide with a support/resistance candle confirmation.
            if rsi14 < 30 and last_low <= support + atr14 * 0.35 and bullish_candle:
                add_vote("RSI_LEVEL", "BUY", 85, f"RSI14 {rsi14:.1f}<30 + support + bullish close confirmation.")
            elif rsi14 > 70 and last_high >= resistance - atr14 * 0.35 and bearish_candle:
                add_vote("RSI_LEVEL", "SELL", 85, f"RSI14 {rsi14:.1f}>70 + resistance + bearish close confirmation.")

            # 8. Regular/hidden RSI divergence; compare extrema in two adjacent 13-bar windows.
            low_a, low_b = max(0, len(m15_lows) - 26), len(m15_lows) - 13
            def min_index(start_i: int, end_i: int) -> int:
                return min(range(start_i, end_i), key=lambda i: m15_lows[i])
            def max_index(start_i: int, end_i: int) -> int:
                return max(range(start_i, end_i), key=lambda i: m15_highs[i])
            prior_low_i, recent_low_i = min_index(low_a, low_b), min_index(low_b, len(m15_lows))
            prior_high_i, recent_high_i = max_index(low_a, low_b), max_index(low_b, len(m15_highs))
            rsi_prior_low, rsi_recent_low = calc_rsi_14(m15_closes[:prior_low_i + 1]), calc_rsi_14(m15_closes[:recent_low_i + 1])
            rsi_prior_high, rsi_recent_high = calc_rsi_14(m15_closes[:prior_high_i + 1]), calc_rsi_14(m15_closes[:recent_high_i + 1])
            bull_regular = m15_lows[recent_low_i] < m15_lows[prior_low_i] and rsi_recent_low > rsi_prior_low
            bear_regular = m15_highs[recent_high_i] > m15_highs[prior_high_i] and rsi_recent_high < rsi_prior_high
            bull_hidden = m15_lows[recent_low_i] > m15_lows[prior_low_i] and rsi_recent_low < rsi_prior_low and up_trend
            bear_hidden = m15_highs[recent_high_i] < m15_highs[prior_high_i] and rsi_recent_high > rsi_prior_high and down_trend
            if (bull_regular or bull_hidden) and bullish_candle:
                div_kind = "regular bullish price LL / RSI HL" if bull_regular else "hidden bullish price HL / RSI LL"
                add_vote("RSI_DIVERGENCE", "BUY", 88, f"{div_kind}; bullish candle confirmation.")
            elif (bear_regular or bear_hidden) and bearish_candle:
                div_kind = "regular bearish price HH / RSI LH" if bear_regular else "hidden bearish price LH / RSI HH"
                add_vote("RSI_DIVERGENCE", "SELL", 88, f"{div_kind}; bearish candle confirmation.")

            # 9. Fibonacci 61.8% pullback of the latest directional swing; target 3R.
            fib_window_start = max(0, len(m15_lows) - 55)
            fib_high, fib_low = max(m15_highs[fib_window_start:-1]), min(m15_lows[fib_window_start:-1])
            fib_high_i = max(i for i in range(fib_window_start, len(m15_highs) - 1) if m15_highs[i] == fib_high)
            fib_low_i = max(i for i in range(fib_window_start, len(m15_lows) - 1) if m15_lows[i] == fib_low)
            fib_span = max(fib_high - fib_low, atr14)
            bull_618, bear_618 = fib_high - fib_span * 0.618, fib_low + fib_span * 0.618
            fib_buy = fib_low_i < fib_high_i and abs(last_low - bull_618) <= atr14 * 0.35 and last_close > bull_618 and bullish_candle
            fib_sell = fib_high_i < fib_low_i and abs(last_high - bear_618) <= atr14 * 0.35 and last_close < bear_618 and bearish_candle
            if fib_buy:
                add_vote("FIB_618", "BUY", 90, f"Up-swing 61.8% pullback ({bull_618:.{digits}f}) reclaimed; target >=3R.")
            elif fib_sell:
                add_vote("FIB_618", "SELL", 90, f"Down-swing 61.8% pullback ({bear_618:.{digits}f}) rejected; target >=3R.")

            buy_votes = [v for v in votes if v[2] == "BUY"]
            sell_votes = [v for v in votes if v[2] == "SELL"]
            if len(buy_votes) >= MIN_CONFLUENCE_COUNT and len(buy_votes) > len(sell_votes):
                direction, aligned = "BUY", buy_votes
            elif len(sell_votes) >= MIN_CONFLUENCE_COUNT and len(sell_votes) > len(buy_votes):
                direction, aligned = "SELL", sell_votes
            else:
                continue

            aligned.sort(key=lambda vote: vote[3], reverse=True)
            winner_name, winner_code, _, top_score, _ = aligned[0]
            confidence_bonus = 8 if len(aligned) >= 7 else 5 if len(aligned) >= 6 else 0
            confidence = min(98, int(sum(v[3] for v in aligned) / len(aligned)) + confidence_bonus)
            if confidence < MIN_SIGNAL_CONFIDENCE:
                continue

            confluence_count = len(aligned) + 1  # Include the Master approval vote.
            votes.append((STRATEGY_CODE_MAP["CONFLUENCE10"], "CONFLUENCE10", direction, min(99, confidence), f"Master gate passed: {len(aligned)}/9 independent signals agree {direction}."))
            sl_buffer = atr14 * 0.10
            swing_sl = min(m15_lows[-12:]) - sl_buffer if direction == "BUY" else max(m15_highs[-12:]) + sl_buffer
            min_sl = entry - atr14 * 0.8 if direction == "BUY" else entry + atr14 * 0.8
            sl_price = round(min(swing_sl, min_sl) if direction == "BUY" else max(swing_sl, min_sl), digits)
            risk_distance = max(abs(entry - sl_price), atr14 * 0.8)
            rr_multiple = 3 if any(v[1] == "FIB_618" for v in aligned) else 2
            tp_price = round(entry + risk_distance * rr_multiple if direction == "BUY" else entry - risk_distance * rr_multiple, digits)
            rationale = (
                f"[Multi-Strategy Confluence Master: {len(aligned)}/9 independent + master | {confluence_count}/10] Lead: {winner_name}. "
                + " + ".join(f"{v[1]}({v[3]}%)" for v in aligned)
                + f". Evidence: {aligned[0][4]}"
            )

            matched_mk = self.check_mk_mentality_blocker(
                symbol=base_sym,
                direction=direction,
                rsi14=rsi14,
                ema20=ema20,
                ema50=ema50,
                confluence_count=confluence_count,
                strategy_name=winner_name,
                active_rules=active_mk_rules,
            )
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
                    "risk_reward": f"1:{rr_multiple}",
                    "confidence_score": confidence,
                    "strategy_used": winner_name,
                    "confluence_count": confluence_count,
                    "rationale": rationale,
                    "status": signal_status,
                }
            )

        if generated_rows:
            try:
                self.sb.table("signals").insert(generated_rows).execute()
            except Exception:
                # Backward-compatible insert if optional columns not yet added in Supabase
                compat = [
                    {k: v for k, v in row.items() if k not in ("strategy_used", "confluence_count")}
                    for row in generated_rows
                ]
                self.sb.table("signals").insert(compat).execute()

            self.sb.table("worker_control").update({"ai_last_scan_at": now_iso}).eq("id", 1).execute()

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
    # Execute Pending AI Signals (>=5/9 independent + Master + Mk Shield + risk-based SL/TP)
    # -------------------------------------------------------------------------
    def process_pending_signals(self, equity: float, risk_pct: float) -> None:
        cutoff = (datetime.now(timezone.utc) - timedelta(minutes=6)).isoformat()
        resp = (
            self.sb.table("signals")
            .select("*")
            .eq("status", "PENDING")
            .gte("created_at", cutoff)
            .order("confidence_score", desc=True)
            .limit(6)
            .execute()
        )
        signals: List[Dict[str, Any]] = resp.data or []
        if not signals:
            return

        open_positions = mt5.positions_get() or []
        open_symbols = {p.symbol for p in open_positions}
        active_mk_rules = self.get_active_mk_rules()

        for sig in signals:
            sig_id = sig["id"]
            base_symbol = sig["symbol"]
            direction = sig["direction"]
            confidence = int(sig.get("confidence_score", 0))
            confluence = int(sig.get("confluence_count") or MIN_CONFLUENCE_COUNT)
            strategy_name, strategy_code = extract_strategy_from_signal(sig)

            if direction not in ("BUY", "SELL") or confidence < MIN_SIGNAL_CONFIDENCE or confluence < MIN_CONFLUENCE_COUNT + 1 or "Multi-Strategy Confluence Master" not in str(sig.get("rationale") or ""):
                self.sb.table("signals").update({"status": "SKIPPED"}).eq("id", sig_id).execute()
                continue

            # Self-Learning Pre-Execution Gate: Check Mk Mentality Active Mistake Rules
            matched_mk = self.check_mk_mentality_blocker(
                symbol=base_symbol,
                direction=direction,
                rsi14=float(sig.get("rsi_14") or 50.0),
                ema20=float(sig.get("ema_20") or 0.0),
                ema50=float(sig.get("ema_50") or 0.0),
                confluence_count=confluence,
                strategy_name=strategy_name,
                active_rules=active_mk_rules,
            )
            if matched_mk is not None:
                sig_tag = matched_mk.get("mistake_signature", "PAST_MISTAKE")
                self.sb.table("signals").update({"status": "FILTERED"}).eq("id", sig_id).execute()
                self.log_event(
                    "WARN",
                    f"Blocked by Mk Mentality: avoiding past mistake [{sig_tag}] on {base_symbol} {direction}",
                    {"signal_id": sig_id, "symbol": base_symbol, "mistake_signature": sig_tag},
                    source="MK_MENTALITY",
                )
                continue

            mt5_symbol = self.symbol_map.get(base_symbol)
            if not mt5_symbol:
                self.sb.table("signals").update({"status": "REJECTED"}).eq("id", sig_id).execute()
                continue

            if mt5_symbol in open_symbols:
                self.sb.table("signals").update({"status": "SKIPPED"}).eq("id", sig_id).execute()
                continue

            # Re-verify Demo Lock immediately prior to order_send
            acct = mt5.account_info()
            if acct is None or acct.trade_mode != mt5.ACCOUNT_TRADE_MODE_DEMO or int(acct.login) != 475060612 or str(acct.server).strip() != "Exness-MT5Trial15":
                raise PermissionError("ABORTED ORDER: connected MT5 account is not the approved Exness Demo identity.")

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
                self.sb.table("signals").update({"status": "REJECTED"}).eq("id", sig_id).execute()
                continue

            digits = sym_info.digits
            final_sl = round(live_price - sl_dist if direction == "BUY" else live_price + sl_dist, digits)
            final_tp = round(live_price + tp_dist if direction == "BUY" else live_price - tp_dist, digits)

            lots = self.calculate_lot_size(mt5_symbol, equity, live_price, final_sl, risk_pct)
            order_type = mt5.ORDER_TYPE_BUY if direction == "BUY" else mt5.ORDER_TYPE_SELL

            # Embed winning strategy code in MT5 order comment (max 31 chars) so closed deals retain exact Strategy Used
            mt5_comment = f"AI|{strategy_code}|{confidence}"[:30]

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
                self.sb.table("signals").update(
                    {
                        "status": "EXECUTED",
                        "mt5_ticket": result.order,
                        "executed_at": datetime.now(timezone.utc).isoformat(),
                    }
                ).eq("id", sig_id).execute()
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
                self.sb.table("signals").update({"status": "REJECTED"}).eq("id", sig_id).execute()
                self.log_event("WARN", f"Order rejected on {mt5_symbol}: {comment}")

    # -------------------------------------------------------------------------
    # Sync Live Positions & Durable Closed Deal History (with Entry, Exit, SL, TP, Strategy)
    # -------------------------------------------------------------------------
    def sync_positions_and_telemetry(self) -> None:
        acct = mt5.account_info()
        if acct is None:
            return

        if acct.trade_mode != mt5.ACCOUNT_TRADE_MODE_DEMO or int(acct.login) != 475060612 or str(acct.server).strip() != "Exness-MT5Trial15":
            self.log_event("CRITICAL", "Wrong or non-demo account detected mid-loop! Shutting down.", {"login": acct.login, "server": acct.server})
            mt5.shutdown()
            sys.exit(1)

        ctrl_resp = self.sb.table("worker_control").select("*").eq("id", 1).single().execute()
        ctrl = ctrl_resp.data or {}

        ai_running = bool(ctrl.get("ai_worker_running", True))
        emergency_close = bool(ctrl.get("emergency_close_all", False))
        risk_pct = float(ctrl.get("risk_per_trade_pct", RISK_PER_TRADE_DEFAULT))
        max_daily_loss_pct = float(ctrl.get("max_daily_loss_pct", MAX_DAILY_LOSS_DEFAULT))

        if emergency_close:
            self.close_all_positions("DASHBOARD_EMERGENCY_KILL")
            self.sb.table("worker_control").update(
                {"emergency_close_all": False, "ai_worker_running": False}
            ).eq("id", 1).execute()
            ai_running = False

        breaker_tripped, pnl_usd, pnl_pct = self.check_daily_circuit_breaker(
            acct.equity, acct.balance, max_daily_loss_pct
        )
        if breaker_tripped and ai_running:
            self.close_all_positions("5PCT_DAILY_CIRCUIT_BREAKER")
            ai_running = False
            self.sb.table("worker_control").update(
                {"ai_worker_running": False, "circuit_breaker_tripped": True}
            ).eq("id", 1).execute()
            self.log_event(
                "CRITICAL",
                f"5% DAILY MAX LOSS CIRCUIT BREAKER TRIPPED ({pnl_pct}%). Trading paused for UTC day.",
                {"pnl_usd": pnl_usd, "pnl_pct": pnl_pct},
            )

        # Sync Live Open Positions
        mt5_positions = mt5.positions_get() or []
        now_iso = datetime.now(timezone.utc).isoformat()
        reverse_map = {v: k for k, v in self.symbol_map.items()}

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
            # The existing open_positions dashboard sync remains unchanged for all positions.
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
                    "rule_compliance": bool(confidence >= MIN_SIGNAL_CONFIDENCE and rr_ok and not strategy_used.startswith("Unknown strategy")),
                    "rule_followed": bool(confidence >= MIN_SIGNAL_CONFIDENCE and rr_ok and not strategy_used.startswith("Unknown strategy")),
                    "ai_lesson": "Open trade: follow the predefined stop-loss, take-profit and risk plan; do not widen risk.",
                    "why_taken": f"Automated MT5 entry via {strategy_used}",
                    "opened_at": datetime.fromtimestamp(p.time, tz=timezone.utc).isoformat(),
                    "closed_at": None,
                    "updated_at": now_iso,
                })

        if live_rows:
            self.sb.table("open_positions").upsert(live_rows, on_conflict="ticket").execute()
        if journal_open_rows:
            self.sb.table("mk_trading_journal").upsert(journal_open_rows, on_conflict="position_id").execute()

        existing_resp = self.sb.table("open_positions").select("ticket").execute()
        for row in existing_resp.data or []:
            if int(row["ticket"]) not in live_tickets:
                self.sb.table("open_positions").delete().eq("ticket", row["ticket"]).execute()

        # Sync 35-Day Closed History (Daily / Weekly / Monthly Analytics Ready)
        win_rate_pct = float(ctrl.get("win_rate_pct", 0.0))
        if time.time() - self.last_history_sync >= 15.0:
            win_rate_pct = self.sync_closed_history(acct.balance)
            self.last_history_sync = time.time()

        # Update Account Telemetry Heartbeat
        self.sb.table("worker_control").update(
            {
                "demo_mode_locked": True,
                "account_login": f"Exness-MT5Trial15 #{acct.login}",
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
            }
        ).eq("id", 1).execute()

        # Run 60s Native MT5 10-Strategy Confluence Scan + Execute Pending Signals
        if ai_running and not breaker_tripped:
            if time.time() - self.last_local_strategy_scan >= LOCAL_SCAN_INTERVAL_SECONDS:
                self.scan_mt5_multi_strategy_signals()
                self.last_local_strategy_scan = time.time()
            self.process_pending_signals(float(acct.equity), risk_pct)

    def sync_closed_history(self, balance: float) -> float:
        full_backfill = not self.full_history_backfill_done
        start = datetime(2000, 1, 1, tzinfo=timezone.utc) if full_backfill else datetime.now(timezone.utc) - timedelta(days=35)
        end = datetime.now(timezone.utc) + timedelta(minutes=5)
        deals_raw = mt5.history_deals_get(start, end)
        if deals_raw is None:
            logger.warning("MT5 history query returned None; preserving retry state and existing durable rows.")
            return 0.0
        deals = list(deals_raw)
        orders = mt5.history_orders_get(start, end) or []
        reverse_map = {v: k for k, v in self.symbol_map.items()}

        # Index entry deals & historical orders by position_id so Entry Price, SL, TP & Strategy are accurate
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
        exit_entries = {getattr(mt5, "DEAL_ENTRY_OUT", -100), getattr(mt5, "DEAL_ENTRY_OUT_BY", -101)}
        for d in deals:
            if d.entry not in exit_entries:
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

            reason_code = int(getattr(d, "reason", -1))
            reason_labels = {
                getattr(mt5, "DEAL_REASON_TP", -1001): "MT5 reports take-profit closure",
                getattr(mt5, "DEAL_REASON_SL", -1002): "MT5 reports stop-loss closure",
                getattr(mt5, "DEAL_REASON_SO", -1003): "MT5 reports stop-out closure",
                getattr(mt5, "DEAL_REASON_EXPERT", -1004): "MT5 reports Expert/EA closure",
                getattr(mt5, "DEAL_REASON_CLIENT", -1005): "MT5 reports client/manual closure",
                getattr(mt5, "DEAL_REASON_MOBILE", -1006): "MT5 reports mobile-app closure",
                getattr(mt5, "DEAL_REASON_WEB", -1007): "MT5 reports web-terminal closure",
            }
            factual_close_reason = reason_labels.get(reason_code, f"MT5 close reason code {reason_code}; broker comment: {str(d.comment or 'not provided')[:100]}")
            reason_label = f"{factual_close_reason} | Strategy: {strategy_used}"
            confidence = 0
            try:
                comment_parts = str(in_comment or "").split("|")
                confidence = int(comment_parts[-1]) if len(comment_parts) >= 3 else 0
            except (TypeError, ValueError):
                confidence = 0
            rr_ok = bool(sl_val and tp_val and abs(float(tp_val) - entry_px) >= abs(entry_px - float(sl_val)) * 1.99)
            rule_compliance = bool(confidence >= MIN_SIGNAL_CONFIDENCE and rr_ok and not strategy_used.startswith("Unknown strategy"))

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
                    "close_reason": reason_label,
                    "close_reason_type": reason_code,
                    "opened_at": opened_dt,
                    "closed_at": datetime.fromtimestamp(d.time, tz=timezone.utc).isoformat(),
                }
            )

        # Persist every close deal independently by unique MT5 deal ticket; no delete/reset path exists.
        sync_complete = True
        history_columns = (
            "ticket", "symbol", "side", "volume", "entry_price", "close_price", "stop_loss",
            "take_profit", "pnl_usd", "pnl_pct", "result", "strategy_used", "close_reason", "opened_at", "closed_at",
        )
        for offset in range(0, len(closed_rows), 200):
            db_batch = [{key: row.get(key) for key in history_columns} for row in closed_rows[offset:offset + 200]]
            if not db_batch:
                continue
            try:
                self.sb.table("trade_history").upsert(db_batch, on_conflict="ticket").execute()
            except Exception as history_exc:
                logger.exception(f"Durable trade_history upsert failed; full history scan will retry: {history_exc}")
                sync_complete = False
                break

        eligible_lessons = list(closed_rows)
        if sync_complete:
            try:
                for offset in range(0, len(eligible_lessons), 200):
                    lesson_batch = eligible_lessons[offset:offset + 200]
                    trade_ids = [int(row["ticket"]) for row in lesson_batch]
                    existing_resp = self.sb.table("mk_mentality_lessons").select("trade_id").in_("trade_id", trade_ids).execute()
                    existing_ids = {int(item["trade_id"]) for item in (existing_resp.data or [])}
                    new_lessons = [self.build_mk_post_mortem(row) for row in lesson_batch if int(row["ticket"]) not in existing_ids]
                    if new_lessons:
                        self.sb.table("mk_mentality_lessons").upsert(new_lessons, on_conflict="trade_id").execute()
                        self.log_event(
                            "INFO",
                            f"Mk Mentality recorded {len(new_lessons)} evidence-based closed-trade review(s); armed {sum(1 for item in new_lessons if item['result'] == 'LOSS')} time-limited loss guard(s).",
                            {"analyzed": len(new_lessons)}, source="MK_MENTALITY",
                        )
            except Exception as mk_exc:
                logger.exception(f"Mk Mentality lesson persistence failed; historical backfill will retry: {mk_exc}")
                sync_complete = False

        # mk_trading_journal has one durable row per MT5 position_id. Aggregate partial exits for a
        # fully closed position, while trade_history above retains every individual close deal.
        if sync_complete and closed_rows:
            try:
                open_ids = {int(getattr(pos, "ticket", 0) or 0) for pos in (mt5.positions_get() or [])}
                by_position: Dict[int, List[Dict[str, Any]]] = {}
                for row in closed_rows:
                    position_id = int(row.get("position_id") or row["ticket"])
                    by_position.setdefault(position_id, []).append(row)
                journal_rows: List[Dict[str, Any]] = []
                for position_id, position_rows in by_position.items():
                    if position_id in open_ids:
                        continue
                    ordered = sorted(position_rows, key=lambda row: row["closed_at"])
                    last_row = ordered[-1]
                    total_volume = sum(float(row.get("volume") or 0) for row in ordered)
                    weighted_exit = (sum(float(row["close_price"]) * float(row.get("volume") or 0) for row in ordered) / total_volume) if total_volume else float(last_row["close_price"])
                    total_pnl = round(sum(float(row.get("pnl_usd") or 0) for row in ordered), 2)
                    aggregate_result = "WIN" if total_pnl > 0 else "LOSS" if total_pnl < 0 else "BREAKEVEN"
                    lesson = self.build_mk_post_mortem({**last_row, "result": aggregate_result, "pnl_usd": total_pnl}) if aggregate_result in ("WIN", "LOSS") else None
                    reason_text = " | ".join(dict.fromkeys(str(row.get("close_reason") or "MT5 close trigger not recorded") for row in ordered))
                    journal_rows.append({
                        "position_id": position_id,
                        "ticket": int(last_row["ticket"]),
                        "entry_ticket": int(ordered[0].get("entry_ticket") or 0),
                        "close_ticket": int(last_row["ticket"]),
                        "symbol": last_row["symbol"], "side": last_row["side"],
                        "volume": total_volume, "position_size": total_volume,
                        "entry_price": float(ordered[0]["entry_price"]), "exit_price": weighted_exit,
                        "stop_loss": last_row.get("stop_loss"), "take_profit": last_row.get("take_profit"),
                        "strategy_used": last_row.get("strategy_used") or "Unknown strategy (legacy MT5 comment)",
                        "pnl_usd": total_pnl, "result": aggregate_result,
                        "rule_compliance": all(bool(row.get("rule_compliance")) for row in ordered),
                        "rule_followed": all(bool(row.get("rule_compliance")) for row in ordered),
                        "why_taken": f"MT5 entry strategy: {last_row.get('strategy_used') or 'unknown'}. Recorded close evidence: {reason_text}",
                        "ai_lesson": (f"{lesson['reason_why']} Prevention: {lesson['future_rule']}" if lesson else "Break-even position; no win/loss lesson generated."),
                        "opened_at": ordered[0]["opened_at"], "closed_at": last_row["closed_at"],
                        "updated_at": datetime.now(timezone.utc).isoformat(),
                    })
                for offset in range(0, len(journal_rows), 200):
                    self.sb.table("mk_trading_journal").upsert(journal_rows[offset:offset + 200], on_conflict="position_id").execute()
            except Exception as journal_exc:
                logger.exception(f"Automatic Mk trading journal sync failed; historical backfill will retry: {journal_exc}")
                sync_complete = False

        if full_backfill and sync_complete:
            self.full_history_backfill_done = True

        return round((wins / total) * 100.0, 1) if total > 0 else 0.0

    # -------------------------------------------------------------------------
    # Fault-Tolerant 24/7 Main Loop
    # -------------------------------------------------------------------------
    def run_forever(self) -> None:
        logger.info("Starting 24/7 Exness MT5 Multi-Strategy Demo Executor Loop (2s real-time sync)...")
        backoff = 2.0
        while True:
            try:
                if not self.ensure_mt5_connected():
                    logger.warning(f"MT5 unavailable — retrying in {backoff:.0f}s...")
                    time.sleep(backoff)
                    backoff = min(backoff * 1.5, 30.0)
                    continue

                backoff = 2.0
                self.sync_positions_and_telemetry()
                time.sleep(SYNC_INTERVAL_SECONDS)

            except KeyboardInterrupt:
                logger.info("Graceful shutdown requested by Owner.")
                if mt5 is not None:
                    mt5.shutdown()
                break
            except SystemExit:
                raise
            except Exception as exc:
                logger.exception(f"Recovered from transient worker exception: {exc}")
                time.sleep(5.0)


if __name__ == "__main__":
    worker = ExnessMT5Worker()
    worker.run_forever()
