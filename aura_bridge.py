#!/usr/bin/env python3
"""AURA local bridge — Ghost Mode's hands on Windows.

The AURA page runs in a browser and cannot touch the disk on its own. This script
is the *optional* local half: it listens on 127.0.0.1:8765 and performs a small,
fixed set of file and diagnostic actions that the page asks for — and nothing else.
No third-party SDK is involved on either side: the page calls this bridge directly.

Security model (read this before changing anything):

  * binds 127.0.0.1 only, so the LAN cannot reach it;
  * every call needs the token printed at start (X-Aura-Token), compared in
    constant time; the token is never logged by the page;
  * CORS answers only AURA's own origins (the GitHub Pages app, the Firebase
    Hosting copy and localhost
    dev servers), never "*" for credentialed calls;
  * file work is confined to --allow roots (default: Downloads and ~/AURA) and
    symlinks may not escape them;
  * dry-run is the default: nothing moves unless the server was started with
    --live AND the request carries "confirm": true;
  * diagnostics run a fixed, read-only PowerShell script — there is no generic
    "run this command" op, so a compromised page cannot shell out;
  * every request body is capped and every action has an item/duration limit.

Run it:
    py aura_bridge.py                 # token printed, dry-run, safe
    py aura_bridge.py --live          # allow real moves, still needs "confirm"
    py aura_bridge.py --allow "D:\\Work" --port 8765
"""

from __future__ import annotations

import argparse
import hmac
import json
import os
import platform
import re
import secrets
import shutil
import subprocess
import sys
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Iterable
from urllib.parse import urlparse

VERSION = "1.1.0"
MAX_BODY = 64 * 1024
MAX_ITEMS = 500
POWERSHELL_TIMEOUT = 12
ORIGIN_EXACT = {
    "https://sourabh7300.github.io",
    "https://sourabh7300.github.io".replace("https://", "http://"),
    # the Firebase Hosting copy of the same app (aura-live-81185.web.app)
    "https://aura-live-81185.web.app",
    "https://aura-live-81185.firebaseapp.com",
}
LOCALHOST_RE = re.compile(r"^http://(localhost|127\.0\.0\.1)(:\d+)?$", re.I)
HOME = Path.home()
DEFAULT_ROOTS = [HOME / "Downloads", HOME / "AURA"]

IMAGE_EXT = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".heic", ".svg"}
DOC_EXT = {".doc", ".docx", ".pdf", ".txt", ".md", ".rtf", ".odt", ".xls", ".xlsx", ".ppt", ".pptx"}

STATE: dict[str, Any] = {"live": False, "roots": [], "token": "", "debug": False}

# Background jobs live outside the allowed roots: they hold only small user records
# (a title, a time and an optional URL or app name), never file contents.
JOBS_FILE = Path(os.environ.get("AURA_JOBS_FILE") or (Path(os.getenv("LOCALAPPDATA") or str(HOME)) / "AURA" / "jobs.json"))
JOBS_LOCK = threading.Lock()
JOBS_LOG: list[dict[str, Any]] = []


# --------------------------------------------------------------------------- #
# path safety
# --------------------------------------------------------------------------- #
def allowed_roots() -> list[Path]:
    return STATE["roots"]


def inside_allowed(path: Path) -> bool:
    """True only when `path` really lives under an allowed root (symlinks resolved)."""
    try:
        real = path.resolve()
    except OSError:
        return False
    for root in allowed_roots():
        try:
            real.relative_to(root.resolve())
            return True
        except (ValueError, OSError):
            continue
    return False


def safe_dir(raw: str) -> Path:
    if not raw:
        raise ValueError("directory is required")
    p = Path(os.path.expandvars(os.path.expanduser(str(raw))))
    if not p.is_absolute():
        raise ValueError("directory must be an absolute path")
    if not p.is_dir():
        raise ValueError(f"not a directory: {p}")
    if not inside_allowed(p):
        raise ValueError("that folder is outside the folders this bridge may touch")
    return p.resolve()


