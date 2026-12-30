#!/usr/bin/env bash
# marevel-fucking-style cloud bootstrap - safe to run more than once.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
say() { printf '[setup] %s\n' "$*"; }

say "bootstrap in $ROOT"

# 1. Three.js headless stage runtime (solely for runtime/stage/readcheck/browser helpers)
RUNTIME_DIR="$HOME/.local/skills-src/explainer-video"
if [ ! -f "$RUNTIME_DIR/core/render/readcheck.mjs" ]; then
  say "cloning doorlessai/explainer-video runtime to $RUNTIME_DIR"
  mkdir -p "$HOME/.local/skills-src"
  git clone --depth 1 https://github.com/doorlessai/explainer-video.git "$RUNTIME_DIR" >/dev/null 2>&1 \
    || say "WARN: runtime clone failed"
fi
if [ -f "$RUNTIME_DIR/package.json" ] && [ ! -d "$RUNTIME_DIR/node_modules/three" ]; then
  say "installing Three.js + playwright-core runtime deps"
  npm --prefix "$RUNTIME_DIR" install --no-audit --no-fund >/dev/null 2>&1 \
    || say "WARN: runtime npm install failed"
fi

# 2. Optional Zernio Instagram CLI deps
if [ -f tools/instagram-auto/package.json ] && [ ! -d tools/instagram-auto/node_modules/@zernio ]; then
  say "installing tools/instagram-auto node deps"
  npm ci --prefix tools/instagram-auto --no-audit --no-fund >/dev/null 2>&1 \
    || npm install --prefix tools/instagram-auto --no-audit --no-fund >/dev/null 2>&1 \
    || say "WARN: instagram-auto npm install failed"
fi

# 3. Python TTS, faster-whisper large-v3-turbo alignment, mixing & QA deps
if command -v python3 >/dev/null 2>&1; then
  if ! python3 -c "import edge_tts, faster_whisper, numpy, PIL" >/dev/null 2>&1; then
    say "installing python deps (edge-tts faster-whisper numpy pillow)"
    python3 -m pip install --quiet -U edge-tts faster-whisper numpy pillow >/dev/null 2>&1 \
      || python3 -m pip install --quiet --user --break-system-packages -U edge-tts faster-whisper numpy pillow >/dev/null 2>&1 \
      || say "WARN: python pip install failed"
  fi
fi

# 4. System packages: ffmpeg + Inter font for bold karaoke subtitles
if command -v apt-get >/dev/null 2>&1; then
  SUDO=""
  if [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1; then SUDO="sudo -n"; fi
  NEED_PKGS=""
  command -v ffmpeg >/dev/null 2>&1 || NEED_PKGS="$NEED_PKGS ffmpeg"
  fc-list : family 2>/dev/null | grep -qi "^Inter" || NEED_PKGS="$NEED_PKGS fonts-inter"
  if [ -n "$NEED_PKGS" ]; then
    say "installing apt packages:$NEED_PKGS"
    $SUDO apt-get update -qq >/dev/null 2>&1 || true
    $SUDO DEBIAN_FRONTEND=noninteractive apt-get install -y -qq $NEED_PKGS >/dev/null 2>&1 \
      && fc-cache -f >/dev/null 2>&1 || say "WARN: apt-get install failed for:$NEED_PKGS"
  fi
fi

# 5. Headless Chrome / Chromium check
CHROME_FOUND=""
for b in google-chrome google-chrome-stable chromium chromium-browser; do
  if command -v "$b" >/dev/null 2>&1; then CHROME_FOUND="$b"; break; fi
done

say "done. node=$(node --version 2>/dev/null || echo missing) python3=$(python3 --version 2>/dev/null || echo missing) ffmpeg=$(command -v ffmpeg 2>/dev/null || echo missing) chrome=${CHROME_FOUND:-missing} runtime=$([ -f "$RUNTIME_DIR/core/render/readcheck.mjs" ] && echo ok || echo missing)"
