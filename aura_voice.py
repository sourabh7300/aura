#!/usr/bin/env python3
"""AURA Desktop — the Jarvis-style voice controller for Windows.

One window does everything:

  * starts the local bridge (127.0.0.1:8765) and the background job scheduler, so
    the AURA web app (Workbench → Desktop) can use the same token and controls;
  * listens with Windows' built-in speech recogniser (System.Speech, offline);
  * wakes on "Aura" / "Jarvis" and runs the next command, or runs typed commands
    straight away;
  * controls the PC through the allowlisted actions in aura_bridge.py: opens any
    installed app by Start Menu name, opens sites/folders, volume and media keys,
    window control (show desktop, switch, close, minimize, maximize, task manager),
    screenshot, clipboard, typing, key presses, lock/sleep/restart/shutdown (with
    spoken confirmation), notes, file search, math, time/date and reminders;
  * shows everything clearly: live status light, heard text, AURA's reply, a log,
    quick buttons, a help list and the token for the web app.

Run:
    py aura_voice.py                # full window (voice + bridge)
    py aura_voice.py --selftest     # parse sample commands, print JSON (no mic)
"""
from __future__ import annotations

import json
import os
import queue
import re
import secrets
import subprocess
import sys
import threading
import time
from pathlib import Path
from urllib.parse import quote_plus

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import aura_bridge as bridge  # noqa: E402

# Windows' dictation grammar hears the spoken name "Aura" in several ways —
# "aura", "ora", "or a", "or at" — so all common shapes count as the wake word.
WAKE_RE = re.compile(r"^(?:(?:hey|ok|okay|oye|suno)\s+)?(aura|aur|oura|ora|are|aara|aaroh|ara|jarvis|jarvish|or at|or a|or|जार्विस|ओरा|ऑरा)\b[\s,:!.\-।]*(.*)$", re.I)

HELP_TEXT = """HOW TO TALK TO AURA
  Default mode: say "Aura" first, OR press the big "Tap to talk" button, then give a command.
  Aura does not answer background noise or chatter on its own.
  Always active is OFF by default. Turn it ON only when you want to speak commands with no wake word.
  Say "stop listening" to pause; say "Aura" or tap Talk to wake again.
  Aura ignores its own voice while it is speaking and ignores low-confidence sound.

Greetings and updates
  hello / hello boss / hi / hi boss / good morning / good evening
  how are you  |  thank you  |  who are you  |  what's new  |  work update  |  what can you do

Open things
  open notepad / calculator / paint / files / settings / browser
  open <any installed app>        (it searches the Start Menu, e.g. "open spotify")
  open youtube.com                (any website)
  open downloads / documents / screenshots / aura folder
  task manager kholo  |  control panel kholo

Sound and media
  volume up  |  volume down  |  set volume to 30  |  mute
  play / pause  |  next track  |  previous track
  music bajao  |  volume badhao  |  aawaz band karo

Windows
  show desktop  |  minimize all  |  switch window  |  maximize  |  minimize
  close window  |  close notepad  |  task manager

Screen, typing, clipboard
  take a screenshot  |  screenshot lo
  copy <text>  |  what is on my clipboard
  type <text>  |  type karo <text>
  press enter / escape / tab / ctrl+c / ctrl+v / ctrl+a / ctrl+z / alt+tab

Power (asks for confirmation)
  lock computer  |  sleep  |  shutdown  |  restart  |  log off
  "confirm" runs it, "cancel" stops it (shutdown/restart wait 20 seconds)

Info and tasks
  what time is it  |  what is the date  |  12 * 8 (maths)
  system status  |  battery  |  free space
  note: buy milk  |  remember buy milk
  search files for report  |  file dhoondo report
  remind me in 10 minutes to call mom  |  timer for 5 minutes
  10 minute me yaad dilana call mom

Wake word
  Say "Aura" first, then a command in the next 12 seconds.
  Typing in the box runs the command immediately (no wake word needed).

Control from your phone
  Keep the phone on the same Wi-Fi. Press "Copy phone link" below and open it
  on the phone. The phone page has the same buttons, command box, apps, volume,
  files and reminders. Only this phone with the token can control the PC.
"""

QUICK = [
    ("Notepad", "open notepad"),
    ("Calculator", "open calculator"),
    ("Browser", "open browser"),
    ("Screenshot", "take a screenshot"),
    ("Volume up", "volume up"),
    ("Mute", "mute"),
    ("Show desktop", "show desktop"),
    ("System status", "system status"),
    ("Lock", "lock computer"),
    ("Hello boss", "hello boss"),
    ("Updates", "what's new"),
]


def _cfg_path() -> Path:
    base = Path(os.getenv("LOCALAPPDATA") or os.path.expanduser("~")) / "AURA"
    return base / "desktop.json"


def load_cfg() -> dict:
    cfg = {"token": "", "voice_on": True, "mute": False, "always_top": False, "lan": True, "always_active": False, "cfg_version": 3}
    data = {}
    try:
        raw_data = json.loads(_cfg_path().read_text(encoding="utf-8"))
        if isinstance(raw_data, dict):
            data = raw_data
            cfg.update({k: data[k] for k in cfg if k in data})
    except (OSError, ValueError):
        pass
    # v2: always-active is OFF by default. Migrate an old config once so a saved
    # "true" from v1 does not keep answering background sounds.
    try:
        old_version = int(data.get("cfg_version") or 1)
    except (TypeError, ValueError):
        old_version = 1
    if old_version < 3:
        cfg["always_active"] = False
        cfg["cfg_version"] = 3
        save_cfg(cfg)
    if not cfg.get("token"):
        cfg["token"] = secrets.token_urlsafe(18)
        save_cfg(cfg)
    return cfg


def save_cfg(cfg: dict) -> None:
    try:
        p = _cfg_path()
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(cfg, indent=1), encoding="utf-8")
    except OSError:
        pass


def init_state(token: str = "voice-local") -> None:
    bridge.STATE["live"] = True
    bridge.STATE["roots"] = bridge.build_roots([])
    bridge.STATE["token"] = token or bridge.STATE["token"] or "voice-local"


# --------------------------------------------------------------------------- #
# small pure helpers
# --------------------------------------------------------------------------- #
def _duration_seconds(phrase: str) -> int | None:
    m = re.search(r"(\d+(?:\.\d+)?)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)", phrase, re.I)
    if m:
        n = float(m.group(1))
        unit = m.group(2).lower()
        return int(n * (1 if unit.startswith("sec") else 60 if unit.startswith("min") else 3600))
    m = re.search(r"(\d+(?:\.\d+)?)\s*(second|sec|minute|min|hour|hr|ghante|ghanta|samay|मिनट|सेकंड|घंटे)", phrase, re.I)
    if m:
        n = float(m.group(1))
        unit = m.group(2).lower()
        if unit.startswith(("sec", "सेकंड")):
            return int(n)
        if unit.startswith(("min", "ghanta", "ghante", "samay", "मिनट", "घंटे")):
            return int(n * 60)
        return int(n * 3600)
    words = {"a": 1, "an": 1, "one": 1, "two": 2, "three": 3, "five": 5, "ten": 10,
             "fifteen": 15, "twenty": 20, "thirty": 30, "forty-five": 45, "sixty": 60}
    w = re.search(r"\b(one|two|three|five|ten|fifteen|twenty|thirty|forty-five|sixty|a|an)\s+(second|sec|minute|min|hour|hr)s?\b", phrase, re.I)
    if not w:
        return None
    n = words.get(w.group(1).lower(), 1)
    unit = w.group(2).lower()
    return int(n * (1 if unit.startswith("sec") else 60 if unit.startswith("min") else 3600))


