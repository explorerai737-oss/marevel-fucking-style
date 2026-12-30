#!/usr/bin/env python3
"""Reusable word-level subtitle timestamp extractor using faster-whisper.

Automatically picks CUDA (float16) when available or CPU (int8) otherwise,
decodes audio via ffmpeg (avoiding PyAV metadata_errors mismatches), runs
large-v3-turbo with word_timestamps=True and vad_filter=True, and writes:
    [{"s": start_sec, "e": end_sec, "w": word}, ...]

Usage:
    python3 tools/transcribe_words.py <input.mp3|input.wav> <output.json>
"""

import argparse
import json
import shutil
import subprocess
import sys
from pathlib import Path

import ctranslate2
import numpy as np
from faster_whisper import WhisperModel


def detect_device():
    """Return (device, compute_type) for CTranslate2."""
    try:
        if ctranslate2.get_cuda_device_count() > 0:
            return "cuda", "float16"
    except Exception:
        pass
    return "cpu", "int8"


def load_audio_ffmpeg(audio_path: Path, sample_rate: int = 16000) -> np.ndarray:
    """Decode an audio file to a mono float32 waveform at 16 kHz via ffmpeg."""
    if shutil.which("ffmpeg") is None:
        raise RuntimeError("ffmpeg not found on PATH. Install ffmpeg before running.")
    cmd = [
        "ffmpeg",
        "-nostdin",
        "-loglevel",
        "error",
        "-i",
        str(audio_path),
        "-f",
        "s16le",
        "-acodec",
        "pcm_s16le",
        "-ac",
        "1",
        "-ar",
        str(sample_rate),
        "-",
    ]
    proc = subprocess.run(cmd, capture_output=True, check=False)
    if proc.returncode != 0:
        err = proc.stderr.decode("utf-8", errors="replace").strip()
        raise RuntimeError(f"ffmpeg failed decoding {audio_path}: {err}")
    if not proc.stdout:
        raise RuntimeError(f"ffmpeg produced empty audio output for {audio_path}")
    return np.frombuffer(proc.stdout, dtype=np.int16).astype(np.float32) / 32768.0


def transcribe_words(
    audio_path: Path,
    output_path: Path,
    model_name: str = "large-v3-turbo",
    language: str | None = None,
    beam_size: int = 5,
    vad_filter: bool = True,
):
    if not audio_path.is_file():
        raise FileNotFoundError(f"Input audio file not found: {audio_path}")

    device, compute_type = detect_device()
    audio = load_audio_ffmpeg(audio_path, sample_rate=16000)

    model = WhisperModel(model_name, device=device, compute_type=compute_type)
    segments, info = model.transcribe(
        audio,
        language=language,
        beam_size=beam_size,
        word_timestamps=True,
        vad_filter=vad_filter,
    )

    words = []
    for seg in segments:
        for w in seg.words or []:
            tok = w.word.strip()
            if tok:
                words.append(
                    {
                        "s": round(float(w.start), 3),
                        "e": round(float(w.end), 3),
                        "w": tok,
                    }
                )

    output_path.parent.mkdir(parents=True, exist_ok=True)
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(words, f, indent=2, ensure_ascii=False)

    return {
        "model": model_name,
        "device": device,
        "compute_type": compute_type,
        "language": info.language,
        "language_probability": round(float(info.language_probability), 3),
        "duration": round(float(info.duration), 2),
        "word_count": len(words),
        "words": words,
    }


def main():
    parser = argparse.ArgumentParser(
        description="Extract word-level subtitle timestamps with faster-whisper."
    )
    parser.add_argument("input_audio", help="Path to input audio file (.mp3 or .wav)")
    parser.add_argument("output_json", help="Path to output JSON file")
    parser.add_argument(
        "--model",
        default="large-v3-turbo",
        help="Whisper model name (default: large-v3-turbo)",
    )
    parser.add_argument(
        "--language",
        default=None,
        help="Optional ISO language code (auto-detected if omitted)",
    )
    parser.add_argument(
        "--beam-size",
        type=int,
        default=5,
        help="Beam size for decoding (default: 5)",
    )
    args = parser.parse_args()

    result = transcribe_words(
        audio_path=Path(args.input_audio),
        output_path=Path(args.output_json),
        model_name=args.model,
        language=args.language,
        beam_size=args.beam_size,
        vad_filter=True,
    )
    print(
        f"Model: {result['model']} | Device: {result['device']} ({result['compute_type']}) | "
        f"Lang: {result['language']} ({result['language_probability']}) | "
        f"Duration: {result['duration']}s | Words: {result['word_count']} -> {args.output_json}"
    )


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(1)
