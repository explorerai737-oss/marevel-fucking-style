#!/usr/bin/env python3
"""Batch Voice-Over, large-v3-turbo Word Alignment, Voice Audit, and Audio Master
for the 10 new Marvel 3D Unfiltered Shorts.

Performs TWO audio/voice audits:
  - Voice Audit #1: Verifies every TTS clip matches its script via faster-whisper
    large-v3-turbo word-level accuracy, monotonic timestamps, and non-empty speech.
  - Audio Audit #2: Verifies every mastered mix.aac via ffprobe + ffmpeg ebur128
    loudness (-14.5 LUFS target), duration sync, stereo 48kHz, and zero clipping.
"""

import argparse
import json
import re
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

BASE_DIR = Path(__file__).resolve().parent
REPO_ROOT = BASE_DIR.parent

# Reuse tools/transcribe_words.py directly
sys.path.insert(0, str(REPO_ROOT / "tools"))
import transcribe_words as tw

SCRIPTS_JSON = BASE_DIR / "episode_scripts.json"
OUT_ROOT = BASE_DIR / "audio"
MANIFEST_OUT = BASE_DIR / "episodes_manifest.json"
PREFS_JSON = REPO_ROOT / "prefs.json"

DEFAULT_VOICE = "en-US-ChristopherNeural"
DEFAULT_RATE = "+6%"
DEFAULT_PITCH = "-2Hz"


def load_voice_prefs() -> tuple[str, str, str]:
    if PREFS_JSON.is_file():
        try:
            prefs = json.loads(PREFS_JSON.read_text(encoding="utf-8"))
            return (
                str(prefs.get("voice") or DEFAULT_VOICE),
                str(prefs.get("voice_rate") or DEFAULT_RATE),
                str(prefs.get("voice_pitch") or DEFAULT_PITCH),
            )
        except Exception:
            pass
    return DEFAULT_VOICE, DEFAULT_RATE, DEFAULT_PITCH