def wake_split(text: str) -> tuple[bool, str]:
    """True + rest when the sentence starts with the wake word.

    Dictation can produce a doubled wake ("Or are lightly in 5 seconds ...", where
    "Or" is one hearing of Aura and "are" the next), so leading wake-like words are
    stripped up to three times before the command remains.
    """
    cur = str(text or "").strip()
    rest = ""
    woke = False
    generic = {"or", "are"}
    for _ in range(3):
        m = WAKE_RE.match(cur)
        if not m:
            break
        token = m.group(1).lower()
        cand = (m.group(2) or "").strip(" ,.!?।")
        if token in generic:
            # "or" / "are" are normal English words too: only count them as the wake
            # word when followed by another wake token or a real command, never for
            # random background talk.
            if not cand:
                break
            if not WAKE_RE.match(cand):
                c = parse_command(cand)
                if c.get("action") == "none" and "did not catch" in str(c.get("say") or "").lower():
                    break
        woke = True
        rest = cand
        if not rest or rest == cur:
            break
        cur = rest
    return (woke, rest) if woke else (False, "")


def eval_math(src: str) -> float | None:
    """Safe arithmetic for spoken sums like '12 * 8' or 'what is 15% of 200'."""
    s = str(src or "").replace("x", "*").replace("×", "*").replace("÷", "/").replace("^", "**")
    # convert "15% of 200" to "(15/100)*200" and bare "15%" to "(15/100)"
    s = re.sub(r"(\d+(?:\.\d+)?)\s*%\s*of\s*", r"(\1/100)*", s, flags=re.I)
    s = re.sub(r"(\d+(?:\.\d+)?)\s*%", r"(\1/100)", s)
    if not re.search(r"\d", s) or not re.search(r"[+\-*/]", s):
        return None
    if not re.fullmatch(r"[0-9+\-*/().\s]+", s):
        return None
    try:
        val = eval(s, {"__builtins__": {}}, {})  # noqa: S307 — digits and operators only
    except Exception:
        return None
    return float(val) if isinstance(val, (int, float)) else None


def _fmt_num(n: float) -> str:
    r = round(float(n), 8)
    return str(int(r)) if r == int(r) else str(r)


