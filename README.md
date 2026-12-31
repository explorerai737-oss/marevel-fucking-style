# Why Tony Stark's Snap Accidentally Created Doctor Doom

A 1080×1920 30fps pure-code **Three.js** vertical Short (`41.83s` container; `41.82s` cue timeline) built with the `marvel-3d-unfiltered-shorts` pipeline — **zero static AI background images**, continuous 3D camera choreography across 6 sculpted acts, blunt unfiltered neural voice-over (`edge-tts`), word-aligned karaoke subtitles (`faster-whisper`), and a procedural dark D-minor synth + SFX master (`-14.8 LUFS`).

![6-Act Visual QA Strip](preview_strip.jpg)

## Output Video

- **File**: [`tony-stark-snap-created-doctor-doom.mp4`](tony-stark-snap-created-doctor-doom.mp4)
- **Format**: 1080×1920 (9:16 portrait), 30 fps, H.264 (`libx264`, CRF 18, `yuv420p`), AAC ~198 kbps stereo (`197.8 kbps` actual; `192k` target, `-14.8 LUFS`)
- **Duration**: `41.83s` (`1,255` frames @ 30 fps; audio cue timeline `41.82s`)

## 6-Act Structure

1. **Act 1 — The Snap (`0.00s → 6.08s`)**: Low-angle orbital push-in around stylized armored Tony Stark raising the Nano Infinity Gauntlet; expanding golden shockwave ring on `"snap"` (`1.36s`), emerald lighting foreshadowing on `"Doctor Doom?"` (`5.02s`).
2. **Act 2 — The Twist (`6.08s → 11.26s`)**: Sweeping crane-up reveal of Doctor Doom inside a moody emerald-lit stone cathedral with levitating jade crystals, open flowing cape, steel mask, and glowing emerald eyes; crimson rune flare on `"shit"` (`8.36s`).
3. **Act 3 — Fracture (`11.26s → 19.52s`)**: High-speed 3D fly-through inside a twin gold `TubeGeometry` Sacred Timeline helix shattering into 16 wild emerald, violet, cyan, and crimson branches heading into the Void portal.
4. **Act 4 — Containment (`19.52s → 26.90s`)**: Rising orbit around Loki seated at his cosmic throne gripping 18 glowing Yggdrasil timeline branches surrounded by floating multiverse orbs — slamming a tilted crimson **`FAILED`** stamp at `25.82s`.
5. **Act 5 — The Variant (`26.90s → 34.70s`)**: Tight **180° orbital camera swing** crossing behind a translucent emerald-gold octahedron shard to swap Iron Man (`+Z`) into Doctor Doom (`-Z`) in true 3D space.
6. **Act 6 — Checkmate (`34.70s → 41.82s`)**: Dramatic crane pull-back over a metallic gold & cosmic violet 8×8 chessboard as the Doom King knocks over the Stark King (`38.04s`) and an emerald shockwave sweeps across the board beneath towering Doctor Doom.

## Project Files

- `index.html` — Pure-code Three.js + Canvas 2D composition (`ExplainerStage` + `createPhysicalWorld`), 6-act camera choreography, `FAILED` stamp, and word-highlighted karaoke subtitles.
- `mix_and_align.py` — Runs `faster-whisper` (`tiny`, `int8`, `word_timestamps=True`) via `ffmpeg` PCM decode and synthesizes the stereo D-minor synth drone, 120 BPM sub pulse, risers, snaps, whooshes, booms, and slams mastered with `loudnorm=I=-14.5:TP=-1.5:LRA=11`.
- `render_4x.mjs` — 4-worker parallel headless Chromium SwiftShader renderer (supports `--qa-strip` for visual QA before full render).
- `vo_words.json` — Exact word-level timestamps (`106` words).
- `act_cues.json` — Narrative anchor timestamps extracted from `vo_words.json`.
- `preview_strip.jpg` — 8-frame visual QA inspection strip covering all 6 acts.
- `tony-stark-snap-created-doctor-doom.mp4` — Final rendered vertical Short.

## Reproducing Locally

```bash
# 1. One-time runtime setup
mkdir -p "$HOME/.local/skills-src"
git clone --depth 1 https://github.com/doorlessai/explainer-video.git "$HOME/.local/skills-src/explainer-video"
npm --prefix "$HOME/.local/skills-src/explainer-video" install
pip install -U edge-tts faster-whisper numpy pillow
sudo apt-get install -y ffmpeg fonts-inter

# 2. Generate voice-over & audio master
edge-tts --voice en-US-ChristopherNeural --rate="+6%" --pitch="-2Hz" \
  --text "What if Tony Stark's snap didn't just kill Thanos... it accidentally fucking created Doctor Doom? Real talk: Endgame tore reality to shit, and Doom is the bill coming due. When Tony snapped the Infinity Stones, the surge blasted the timeline apart, spawning wild branches that slammed straight into the void. Loki grabbed the dying threads and tried holding the multiverse upright, keeping every damn universe alive, until containment failed. Look through the shard: without the Sacred Timeline's lock, Tony's own armored blueprint flips into emerald-cloaked Doctor Doom. Tony thought he won the Endgame. Turns out he set the board, and now it's Doom's fucking turn." \
  --write-media vo.mp3
python3 mix_and_align.py vo.mp3 vo_words.json mix.aac

# 3. Stage index.html, QA check, and 4-worker parallel render
mkdir -p "$HOME/.local/skills-src/explainer-video/projects/tony-snap-doom"
cp index.html "$HOME/.local/skills-src/explainer-video/projects/tony-snap-doom/index.html"
cd "$HOME/.local/skills-src/explainer-video"
node core/render/readcheck.mjs projects/tony-snap-doom/index.html --aspect 9:16
node /path/to/render_4x.mjs projects/tony-snap-doom/index.html /path/to/mix.aac /path/to/tony-stark-snap-created-doctor-doom.mp4 41.82
```

## Instagram Weekly Workflow & Skills

This repo is also a self-contained Instagram Reels weekly automation workspace locked to `marvel-3d-unfiltered-shorts` (adapted from `ig-weekly` with its previous animation style removed):

- **Core animation skill**: [`.agents/skills/marvel-3d-unfiltered-shorts/SKILL.md`](.agents/skills/marvel-3d-unfiltered-shorts/SKILL.md)
- **Weekly orchestrator skill**: [`.agents/skills/ig-weekly/SKILL.md`](.agents/skills/ig-weekly/SKILL.md)
- **Companion Instagram skills**: [`ig-audit`](.agents/skills/ig-audit/SKILL.md), [`ig-viral`](.agents/skills/ig-viral/SKILL.md), [`ig-reel`](.agents/skills/ig-reel/SKILL.md), [`ig-caption`](.agents/skills/ig-caption/SKILL.md), [`ig-human`](.agents/skills/ig-human/SKILL.md)
- **Workspace guide & config**: [`AGENTS.md`](AGENTS.md), [`prefs.json`](prefs.json), [`scripts/weekly.py`](scripts/weekly.py), [`.agents/setup.sh`](.agents/setup.sh)
- **Batch catalog**: [`PRODUCTION_SUMMARY.md`](PRODUCTION_SUMMARY.md) (11 rendered Episodes 01–11)
- **Instagram posting CLI (optional)**: [`tools/instagram-auto/`](tools/instagram-auto/) (Zernio API v2; configure later)

To plug in your Instagram account later:

```bash
python3 scripts/weekly.py set account=<your_handle> post_time=20:00 timezone=Asia/Kolkata
# Set ZERNIO_API_KEY in your environment (or tools/instagram-auto/.env; never commit .env)
```