def safe_child(parent: Path, name: str) -> Path:
    """A child folder name we create ourselves — never a path from the request."""
    clean = re.sub(r"[^A-Za-z0-9._ -]", "", str(name)).strip(" .")
    if not clean:
        raise ValueError("bad folder name")
    target = (parent / clean[:60]).resolve()
    if not inside_allowed(target):
        raise ValueError("target escapes the allowed roots")
    return target


# --------------------------------------------------------------------------- #
# actions
# --------------------------------------------------------------------------- #
def rule_bucket(path: Path, rule: str) -> str | None:
    ext = path.suffix.lower()
    if rule == "pdf":
        return "PDF" if ext == ".pdf" else None
    if rule == "images":
        return "Images" if ext in IMAGE_EXT else None
    if rule == "documents":
        return "Documents" if ext in DOC_EXT else None
    if rule == "by-type":
        return (ext.lstrip(".") or "no-extension").upper()
    if rule == "by-date":
        try:
            return time.strftime("%Y-%m", time.localtime(path.stat().st_mtime))
        except OSError:
            return None
    raise ValueError("rule must be one of: pdf, images, documents, by-type, by-date")


def act_organize_files(args: dict) -> dict:
    directory = safe_dir(args.get("directory") or "")
    rule = str(args.get("rule") or "pdf").lower().strip()
    confirm = args.get("confirm") is True
    plan: list[dict] = []
    errors: list[str] = []

    for item in sorted(directory.iterdir()):
        if len(plan) >= MAX_ITEMS:
            break
        if not item.is_file() or item.name.startswith("."):
            continue
        bucket = rule_bucket(item, rule)
        if not bucket:
            continue
        target = safe_child(directory, bucket)
        plan.append({"from": item.name, "to": f"{bucket}/{item.name}", "folder": str(target)})

    moved = 0
    if STATE["live"] and confirm:
        for row in plan:
            try:
                target = Path(row["folder"])
                target.mkdir(exist_ok=True)
                dest = target / row["from"]
                if not inside_allowed(dest) or dest.exists():
                    errors.append(f"{row['from']}: target exists or is outside the allowed roots")
                    continue
                shutil.move(str(directory / row["from"]), str(dest))
                moved += 1
            except OSError as exc:
                errors.append(f"{row['from']}: {exc}")

    return {
        "ok": True,
        "action": "organize_files",
        "directory": str(directory),
        "rule": rule,
        "dry_run": not (STATE["live"] and confirm),
        "planned": len(plan),
        "moved": moved,
        "sample": [row["to"] for row in plan[:12]],
        "errors": errors[:10],
    }


def act_create_note(args: dict) -> dict:
    title = str(args.get("title") or "").strip()
    content = str(args.get("content") or "")
    if not title:
        raise ValueError("title is required")
    if len(content) > 20000:
        raise ValueError("content is too long for a bridge note")
    notes = safe_child(allowed_roots()[0] if allowed_roots() else HOME / "AURA", "notes")
    slug = re.sub(r"[^A-Za-z0-9._ -]", "", title).strip().replace(" ", "-")[:60] or "note"
    path = notes / (slug + ".md")
    if not STATE["live"]:
        return {"ok": True, "action": "create_workspace_note", "dry_run": True, "path": str(path)}
    notes.mkdir(parents=True, exist_ok=True)
    if not inside_allowed(path):
        raise ValueError("note path escapes the allowed roots")
    path.write_text(f"# {title}\n\n{content}\n", encoding="utf-8")
    return {"ok": True, "action": "create_workspace_note", "dry_run": False, "path": str(path)}