# --------------------------------------------------------------------------- #
# command parser: {say, action, args, confirm}
# --------------------------------------------------------------------------- #
def parse_command(text: str) -> dict:
    """Turn one spoken/typed sentence into an action. Pure: no side effects."""
    raw = str(text or "").strip()
    # dictation often puts a filler syllable in front of a command ("a open notepad")
    raw = re.sub(r"^(?:(?:a|i|uh|um|ah|eh|hmm)\s+)+", "", raw, flags=re.I)
    t = re.sub(r"\s+", " ", raw).strip().lower().strip(" .!?।")
    out = {"say": "", "action": "none", "args": {}, "confirm": False}
    if not t:
        return out

    def R(say, action="none", args=None, confirm=False):
        out["say"] = say
        out["action"] = action
        out["args"] = args or {}
        out["confirm"] = confirm
        return out

    # date and time
    if re.search(r"\b(what('s| is)? the time|what time is it|time kya|kitna time|samay kya)\b", t) or t in ("time", "समय"):
        return R("The time is " + time.strftime("%I:%M %p").lstrip("0"))
    if re.search(r"\b(what('s| is)? (the |today's )?date|what day is it|aaj ki date|tareekh)\b", t) and len(t.split()) <= 6:
        return R("Today is " + time.strftime("%A, %d %B %Y").lstrip("0"))
    # greetings and polite small talk ("hello boss" and friends)
    if re.match(r"^(?:hello|hi|hey|namaste|namaskar|good morning|good afternoon|good evening)(?:\s+(?:aura|boss|sir|there))*$", t):
        if t.startswith("good morning"):
            return R("Good morning, boss. I am Aura. How can I help you today?")
        if t.startswith("good afternoon"):
            return R("Good afternoon, boss. I am Aura. How can I help you today?")
        if t.startswith("good evening"):
            return R("Good evening, boss. I am Aura. How can I help you today?")
        return R("Hello boss. I am Aura. How can I help you today?")
    if re.match(r"^(?:how are you|how are you doing|how('s| is) it going|kaise ho|kaisi ho|kya haal|kya haal hai)(?:\s+(?:aura|boss|sir))?$", t):
        return R("I am doing well, boss. Thank you for asking. How can I help you today?")
    if re.match(r"^(?:thank you|thanks|thank u|thank you so much|thanks a lot|shukriya|dhanyavad)(?:\s+(?:aura|boss|sir))?$", t):
        return R("You are welcome, boss. I am here whenever you need me.")
    if re.match(r"^(?:who are you|what is your name|what's your name|introduce yourself|tum kaun ho|tumhara naam kya hai)$", t):
        return R("I am Aura, your desktop assistant, boss. I can open apps, control sound, windows and this computer, set reminders, search files and answer your questions.")
    if re.search(r"\b(help|what can you do|commands|kya kar sakte ho|madad|features)\b", t):
        return R("I can open any installed app, open websites and folders, control volume and media, control windows, take a screenshot, read and set the clipboard, type text, press keys, lock, sleep, restart or shut down with confirmation, search files, do maths, and set reminders, boss. Ask what's new for the latest updates, or open Help in the window for the full list.")
    if re.search(r"\b(work update|daily update|give me an update|give me the update|brief me|status update|computer update|what's the status|whats the status|kaam ka update)\b", t):
        return R("Let me check your computer for the update, boss.", "system_status")
    if re.search(r"\b(what's new|whats new|what is new|updates?|what changed|new features?|kya naya|kya naya hai|latest news|changelog)\b", t) and len(t.split()) <= 6:
        return R("Here is your update, boss. Aura now listens in always active mode, so you can just speak. It wakes on Aura or on the Talk button, opens any installed app, controls volume, windows, typing and power, searches files, sets reminders, works from your phone on the same Wi-Fi, and answers you in a polite voice.")
    if re.search(r"\b(goodbye|stop listening|go to sleep|sleep now|so jao|band karo sunna)\b", t) and len(t.split()) <= 5:
        return R("Standing by, boss. Say Aura or tap the Talk button to wake me.", "deactivate")

    # confirmation words are handled by the window; here they are plain replies
    if t in ("confirm", "confirm it", "yes", "yes do it", "haan", "ha kar do", "कर दो", "हाँ"):
        return R("Confirmed.", "confirm")
    if t in ("cancel", "cancel it", "no", "stop it", "nahi", "na", "नहीं", "रुको"):
        return R("Cancelled.", "cancel")

    # reminders (English and Hinglish)
    if re.search(r"yaad dilana|yaad dila|remind kar", t):
        dur = _duration_seconds(t)
        m = re.match(r"^(.+?)\s*(?:me|mein|mein|baad|after)\s*(?:yaad dilana|yaad dila|remind kar(?:o|na)?)\s*(.*)$", t)
        title = "Reminder"
        if m:
            rest_title = m.group(2).strip()
            if rest_title:
                title = rest_title
            if not dur:
                dur = _duration_seconds(m.group(1))
        if not dur or dur <= 0:
            return R("Tell me the time, for example: 10 minute me yaad dilana call mom.")
        return R("Theek hai, main yaad dila dunga " + (str(max(1, round(dur / 60))) + " minute me." if dur >= 60 else str(dur) + " second me."),
                 "add_job", {"title": title[:140], "body": "Set by AURA Desktop", "kind": "notify", "in_seconds": dur})
    if re.search(r"\bremind me\b", t) or ("timer" in t and _duration_seconds(t)):
        dur = _duration_seconds(t)
        if not dur or dur <= 0:
            return R("Tell me how long, for example: remind me in 10 minutes to take a break.")
        title = "Reminder"
        m = re.search(r"\bremind me\b.*?\b(?:to|that|about)\s+(.+?)(?:\s+in\s+|\s+after\s+|$)", t)
        if m and m.group(1).strip():
            title = m.group(1).strip()
        elif "timer" in t:
            title = "Timer finished"
        mins = max(1, round(dur / 60))
        say = "Okay, I will remind you in " + (str(mins) + " minute" + ("" if mins == 1 else "s") if dur >= 60 else str(dur) + " seconds") + "."
        return R(say, "add_job", {"title": title[:140], "body": "Set by AURA Desktop", "kind": "notify", "in_seconds": dur})

    # maths: "what is 12 * 8", "15% of 200", "2+2"
    m = re.match(r"^(?:what is|what's|whats|calculate|calc|how much is|kitna hota hai|kitna hai)?\s*([0-9][0-9+\-*/().%\s]*(?:\s*(?:x|×|\*|/|\+|-)\s*[0-9][0-9+\-*/().%\s]*)+)\s*(?:=|kitna|hota hai)?$", raw.strip(), re.I)
    if not m:
        m2 = re.match(r"^(?:what is|what's|whats|calculate|calc|how much is|kitna hota hai|kitna hai)\s+(.+)$", raw.strip(), re.I)
        cand = m.group(1) if m else (m2.group(1) if m2 else "")
    else:
        cand = m.group(1)
    if not cand and eval_math(raw) is not None:
        cand = raw
    if cand:
        val = eval_math(cand)
        if val is not None:
            return R("That is " + _fmt_num(val) + ".")
    m = re.match(r"^(?:what is|what's|whats|calculate|kitna hota hai|kitna hai)\s+(\d+(?:\.\d+)?)\s*(?:percent|%)\s*(?:of)\s*(\d+(?:\.\d+)?)$", raw.strip(), re.I)
    if m:
        return R("That is " + _fmt_num(float(m.group(1)) / 100 * float(m.group(2))) + ".")

    # reminders with "in <time> to <task>" (also covers dictation hearing "remind" as "lightly")
    m_r = re.match(r"^(?:lightly|remind(?:\s+me)?|reminder)\s+in\s+(.+?)\s+to\s+(.+)$", t)
    if m_r:
        dur = _duration_seconds(m_r.group(1))
        if dur and dur > 0:
            title = m_r.group(2).strip()[:140] or "Reminder"
            mins = max(1, round(dur / 60))
            say = "Okay, I will remind you in " + (str(mins) + " minute" + ("" if mins == 1 else "s") if dur >= 60 else str(dur) + " seconds") + "."
            return R(say, "add_job", {"title": title, "body": "Set by AURA Desktop", "kind": "notify", "in_seconds": dur})

    # system status (dictation often hears "system" as "assistance")
    if re.search(r"\b(system status|assistance status|assistant status|system stats|status report|health check|computer status|battery|how much ram|memory|free space|disk space|uptime|system kaisa|computer kaisa)\b", t):
        return R("Checking this computer.", "system_status")

    # power
    if re.search(r"\b(shut ?down|power off|computer band karo|pc band karo|शट ?डाउन)\b", t):
        return R("Shut down this computer? Say confirm to run it, or cancel. It waits 20 seconds and you can say cancel shutdown.", "system_power", {"mode": "shutdown"}, True)
    if re.search(r"\b(restart|reboot|computer restart karo|restart karo)\b", t):
        return R("Restart this computer? Say confirm to run it, or cancel. It waits 20 seconds.", "system_power", {"mode": "restart"}, True)
    if re.search(r"\b(sleep|suspend|so jao|computer sleep karo)\b", t) and len(t.split()) <= 5:
        return R("Put this computer to sleep? Say confirm or cancel.", "system_power", {"mode": "sleep"}, True)
    if re.search(r"\b(log ?off|log out|sign out|logoff|logout)\b", t):
        return R("Log off this computer? Say confirm or cancel.", "system_power", {"mode": "logoff"}, True)
    if re.search(r"\b(cancel shutdown|abort shutdown|shutdown cancel)\b", t):
        return R("Shutdown cancelled.", "system_power", {"mode": "cancel"})

    # lock screen
    if re.search(r"\b(lock (the )?(computer|screen|pc|laptop)|lock it|lock|computer lock karo|lock karo|lock kar do)\b", t) and len(t.split()) <= 6:
        return R("Locking the computer, boss.", "lock_screen")

    # media and volume
    if re.search(r"\b(volume up|increase volume|louder|turn it up|volume badhao|aawaz badhao|volume zyada)\b", t):
        return R("Volume up.", "media_control", {"command": "volume_up"})
    if re.search(r"\b(volume down|decrease volume|quieter|lower volume|turn it down|volume kam|aawaz kam)\b", t):
        return R("Volume down.", "media_control", {"command": "volume_down"})
    m = re.match(r"^(?:set volume to|set volume|volume)\s+(\d{1,3})\s*(?:percent|%|par|pe)?$", t)
    if m:
        lvl = int(m.group(1))
        if 0 <= lvl <= 100:
            return R("Setting volume to " + str(lvl) + " percent.", "set_volume", {"level": lvl})
        return R("Volume must be between 0 and 100.")
    if re.search(r"\b(mute|unmute|mute sound|aawaz band|sound band|mute karo)\b", t):
        return R("Muted or unmuted.", "media_control", {"command": "mute"})
    if re.search(r"\b(music bajao|song bajao|gaana bajao|music play karo|music chalao)\b", t):
        return R("Playing or pausing music.", "media_control", {"command": "play_pause"})
    if re.search(r"\b(play|pause|play pause|resume)\b", t) and len(t.split()) <= 4:
        return R("Play or pause.", "media_control", {"command": "play_pause"})
    if re.search(r"\b(next track|next song|next)\b", t) and len(t.split()) <= 3:
        return R("Next track.", "media_control", {"command": "next"})
    if re.search(r"\b(previous track|previous song|previous|back track)\b", t) and len(t.split()) <= 4:
        return R("Previous track.", "media_control", {"command": "prev"})

    # screenshot
    if re.search(r"\b(take a screenshot|screenshot|capture (the )?screen|screen shot|screenshot lo|screenshot le|screen capture)\b", t):
        return R("Screenshot saved, boss.", "screenshot")

    # clipboard
    if re.search(r"\b(what('s| is)? on my clipboard|read (the )?clipboard|clipboard padho|clipboard kya hai)\b", t) and not t.startswith("copy"):
        return R("Reading the clipboard.", "clipboard", {"mode": "get"})
    m = re.match(r"^(?:copy|clipboard set)\s+(.+)$", raw, re.I)
    if m:
        return R("Copied to the clipboard.", "clipboard", {"mode": "set", "text": m.group(1)[:4000]})

    # typing and keys
    m = re.match(r"^(?:type karo|type|likho|write)\s+(.+)$", raw, re.I)
    if m:
        return R("Typing it now.", "type_text", {"text": m.group(1)[:1000]})
    m = re.match(r"^(?:press|press karo|dabao|key)\s+(.+?)(?:\s+(?:key|button|dabao))?$", raw, re.I)
    if m:
        key = m.group(1).strip().lower().replace(" ", "")
        aliases = {"ctrl c": "ctrl+c", "control c": "ctrl+c", "ctrl v": "ctrl+v", "control v": "ctrl+v"}
        key = aliases.get(m.group(1).strip().lower(), key)
        if key in bridge.KEY_MAP:
            return R("Pressing " + key + ".", "send_keys", {"key": key})
        return R("That key is not in my list. Try enter, escape, tab, space, backspace, ctrl+c, ctrl+v, ctrl+a, ctrl+s, ctrl+z, alt+tab.")

    # window control
    if re.search(r"\b(show desktop|desktop dikhao)\b", t):
        return R("Showing the desktop.", "window_control", {"command": "show_desktop"})
    if re.search(r"\b(minimize all|minimize everything|minimize everything|sab minimize karo|sab minimize)\b", t):
        return R("Minimizing all windows.", "window_control", {"command": "minimize_all"})
    if re.search(r"\b(switch window|alt tab|next window|window switch|dusri window)\b", t):
        return R("Switching window.", "window_control", {"command": "switch"})
    if re.search(r"\b(task manager|taskmgr)\b", t):
        return R("Opening Task Manager.", "window_control", {"command": "task_manager"})
    if re.search(r"^(maximize|window maximize|maximize window|bada karo)\b", t):
        return R("Maximizing the window.", "window_control", {"command": "maximize"})
    if re.search(r"^(minimize|window minimize|minimize window|chhota karo)\b", t):
        return R("Minimizing the window.", "window_control", {"command": "minimize"})
    if re.search(r"^(close window|window band karo|window close|close this window|band karo window|window close karo)\b", t):
        return R("Close the active window? Say confirm or cancel. Unsaved work in that window may be lost.", "window_control", {"command": "close"}, True)
    m = re.match(r"^(?:close|quit|exit|band karo)\s+(?!window\b|active\b)(.+?)(?:\s+app|\s+application|\s+ko)?$", raw, re.I)
    if not m:
        m = re.match(r"^(.+?)\s+(?:band karo|close karo|quit karo)$", raw, re.I)
    if m:
        name = m.group(1).strip().lower()
        if name in ("window", "the window", "active window"):
            return R("Close the active window? Say confirm or cancel. Unsaved work in that window may be lost.", "window_control", {"command": "close"}, True)
        if name not in ("it", "this", "the window") and len(name) <= 40 and name not in ("computer", "pc", "laptop", "shutdown", "sleep"):
            return R("Close " + name + "? Say confirm or cancel. Unsaved work may be lost.", "close_app", {"name": name}, True)

    # notes
    m = re.match(r"^(?:note|remember|save note|note banao|yaad rakho)[:\s]+(.+)$", raw, re.I)
    if m:
        content = m.group(1).strip()
        title = " ".join(content.split()[:6])[:60] or "Note"
        return R("Note saved.", "note", {"title": title, "content": content})

    # file search
    m = re.match(r"^(?:search files for|find file|find files named|file dhoondo|file dhundo|search files named)\s+(.+)$", raw, re.I)
    if m:
        return R("Searching your folders for " + m.group(1).strip() + ".", "search_files", {"query": m.group(1).strip()[:60]})

    # web search
    m = re.match(r"^(?:search (?:the )?(?:web|google) for|google|search for|google karo)\s+(.+)$", raw, re.I)
    if m:
        url = "https://www.google.com/search?q=" + quote_plus(m.group(1).strip())
        return R("Searching the web for " + m.group(1).strip() + ".", "open_url", {"url": url})

    # open a site, folder or app (English and Hinglish "kholo")
    m = re.match(r"^(?:open|launch|start|kholo|khol do|chalu karo)\s+(?:the\s+|my\s+)?(.+?)(?:\s+(?:please|kholo|khol do|start karo))?$", raw, re.I)
    if not m:
        m = re.match(r"^(.+?)\s+(?:kholo|khol do|open karo|start karo)$", raw, re.I)
    if m:
        target = m.group(1).strip().lower().strip(" .")
        if target in ("downloads", "download", "downloads folder"):
            return R("Opening downloads.", "open_folder", {"path": str(Path.home() / "Downloads")})
        if target in ("documents", "documents folder", "my documents"):
            return R("Opening documents.", "open_folder", {"path": str(Path.home() / "Documents")})
        if target in ("aura folder", "aura folder kholo"):
            p = Path.home() / "AURA"
            if not p.is_dir():
                p = Path.home() / "Downloads"
            return R("Opening the AURA folder.", "open_folder", {"path": str(p)})
        if target == "screenshots":
            root = bridge.allowed_roots()[0] if bridge.allowed_roots() else Path.home() / "Downloads"
            return R("Opening screenshots.", "open_folder", {"path": str(root / "screenshots")})
        if re.match(r"^(https?://|www\.)", target) or re.match(r"^[a-z0-9-]+\.(com|in|org|net|io|dev|co|ai|app|me|edu|gov)(/.*)?$", target):
            url = target if target.startswith("http") else "https://" + target
            return R("Opening " + target + " for you, boss.", "open_url", {"url": url})
        app = bridge.APP_ALIASES.get(target, target)
        return R("Opening " + target + " for you, boss.", "open_app", {"app": app})

    return R("Sorry boss, I did not catch a command in that. Say what can you do for the full list, or try: open notepad, volume up, or take a screenshot.")


