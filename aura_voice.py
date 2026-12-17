#!/usr/bin/env python3
"""AURA Desktop — a Jarvis-style voice and PC controller for Windows.

The web app cannot open apps, change the volume or take a screenshot on its own.
This optional desktop companion adds those hands and a wake word ("Aura"):

  * listens with Windows' built-in speech recogniser (no extra package, no cloud);
  * wakes on "Aura", then runs the next command;
  * opens allowlisted apps (Notepad, Calculator, Paint, Files, Settings, browser),
    websites, volume/media keys, screenshots, clipboard and screen lock;
  * sets background reminders/timers through the local bridge scheduler, so they
    still fire when the AURA browser tab is closed (while this agent is running);
  * has a small dark window with typed commands, so it is usable without a mic.

Safety: no generic shell. Every action comes from a fixed list in aura_bridge.py.

Run:
    py aura_voice.py                # window + voice (say "Aura" to wake)
    py aura_voice.py --selftest     # parse sample commands and print JSON (no mic)
"""
from __future__ import annotations

import json
import os
import queue
import re
import subprocess
import sys
import threading
import time
from pathlib import Path
from urllib.parse import quote_plus

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import aura_bridge as bridge  # noqa: E402

WAKE_RE = r"\b(hey\s+)?(aura|ok\s+aura|jarvis|orrah?)\b"
HELP_LINE = (
    "I can open notepad, calculator, paint, files, settings or the browser. "
    "I can change volume, pause or skip music, take a screenshot, lock the computer, "
    "read or set the clipboard, tell system status, save a note, and set reminders. "
    "Say Aura, then your command."
)




def init_state() -> None:
    bridge.STATE["live"] = True
    bridge.STATE["roots"] = bridge.build_roots([])
    bridge.STATE["token"] = bridge.STATE["token"] or "voice-local"


def _duration_seconds(phrase: str) -> int | None:
    m = re.search(r"(\d+(?:\.\d+)?)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)", phrase, re.I)
    if not m:
        words = {"a": 1, "an": 1, "one": 1, "two": 2, "three": 3, "five": 5, "ten": 10, "fifteen": 15, "twenty": 20, "thirty": 30, "forty-five": 45, "sixty": 60}
        w = re.search(r"\b(one|two|three|five|ten|fifteen|twenty|thirty|forty-five|sixty|a|an)\s+(second|sec|minute|min|hour|hr)s?\b", phrase, re.I)
        if not w:
            return None
        n = words.get(w.group(1).lower(), 1)
        unit = w.group(2).lower()
        return int(n * (1 if unit.startswith("sec") else 60 if unit.startswith("min") else 3600))
    n = float(m.group(1))
    unit = m.group(2).lower()
    mult = 1 if unit.startswith("sec") else 60 if unit.startswith("min") else 3600
    return int(n * mult)