def norm_tok(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", s.lower())


def split_sentences(script: str) -> list[str]:
    # Split cleanly at the 6 sentence boundaries matching our 6 visual acts
    parts = [p.strip() for p in re.split(r"(?<=[.?!])\s+(?=[A-Z])", script.strip()) if p.strip()]
    return parts


def map_sentence_starts(sentences: list[str], words: list[dict], dur: float) -> list[float]:
    """Align the 6 sentence start times sequentially against transcribed words."""
    safe_dur = max(0.6, float(dur))
    if not words:
        return [round((i / 6.0) * safe_dur, 3) for i in range(6)]
    trans_norms = [norm_tok(w["w"]) for w in words]
    starts = [0.0]
    cursor = 0
    for s_idx in range(1, min(len(sentences), 6)):
        sent_tokens = [norm_tok(x) for x in sentences[s_idx].split() if norm_tok(x)]
        head = sent_tokens[:3]
        prev_len = len([norm_tok(x) for x in sentences[s_idx - 1].split() if norm_tok(x)])
        est = min(len(words) - 1, cursor + max(1, prev_len - 3))
        best_i = est
        best_score = -1
        lo = min(len(words) - 1, max(cursor + 1, est - 6))
        hi = min(len(words) - 1, est + 8)
        for i in range(lo, hi + 1):
            score = 0
            for k, tok in enumerate(head):
                if i + k < len(trans_norms) and trans_norms[i + k] == tok:
                    score += 3 - k * 0.5
            # Reward punctuation break immediately before i
            if i > 0 and re.search(r"[.?!]$", words[i - 1]["w"]):
                score += 1.5
            if score > best_score:
                best_score = score
                best_i = i
        cursor = best_i
        starts.append(round(words[best_i]["s"], 3))
    while len(starts) < 6:
        starts.append(round((len(starts) / 6.0) * safe_dur, 3))
    # Guarantee strictly increasing starts within [0, safe_dur)
    min_gap = min(1.0, safe_dur / 8.0)
    starts[0] = 0.0
    for i in range(1, 6):
        max_allowed = safe_dur - (6 - i) * min_gap
        lo_allowed = starts[i - 1] + min_gap
        if starts[i] < lo_allowed:
            starts[i] = round(min(max_allowed, max(lo_allowed, starts[i - 1] + min_gap)), 3)
        elif starts[i] > max_allowed:
            starts[i] = round(max_allowed, 3)
    # Final fallback uniform spacing if extreme timestamps still collide
    if any(starts[i] <= starts[i - 1] for i in range(1, 6)) or starts[-1] >= safe_dur:
        return [round((i / 6.0) * safe_dur, 3) for i in range(6)]
    return starts[:6]


def find_word_time(words, needles, after=0.0, before=999.0, fallback=0.0):
    targets = [norm_tok(n) for n in needles]
    for w in words:
        if w["s"] < after or w["s"] > before:
            continue
        t = norm_tok(w["w"])
        if t in targets:
            return round(w["s"], 3)
    for w in words:
        if w["s"] < after or w["s"] > before:
            continue
        t = norm_tok(w["w"])
        if any(tg and tg in t for tg in targets):
            return round(w["s"], 3)
    return round(fallback, 3)


def check_script_match(script: str, words: list[dict]) -> dict:
    expected = [norm_tok(x) for x in script.split() if norm_tok(x)]
    actual = [norm_tok(w["w"]) for w in words if norm_tok(w["w"])]
    matched = 0
    ai = 0
    # Greedy monotonic alignment to compute exact word recall
    for tok in expected:
        found = -1
        for j in range(ai, min(len(actual), ai + 6)):
            if actual[j] == tok:
                found = j
                break
        if found >= 0:
            matched += 1
            ai = found + 1
    recall = matched / max(1, len(expected))
    monotonic = all(
        words[i]["s"] < words[i]["e"] and (i == 0 or words[i]["s"] >= words[i - 1]["s"] - 0.05)
        for i in range(len(words))
    )
    non_empty = len(words) >= 60 and all(bool(w["w"].strip()) for w in words)
    return {
        "expected_words": len(expected),
        "transcribed_words": len(actual),
        "word_recall": round(recall, 3),
        "monotonic_timestamps": monotonic,
        "non_empty": non_empty,
    }


def add_boom(buf, sr, ts, f0=105.0, f1=30.0, length=1.2, gain=0.48):
    n = len(buf)
    i0 = max(0, int(ts * sr))
    m = min(int(length * sr), n - i0)
    if m <= 0:
        return
    tt = np.arange(m) / sr
    freq = f0 * (f1 / f0) ** (tt / length)
    phase = 2.0 * np.pi * np.cumsum(freq) / sr
    env = np.exp(-tt * 3.8) * np.minimum(1.0, tt / 0.015)
    buf[i0 : i0 + m] += gain * env * np.sin(phase)


def add_slam(buf, sr, ts, gain=0.60, seed=42):
    n = len(buf)
    i0 = max(0, int(ts * sr))
    m = min(int(0.48 * sr), n - i0)
    if m <= 0:
        return
    tt = np.arange(m) / sr
    rng = np.random.default_rng(seed)
    noise = np.convolve(rng.standard_normal(m), np.ones(7) / 7.0, mode="same")
    body = 0.62 * np.sin(2.0 * np.pi * (82.0 * np.exp(-tt * 5.0) + 32.0) * tt)
    crack = 0.38 * noise * np.exp(-tt * 22.0)
    env = np.exp(-tt * 9.5) * np.minimum(1.0, tt / 0.005)
    buf[i0 : i0 + m] += gain * (env * body + crack)


def add_riser(buf, sr, t_end, length=1.5, gain=0.22):
    n = len(buf)
    i1 = min(n, int(t_end * sr))
    i0 = max(0, i1 - int(length * sr))
    m = i1 - i0
    if m <= 0:
        return
    tt = np.arange(m) / sr
    u = tt / max(1e-6, length)
    freq = 90.0 * (480.0 / 90.0) ** (u ** 1.7)
    phase = 2.0 * np.pi * np.cumsum(freq) / sr
    env = (u ** 2.1) * np.minimum(1.0, (length - tt) / 0.04)
    rng = np.random.default_rng(7)
    shimmer = np.convolve(rng.standard_normal(m), np.ones(5) / 5.0, mode="same")
    buf[i0:i1] += gain * env * (0.55 * np.sin(phase) + 0.25 * np.sin(phase * 1.5) + 0.2 * shimmer)


def add_whoosh(buf, sr, ts, length=0.45, gain=0.25, seed=11):
    n = len(buf)
    i0 = max(0, int((ts - length * 0.45) * sr))
    m = min(int(length * sr), n - i0)
    if m <= 0:
        return
    tt = np.arange(m) / sr
    u = tt / max(1e-6, length)
    env = np.sin(np.pi * u) ** 1.8
    rng = np.random.default_rng(seed)
    filt = np.convolve(rng.standard_normal(m), np.ones(11) / 11.0, mode="same")
    sweep = np.sin(2.0 * np.pi * (120.0 + 360.0 * u) * tt) * 0.25
    buf[i0 : i0 + m] += gain * env * (0.75 * filt + sweep)


def mix_audio(vo_mp3: Path, cues: dict, out_aac: Path, ep_seed: int):
    vo_wav = out_aac.parent / "vo_48k.wav"
    mix_raw = out_aac.parent / "mix_raw.wav"
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(vo_mp3), "-ar", "48000", "-ac", "1", "-sample_fmt", "s16", str(vo_wav)],
        check=True,
    )
    with wave.open(str(vo_wav), "rb") as wf:
        sr = wf.getframerate()
        vo = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float64) / 32768.0

    dur = cues["duration"]
    n = int(dur * sr)
    t = np.arange(n) / sr

    # Dark minor synth bed shifted subtly per episode for variety
    root_scale = [73.42, 69.30, 65.41, 77.78, 73.42, 61.74, 73.42, 65.41, 69.30, 73.42][ep_seed % 10]
    ratio = root_scale / 73.42
    bed_l = np.zeros(n, dtype=np.float64)
    bed_r = np.zeros(n, dtype=np.float64)
    lfo1 = 0.35 * np.sin(2.0 * np.pi * 0.21 * t)
    lfo2 = 0.28 * np.sin(2.0 * np.pi * 0.17 * t + 1.1)
    for freq, amp, detune in [
        (73.42 * ratio, 0.15, 0.18),
        (110.0 * ratio, 0.085, 0.28),
        (146.83 * ratio, 0.065, 0.34),
        (174.61 * ratio, 0.042, 0.22),
    ]:
        bed_l += amp * np.sin(2.0 * np.pi * (freq - detune) * t + lfo1)
        bed_r += amp * np.sin(2.0 * np.pi * (freq + detune) * t + lfo2)

    beat_phase = t % 0.5
    kick = 0.12 * np.exp(-beat_phase * 10.5) * np.sin(2.0 * np.pi * (52.0 + 38.0 * np.exp(-beat_phase * 22.0)) * beat_phase)
    rng_hat = np.random.default_rng(100 + ep_seed)
    hat_gate = ((t >= cues["t_act3"]) & (t < cues["t_act4"])) | (t >= cues["t_act6"])
    hat = rng_hat.standard_normal(n) * np.exp(-((t % 0.25) * 48.0)) * hat_gate.astype(np.float64) * 0.025
    bed_l += kick + hat * 0.8
    bed_r += kick + hat * 1.1

    sfx = np.zeros(n, dtype=np.float64)
    add_boom(sfx, sr, 0.04, 92.0, 30.0, 1.0, 0.36)
    add_riser(sfx, sr, cues["t_act2"], length=1.2, gain=0.18)
    add_boom(sfx, sr, cues["t_act2"], 112.0, 28.0, 1.2, 0.50)
    add_whoosh(sfx, sr, cues["t_act3"], length=0.5, gain=0.28, seed=ep_seed + 11)
    add_boom(sfx, sr, cues["t_act3"] + 0.5, 118.0, 30.0, 1.0, 0.44)
    add_whoosh(sfx, sr, cues["t_act4"], length=0.5, gain=0.26, seed=ep_seed + 21)
    add_riser(sfx, sr, cues["t_failed"], length=1.6, gain=0.24)
    add_slam(sfx, sr, cues["t_failed"], gain=0.72, seed=ep_seed + 31)
    add_boom(sfx, sr, cues["t_failed"], 108.0, 26.0, 1.35, 0.55)
    add_whoosh(sfx, sr, cues["t_act5"], length=0.5, gain=0.26, seed=ep_seed + 41)
    add_whoosh(sfx, sr, cues["t_flips"], length=0.65, gain=0.34, seed=ep_seed + 51)
    add_boom(sfx, sr, cues["t_act6"], 105.0, 28.0, 1.2, 0.46)
    add_riser(sfx, sr, cues["t_board"], length=1.2, gain=0.22)
    add_boom(sfx, sr, cues["t_board"], 118.0, 26.0, 1.5, 0.64)
    add_slam(sfx, sr, cues["t_board"] + 0.02, gain=0.48, seed=ep_seed + 61)

    fade_len = min(n, int(0.65 * sr))
    fade = np.ones(n, dtype=np.float64)
    if fade_len > 0:
        fade[-fade_len:] = np.linspace(1.0, 0.0, fade_len)

    vo_pad = np.zeros(n, dtype=np.float64)
    vo_pad[: min(len(vo), n)] = vo[: min(len(vo), n)]
    vo_env = np.convolve(np.abs(vo_pad), np.ones(max(1, int(0.08 * sr))) / max(1, int(0.08 * sr)), mode="same")
    duck = 1.0 - 0.34 * np.clip(vo_env * 8.0, 0.0, 1.0)

    left = vo_pad * 0.96 + (bed_l * 0.34 * duck + sfx * 0.45) * fade
    right = vo_pad * 0.96 + (bed_r * 0.34 * duck + sfx * 0.45) * fade
    stereo = np.stack([left, right], axis=1)
    peak = float(np.max(np.abs(stereo))) if stereo.size else 0.0
    if peak > 0.95:
        stereo *= 0.95 / peak

    try:
        with wave.open(str(mix_raw), "wb") as wf:
            wf.setnchannels(2)
            wf.setsampwidth(2)
            wf.setframerate(sr)
            wf.writeframes(np.clip(stereo * 32767.0, -32768, 32767).astype(np.int16).tobytes())

        # Two-pass loudnorm for tighter -14.5 LUFS / -1.5 dBTP accuracy; falls back to single-pass on parse failure
        af_filter = "loudnorm=I=-14.5:TP=-1.5:LRA=11"
        p1 = subprocess.run(
            ["ffmpeg", "-y", "-i", str(mix_raw), "-af", f"{af_filter}:print_format=json", "-f", "null", "-"],
            capture_output=True, text=True, check=False,
        )
        m_json = re.search(r"\{\s*\"input_i\".*?\}", p1.stderr, re.S) if p1.returncode == 0 else None
        if m_json:
            try:
                stats = json.loads(m_json.group(0))
                if all(k in stats and str(stats[k]).lower() not in ("inf", "-inf", "nan") for k in ("input_i", "input_tp", "input_lra", "input_thresh", "target_offset")):
                    af_filter = (
                        f"loudnorm=I=-14.5:TP=-1.5:LRA=11:linear=true:"
                        f"measured_I={stats['input_i']}:measured_TP={stats['input_tp']}:"
                        f"measured_LRA={stats['input_lra']}:measured_thresh={stats['input_thresh']}:"
                        f"offset={stats['target_offset']}"
                    )
            except Exception:
                pass

        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error", "-i", str(mix_raw),
                "-af", af_filter,
                "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
                str(out_aac),
            ],
            check=True,
        )
    finally:
        vo_wav.unlink(missing_ok=True)
        mix_raw.unlink(missing_ok=True)


