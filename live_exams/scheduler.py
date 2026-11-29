"""30-day recurring Windows Task Scheduler manager for the Live Exams Engine."""

from __future__ import annotations

import subprocess
import sys
from typing import Any

from .config import ROOT_DIR

TASK_NAME = "BancoResidencia_LiveExams_30d"


def build_task_command() -> str:
    python_exe = sys.executable
    return f'cmd /c "cd /d {ROOT_DIR} && "{python_exe}" -m live_exams run-cycle"'


def install_schedule(start_time: str = "03:00", interval_days: int = 30) -> dict[str, Any]:
    """Register a Windows Scheduled Task that runs every 30 days (staging only, never auto-uploads)."""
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