def parse_command(text: str) -> dict:
    """Turn one spoken/typed sentence into {say, action, args}. Pure: no side effects."""
    raw = str(text or "").strip()
    t = re.sub(r"\s+", " ", raw).strip().lower().strip(" .!?")
    out = {"say": "", "action": "none", "args": {}}
    if not t:
        return out

    if re.search(r"\b(what('s| is)? the time|what time is it|time kya)\b", t) or t in ("time",):
        out["say"] = "The time is " + time.strftime("%I:%M %p").lstrip("0")
        return out
    if re.search(r"\b(what('s| is)? (the )?date|what day is it|today's date|date)\b", t) and len(t.split()) <= 5:
        out["say"] = "Today is " + time.strftime("%A, %d %B %Y").lstrip("0")
        return out
    if re.match(r"^(hello|hi|hey|namaste|hey aura|hi aura|hello aura)$", t):
        out["say"] = "Hello. I am AURA. " + HELP_LINE
        return out
    if re.search(r"\b(help|what can you do|commands)\b", t):
        out["say"] = HELP_LINE
        return out
    if re.search(r"\b(goodbye|stop listening|go to sleep|sleep now)\b", t) or t == "sleep":
        out["say"] = "Going to sleep. Say Aura to wake me."
        out["action"] = "deactivate"
        return out

    # reminders / timers
    if re.search(r"\bremind me\b", t) or re.search(r"\btimer\b", t) and _duration_seconds(t):
        dur = _duration_seconds(t)
        if not dur or dur <= 0:
            out["say"] = "Tell me how long, for example: remind me in 10 minutes to take a break."
            return out
        title = "Reminder"
        m = re.search(r"\bremind me\b.*?\b(?:to|that|about)\s+(.+?)(?:\s+in\s+|\s+after\s+|$)", t)
        if m and m.group(1).strip():
            title = m.group(1).strip()
        elif re.search(r"\btimer\b", t):
            title = "Timer finished"
        out["action"] = "add_job"
        out["args"] = {"title": title[:140], "body": "Set by AURA Desktop", "kind": "notify", "in_seconds": dur}
        mins = max(1, round(dur / 60))
        out["say"] = "Okay, I will remind you in " + (str(mins) + " minute" + ("" if mins == 1 else "s") if dur >= 60 else str(dur) + " seconds") + "."
        return out

    # system status
    if re.search(r"\b(system status|health check|computer status|battery|how much ram|memory|free space|uptime)\b", t):
        out["action"] = "system_status"
        out["args"] = {}
        out["say"] = "Checking this computer."
        return out

    # media / volume
    if re.search(r"\b(volume up|increase volume|louder|turn it up|volume badhao)\b", t):
        out["action"] = "media_control"; out["args"] = {"command": "volume_up"}; out["say"] = "Volume up."; return out
    if re.search(r"\b(volume down|decrease volume|quieter|lower volume|turn it down|volume kam)\b", t):
        out["action"] = "media_control"; out["args"] = {"command": "volume_down"}; out["say"] = "Volume down."; return out
    if re.search(r"\b(mute|unmute|mute sound)\b", t):
        out["action"] = "media_control"; out["args"] = {"command": "mute"}; out["say"] = "Muted or unmuted."; return out
    if re.search(r"\b(play|pause|play pause|resume)\b", t) and len(t.split()) <= 4:
        out["action"] = "media_control"; out["args"] = {"command": "play_pause"}; out["say"] = "Play or pause."; return out
    if re.search(r"\b(next track|next song|next)\b", t) and len(t.split()) <= 3:
        out["action"] = "media_control"; out["args"] = {"command": "next"}; out["say"] = "Next track."; return out
    if re.search(r"\b(previous track|previous song|previous|back track)\b", t) and len(t.split()) <= 4:
        out["action"] = "media_control"; out["args"] = {"command": "prev"}; out["say"] = "Previous track."; return out

    # screen / lock / clipboard
    if re.search(r"\b(take a screenshot|screenshot|capture (the )?screen|screen shot)\b", t):
        out["action"] = "screenshot"; out["args"] = {}; out["say"] = "Screenshot saved."; return out
    if re.search(r"\b(lock (the )?(computer|screen|pc|laptop)|lock it|lock)\b", t) and len(t.split()) <= 5:
        out["action"] = "lock_screen"; out["args"] = {}; out["say"] = "Locking the computer."; return out
    if re.search(r"\b(what('s| is)? on my clipboard|read (the )?clipboard|clipboard)\b", t) and not t.startswith("copy"):
        out["action"] = "clipboard"; out["args"] = {"mode": "get"}; out["say"] = "Reading the clipboard."; return out
    m = re.match(r"^(?:copy|clipboard set)\s+(.+)$", raw, re.I)
    if m:
        out["action"] = "clipboard"; out["args"] = {"mode": "set", "text": m.group(1)[:4000]}
        out["say"] = "Copied to the clipboard."; return out

    # notes
    m = re.match(r"^(?:note|remember|save note)[:\s]+(.+)$", raw, re.I)
    if m:
        content = m.group(1).strip()
        title = " ".join(content.split()[:6])[:60] or "Note"
        out["action"] = "note"; out["args"] = {"title": title, "content": content}
        out["say"] = "Note saved."; return out

    # search the web
    m = re.match(r"^(?:search (?:the )?(?:web|google) for|google|search for)\s+(.+)$", raw, re.I)
    if m:
        url = "https://www.google.com/search?q=" + quote_plus(m.group(1).strip())
        out["action"] = "open_url"; out["args"] = {"url": url}
        out["say"] = "Searching the web for " + m.group(1).strip() + "."; return out

    # open a site, folder or app
    m = re.match(r"^(?:open|launch|start|kholo)\s+(?:the\s+|my\s+)?(.+?)(?:\s+please)?$", raw, re.I)
    if m:
        target = m.group(1).strip().lower().strip(" .")
        if target in ("downloads", "download"):
            path = Path.home() / "Downloads"
            out["action"] = "open_folder"; out["args"] = {"path": str(path)}
            out["say"] = "Opening downloads."
            return out
        if target in ("documents", "documents folder"):
            path = Path.home() / "Documents"
            out["action"] = "open_folder"; out["args"] = {"path": str(path)}
            out["say"] = "Opening documents."
            return out
        if target == "aura folder":
            path = Path.home() / "AURA"
            if not path.is_dir():
                path = Path.home() / "Downloads"
            out["action"] = "open_folder"; out["args"] = {"path": str(path)}
            out["say"] = "Opening the AURA folder."
            return out
        if target == "screenshots":
            root = bridge.allowed_roots()[0] if bridge.allowed_roots() else Path.home() / "Downloads"
            out["action"] = "open_folder"; out["args"] = {"path": str(root / "screenshots")}
            out["say"] = "Opening screenshots."
            return out
        if re.match(r"^(https?://|www\.)", target) or re.match(r"^[a-z0-9-]+\.[a-z]{2,}(/.*)?$", target):
            url = target if target.startswith("http") else "https://" + target
            out["action"] = "open_url"; out["args"] = {"url": url}
            out["say"] = "Opening " + target + "."
            return out
        app = bridge.APP_ALIASES.get(target, target)
        if app in bridge.APP_TARGETS:
            out["action"] = "open_app"; out["args"] = {"app": app}
            out["say"] = "Opening " + target + "."
            return out
        out["say"] = "I do not have " + target + " in my safe app list. I can open notepad, calculator, paint, files, settings or the browser."
        return out

    out["say"] = "I did not catch a command for that. " + HELP_LINE
    return out