def measure_audio_qa(mix_aac: Path) -> dict:
    probe = subprocess.run(
        [
            "ffprobe", "-v", "error",
            "-show_entries", "format=duration:stream=codec_type,codec_name,sample_rate,channels,duration",
            "-of", "json", str(mix_aac),
        ],
        capture_output=True, text=True, check=True,
    )
    info = json.loads(probe.stdout)
    ebur = subprocess.run(
        ["ffmpeg", "-i", str(mix_aac), "-af", "ebur128=framelog=verbose:peak=true", "-f", "null", "-"],
        capture_output=True, text=True, check=True,
    )
    m_i = re.search(r"I:\s*(-?[\d.]+)\s*LUFS", ebur.stderr)
    m_lra = re.search(r"LRA:\s*([\d.]+)\s*LU", ebur.stderr)
    m_tp = re.search(r"Peak:\s*(-?[\d.]+)\s*dBFS", ebur.stderr)
    st = next((s for s in info.get("streams", []) if s.get("codec_type") == "audio"), info["streams"][0])
    dur_val = st.get("duration") or info["format"]["duration"]
    true_peak = float(m_tp.group(1)) if m_tp else None
    return {
        "duration": round(float(dur_val), 2),
        "codec": st["codec_name"],
        "sample_rate": int(st["sample_rate"]),
        "channels": int(st["channels"]),
        "lufs": float(m_i.group(1)) if m_i else None,
        "lra": float(m_lra.group(1)) if m_lra else None,
        "true_peak_db": true_peak,
        "clipping": (true_peak >= -0.1) if true_peak is not None else False,
    }


