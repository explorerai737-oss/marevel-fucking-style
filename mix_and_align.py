"""Generate exact word timestamps with faster-whisper and mix the dark D-minor
cinematic synth bed, 120 BPM sub-pulse, risers, booms, and impact slams.

Usage:
    python3 mix_and_align.py [vo.mp3] [vo_words.json] [mix.aac]
"""

import json
import os
import subprocess
import sys
import wave

import numpy as np
from faster_whisper import WhisperModel


def find_word_time(words, needle, after=0.0, fallback=None):
    target = needle.lower().strip(".,!?:;-'\"")
    for w in words:
        if w["s"] < after:
            continue
        tok = w["w"].lower().strip(".,!?:;-'\"")
        if tok == target or target in tok:
            return w["s"]
    return fallback


def add_boom(buf, sr, ts, f0=105.0, f1=30.0, length=1.2, gain=0.50):
    if ts is None:
        return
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
    if ts is None:
        return
    n = len(buf)
    i0 = max(0, int(ts * sr))
    m = min(int(0.48 * sr), n - i0)
    if m <= 0:
        return
    tt = np.arange(m) / sr
    rng = np.random.default_rng(seed)
    noise = rng.standard_normal(m)
    # Simple low-passed punchy noise burst + sub thud
    kernel = np.ones(7) / 7.0
    lpf_noise = np.convolve(noise, kernel, mode="same")
    body = 0.62 * np.sin(2.0 * np.pi * (82.0 * np.exp(-tt * 5.0) + 32.0) * tt)
    crack = 0.38 * lpf_noise * np.exp(-tt * 22.0)
    env = np.exp(-tt * 9.5) * np.minimum(1.0, tt / 0.005)
    buf[i0 : i0 + m] += gain * (env * body + crack)


def add_riser(buf, sr, t_end, length=1.6, gain=0.22):
    if t_end is None:
        return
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


def add_whoosh(buf, sr, ts, length=0.45, gain=0.26, seed=11):
    if ts is None:
        return
    n = len(buf)
    i0 = max(0, int((ts - length * 0.45) * sr))
    m = min(int(length * sr), n - i0)
    if m <= 0:
        return
    tt = np.arange(m) / sr
    u = tt / max(1e-6, length)
    env = np.sin(np.pi * u) ** 1.8
    rng = np.random.default_rng(seed)
    raw = rng.standard_normal(m)
    filt = np.convolve(raw, np.ones(11) / 11.0, mode="same")
    sweep = np.sin(2.0 * np.pi * (120.0 + 360.0 * u) * tt) * 0.25
    buf[i0 : i0 + m] += gain * env * (0.75 * filt + sweep)


def add_snap_crack(buf, sr, ts, gain=0.55, seed=99):
    if ts is None:
        return
    n = len(buf)
    i0 = max(0, int(ts * sr))
    m = min(int(0.28 * sr), n - i0)
    if m <= 0:
        return
    tt = np.arange(m) / sr
    rng = np.random.default_rng(seed)
    transient = rng.standard_normal(m) * np.exp(-tt * 65.0)
    ping = np.sin(2.0 * np.pi * 1760.0 * tt) * np.exp(-tt * 26.0) * 0.22
    sub = np.sin(2.0 * np.pi * (110.0 * np.exp(-tt * 10.0) + 36.0) * tt) * np.exp(-tt * 11.0) * 0.65
    buf[i0 : i0 + m] += gain * (0.55 * transient + ping + sub)