# --------------------------------------------------------------------------- #
# action runner
# --------------------------------------------------------------------------- #
def _fmt_status() -> str:
    r = bridge.act_health_check({})
    ps = r.get("powershell") or {}
    bits = []
    mem = ps.get("memory") or {}
    if mem.get("FreeGB") is not None and mem.get("TotalGB") is not None:
        bits.append("Memory " + str(mem["FreeGB"]) + " of " + str(mem["TotalGB"]) + " GB free")
    for d in (ps.get("drives") or [])[:2]:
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
    return ("Here is your computer status, boss. " + ", ".join(bits) + ".") if bits else "Sorry boss, system status is available but PowerShell did not answer."


def execute(cmd: dict) -> str:
    """Run a parsed command through the bridge's allowlisted actions."""
    action = cmd.get("action") or "none"
    a = dict(cmd.get("args") or {})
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
        elif action == "set_volume":
            bridge.act_set_volume(a)
        elif action == "screenshot":
            bridge.act_screenshot({})
        elif action == "lock_screen":
            bridge.act_lock_screen({})
        elif action == "system_power":
            a["confirm"] = True
            bridge.act_system_power(a)
        elif action == "window_control":
            if a.get("command") == "close":
                a["confirm"] = True
            bridge.act_window_control(a)
        elif action == "close_app":
            a["confirm"] = True
            bridge.act_close_app(a)
        elif action == "send_keys":
            bridge.act_send_keys(a)
        elif action == "type_text":
            bridge.act_type_text(a)
        elif action == "clipboard":
            r = bridge.act_clipboard(a)
            if a.get("mode") == "get":
                txt = (r.get("text") or "").strip()
                return ("Your clipboard says: " + txt[:250]) if txt else "The clipboard is empty."
        elif action == "system_status":
            return _fmt_status()
        elif action == "search_files":
            r = bridge.act_search_files(a)
            hits = r.get("matches") or []
            if not hits:
                return "No files matched " + a.get("query", "") + " in your folders."
            names = ", ".join(Path(h).name for h in hits[:5])
            return "Found " + str(len(hits)) + " file" + ("" if len(hits) == 1 else "s") + ": " + names + (". First path: " + hits[0] if len(hits) == 1 else ".")
        elif action == "add_job":
            r = bridge.act_add_job(a)
            job = r.get("job") or {}
            when = time.strftime("%I:%M %p", time.localtime(int(job.get("at", 0)) / 1000)).lstrip("0")
            return "Done boss, reminder set for " + when + ": " + str(job.get("title") or "")
        elif action == "note":
            r = bridge.act_create_note(a)
            return "Note saved at " + str(r.get("path") or "")
        elif action == "deactivate":
            return cmd.get("say") or "Standing by."
        elif action in ("confirm", "cancel"):
            return cmd.get("say") or "Okay."
    except Exception as exc:  # never crash the agent on one failed action
        return "Sorry, that did not work: " + str(exc)[:160]
    return cmd.get("say") or "Done."