def _fmt_status() -> str:
    r = bridge.act_health_check({})
    ps = r.get("powershell") or {}
    bits = []
    mem = ps.get("memory") or {}
    if mem.get("FreeGB") is not None and mem.get("TotalGB") is not None:
        bits.append("Memory " + str(mem["FreeGB"]) + " of " + str(mem["TotalGB"]) + " GB free")
    drives = ps.get("drives") or []
    for d in drives[:2]:
        if isinstance(d, dict) and d.get("Name"):
            bits.append(str(d["Name"]) + ": " + str(d.get("FreeGB")) + " GB free")
    up = ps.get("uptimeMinutes")
    if up is not None:
        h, m = divmod(int(up), 60)
        bits.append("uptime " + (str(h) + "h " if h else "") + str(m) + "m")
    try:
        r2 = bridge._ps("(Get-CimInstance Win32_Battery | Select-Object -First 1).EstimatedChargeRemaining", timeout=8)
        val = (r2.stdout or "").strip()
        if val.isdigit():
            bits.append("battery " + val + "%")
    except Exception:
        pass
    return ("This computer: " + ", ".join(bits) + ".") if bits else "System status is available but PowerShell did not answer."


def execute(cmd: dict) -> str:
    """Run a parsed command through the bridge's allowlisted actions."""
    action = cmd.get("action") or "none"
    a = cmd.get("args") or {}
    if action == "none":
        return cmd.get("say") or "Okay."
    try:
        if action == "open_app":
            bridge.act_open_app(a)
        elif action == "open_url":
            bridge.act_open_url(a)
        elif action == "open_folder":
            bridge.act_open_folder(a)
        elif action == "media_control":
            bridge.act_media_control(a)
        elif action == "screenshot":
            bridge.act_screenshot({})
        elif action == "lock_screen":
            bridge.act_lock_screen({})
        elif action == "clipboard":
            r = bridge.act_clipboard(a)
            if a.get("mode") == "get":
                txt = (r.get("text") or "").strip()
                return ("Your clipboard says: " + txt[:250]) if txt else "The clipboard is empty."
        elif action == "system_status":
            return _fmt_status()
        elif action == "add_job":
            r = bridge.act_add_job(a)
            job = r.get("job") or {}
            when = time.strftime("%I:%M %p", time.localtime(int(job.get("at", 0)) / 1000)).lstrip("0")
            return "Reminder set for " + when + ": " + str(job.get("title") or "")
        elif action == "note":
            r = bridge.act_create_note(a)
            return "Note saved at " + str(r.get("path") or "")
        elif action == "deactivate":
            return cmd.get("say") or "Sleeping."
    except Exception as exc:  # never crash the agent on one failed action
        return "Sorry, that did not work: " + str(exc)[:140]
    return cmd.get("say") or "Done."