PS_SCRIPT = r"""
$ErrorActionPreference = 'SilentlyContinue'
$out = @{}
try {
  $out.drives = @(Get-PSDrive -PSProvider FileSystem | Where-Object { $_.Used -ne $null } |
    Select-Object Name,
      @{n='FreeGB';e={[math]::Round($_.Free/1GB,1)}},
      @{n='UsedGB';e={[math]::Round($_.Used/1GB,1)}})
} catch {}
try {
  $os = Get-CimInstance Win32_OperatingSystem
  $out.memory = @{
    FreeGB  = [math]::Round($os.FreePhysicalMemory/1MB,1)
    TotalGB = [math]::Round($os.TotalVisibleMemorySize/1MB,1)
  }
  $out.uptimeMinutes = [int]((Get-Date) - $os.LastBootUpTime).TotalMinutes
} catch {}
try {
  $out.top = @(Get-Process | Sort-Object -Property CPU -Descending | Select-Object -First 5 Name, CPU, @{n='RAMMB';e={[math]::Round($_.WS/1MB,0)}})
} catch {}
$out | ConvertTo-Json -Depth 5 -Compress
"""


def act_health_check(_args: dict) -> dict:
    info: dict[str, Any] = {
        "ok": True,
        "action": "system_health_check",
        "platform": platform.platform(),
        "python": platform.python_version(),
        "host": platform.node(),
    }
    if os.name != "nt" or not shutil.which("powershell"):
        info["note"] = "PowerShell not available — platform details only"
        return info
    try:
        proc = subprocess.run(
            ["powershell", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", PS_SCRIPT],
            capture_output=True, text=True, timeout=POWERSHELL_TIMEOUT, check=False,
        )
        raw = (proc.stdout or "").strip()
        info["powershell"] = json.loads(raw) if raw.startswith("{") else {"raw": raw[:400]}
    except (subprocess.TimeoutExpired, OSError, json.JSONDecodeError) as exc:
        info["powershell"] = {"error": str(exc)[:200]}
    return info


# --------------------------------------------------------------------------- #
# PC control (the Jarvis-style hands) + background jobs
# --------------------------------------------------------------------------- #
URL_RE = re.compile(r"^https?://[^\s<>\"']+$", re.I)
APP_ALIASES = {
    "notepad": "notepad", "note pad": "notepad", "editor": "notepad",
    "calculator": "calculator", "calc": "calculator",
    "paint": "paint", "mspaint": "paint",
    "explorer": "explorer", "files": "explorer", "file explorer": "explorer", "my files": "explorer",
    "settings": "settings", "config": "settings", "system settings": "settings",
    "browser": "browser", "chrome": "browser", "edge": "browser", "aura": "browser",
}
APP_TARGETS = {
    "notepad": "notepad.exe",
    "calculator": "calc.exe",
    "paint": "mspaint.exe",
    "explorer": "explorer.exe",
    "settings": "ms-settings:",
    "browser": "https://sourabh7300.github.io/aura/aura.html",
}
MEDIA_KEYS = {
    "play_pause": [179], "next": [176], "prev": [177], "stop": [178],
    "mute": [173], "volume_up": [175, 175, 175, 175, 175], "volume_down": [174, 174, 174, 174, 174],
}


def _ps(script: str, env: dict | None = None, timeout: int = 20) -> subprocess.CompletedProcess:
    e = dict(os.environ)
    e.update(env or {})
    return subprocess.run(
        ["powershell", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
        capture_output=True, text=True, timeout=timeout, check=False, env=e,
    )


def act_open_app(args: dict) -> dict:
    name = str(args.get("app") or args.get("name") or "").strip().lower()
    target = APP_ALIASES.get(name, name)
    if target not in APP_TARGETS:
        raise ValueError("app not allowed: " + (name or "(none)") + ". Allowed: " + ", ".join(sorted(APP_TARGETS)))
    if os.name != "nt":
        raise ValueError("PC control works on Windows only")
    if target == "browser":
        webbrowser.open(APP_TARGETS["browser"])
    elif target == "settings":
        os.startfile("ms-settings:")  # type: ignore[attr-defined]
    else:
        subprocess.Popen([APP_TARGETS[target]], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return {"ok": True, "action": "open_app", "app": target, "launched": True}


def act_open_url(args: dict) -> dict:
    url = str(args.get("url") or "").strip()
    if not URL_RE.match(url) or len(url) > 2000:
        raise ValueError("a valid http(s) url is required")
    webbrowser.open(url)
    return {"ok": True, "action": "open_url", "url": url}


def act_open_folder(args: dict) -> dict:
    folder = safe_dir(args.get("path") or "")
    if os.name == "nt":
        os.startfile(str(folder))  # type: ignore[attr-defined]
    return {"ok": True, "action": "open_folder", "path": str(folder)}


def act_media_control(args: dict) -> dict:
    cmd = str(args.get("command") or "").strip().lower()
    keys = MEDIA_KEYS.get(cmd)
    if not keys:
        raise ValueError("command must be one of: " + ", ".join(sorted(MEDIA_KEYS)))
    if os.name != "nt":
        raise ValueError("media control works on Windows only")
    sends = "; ".join("$w.SendKeys([char]%d)" % k for k in keys)
    script = "$w = New-Object -ComObject WScript.Shell; " + sends
    _ps(script, timeout=POWERSHELL_TIMEOUT)
    return {"ok": True, "action": "media_control", "command": cmd}


def act_screenshot(_args: dict) -> dict:
    if os.name != "nt":
        raise ValueError("screenshots work on Windows only")
    root = allowed_roots()[0] if allowed_roots() else HOME / "AURA"
    folder = (root / "screenshots").resolve()
    if not inside_allowed(folder):
        raise ValueError("screenshot folder escapes the allowed roots")
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / time.strftime("aura-%Y%m%d-%H%M%S.png")
    script = (
        "Add-Type -AssemblyName System.Windows.Forms; Add-Type -AssemblyName System.Drawing; "
        "$b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds; "
        "$bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height; "
        "$g = [System.Drawing.Graphics]::FromImage($bmp); "
        "$g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size); "
        "$bmp.Save($env:AURA_SHOT_PATH, [System.Drawing.Imaging.ImageFormat]::Png); "
        "$g.Dispose(); $bmp.Dispose()"
    )
    _ps(script, env={"AURA_SHOT_PATH": str(path)}, timeout=POWERSHELL_TIMEOUT)
    if not path.exists():
        raise ValueError("the screenshot was not written")
    return {"ok": True, "action": "screenshot", "path": str(path)}


def act_clipboard(args: dict) -> dict:
    mode = str(args.get("mode") or "get").strip().lower()
    if os.name != "nt":
        raise ValueError("clipboard works on Windows only")
    if mode == "get":
        r = _ps("Get-Clipboard -Raw", timeout=POWERSHELL_TIMEOUT)
        return {"ok": True, "action": "clipboard", "mode": "get", "text": (r.stdout or "")[:5000]}
    if mode == "set":
        text = str(args.get("text") or "")[:5000]
        _ps("Set-Clipboard -Value $env:AURA_CLIP", env={"AURA_CLIP": text}, timeout=POWERSHELL_TIMEOUT)
        return {"ok": True, "action": "clipboard", "mode": "set", "length": len(text)}
    raise ValueError("mode must be get or set")


def act_lock_screen(_args: dict) -> dict:
    if os.name != "nt":
        raise ValueError("lock works on Windows only")
    subprocess.Popen(["rundll32.exe", "user32.dll,LockWorkStation"])
    return {"ok": True, "action": "lock_screen"}


# ---------------- background jobs ----------------
def _load_jobs() -> list:
    try:
        data = json.loads(JOBS_FILE.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except (OSError, ValueError):
        return []


def _save_jobs(jobs: list) -> None:
    try:
        JOBS_FILE.parent.mkdir(parents=True, exist_ok=True)
        JOBS_FILE.write_text(json.dumps(jobs, ensure_ascii=False, indent=1), encoding="utf-8")
    except OSError:
        pass


def act_add_job(args: dict) -> dict:
    title = str(args.get("title") or args.get("text") or "").strip()[:160]
    if not title:
        raise ValueError("title is required")
    kind = str(args.get("kind") or "notify").strip().lower()
    if kind not in ("notify", "speak", "open_url", "open_app"):
        raise ValueError("kind must be notify, speak, open_url or open_app")
    now = int(time.time() * 1000)
    if args.get("at") is not None:
        try:
            at = int(args["at"])
        except (TypeError, ValueError):
            raise ValueError("at must be epoch milliseconds")
    else:
        delay = 0
        for key, mult in (("in_seconds", 1000), ("delay_seconds", 1000), ("in_minutes", 60000), ("delay_minutes", 60000)):
            if args.get(key) is not None:
                try:
                    delay = int(float(args[key]) * mult)
                except (TypeError, ValueError):
                    raise ValueError("time value must be a number")
                break
        at = now + delay
    if at < now - 1000:
        raise ValueError("that time is already in the past")
    url = str(args.get("url") or "").strip()
    app = str(args.get("app") or "").strip().lower()
    if kind == "open_url" and (not URL_RE.match(url) or len(url) > 2000):
        raise ValueError("a valid http(s) url is required for open_url")
    if kind == "open_app":
        app = APP_ALIASES.get(app, app)
        if app not in APP_TARGETS:
            raise ValueError("app not allowed: " + (app or "(none)"))
    body = str(args.get("body") or "").strip()[:500]
    job = {"id": "j" + secrets.token_hex(4), "kind": kind, "title": title, "body": body, "at": at,
           "url": url if kind == "open_url" else "", "app": app if kind == "open_app" else "", "created": now}
    with JOBS_LOCK:
        jobs = _load_jobs()
        jobs.append(job)
        _save_jobs(jobs)
    return {"ok": True, "action": "add_job", "job": job, "jobs": len(jobs)}


def act_list_jobs(_args: dict) -> dict:
    with JOBS_LOCK:
        jobs = sorted(_load_jobs(), key=lambda j: int(j.get("at") or 0))
    return {"ok": True, "action": "list_jobs", "jobs": jobs, "now": int(time.time() * 1000)}


def act_cancel_job(args: dict) -> dict:
    jid = str(args.get("id") or "").strip()
    if not jid:
        raise ValueError("id is required")
    with JOBS_LOCK:
        jobs = _load_jobs()
        kept = [j for j in jobs if j.get("id") != jid]
        if len(kept) != len(jobs):
            _save_jobs(kept)
    return {"ok": True, "action": "cancel_job", "removed": len(kept) != len(jobs)}


def _notify_now(title: str, body: str) -> None:
    if os.name != "nt" or not shutil.which("powershell"):
        return
    script = (
        "Add-Type -AssemblyName System.Windows.Forms; Add-Type -AssemblyName System.Drawing; "
        "$n = New-Object System.Windows.Forms.NotifyIcon; "
        "$n.Icon = [System.Drawing.SystemIcons]::Information; $n.Visible = $true; "
        "$n.ShowBalloonTip(6000, $env:AURA_N_TITLE, $env:AURA_N_BODY, 'Info'); "
        "Start-Sleep -Seconds 8; $n.Dispose()"
    )
    try:
        subprocess.Popen(
            ["powershell", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            env={**os.environ, "AURA_N_TITLE": title[:60], "AURA_N_BODY": (body or title)[:200]},
        )
    except OSError:
        pass


def _speak(text: str) -> None:
    if os.name != "nt" or not shutil.which("powershell"):
        return
    script = "Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.Speak($env:AURA_SAY)"
    try:
        subprocess.Popen(
            ["powershell", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            env={**os.environ, "AURA_SAY": text[:300]},
        )
    except OSError:
        pass


def _run_job(job: dict) -> None:
    kind = str(job.get("kind") or "notify")
    title = str(job.get("title") or "AURA task")
    body = str(job.get("body") or "")
    line = title + ((" — " + body) if body else "")
    if kind == "notify":
        _notify_now(title, body)
        _speak(line)
    elif kind == "speak":
        _speak(line)
    elif kind == "open_url":
        try:
            webbrowser.open(str(job.get("url") or ""))
            _notify_now("AURA task", title)
        except Exception:
            pass
    elif kind == "open_app":
        try:
            act_open_app({"app": job.get("app") or ""})
            _notify_now("AURA task", title)
        except ValueError as exc:
            _notify_now("AURA task failed", str(exc))


def run_due_jobs(now_ms: int | None = None) -> int:
    now = now_ms if now_ms is not None else int(time.time() * 1000)
    due: list[dict] = []
    with JOBS_LOCK:
        jobs = _load_jobs()
        keep = []
        for j in jobs:
            try:
                at = int(j.get("at") or 0)
            except (TypeError, ValueError):
                at = 0
            (due if at <= now else keep).append(j)
        if due:
            _save_jobs(keep)
    for j in due:
        _run_job(j)
        JOBS_LOG.append({"id": j.get("id"), "title": j.get("title"), "ranAt": now})
        if len(JOBS_LOG) > 30:
            del JOBS_LOG[:-30]
    return len(due)


def scheduler_loop() -> None:
    while True:
        try:
            run_due_jobs()
        except Exception:
            pass
        time.sleep(2.5)


ACTIONS = {
    "organize_files": act_organize_files,
    "create_workspace_note": act_create_note,
    "system_health_check": act_health_check,
    "open_app": act_open_app,
    "open_url": act_open_url,
    "open_folder": act_open_folder,
    "media_control": act_media_control,
    "screenshot": act_screenshot,
    "clipboard": act_clipboard,
    "lock_screen": act_lock_screen,
    "add_job": act_add_job,
    "list_jobs": act_list_jobs,
    "cancel_job": act_cancel_job,
}


# --------------------------------------------------------------------------- #
# HTTP
# --------------------------------------------------------------------------- #
def cors_origin(origin: str | None) -> str | None:
    if not origin:
        return None
    if origin in ORIGIN_EXACT or LOCALHOST_RE.match(origin):
        return origin
    if origin == "null":          # a page opened straight from disk (file://)
        return "null"
    return None


class BridgeHandler(BaseHTTPRequestHandler):
    server_version = "AuraBridge/" + VERSION
    sys_version = ""

    def log_message(self, fmt: str, *args: Any) -> None:  # keep the console quiet
        return

    # -- helpers --------------------------------------------------------- #
    def _send(self, code: int, payload: dict) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        origin = cors_origin(self.headers.get("Origin"))
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            # Chrome's Private Network Access: an https page calling 127.0.0.1 is
            # blocked unless the local server opts in explicitly
            self.send_header("Access-Control-Allow-Private-Network", "true")
        self.end_headers()
        self.wfile.write(body)

    def _authorised(self) -> bool:
        got = self.headers.get("X-Aura-Token") or ""
        want = STATE["token"] or ""
        return bool(want) and hmac.compare_digest(got, want)

    def _read_json(self) -> dict:
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            return {}
        if length <= 0 or length > MAX_BODY:
            return {}
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            return {}
        return data if isinstance(data, dict) else {}

    # -- routes ---------------------------------------------------------- #
    def do_OPTIONS(self) -> None:  # noqa: N802 (http.server naming)
        self.send_response(204)
        origin = cors_origin(self.headers.get("Origin"))
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            # Chrome's Private Network Access asks for this grant on a preflight and
            # then re-checks it on the real request; send it for every allowed origin.
            self.send_header("Access-Control-Allow-Private-Network", "true")
            if STATE.get("debug"):
                print("  [preflight] " + origin + " acrpn=" + str(self.headers.get("Access-Control-Request-Private-Network"))
                         + " acrh=" + str(self.headers.get("Access-Control-Request-Headers")))
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Aura-Token")
        self.send_header("Access-Control-Max-Age", "600")
        self.end_headers()

    def do_GET(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        if path not in ("/health", "/"):
            self._send(404, {"ok": False, "error": "not found"})
            return
        self._send(200, {
            "ok": True,
            "name": "AURA local bridge",
            "version": VERSION,
            "live": STATE["live"],
            "ops": sorted(ACTIONS),
            "roots": [str(r) for r in allowed_roots()],
            "auth": "required" if STATE["token"] else "off",
            "jobs": len(_load_jobs()),
        })

    def do_POST(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        if path != "/ghost":
            self._send(404, {"ok": False, "error": "not found"})
            return
        if not self._authorised():
            self._send(401, {"ok": False, "error": "missing or wrong X-Aura-Token"})
            return
        body = self._read_json()
        op = str(body.get("op") or "").strip()
        handler = ACTIONS.get(op)
        if not handler:
            self._send(400, {"ok": False, "error": f"unknown op: {op or '(none)'}"})
            return
        args = body.get("args") if isinstance(body.get("args"), dict) else {}
        started = time.perf_counter()
        try:
            result = handler(args)
        except ValueError as exc:
            self._send(400, {"ok": False, "error": str(exc)})
            return
        except Exception as exc:                      # never leak a traceback to the page
            self._send(500, {"ok": False, "error": f"{type(exc).__name__}: {exc}"[:240]})
            return
        result["ms"] = int((time.perf_counter() - started) * 1000)
        self._send(200, result)


def build_roots(raw: Iterable[str]) -> list[Path]:
    roots: list[Path] = []
    for item in raw:
        p = Path(os.path.expandvars(os.path.expanduser(item)))
        try:
            p = p.resolve()
        except OSError:
            continue
        if p.is_dir():
            roots.append(p)
        else:
            print(f"  ! skip root (not a folder): {p}")
    return roots or [r for r in DEFAULT_ROOTS if r.is_dir()]


def _utf8_console() -> None:
    """A Windows console is cp1252 by default and printing '→' killed the start-up
    line before the token was readable. Reconfigure, and never depend on it."""
    for stream in (sys.stdout, sys.stderr):
        try:
            # line_buffering matters: redirected output is block-buffered otherwise, so
            # the token line only appeared after the process exited
            stream.reconfigure(encoding="utf-8", errors="replace", line_buffering=True)
        except (AttributeError, ValueError, OSError):
            pass


def main(argv: list[str] | None = None) -> int:
    _utf8_console()
    ap = argparse.ArgumentParser(description="AURA local bridge (Ghost Mode) — 127.0.0.1 only")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--token", default="", help="fixed token (default: a fresh one each start)")
    ap.add_argument("--live", action="store_true", help="allow real file changes (still needs confirm)")
    ap.add_argument("--allow", action="append", default=[], help="folder the bridge may touch (repeatable)")
    ap.add_argument("--debug", action="store_true", help="print preflight headers (diagnosing CORS/PNA)")
    args = ap.parse_args(argv)

    STATE["live"] = bool(args.live)
    STATE["debug"] = bool(args.debug)
    STATE["roots"] = build_roots(args.allow)
    STATE["token"] = args.token or secrets.token_urlsafe(18)

    print("AURA local bridge " + VERSION)
    print("  url    : http://127.0.0.1:%d" % args.port)
    print("  mode   : " + ("LIVE (changes need confirm:true)" if STATE["live"] else "dry-run (nothing moves)"))
    print("  roots  : " + ", ".join(str(r) for r in STATE["roots"]))
    print("  token  : " + STATE["token"])
    print("  paste that token into AURA once (Ghost Mode -> Bridge); it stays on this machine.")
    print("  ops    : " + ", ".join(sorted(ACTIONS)))
    print("  stop   : Ctrl+C")

    try:
        httpd = ThreadingHTTPServer(("127.0.0.1", args.port), BridgeHandler)
    except OSError as exc:
        print(f"  ! cannot bind 127.0.0.1:{args.port} - {exc}")
        return 1
    threading.Thread(target=scheduler_loop, name="aura-jobs", daemon=True).start()
    print("  jobs   : background reminders run while this process is open")
    if os.name == "nt":
        print("  pc     : open apps, media, screenshots, clipboard, lock (allowlisted)")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n  bye")
    finally:
        httpd.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