def main():
    vo_mp3 = sys.argv[1] if len(sys.argv) > 1 else "vo.mp3"
    words_json = sys.argv[2] if len(sys.argv) > 2 else "vo_words.json"
    out_aac = sys.argv[3] if len(sys.argv) > 3 else "mix.aac"

    work_dir = os.path.dirname(os.path.abspath(out_aac)) or "."
    vo_wav = os.path.join(work_dir, "vo_48k.wav")
    vo_16k_wav = os.path.join(work_dir, "vo_16k.wav")
    mix_raw = os.path.join(work_dir, "mix_raw.wav")
    cues_json = os.path.join(work_dir, "act_cues.json")

    # 1. Decode VO via ffmpeg (bypasses PyAV metadata_errors incompatibilities)
    subprocess.run(
        ["ffmpeg", "-y", "-i", vo_mp3, "-ar", "48000", "-ac", "1", "-sample_fmt", "s16", vo_wav],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    subprocess.run(
        ["ffmpeg", "-y", "-i", vo_mp3, "-ar", "16000", "-ac", "1", "-sample_fmt", "s16", vo_16k_wav],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    with wave.open(vo_16k_wav, "rb") as wf16:
        vo_16k = np.frombuffer(wf16.readframes(wf16.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
    with wave.open(vo_wav, "rb") as wf:
        sr = wf.getframerate()
        vo = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float64) / 32768.0

    # 2. Word-level alignment with faster-whisper
    model = WhisperModel("tiny", device="cpu", compute_type="int8")
    segments, info = model.transcribe(vo_16k, word_timestamps=True, language="en")
    words = []
    for seg in segments:
        for w in seg.words or []:
            tok = w.word.strip()
            if tok:
                words.append({"s": round(w.start, 2), "e": round(w.end, 2), "w": tok})

    with open(words_json, "w") as f:
        json.dump(words, f, indent=2)

    vo_dur = len(vo) / sr
    dur = round(vo_dur + 0.90, 2)
    n = int(dur * sr)
    t = np.arange(n) / sr

    # Locate narrative anchor beats directly from Whisper word timestamps
    t_snap_hook = find_word_time(words, "snap", after=0.3, fallback=1.3)
    t_doom_hook = find_word_time(words, "doom", after=2.0, fallback=4.2)
    t_act2 = find_word_time(words, "real", after=3.0, fallback=dur * 0.14)
    t_shit = find_word_time(words, "shit", after=t_act2, fallback=t_act2 + 2.0)
    t_act3 = find_word_time(words, "when", after=t_act2 + 2.0, fallback=dur * 0.28)
    t_snapped = find_word_time(words, "snapped", after=t_act3, fallback=t_act3 + 0.8)
    t_act4 = find_word_time(words, "loki", after=t_act3 + 2.5, fallback=dur * 0.48)
    t_failed = find_word_time(words, "failed", after=t_act4, fallback=dur * 0.65)
    t_act5 = find_word_time(words, "look", after=t_failed, fallback=dur * 0.67)
    t_flips = find_word_time(words, "flips", after=t_act5, fallback=t_act5 + 3.2)
    t_act6 = find_word_time(words, "tony", after=t_flips + 2.0, fallback=dur * 0.83)
    t_board = find_word_time(words, "board", after=t_act6, fallback=dur * 0.91)
    t_final_doom = find_word_time(words, "doom", after=t_board, fallback=dur * 0.94)

    cues = {
        "duration": dur,
        "vo_duration": round(info.duration, 2),
        "t_snap_hook": t_snap_hook,
        "t_doom_hook": t_doom_hook,
        "t_act2": t_act2,
        "t_shit": t_shit,
        "t_act3": t_act3,
        "t_snapped": t_snapped,
        "t_act4": t_act4,
        "t_failed": t_failed,
        "t_act5": t_act5,
        "t_flips": t_flips,
        "t_act6": t_act6,
        "t_board": t_board,
        "t_final_doom": t_final_doom,
    }
    with open(cues_json, "w") as f:
        json.dump(cues, f, indent=2)

    # 3. Dark D-minor cinematic drone + harmonic movement + 120 BPM sub pulse
    bed_l = np.zeros(n, dtype=np.float64)
    bed_r = np.zeros(n, dtype=np.float64)

    # Slow detuned chord pad (D2, A2, D3, F3, Bb2 shift in tension)
    lfo1 = 0.35 * np.sin(2.0 * np.pi * 0.21 * t)
    lfo2 = 0.28 * np.sin(2.0 * np.pi * 0.17 * t + 1.1)
    for freq, amp, detune in [
        (73.42, 0.15, 0.18),   # D2
        (110.00, 0.085, 0.28), # A2
        (146.83, 0.065, 0.34), # D3
        (174.61, 0.042, 0.22), # F3
    ]:
        bed_l += amp * np.sin(2.0 * np.pi * (freq - detune) * t + lfo1)
        bed_r += amp * np.sin(2.0 * np.pi * (freq + detune) * t + lfo2)

    # Subtle menacing brassy D-minor shimmer during Acts 2, 5, 6
    swell = np.clip((t - t_act2) / 3.0, 0.0, 1.0) * (0.55 + 0.45 * np.sin(2.0 * np.pi * 0.14 * t))
    shimmer = 0.028 * swell * (
        np.sin(2.0 * np.pi * 220.0 * t + 0.4 * np.sin(2.0 * np.pi * 110.0 * t))
        + 0.6 * np.sin(2.0 * np.pi * 261.63 * t)
    )
    bed_l += shimmer * 0.9
    bed_r += shimmer * 1.1

    # 120 BPM sub-bass heartbeat pulse (every 0.5s)
    beat_phase = t % 0.5
    kick = 0.12 * np.exp(-beat_phase * 10.5) * np.sin(2.0 * np.pi * (52.0 + 38.0 * np.exp(-beat_phase * 22.0)) * beat_phase)
    # Soft ticking hi-hat pulse in Act 3 & Act 6 for momentum
    rng_hat = np.random.default_rng(123)
    hat_gate = ((t >= t_act3) & (t < t_act4)) | (t >= t_act6)
    hat_env = np.exp(-((t % 0.25) * 48.0)) * hat_gate.astype(np.float64) * 0.025
    hat = rng_hat.standard_normal(n) * hat_env
    bed_l += kick + hat * 0.8
    bed_r += kick + hat * 1.1

    # 4. Synced SFX: booms, risers, snaps, whooshes, and FAILED slam
    sfx = np.zeros(n, dtype=np.float64)
    add_boom(sfx, sr, 0.04, 92.0, 30.0, 1.1, 0.36)
    add_snap_crack(sfx, sr, t_snap_hook, gain=0.42, seed=10)
    add_riser(sfx, sr, t_doom_hook, length=1.4, gain=0.18)
    add_boom(sfx, sr, t_doom_hook, 115.0, 28.0, 1.35, 0.56)

    add_whoosh(sfx, sr, t_act2, length=0.5, gain=0.25, seed=21)
    add_slam(sfx, sr, t_shit, gain=0.46, seed=22)

    add_whoosh(sfx, sr, t_act3, length=0.55, gain=0.28, seed=31)
    add_snap_crack(sfx, sr, t_snapped, gain=0.58, seed=32)
    add_boom(sfx, sr, t_snapped, 120.0, 30.0, 1.1, 0.45)

    add_whoosh(sfx, sr, t_act4, length=0.5, gain=0.26, seed=41)
    add_riser(sfx, sr, t_failed, length=1.7, gain=0.24)
    add_slam(sfx, sr, t_failed, gain=0.72, seed=42)
    add_boom(sfx, sr, t_failed, 108.0, 26.0, 1.4, 0.58)

    add_whoosh(sfx, sr, t_act5, length=0.55, gain=0.26, seed=51)
    add_whoosh(sfx, sr, t_flips, length=0.65, gain=0.34, seed=52)
    add_boom(sfx, sr, t_flips, 98.0, 32.0, 1.0, 0.42)

    add_boom(sfx, sr, t_act6, 105.0, 28.0, 1.25, 0.48)
    add_slam(sfx, sr, t_board, gain=0.40, seed=61)
    add_riser(sfx, sr, t_final_doom, length=1.3, gain=0.24)
    add_boom(sfx, sr, t_final_doom, 118.0, 26.0, 1.65, 0.68)
    add_slam(sfx, sr, t_final_doom + 0.02, gain=0.52, seed=62)

    # Gentle fade-out on the last 0.7s
    fade_len = int(0.7 * sr)
    fade = np.ones(n, dtype=np.float64)
    fade[-fade_len:] = np.linspace(1.0, 0.0, fade_len)

    # Duck bed slightly while voice is speaking for razor-sharp intelligibility
    vo_pad = np.zeros(n, dtype=np.float64)
    vo_pad[: min(len(vo), n)] = vo[: min(len(vo), n)]
    vo_env = np.convolve(np.abs(vo_pad), np.ones(int(0.08 * sr)) / int(0.08 * sr), mode="same")
    duck = 1.0 - 0.34 * np.clip(vo_env * 8.0, 0.0, 1.0)

    left = (vo_pad * 0.96 + (bed_l * 0.34 * duck + sfx * 0.46) * fade)
    right = (vo_pad * 0.96 + (bed_r * 0.34 * duck + sfx * 0.46) * fade)
    stereo = np.stack([left, right], axis=1)

    peak = np.max(np.abs(stereo))
    if peak > 0.95:
        stereo *= 0.95 / peak

    with wave.open(mix_raw, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(np.clip(stereo * 32767.0, -32768, 32767).astype(np.int16).tobytes())

    subprocess.run(
        [
            "ffmpeg", "-y", "-i", mix_raw,
            "-af", "loudnorm=I=-14.5:TP=-1.5:LRA=11",
            "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
            out_aac,
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    print(f"Words: {len(words)} | Duration: {dur:.2f}s (VO {info.duration:.2f}s)")
    print("Act cues:", json.dumps(cues, indent=2))


if __name__ == "__main__":
    main()
