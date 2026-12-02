"""15-day recurring Windows Task Scheduler manager for the Live Guidelines Radar."""

from __future__ import annotations

import subprocess
import sys
from typing import Any

from .config import RADAR_INTERVAL_DAYS, ROOT_DIR

TASK_NAME = "BancoResidencia_LiveGuidelines_15d"


def build_task_command() -> str:
    python_exe = sys.executable
    return f'cmd /c "cd /d {ROOT_DIR} && "{python_exe}" -m live_guidelines radar"'


def install_schedule(start_time: str = "04:00", interval_days: int = RADAR_INTERVAL_DAYS) -> dict[str, Any]:
    """Register Windows Scheduled Task running every 15 days (discovery/staging only, NEVER auto-uploads)."""
    cmd = [
        "schtasks",
        "/Create",
        "/F",
        "/SC",
        "DAILY",
        "/MO",
        str(interval_days),
        "/ST",
        start_time,
        "/TN",
        TASK_NAME,
        "/TR",
        build_task_command(),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    return {
        "task_name": TASK_NAME,
        "interval_days": interval_days,
        "start_time": start_time,
        "command": build_task_command(),
        "ok": proc.returncode == 0,
        "stdout": proc.stdout.strip(),
        "stderr": proc.stderr.strip(),
    }


def query_schedule() -> dict[str, Any]:
    proc = subprocess.run(
        ["schtasks", "/Query", "/TN", TASK_NAME, "/FO", "LIST"],
        capture_output=True,
        text=True,
        check=False,
    )
    return {
        "task_name": TASK_NAME,
        "installed": proc.returncode == 0,
        "details": proc.stdout.strip() or proc.stderr.strip(),
    }


def uninstall_schedule() -> dict[str, Any]:
    proc = subprocess.run(
        ["schtasks", "/Delete", "/TN", TASK_NAME, "/F"],
        capture_output=True,
        text=True,
        check=False,
    )
    return {
        "task_name": TASK_NAME,
        "removed": proc.returncode == 0,
        "output": proc.stdout.strip() or proc.stderr.strip(),
    }
