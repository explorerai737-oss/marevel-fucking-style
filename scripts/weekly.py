#!/usr/bin/env python3
"""Shared preferences, topics, style lock and post log for Marvel 3D ig-weekly.

Self-contained inside the marevel-fucking-style repository. Stdlib only, UTF-8.

Root resolution, first match wins:
  1. --root DIR (global option, before the sub-command) or IG_WEEKLY_HOME env
  2. the repo clone containing .agents/skills and prefs.json
  3. current working directory
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

IST = timezone(timedelta(hours=5, minutes=30))
STAMP = lambda: datetime.now(IST).strftime("%Y-%m-%dT%H:%M:%S%z")

DEFAULTS = {
    "account": "YOUR_IG_HANDLE",
    "timezone": "Asia/Kolkata",
    "post_time": "20:00",
    "posts_per_week": 7,
    "voice": "en-US-ChristopherNeural",
    "voice_label": "English male (Christopher)",
    "voice_rate": "+6%",
    "voice_pitch": "-2Hz",
    "language": "en-US",
    "on_screen_language": "english",
    "caption_language": "english",
    "max_hashtags": 5,
    "requires_approval": True,
    "locked_style": "marvel-3d-unfiltered-shorts",
    "locked_style_label": "Marvel 3D Unfiltered Shorts (Pure-Code Three.js)",
    "style_notes": "6-act pure-code Three.js vertical Short, continuous 3D camera, blunt unfiltered narration, karaoke word-highlighted subtitles, -14.5 LUFS synth/SFX mix",
    "custom_topics": [],
    "one_off_topics": [],
    "updated": None,
}

SETTABLE = {
    "account",
    "timezone",
    "post_time",
    "posts_per_week",
    "voice",
    "voice_label",
    "voice_rate",
    "voice_pitch",
    "language",
    "on_screen_language",
    "caption_language",
    "max_hashtags",
}


def die(message: str, code: int = 2) -> None:
    print(f"ERROR: {message}", file=sys.stderr)
    raise SystemExit(code)


def resolve_root(arg: str | None) -> Path:
    if arg:
        return Path(arg).expanduser().resolve()
    env = os.environ.get("IG_WEEKLY_HOME")
    if env:
        return Path(env).expanduser().resolve()
    for base in Path(__file__).resolve().parents:
        if (base / ".agents" / "skills").is_dir() and (base / "prefs.json").exists():
            return base
    return Path.cwd().resolve()


def data_dir(root: Path) -> Path:
    env = os.environ.get("IG_DATA_DIR")
    if env:
        return Path(env).expanduser().resolve()
    return root / "data"


def runtime_root() -> Path:
    env = os.environ.get("THREE_RUNTIME_ROOT")
    if env:
        return Path(env).expanduser().resolve()
    return (Path.home() / ".local" / "skills-src" / "explainer-video").resolve()


def instagram_auto_root(root: Path) -> Path:
    env = os.environ.get("IG_INSTAGRAM_AUTO_HOME")
    if env:
        return Path(env).expanduser().resolve()
    return (root / "tools" / "instagram-auto").resolve()


def prefs_path(root: Path) -> Path:
    return root / "prefs.json"


def load_prefs(root: Path) -> dict:
    root.mkdir(parents=True, exist_ok=True)
    path = prefs_path(root)
    if not path.exists():
        prefs = dict(DEFAULTS)
        prefs["updated"] = STAMP()
        save_prefs(root, prefs)
        return prefs
    prefs = json.loads(path.read_text(encoding="utf-8"))
    changed = False
    for key, value in DEFAULTS.items():
        if key not in prefs:
            prefs[key] = value
            changed = True
    if changed:
        save_prefs(root, prefs)
    return prefs


def save_prefs(root: Path, prefs: dict) -> None:
    root.mkdir(parents=True, exist_ok=True)
    prefs["updated"] = STAMP()
    path = prefs_path(root)
    tmp = path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(prefs, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(path)


def dump(obj) -> None:
    print(json.dumps(obj, ensure_ascii=False, indent=2))


def cmd_show(args, root: Path) -> None:
    dump(load_prefs(root))


def cmd_paths(args, root: Path) -> None:
    prefs = load_prefs(root)
    dump(
        {
            "root": str(root),
            "prefs": str(prefs_path(root)),
            "weeks": str(root / "weeks"),
            "data_dir": str(data_dir(root)),
            "plan_md": str(data_dir(root) / "plan.md"),
            "log_md": str(data_dir(root) / "log.md"),
            "swipe_md": str(data_dir(root) / "swipe.md"),
            "voice_md": str(data_dir(root) / "voice.md"),
            "runtime_root": str(runtime_root()),
            "batch_dir": str(root / "batch"),
            "transcribe_tool": str(root / "tools" / "transcribe_words.py"),
            "instagram_auto": str(instagram_auto_root(root)),
            "account": prefs["account"],
            "post_time": prefs["post_time"],
            "timezone": prefs["timezone"],
            "locked_style": prefs["locked_style"],
        }
    )


def cmd_set(args, root: Path) -> None:
    prefs = load_prefs(root)
    if not args.pairs:
        die("give at least one KEY=VALUE pair, e.g. account=myhandle post_time=20:00")
    for pair in args.pairs:
        if "=" not in pair:
            die(f"not KEY=VALUE: {pair!r}")
        key, value = pair.split("=", 1)
        key = key.strip()
        value = value.strip()
        if key not in SETTABLE:
            die(f"{key!r} cannot be set with 'set'. Allowed: {', '.join(sorted(SETTABLE))}")
        if key == "post_time":
            if not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", value):
                die("post_time must be HH:MM in 24-hour format, e.g. 19:00 or 20:30")
        elif key in ("posts_per_week", "max_hashtags"):
            try:
                ivalue = int(value)
            except ValueError:
                die(f"{key} must be an integer")
            if key == "posts_per_week" and not 1 <= ivalue <= 14:
                die("posts_per_week must be 1..14")
            if key == "max_hashtags" and not 0 <= ivalue <= 5:
                die("max_hashtags must be 0..5 (Instagram's cap)")
            value = ivalue
        else:
            if not value:
                die(f"{key} cannot be empty")
        prefs[key] = value
        print(f"set {key} = {value}")
    save_prefs(root, prefs)


def _norm(text: str) -> str:
    return " ".join(text.split()).casefold()


def _add_unique(items: list, text: str) -> bool:
    if any(_norm(str(x)) == _norm(text) for x in items):
        return False
    items.append(text)
    return True


def cmd_add_topic(args, root: Path) -> None:
    prefs = load_prefs(root)
    text = " ".join(args.topic.split())
    if not text:
        die("topic cannot be empty")
    key = "one_off_topics" if args.one_off else "custom_topics"
    added = _add_unique(prefs[key], text)
    save_prefs(root, prefs)
    print(("added to " if added else "already in ") + key + ": " + text)
    dump({key: prefs[key]})


def cmd_remove_topic(args, root: Path) -> None:
    prefs = load_prefs(root)
    key = "one_off_topics" if args.one_off else "custom_topics"
    before = len(prefs[key])
    prefs[key] = [x for x in prefs[key] if _norm(str(x)) != _norm(args.topic)]
    if len(prefs[key]) == before:
        die(f"not found in {key}: {args.topic}")
    save_prefs(root, prefs)
    print(f"removed from {key}: {args.topic}")
    dump({key: prefs[key]})


def cmd_clear_oneoff(args, root: Path) -> None:
    prefs = load_prefs(root)
    if args.topic:
        before = len(prefs["one_off_topics"])
        prefs["one_off_topics"] = [x for x in prefs["one_off_topics"] if _norm(str(x)) != _norm(args.topic)]
        if len(prefs["one_off_topics"]) == before:
            die(f"not found in one_off_topics: {args.topic}")
        print(f"cleared one-off topic: {args.topic}")
    else:
        prefs["one_off_topics"] = []
        print("cleared all one-off topics")
    save_prefs(root, prefs)
    dump({"one_off_topics": prefs["one_off_topics"]})


def cmd_lock_style(args, root: Path) -> None:
    prefs = load_prefs(root)
    style = args.style.strip()
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", style):
        die(f"invalid style id {style!r}")
    label = args.label or (
        "Marvel 3D Unfiltered Shorts (Pure-Code Three.js)"
        if style == "marvel-3d-unfiltered-shorts"
        else style
    )
    prefs["locked_style"] = style
    prefs["locked_style_label"] = label
    prefs["style_notes"] = " ".join(args.notes.split()) if args.notes else None
    save_prefs(root, prefs)
    print(f"locked style: {style} ({label})")
    dump(
        {
            "locked_style": prefs["locked_style"],
            "locked_style_label": prefs["locked_style_label"],
            "style_notes": prefs["style_notes"],
        }
    )


def cmd_unlock_style(args, root: Path) -> None:
    prefs = load_prefs(root)
    prefs["locked_style"] = None
    prefs["locked_style_label"] = None
    prefs["style_notes"] = None
    save_prefs(root, prefs)
    print("style lock cleared (note: marvel-3d-unfiltered-shorts is the only installed animation style).")
    dump({"locked_style": None, "style_notes": None})


def cmd_reset(args, root: Path) -> None:
    if not args.yes:
        die("reset replaces ALL preferences. Re-run with --yes after confirming.")
    prefs = dict(DEFAULTS)
    save_prefs(root, prefs)
    print("preferences reset to defaults")
    dump(prefs)


def cmd_log(args, root: Path) -> None:
    prefs = load_prefs(root)
    ddir = data_dir(root)
    ddir.mkdir(parents=True, exist_ok=True)
    log_path = ddir / "log.md"
    lines = [f"## {args.date} | {args.topic.strip()}", ""]
    lines.append(f"- status: {args.status}")
    if args.style:
        lines.append(f"- style: {args.style}")
    if args.hook_formula:
        lines.append(f"- hook formula: {args.hook_formula}")
    if args.permalink:
        lines.append(f"- permalink: {args.permalink}")
    if args.note:
        lines.append(f"- note: {args.note.strip()}")
    lines.append(f"- logged: {STAMP()}")
    lines.append("")
    block = "\n".join(lines) + "\n"
    if not log_path.exists():
        acct = prefs.get("account", "YOUR_IG_HANDLE")
        header = f"# @{acct} posting log\n\nUsed by ig-audit and ig-weekly. Append-only.\n\n"
        log_path.write_text(header, encoding="utf-8")
    with log_path.open("a", encoding="utf-8", newline="\n") as fh:
        fh.write(block)
    print(f"logged to {log_path}")
    print(block.rstrip())


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="ig-weekly shared preferences and log helper (Marvel 3D edition)")
    p.add_argument("--root", help="workspace root (default: repo root or $IG_WEEKLY_HOME)")
    sub = p.add_subparsers(dest="cmd", required=True)

    sub.add_parser("show", help="print prefs.json (creates defaults on first use)").set_defaults(fn=cmd_show)
    sub.add_parser("paths", help="print resolved folders and files").set_defaults(fn=cmd_paths)

    sp = sub.add_parser("set", help="change settings: KEY=VALUE ...")
    sp.add_argument("pairs", nargs="+")
    sp.set_defaults(fn=cmd_set)

    sp = sub.add_parser("add-topic", help="add an ongoing Marvel topic to the rotation")
    sp.add_argument("topic")
    sp.add_argument("--one-off", action="store_true", help="only for the next plan, not ongoing")
    sp.set_defaults(fn=cmd_add_topic)

    sp = sub.add_parser("remove-topic", help="remove a topic")
    sp.add_argument("topic")
    sp.add_argument("--one-off", action="store_true")
    sp.set_defaults(fn=cmd_remove_topic)

    sp = sub.add_parser("clear-oneoff", help="clear one-off topics (all, or one by text)")
    sp.add_argument("topic", nargs="?")
    sp.set_defaults(fn=cmd_clear_oneoff)

    sp = sub.add_parser("lock-style", help="lock animation style (default: marvel-3d-unfiltered-shorts)")
    sp.add_argument("style")
    sp.add_argument("--label", help="human name shown in plans")
    sp.add_argument("--notes", help="extra direction")
    sp.set_defaults(fn=cmd_lock_style)

    sub.add_parser("unlock-style", help="clear style lock").set_defaults(fn=cmd_unlock_style)

    sp = sub.add_parser("reset", help="reset everything to defaults (needs --yes)")
    sp.add_argument("--yes", action="store_true")
    sp.set_defaults(fn=cmd_reset)

    sp = sub.add_parser("log", help="append one posted/scheduled reel to data/log.md")
    sp.add_argument("--date", required=True, help="YYYY-MM-DD of the reel")
    sp.add_argument("--topic", required=True)
    sp.add_argument("--status", required=True, choices=["planned", "made", "posted", "scheduled", "failed"])
    sp.add_argument("--style")
    sp.add_argument("--hook-formula")
    sp.add_argument("--permalink")
    sp.add_argument("--note")
    sp.set_defaults(fn=cmd_log)
    return p


def main() -> None:
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    args = build_parser().parse_args()
    root = resolve_root(args.root)
    args.fn(args, root)


if __name__ == "__main__":
    main()
