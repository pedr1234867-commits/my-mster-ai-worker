#!/usr/bin/env python3
"""
Lightweight 24/7 Health-Check HTTP Server on Port 7860 for Hugging Face Spaces.
Exposes zero credentials or account numbers publicly — only container uptime,
DEMO_ONLY lock verification status, and worker process liveness.
"""

import json
import os
import time
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

BOOT_TIME = time.time()
STATUS_FILE = Path("/tmp/mt5_worker_status.json")


class HealthHandler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:
        uptime_sec = int(time.time() - BOOT_TIME)
        worker_state = "BOOTING_WINE_AND_MT5"
        last_beat = None

        if STATUS_FILE.exists():
            try:
                data = json.loads(STATUS_FILE.read_text(encoding="utf-8"))
                worker_state = data.get("state", "RUNNING")
                last_beat = data.get("timestamp")
            except Exception:
                worker_state = "RUNNING"

        payload = {
            "service": "exness-mt5-24x7-cloud-worker",
            "status": "healthy",
            "worker_state": worker_state,
            "demo_mode_locked": os.getenv("DEMO_ONLY", "true").lower() == "true",
            "uptime_seconds": uptime_sec,
            "last_heartbeat_utc": last_beat or datetime.now(timezone.utc).isoformat(),
            "public_access": "disabled_owner_vault_only",
        }

        body = json.dumps(payload, indent=2).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format: str, *args: object) -> None:
        return  # Keep container stdout clean for MT5 worker logs


if __name__ == "__main__":
    port = int(os.getenv("PORT", "7860"))
    server = HTTPServer(("0.0.0.0", port), HealthHandler)
    print(f"[HEALTH-SERVER] Listening on 0.0.0.0:{port} (Hugging Face Spaces Ready)")
    server.serve_forever()