def speak(text: str, muted: bool = False):
    if muted:
        return None
    return bridge._speak(str(text or "")[:300])


# --------------------------------------------------------------------------- #
# the desktop window
# --------------------------------------------------------------------------- #
def run_gui(wav_path: str | None = None) -> int:
    import tkinter as tk
    from tkinter import scrolledtext

    cfg = load_cfg()
    init_state(cfg["token"])
    bridge.STATE["port"] = 8765
    httpdb = {"srv": None}
    bridge_note = "Local bridge running on http://127.0.0.1:8765"

    def start_bridge(lan: bool) -> str:
        old = httpdb.get("srv")
        if old is not None:
            try:
                old.shutdown()
                old.server_close()
            except Exception:
                pass
            httpdb["srv"] = None
        bridge.STATE["lan"] = bool(lan)
        host = "0.0.0.0" if lan else "127.0.0.1"
        try:
            from http.server import ThreadingHTTPServer
            srv = ThreadingHTTPServer((host, 8765), bridge.BridgeHandler)
            httpdb["srv"] = srv
            threading.Thread(target=srv.serve_forever, name="aura-bridge", daemon=True).start()
            return "Local bridge: http://127.0.0.1:8765" + (" · Wi-Fi remote ON (port 8765)" if lan else " · local only")
        except OSError:
            return "Bridge port 8765 is already in use (another agent is running). Voice still works here."
        except Exception as exc:
            return "Bridge could not start: " + str(exc)[:80]

    bridge_note = start_bridge(bool(cfg.get("lan", True)))
    threading.Thread(target=bridge.scheduler_loop, name="aura-jobs", daemon=True).start()

    def phone_link() -> str:
        if not bridge.STATE.get("lan"):
            return "Phone control is off. Tick “Phone control (Wi-Fi)” to turn it on."
        ip = bridge.lan_ip()
        if not ip:
            return "No Wi-Fi address found. Connect this PC to Wi-Fi and try again."
        return "Phone (same Wi-Fi): http://%s:8765/remote#t=%s" % (ip, cfg["token"])

    root = tk.Tk()
    root.title("AURA Desktop — voice control")
    root.geometry("760x680")
    root.minsize(620, 560)
    root.configure(bg="#0b1119")
    root.attributes("-topmost", bool(cfg.get("always_top")))

    BG, CARD, FG, DIM, ACC, GOOD, WARN = "#0b1119", "#101b26", "#e6f4ff", "#8fa8ba", "#3fd2ff", "#54e39b", "#ffb86b"
    state = {"proc": None, "active_until": 0.0, "tap_until": 0.0, "speaking_until": 0.0,
             "always_active": bool(cfg.get("always_active", False)), "always_paused": False, "greeted": False,
             "want_listen": False, "mute": bool(cfg.get("mute")),
             "pending": None, "last_heard": "", "last_reply": "", "wav_mode": bool(wav_path)}
    q: queue.Queue = queue.Queue()

    # ---------- header ----------
    head = tk.Frame(root, bg=BG)
    head.pack(fill="x", padx=16, pady=(12, 6))
    tk.Label(head, text="AURA Desktop", font=("Segoe UI", 18, "bold"), fg=FG, bg=BG).pack(side="left")
    dot = tk.Canvas(head, width=18, height=18, bg=BG, highlightthickness=0)
    dot.pack(side="left", padx=(12, 6))
    dot_id = dot.create_oval(3, 3, 15, 15, fill="#40556a", outline="")
    status_var = tk.StringVar(value="Starting…")
    tk.Label(head, textvariable=status_var, font=("Segoe UI", 10), fg=DIM, bg=BG).pack(side="left")
    top_right = tk.Frame(head, bg=BG)
    top_right.pack(side="right")

    def set_status(text, color=None):
        status_var.set(text)
        if color:
            try:
                dot.itemconfig(dot_id, fill=color)
            except Exception:
                pass

    # ---------- last exchange card ----------
    card = tk.Frame(root, bg=CARD, highlightbackground="#1e3347", highlightthickness=1)
    card.pack(fill="x", padx=16, pady=(0, 8))
    tk.Label(card, text="YOU SAID", font=("Segoe UI", 8, "bold"), fg=DIM, bg=CARD).pack(anchor="w", padx=12, pady=(8, 0))
    heard_var = tk.StringVar(value="—")
    tk.Label(card, textvariable=heard_var, font=("Segoe UI", 13, "bold"), fg=FG, bg=CARD, wraplength=690, justify="left").pack(anchor="w", padx=12, pady=(0, 6))
    tk.Label(card, text="AURA", font=("Segoe UI", 8, "bold"), fg=DIM, bg=CARD).pack(anchor="w", padx=12)
    reply_var = tk.StringVar(value="Hello boss. Aura is ready. Just speak your command, say “Aura”, or tap Talk.")
    tk.Label(card, textvariable=reply_var, font=("Segoe UI", 12), fg=ACC, bg=CARD, wraplength=690, justify="left").pack(anchor="w", padx=12, pady=(0, 10))

    # ---------- log ----------
    log = scrolledtext.ScrolledText(root, height=11, bg="#060c13", fg=FG, insertbackground=FG,
                                    font=("Consolas", 9), relief="flat", wrap="word")
    log.pack(fill="both", expand=True, padx=16, pady=(0, 6))
    log.configure(state="disabled")

    def add_log(line):
        log.configure(state="normal")
        log.insert("end", time.strftime("%H:%M:%S  ") + line + "\n")
        log.see("end")
        log.configure(state="disabled")

    # ---------- bridge status + token ----------
    foot = tk.Frame(root, bg=CARD, highlightbackground="#1e3347", highlightthickness=1)
    foot.pack(fill="x", padx=16, pady=(0, 6))
    bridge_var = tk.StringVar(value=bridge_note)
    tk.Label(foot, textvariable=bridge_var, font=("Segoe UI", 9), fg=DIM, bg=CARD).pack(anchor="w", padx=10, pady=(6, 0))
    phone_row = tk.Frame(foot, bg=CARD)
    phone_row.pack(fill="x", padx=10, pady=(2, 0))
    tk.Label(phone_row, text="Phone link:", font=("Segoe UI", 9, "bold"), fg=FG, bg=CARD).pack(side="left")
    phone_var = tk.StringVar(value=phone_link())
    tk.Label(phone_row, textvariable=phone_var, font=("Consolas", 9), fg=GOOD, bg=CARD, wraplength=520, justify="left").pack(side="left", padx=(6, 0))
    tok_row = tk.Frame(foot, bg=CARD)
    tok_row.pack(fill="x", padx=10, pady=(2, 8))
    tk.Label(tok_row, text="AURA app token:", font=("Segoe UI", 9, "bold"), fg=FG, bg=CARD).pack(side="left")
    tok_var = tk.StringVar(value=cfg["token"])
    tok_entry = tk.Entry(tok_row, textvariable=tok_var, bg="#060c13", fg=ACC, relief="flat", font=("Consolas", 10), width=34, state="readonly", readonlybackground="#060c13")
    tok_entry.pack(side="left", padx=(6, 6), ipady=3)
    tk.Label(tok_row, text="paste it in Web AURA → Workbench → Desktop", font=("Segoe UI", 8), fg=DIM, bg=CARD).pack(side="left")

    # ---------- settings + controls ----------
    ctrl = tk.Frame(root, bg=BG)
    ctrl.pack(fill="x", padx=16, pady=(0, 4))

    def save_settings():
        cfg["mute"] = bool(state["mute"])
        cfg["always_top"] = bool(top_var.get())
        cfg["always_active"] = bool(state["always_active"])
        save_cfg(cfg)

    top_var = tk.BooleanVar(value=bool(cfg.get("always_top")))
    mute_var = tk.BooleanVar(value=bool(cfg.get("mute")))

    def toggle_top():
        try:
            root.attributes("-topmost", bool(top_var.get()))
        except Exception:
            pass
        save_settings()

    def toggle_mute():
        state["mute"] = bool(mute_var.get())
        save_settings()
        add_log("Voice replies " + ("muted" if state["mute"] else "on"))

    lan_var = tk.BooleanVar(value=bool(cfg.get("lan", True)))

    def toggle_lan():
        cfg["lan"] = bool(lan_var.get())
        save_cfg(cfg)
        note = start_bridge(cfg["lan"])
        bridge_var.set(note)
        phone_var.set(phone_link())
        add_log("Phone control (Wi-Fi) " + ("on" if cfg["lan"] else "off") + ". " + note)

    for var, txt, cb in ((top_var, "Always on top", toggle_top), (mute_var, "Mute replies", toggle_mute), (lan_var, "Phone control (Wi-Fi)", toggle_lan)):
        cb_btn = tk.Checkbutton(ctrl, text=txt, variable=var, command=cb, bg=BG, fg=DIM,
                                selectcolor=BG, activebackground=BG, activeforeground=FG, font=("Segoe UI", 9))
        cb_btn.pack(side="right", padx=(8, 0))

    def update_voice_state(**kw):
        now = time.time()
        v = {"online": True, "listening": bool(state["want_listen"]), "active": (now <= state["active_until"] or now <= state["tap_until"]),
             "alwaysActive": bool(state["always_active"] and not state["always_paused"]),
             "lastHeard": state["last_heard"], "lastReply": state["last_reply"], "updatedAt": int(time.time() * 1000)}
        v.update(kw)
        bridge.STATE["voice"] = v

    def show_exchange(heard, reply):
        if heard is not None:
            state["last_heard"] = heard
            heard_var.set(heard if heard else "—")
        if reply is not None:
            state["last_reply"] = reply
            reply_var.set(reply)
        update_voice_state()

    def chime(kind="wake"):
        if state["mute"] or os.name != "nt":
            return
        try:
            import winsound
            if kind == "wake":
                winsound.Beep(880, 70)
                winsound.Beep(1245, 110)
            else:
                winsound.Beep(660, 70)
        except Exception:
            pass

    def say(text, log_it=True):
        text = str(text or "").strip()
        if not text:
            return
        if log_it:
            add_log("AURA: " + text)
        proc = speak(text, state["mute"])
        if proc is not None:
            # ignore the microphone while Aura's own voice is playing (it is not a command)
            state["speaking_until"] = time.time() + 25.0

            def _watch_speech(p=proc):
                try:
                    p.wait(timeout=30)
                except Exception:
                    pass
                time.sleep(0.35)
                state["speaking_until"] = 0.0

            threading.Thread(target=_watch_speech, daemon=True).start()
        show_exchange(None, text)

    def show_help():
        add_log("----- COMMANDS -----")
        for line in HELP_TEXT.strip().splitlines():
            add_log(line)
        add_log("--------------------")
        reply_var.set("Full command list is in the log below. Examples: open notepad, volume up, take a screenshot, system status.")

    def copy_token():
        try:
            root.clipboard_clear()
            root.clipboard_append(cfg["token"])
            add_log("Token copied to the clipboard. Paste it in Web AURA → Workbench → Desktop.")
        except Exception:
            pass

    def copy_phone_link():
        try:
            url = phone_link()
            root.clipboard_clear()
            root.clipboard_append(url)
            add_log("Phone link copied. Open it in your phone browser on the same Wi-Fi (it already has the token).")
        except Exception:
            pass

    def handle_command(text, from_voice=False):
        text = str(text or "").strip()
        if not text:
            return {}
        add_log(("Heard: " if from_voice else "You: ") + text)
        show_exchange(text, None)
        now = time.time()
        pending = state["pending"]
        cmd = None
        if pending and now - pending["at"] <= 20:
            if re.match(r"^(confirm|yes|haan|ha kar do|kar do|कर दो|हाँ)\b", text.strip(), re.I):
                state["pending"] = None
                cmd = dict(pending["cmd"])
                cmd["say"] = pending["run_say"]
                reply = execute(cmd)
                say(reply)
                return {"say": reply, "action": cmd.get("action"), "args": cmd.get("args")}
            if re.match(r"^(cancel|no|nahi|na|रुको|नहीं)\b", text.strip(), re.I):
                state["pending"] = None
                say("Cancelled.")
                return {"say": "Cancelled.", "action": "cancel", "args": {}}
        cmd = parse_command(text)
        if cmd.get("action") in ("confirm", "cancel") and not pending:
            say("Nothing is waiting for confirmation.")
            return {"say": "Nothing is waiting for confirmation.", "action": "none", "args": {}}
        if cmd.get("confirm") and cmd.get("action") not in ("confirm", "cancel"):
            state["pending"] = {"cmd": cmd, "at": now, "run_say": cmd.get("say") or "Running now."}
            say(cmd.get("say") or "Say confirm to run it.")
            return {"say": cmd.get("say") or "", "action": cmd.get("action"), "args": cmd.get("args")}
        if cmd.get("action") == "deactivate":
            state["active_until"] = 0.0
            state["tap_until"] = 0.0
            state["always_paused"] = True
            update_voice_state(active=False)
        reply = execute(cmd)
        say(reply)
        return {"say": reply, "action": cmd.get("action"), "args": cmd.get("args")}

    # bridge action "desktop_command": the web app can send typed commands here
    bridge.STATE["command_handler"] = lambda txt: handle_command(txt, False)

    # ---------- microphone ----------
    def read_proc(proc):
        try:
            for line in proc.stdout:  # type: ignore[union-attr]
                line = line.strip()
                if line:
                    q.put(line)
        except Exception:
            pass
        q.put("__MIC_STOPPED__")

    def stop_mic(manual=True):
        if manual:
            state["want_listen"] = False
            cfg["voice_on"] = False
            save_cfg(cfg)
        p = state["proc"]
        if p and p.poll() is None:
            try:
                p.terminate()
            except OSError:
                pass
        state["proc"] = None
        if manual:
            set_status("Mic off — press Start listening", "#40556a")
        update_voice_state(listening=False)

    def start_mic(auto=False):
        if state["proc"] and state["proc"].poll() is None:
            return
        ps1 = ROOT / "native" / "windows" / "aura-listener.ps1"
        if not ps1.exists():
            set_status("Listener script missing", WARN)
            add_log("Voice listener missing: " + str(ps1))
            return
        state["want_listen"] = True
        cfg["voice_on"] = True
        save_cfg(cfg)
        cmd = ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(ps1)]
        if wav_path:
            cmd += ["-Wav", str(wav_path)]
        try:
            p = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace", bufsize=1,
            )
        except OSError as exc:
            set_status("Could not start mic: " + str(exc)[:40], WARN)
            return
        state["proc"] = p
        set_status("Starting microphone…", WARN)
        if not auto:
            add_log("Starting the Windows speech listener…")
        threading.Thread(target=read_proc, args=(p,), daemon=True).start()

    def handle_heard(text):
        text = str(text or "").strip()
        if not text:
            return
        now = time.time()
        is_wake, rest = wake_split(text)
        if is_wake:
            state["always_paused"] = False
            state["tap_until"] = 0.0
            if rest:
                state["active_until"] = 0.0
                handle_command(rest, True)
            else:
                state["active_until"] = now + 12
                chime("wake")
                update_voice_state(active=True)
                set_status("Listening, boss — go ahead", GOOD)
                say("Yes boss?", log_it=False)
                add_log("Wake word heard. Listening for your command.")
            return
        if now < state.get("speaking_until", 0) and now > state["tap_until"]:
            add_log("(ignored while Aura was speaking) " + text)
            return
        if state["pending"] and now - state["pending"]["at"] <= 20:
            handle_command(text, True)
            return
        if now <= state["active_until"] or now <= state["tap_until"]:
            state["active_until"] = 0.0
            state["tap_until"] = 0.0
            update_voice_state(active=False)
            handle_command(text, True)
            return
        if state["always_active"] and not state["always_paused"]:
            cmd = parse_command(text)
            if cmd.get("action") == "none" and "did not catch" in str(cmd.get("say") or "").lower():
                add_log("(heard, no command) " + text)
                return
            handle_command(text, True)
            return
        # not woken: stay quiet on screen and in voice, just note it in the log
        add_log("(heard, ignored — say Aura or tap Talk) " + text)

    def poll_queue():
        try:
            while True:
                line = q.get_nowait()
                if line == "__MIC_STOPPED__":
                    state["proc"] = None
                    update_voice_state(listening=False)
                    if state["want_listen"] and not closing["done"] and not state["wav_mode"]:
                        set_status("Mic restarting…", WARN)
                        root.after(1200, lambda: start_mic(auto=True))
                    else:
                        set_status("Mic off", "#40556a")
                elif line == "EOF":
                    state["want_listen"] = False
                    update_voice_state(listening=False)
                    set_status("Audio test finished", DIM)
                    add_log("Audio test finished (WAV reached the end).")
                elif line.startswith("READY"):
                    update_voice_state(listening=True)
                    if state["always_active"] and not state["always_paused"]:
                        set_status("Always active — just speak, boss", GOOD)
                        add_log("Mic ready. Always active: just say your command, or say “Aura” first.")
                    else:
                        set_status("Listening — say “Aura” or tap Talk", GOOD)
                        add_log("Mic ready. Say “Aura” or tap Talk, then your command.")
                    if not state["greeted"]:
                        state["greeted"] = True
                        root.after(450, greet_boss)
                elif line.startswith("ERROR"):
                    set_status("Mic error — see log", WARN)
                    add_log(line)
                    state["want_listen"] = False
                elif line.startswith("HEARD "):
                    handle_heard(line[6:])
                else:
                    add_log(line)
        except queue.Empty:
            pass
        # active / tap window countdown
        if state["active_until"] and time.time() > state["active_until"]:
            state["active_until"] = 0.0
            update_voice_state(active=False)
            if state["want_listen"]:
                if state["always_active"] and not state["always_paused"]:
                    set_status("Always active — just speak, boss", GOOD)
                else:
                    set_status("Listening — say “Aura” or tap Talk", GOOD)
        elif state["active_until"] and state["want_listen"]:
            set_status("Listening, boss — go ahead", ACC)
        # pending confirmation countdown
        if state["pending"] and time.time() - state["pending"]["at"] > 20:
            state["pending"] = None
            add_log("Confirmation expired.")
        root.after(120, poll_queue)

    # ---------- buttons ----------
    btns = tk.Frame(root, bg=BG)
    btns.pack(fill="x", padx=16, pady=(2, 6))

    def mkbtn(parent, text, cmd, bg="#122331", fg=FG):
        b = tk.Button(parent, text=text, command=cmd, bg=bg, fg=fg, activebackground="#1c3a4f",
                      activeforeground="#fff", relief="flat", font=("Segoe UI", 10, "bold"), padx=12, pady=7)
        b.pack(side="left", padx=(0, 8))
        return b

    def greet_boss():
        # A quiet, on-screen greeting only: Aura never speaks on its own at start-up.
        text = "Hello boss. I am Aura. Say “Aura” or tap Talk, then tell me what you need."
        if state["always_active"] and not state["always_paused"]:
            text = "Hello boss. I am Aura. Always active is on, so just speak your command, or tap Talk."
        add_log("AURA: " + text)
        if not state["last_reply"]:
            reply_var.set(text)

    def tap_to_talk():
        if not (state["proc"] and state["proc"].poll() is None):
            start_mic(auto=True)
        state["always_paused"] = False
        state["active_until"] = 0.0
        state["speaking_until"] = 0.0
        state["tap_until"] = time.time() + 15
        chime("wake")
        set_status("Listening, boss — speak now", ACC)
        reply_var.set("Listening, boss. Say your command.")
        add_log("Tap to talk: listening for your command.")
        update_voice_state(active=True)

    def refresh_always_btn():
        if state["always_active"]:
            always_btn.configure(text="Always active: ON", bg="#125a3a", fg="#eafff4")
        else:
            always_btn.configure(text="Always active: OFF", bg="#2a2f3a", fg=DIM)

    def toggle_always():
        state["always_active"] = not state["always_active"]
        state["always_paused"] = False
        cfg["always_active"] = state["always_active"]
        save_cfg(cfg)
        refresh_always_btn()
        add_log("Always active mode " + ("ON — just speak, no wake word needed." if state["always_active"] else "OFF — say Aura or tap Talk first."))
        if state["want_listen"]:
            set_status("Always active — just speak, boss" if state["always_active"] else "Listening — say “Aura” or tap Talk", GOOD)
        update_voice_state()

    # big row: the two buttons that matter most
    big_row = tk.Frame(root, bg=BG)
    big_row.pack(fill="x", padx=16, pady=(4, 6))
    tk.Button(big_row, text="●  Tap to talk", command=tap_to_talk, bg="#0f6f9c", fg="#04121b",
              activebackground="#1aa0d8", activeforeground="#04121b", relief="flat",
              font=("Segoe UI", 13, "bold"), padx=20, pady=12).pack(side="left", padx=(0, 8))
    always_btn = tk.Button(big_row, text="Always active: ON", command=toggle_always, bg="#125a3a", fg="#eafff4",
                           activebackground="#1a7a50", activeforeground="#fff", relief="flat",
                           font=("Segoe UI", 11, "bold"), padx=16, pady=12)
    always_btn.pack(side="left", padx=(0, 8))
    tk.Label(big_row, text="Say “Aura” or tap Talk. Always active stays OFF unless you turn it on", font=("Segoe UI", 9), fg=DIM, bg=BG).pack(side="left")

    toggle_btn = mkbtn(btns, "Mic off", lambda: (stop_mic(True) if state["want_listen"] and state["proc"] and state["proc"].poll() is None else start_mic()), bg="#122331", fg=FG)
    mkbtn(btns, "Help", show_help)
    mkbtn(btns, "Test voice", lambda: say("Hello boss. Aura desktop is ready."))
    mkbtn(btns, "Copy token", copy_token)
    mkbtn(btns, "Copy phone link", copy_phone_link, bg="#125a3a")
    refresh_always_btn()

    chips = tk.Frame(root, bg=BG)
    chips.pack(fill="x", padx=16, pady=(0, 6))
    for label, cmd_text in QUICK:
        b = tk.Button(chips, text=label, command=lambda c=cmd_text: handle_command(c), bg="#0d1a26", fg=ACC,
                      activebackground="#1c3a4f", activeforeground="#fff", relief="flat", font=("Segoe UI", 9), padx=8, pady=4)
        b.pack(side="left", padx=(0, 6))

    entry_row = tk.Frame(root, bg=BG)
    entry_row.pack(fill="x", padx=16, pady=(0, 10))
    entry = tk.Entry(entry_row, bg="#060c13", fg=FG, insertbackground=FG, relief="flat", font=("Segoe UI", 11))
    entry.pack(side="left", fill="x", expand=True, ipady=8, padx=(0, 8))

    def run_typed(_evt=None):
        text = entry.get().strip()
        entry.delete(0, "end")
        if text:
            handle_command(text, from_voice=False)

    entry.bind("<Return>", run_typed)
    tk.Button(entry_row, text="Run", command=run_typed, bg="#0f6f9c", fg="#04121b", activebackground="#1c3a4f",
              relief="flat", font=("Segoe UI", 10, "bold"), padx=16, pady=7).pack(side="right")

    closing = {"done": False}

    def on_close():
        closing["done"] = True
        state["want_listen"] = False
        bridge.STATE["voice"] = {"online": False}
        p = state["proc"]
        if p and p.poll() is None:
            try:
                p.terminate()
            except OSError:
                pass
        if httpdb.get("srv") is not None:
            try:
                httpdb["srv"].shutdown()
                httpdb["srv"].server_close()
            except Exception:
                pass
            httpdb["srv"] = None
        root.destroy()

    root.protocol("WM_DELETE_WINDOW", on_close)

    add_log(bridge_note)
    add_log("Token: " + cfg["token"] + " — paste it in Web AURA → Workbench → Desktop to use the same PC buttons and jobs there.")
    add_log("Always active is " + ("ON: just speak a command, boss. " if state["always_active"] else "OFF: say “Aura” or tap Talk. ") + "Press Help for the full list.")
    update_voice_state()
    set_status("Ready", DIM)
    if cfg.get("voice_on", True):
        root.after(600, lambda: start_mic(auto=True))
    root.after(120, poll_queue)
    root.mainloop()
    return 0