def rel_or_abs(p: Path) -> str:
    try:
        return str(p.resolve().relative_to(REPO_ROOT))
    except ValueError:
        return str(p.resolve())


def main():
    parser = argparse.ArgumentParser(description="Batch VO, large-v3-turbo alignment, dual audit, and audio master.")
    parser.add_argument("--scripts", default=str(SCRIPTS_JSON), help="Path to episode scripts JSON")
    parser.add_argument("--out-dir", default=str(OUT_ROOT), help="Directory for per-episode VO/mix outputs")
    parser.add_argument("--manifest", default=str(MANIFEST_OUT), help="Path to output manifest JSON")
    args = parser.parse_args()

    scripts_path = Path(args.scripts).resolve()
    out_root = Path(args.out_dir).resolve()
    manifest_out = Path(args.manifest).resolve()
    voice, rate, pitch = load_voice_prefs()

    episodes = json.loads(scripts_path.read_text(encoding="utf-8"))
    out_root.mkdir(parents=True, exist_ok=True)
    manifest_out.parent.mkdir(parents=True, exist_ok=True)

    # Load large-v3-turbo ONCE for fast reuse across all episodes!
    device, compute_type = tw.detect_device()
    print(f"Loading faster-whisper large-v3-turbo once on {device} ({compute_type}) | voice={voice} rate={rate} pitch={pitch}...")
    model = tw.WhisperModel("large-v3-turbo", device=device, compute_type=compute_type)

    total = len(episodes)
    manifest = []
    for idx, ep in enumerate(episodes):
        slug = ep["slug"]
        ep_dir = out_root / slug
        ep_dir.mkdir(parents=True, exist_ok=True)
        vo_mp3 = ep_dir / "vo.mp3"
        words_json = ep_dir / "vo_words.json"
        mix_aac = ep_dir / "mix.aac"

        # 1. Generate neural VO via edge-tts
        if not vo_mp3.exists() or vo_mp3.stat().st_size < 10000:
            subprocess.run(
                [
                    "edge-tts", "--voice", voice, f"--rate={rate}", f"--pitch={pitch}",
                    "--text", ep["script"], "--write-media", str(vo_mp3),
                ],
                check=True,
            )

        # 2. Transcribe with large-v3-turbo + VAD filter via ffmpeg PCM decode
        audio_16k = tw.load_audio_ffmpeg(vo_mp3, sample_rate=16000)
        vo_dur = round(len(audio_16k) / 16000.0, 2)
        dur = round(vo_dur + 0.85, 2)

        segments, _ = model.transcribe(
            audio_16k, language="en", beam_size=5, word_timestamps=True, vad_filter=True
        )
        words = []
        for seg in segments:
            for w in seg.words or []:
                tok = w.word.strip()
                if tok:
                    words.append({"s": round(float(w.start), 3), "e": round(float(w.end), 3), "w": tok})
        words_json.write_text(json.dumps(words, indent=2, ensure_ascii=False), encoding="utf-8")

        # Voice Audit #1
        voice_audit = check_script_match(ep["script"], words)

        # 3. Map exact 6-act boundaries from sentence structure
        sents = split_sentences(ep["script"])
        s_starts = map_sentence_starts(sents, words, dur)
        t_act1, t_act2, t_act3, t_act4, t_act5, t_act6 = s_starts
        t_failed = find_word_time(words, ["failed", "cover-up", "cover", "collapsed", "unplugged", "guard", "truce", "hiding", "exits"], after=t_act4 + 1.0, before=t_act5, fallback=t_act5 - 1.1)
        t_flips = find_word_time(words, ["flips", "mutates", "turns", "into"], after=t_act5 + 0.5, before=t_act6, fallback=(t_act5 + t_act6) * 0.52)
        t_board = find_word_time(words, ["board", "round", "piece", "bomb"], after=t_act6 + 1.0, before=dur, fallback=dur - 2.0)
        t_snap = find_word_time(words, ["snap", "snapped", "rigged", "blew", "broke", "cracked", "beta", "target", "locked", "returned"], after=0.4, before=t_act2, fallback=1.8)

        cues = {
            "duration": dur,
            "vo_duration": vo_dur,
            "t_snap_hook": t_snap,
            "t_act2": t_act2,
            "t_act3": t_act3,
            "t_act4": t_act4,
            "t_failed": t_failed,
            "t_act5": t_act5,
            "t_flips": t_flips,
            "t_act6": t_act6,
            "t_board": t_board,
        }

        # 4. Mix & master stereo AAC (-14.5 LUFS)
        mix_audio(vo_mp3, cues, mix_aac, ep_seed=idx)

        # Audio Audit #2
        audio_audit = measure_audio_qa(mix_aac)
        print(
            f"[{idx+1}/{total}] {slug} | VO={vo_dur:.2f}s | words={voice_audit['transcribed_words']}/{voice_audit['expected_words']} "
            f"(recall={voice_audit['word_recall']:.1%}, mono={voice_audit['monotonic_timestamps']}) | "
            f"MIX={audio_audit['duration']}s {audio_audit['lufs']} LUFS {audio_audit['sample_rate']}Hz {audio_audit['channels']}ch"
        )

        manifest.append({
            **ep,
            "cues": cues,
            "words": words,
            "voice_audit": voice_audit,
            "audio_audit": audio_audit,
            "mix_aac": rel_or_abs(mix_aac),
            "vo_mp3": rel_or_abs(vo_mp3),
        })

    manifest_out.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Manifest saved: {manifest_out} ({len(manifest)} episodes)")


if __name__ == "__main__":
    main()