def speak(text: str) -> None:
    bridge._speak(str(text or "")[:300])


# --------------------------------------------------------------------------- #
# window + voice loop
# --------------------------------------------------------------------------- #
def run_gui() -> int:
    import tkinter as tk
    from tkinter import scrolledtext

    init_state()
    root = tk.Tk()
    root.title("AURA Desktop — voice control")
    root.geometry("620x500")
    root.configure(bg="#0b1119")
    root.minsize(520, 420)

    fg = "#dff4ff"
    dim = "#8fa8ba"
    accent = "#3fd2ff"
    state = {"proc": None, "active_until": 0.0, "listening": False}
    q: queue.Queue = queue.Queue()

    head = tk.Frame(root, bg="#0b1119")
    head.pack(fill="x", padx=14, pady=(12, 4))
    tk.Label(head, text="AURA Desktop", font=("Segoe UI", 17, "bold"), fg=fg, bg="#0b1119").pack(side="left")
    status = tk.StringVar(value="Mic: off — press Start listening, then say “Aura”")
    tk.Label(head, textvariable=status, font=("Segoe UI", 9), fg=dim, bg="#0b1119").pack(side="right")

    log = scrolledtext.ScrolledText(root, height=15, bg="#060c13", fg=fg, insertbackground=fg,
                                    font=("Consolas", 10), relief="flat", wrap="word")
    log.pack(fill="both", expand=True, padx=14, pady=8)
    log.configure(state="disabled")

    def add_log(line: str) -> None:
        log.configure(state="normal")
        log.insert("end", time.strftime("%H:%M:%S  ") + line + "\n")
        log.see("end")
        log.configure(state="disabled")

    def say(text: str) -> None:
        text = str(text or "").strip()
        if not text:
            return
        add_log("AURA: " + text)
        speak(text)

    def handle_command(text: str) -> None:
        add_log("You: " + text)
        cmd = parse_command(text)
        reply = execute(cmd)
        if cmd.get("action") == "deactivate":
            state["active_until"] = 0.0
        say(reply)

    def handle_heard(text: str) -> None:
        text = str(text or "").strip()
        if not text:
            return
        now = time.time()
        if re.search(WAKE_RE, text, re.I):
            rest = re.sub(WAKE_RE, "", text, count=1, flags=re.I).strip(" ,.")
            state["active_until"] = now + 10
            if len(rest.split()) >= 1:
                state["active_until"] = 0.0
                handle_command(rest)
            else:
                say("Yes?")
            return
        if now <= state["active_until"]:
            state["active_until"] = 0.0
            handle_command(text)
        else:
            add_log("(ignored, not addressed to Aura) " + text)

    def read_proc(proc: subprocess.Popen) -> None:
        try:
            for line in proc.stdout:  # type: ignore[union-attr]
                line = line.strip()
                if line:
                    q.put(line)
        except Exception:
            pass
        q.put("__MIC_STOPPED__")

    def stop_mic() -> None:
        p = state["proc"]
        if p and p.poll() is None:
            try:
                p.terminate()
            except OSError:
                pass
        state["proc"] = None
        state["listening"] = False
        status.set("Mic: off")

    def start_mic() -> None:
        if state["proc"] and state["proc"].poll() is None:
            add_log("Mic is already on.")
            return
        ps1 = ROOT / "native" / "windows" / "aura-listener.ps1"
        if not ps1.exists():
            add_log("Voice listener script missing: " + str(ps1))
            return
        try:
            p = subprocess.Popen(
                ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(ps1)],
                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace", bufsize=1,
            )
        except OSError as exc:
            add_log("Could not start the voice listener: " + str(exc))
            return
        state["proc"] = p
        state["listening"] = True
        status.set("Mic: starting…")
        add_log("Starting the Windows speech listener…")
        threading.Thread(target=read_proc, args=(p,), daemon=True).start()

    def poll_queue() -> None:
        try:
            while True:
                line = q.get_nowait()
                if line == "__MIC_STOPPED__":
                    state["proc"] = None
                    state["listening"] = False
                    status.set("Mic: off")
                    add_log("Speech listener stopped.")
                elif line.startswith("READY"):
                    status.set("Mic: listening — say “Aura”")
                    add_log("Listening. Say “Aura”, then a command like “open notepad”.")
                elif line.startswith("ERROR"):
                    add_log(line)
                    status.set("Mic: error — see log")
                elif line.startswith("HEARD "):
                    handle_heard(line[6:])
                else:
                    add_log(line)
        except queue.Empty:
            pass
        root.after(120, poll_queue)

    btns = tk.Frame(root, bg="#0b1119")
    btns.pack(fill="x", padx=14, pady=(0, 6))

    def mkbtn(text: str, cmd, bg="#122331", fg=fg):
        b = tk.Button(btns, text=text, command=cmd, bg=bg, fg=fg, activebackground="#1c3a4f",
                      activeforeground="#fff", relief="flat", font=("Segoe UI", 10, "bold"), padx=12, pady=7)
        b.pack(side="left", padx=(0, 8))
        return b

    mkbtn("Start listening", start_mic, bg="#0f6f9c", fg="#04121b")
    mkbtn("Stop listening", stop_mic)
    mkbtn("Test voice", lambda: say("AURA desktop is ready."))

    row = tk.Frame(root, bg="#0b1119")
    row.pack(fill="x", padx=14, pady=(0, 12))
    entry = tk.Entry(row, bg="#060c13", fg=fg, insertbackground=fg, relief="flat", font=("Segoe UI", 11))
    entry.pack(side="left", fill="x", expand=True, ipady=7, padx=(0, 8))

    def run_typed(_evt=None):
        text = entry.get().strip()
        entry.delete(0, "end")
        if text:
            handle_command(text)

    entry.bind("<Return>", run_typed)
    mkbtn_row = tk.Button(row, text="Run", command=run_typed, bg="#0f6f9c", fg="#04121b",
                          activebackground="#1c3a4f", relief="flat", font=("Segoe UI", 10, "bold"), padx=16, pady=7)
    mkbtn_row.pack(side="right")

    add_log("AURA Desktop ready. Type a command or press Start listening.")
    add_log("Commands: open notepad / calculator / browser / downloads, volume up, mute, take a screenshot, lock computer, system status, remind me in 10 minutes to …")
    root.protocol("WM_DELETE_WINDOW", lambda: (stop_mic(), root.destroy()))
    root.after(120, poll_queue)
    root.mainloop()
    return 0


def selftest() -> int:
    samples = [
        "what time is it",
        "open notepad",
        "open downloads",
        "open youtube.com",
        "volume up",
        "take a screenshot",
        "lock computer",
        "system status",
        "copy hello world",
        "remind me in 10 minutes to call mom",
        "timer for 2 minutes",
        "note: buy milk and eggs",
        "search the web for qiskit tutorial",
        "open definitely-not-an-app",
        "Aura", "what can you do",
    ]
    out = []
    for s in samples:
        c = parse_command(s)
        out.append({"text": s, "action": c["action"], "args": c["args"], "say": c["say"][:60]})
    print(json.dumps(out, ensure_ascii=False, indent=1))
    return 0


def main(argv: list[str] | None = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    if "--selftest" in argv:
        return selftest()
    return run_gui()


if __name__ == "__main__":
    sys.exit(main())