# --------------------------------------------------------------------------- #
def selftest() -> int:
    samples = [
        "what time is it", "open notepad", "open spotify", "open downloads", "open youtube.com",
        "notepad kholo", "volume up", "volume badhao", "set volume to 30", "mute karo",
        "take a screenshot", "screenshot lo", "lock computer", "computer lock karo",
        "show desktop", "minimize all", "switch window", "close window", "close notepad",
        "type hello world", "type karo namaste", "press enter", "press ctrl+c",
        "copy hello world", "what is on my clipboard", "system status",
        "shutdown computer", "restart karo", "sleep", "log off", "cancel shutdown",
        "note: buy milk and eggs", "remember buy milk",
        "search files for report", "file dhoondo budget", "search the web for qiskit tutorial",
        "remind me in 10 minutes to call mom", "timer for 2 minutes", "10 minute me yaad dilana call mom",
        "what is 12 * 8", "15% of 200", "what can you do", "hello", "open definitely-not-an-app",
        "confirm", "cancel",
        # real Windows dictation shapes heard during the audio test
        "a open notepad", "assistance status", "lightly in 1 minute to take a break",
        # greetings, updates and small talk
        "hello boss", "hi aura", "good morning", "how are you", "thank you", "who are you",
        "what's new", "work update", "stop listening",
        "lightly in 5 seconds to stretch",
        # noise and normal talk must not wake Aura
        "or something random", "are you okay", "or", "are", "i open notepad",
    ]
    out = []
    for s in samples:
        c = parse_command(s)
        out.append({"text": s, "action": c["action"], "args": c["args"], "say": c["say"][:70], "confirm": c["confirm"]})
    wakes = []
    for w in ["Aura open notepad", "hey aura volume up", "Aura", "jarvis take a screenshot", "open notepad", "ora screenshot lo",
              "Or at open notepad", "or a system status", "Or remind me in 1 minute", "Or at", "a open notepad",
              "or lightly in 1 minute to take a break", "are lightly in 5 seconds to stretch",
              "Or are lightly in 5 seconds to stretch", "or something random", "are you okay", "or", "are",
              "the weather is nice today", "can you pass the salt", "Or I open notepad"]:
        is_w, rest = wake_split(w)
        wakes.append({"text": w, "wake": is_w, "rest": rest})
    print(json.dumps({"commands": out, "wakes": wakes}, ensure_ascii=False, indent=1))
    return 0


def main(argv: list[str] | None = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    if "--selftest" in argv:
        return selftest()
    wav = None
    if "--wav" in argv:
        i = argv.index("--wav")
        if i + 1 < len(argv):
            wav = argv[i + 1]
    return run_gui(wav_path=wav)


if __name__ == "__main__":
    sys.exit(main())
