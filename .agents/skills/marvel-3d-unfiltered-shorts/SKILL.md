---
name: marvel-3d-unfiltered-shorts
description: Autonomous end-to-end pipeline that turns any Marvel, superhero, or pop-culture theory into a 1080x1920 30fps pure-code Three.js 3D vertical Short with continuous 3D camera choreography (zero static AI background images), blunt unfiltered voice-over, dramatic D-minor synth and SFX audio mix, bold karaoke word-highlighted subtitles synchronized via faster-whisper large-v3-turbo, dual-pass voice and render QA audits, and optional Google Drive + GitHub publishing. Use whenever making a 3D Marvel theory Short, unfiltered superhero Reel/Short, batching multiple episodes through batch/episode_engine.html, or running the animation step of ig-weekly inside marevel-fucking-style.
---

# marvel-3d-unfiltered-shorts

Build `1080×1920` `30 fps` vertical 3D Shorts in pure Three.js and Canvas 2D code with continuous 3D camera choreography, zero static AI background images, blunt unfiltered internet-storyteller narration, bold karaoke word-highlighted subtitles synced with `faster-whisper large-v3-turbo`, and dual-pass voice + render verification.

This is the **sole animation style** in this repository. It uses `$HOME/.local/skills-src/explainer-video` strictly as its underlying headless WebGL stage/QA runtime (`core/runtime/stage.js`, `motion.js`, `physical-world.js`, `core/render/readcheck.mjs`, `server.mjs`, `browser.mjs`). Do not use its unrelated 2D/style-catalog templates.

## One-Time Toolchain Setup ($0 API Cost)

Run `.agents/setup.sh` (or install individually):

- **WebGL Stage Runtime**: `doorlessai/explainer-video` cloned to `$HOME/.local/skills-src/explainer-video` with `npm install` (`three`, `playwright-core`)
- **Headless Browser**: Google Chrome / Chromium (or Playwright `chrome-headless-shell` if system Chrome blocks `127.0.0.1`)
- **Voice-Over (TTS)**: `edge-tts` (`en-US-ChristopherNeural`, `--rate="+6%"`, `--pitch="-2Hz"`)
- **High-Accuracy Word Alignment**: `SYSTRAN/faster-whisper` (`large-v3-turbo`, `vad_filter=True`, `word_timestamps=True`) via `tools/transcribe_words.py` (auto-detects CUDA `float16` vs CPU `int8`, decodes via `ffmpeg` to bypass PyAV 19.x `metadata_errors`)
- **Score, SFX & Mastering**: Python 3 + `numpy` + `wave` + `ffmpeg` (`libx264`, `yuv420p`, `loudnorm=I=-14.5:TP=-1.5:LRA=11`, AAC 192 kbps stereo)
- **Fonts**: `fonts-inter` (`Inter` Black `900` for bold uppercase karaoke subtitles)

## Core Visual & Quality Principles

- **Zero Static AI Background Images**: Render every environment, character, prop, and energy effect live in Three.js (`MeshStandardMaterial`, `MeshBasicMaterial` accents, `TubeGeometry`, `PointLight`, `DirectionalLight`, ACES Filmic tone mapping at `exposure: 1.06` to avoid white blowout).
- **Continuous 3D Camera Choreography**: Every act keeps the camera moving (orbital push-ins, crane-ups, 3D helix fly-throughs, 180° prism shard swaps, cosmic chessboard crane pull-backs).
- **Full-Bleed 9:16 Viewport**: Always size WebGL explicitly to `W = st.W || st.w || 1080`, `H = st.H || st.h || 1920`, `camera.aspect = W / H`, `camera.fov = st.isPortrait ? 48 : 38`, and paint the act backdrop before `ctx.drawImage(world.canvas, 0, 0, W, H)`.
- **Character Geometry Invariants** (`batch/characters.js`, 17 prebuilt characters):
  - Capes wrap strictly behind `-Z` (`CylinderGeometry(..., Math.PI * 0.42, Math.PI * 1.16)`) so chests, tunics, belts, and legs stay visible in front.
  - Masks, visors, eyes, and chest emblems sit proud of hoods/helmets/torsos.
  - Emissive/basic accents stay saturated (no `emissiveIntensity: 3–5` white blowout under ACES); shockwave rings use thin `AdditiveBlending` tori (`depthWrite: false`).
  - Keep circular halos (e.g. Celestial) rotating around the Z-axis only so they frame behind the head instead of slicing across the torso.
- **Karaoke Word-Highlighted Subtitles**: Group words into 2–4 word phrases (split on punctuation, gaps `> 0.32s`, or `> 23` chars). Draw top (22%) and bottom (32%) vignettes and render the active phrase at `y = H * 0.79` (`1517 px` — intentionally slightly below `ig-reel`'s `1440 px` generic talking-head rule to leave the 3D character center clear) inside a frosted pill (`rgba(6, 9, 16, 0.84)`, border `rgba(255, 226, 120, 0.35)`), uppercase `900 66px "Inter"`, **`2.15×` word spacing** (so `14px` `#05070C` strokes and `1.06×` active pops never kiss), high opacity (`min 0.86`):
  - Profanity / punch / stamp words (`FUCKING`, `SHIT`, `DAMN`, `GODDAMN`, `FAILED`, etc.): `#FF4757`
  - Villain / cosmic keywords: `#58FFAA`
  - Hero / climax keywords: `#FFE278`
  - Default words: `#FFFFFF`

## 6-Act Structure (90–115 words, 34–42 s)

Blunt, energetic internet-commentary narration (casual profanity like "fucking", "shit", "damn" for emphasis; zero hate speech or slurs), written as exactly 6 sentences mapped cleanly to 6 acts:

1. **Act 1 — The Hook (0–5 s)**: Bold "What if..." premise, hero on glowing plinth, orbital push-in, expanding shockwave ring.
2. **Act 2 — The Unfiltered Twist (5–11 s)**: Crane-up villain reveal in a moody columned hall with levitating crystals and glowing eyes.
3. **Act 3 — The Chain Reaction (11–19 s)**: High-speed 3D fly-through inside a twin `TubeGeometry` energy helix shattering into 16 wild branches toward a void portal.
4. **Act 4 — The Watcher & Stamp (19–26 s)**: Cosmic throne room with 18 Yggdrasil branches and orbiting orbs; flash red and slam a tilted stamp (`FAILED`, `COVER-UP`, `RIGGED`, `DELETED`, `BROKEN`, `LEAKED`, `TRAPPED`, `NERFED`, `EXPOSED`, `LIED`).
5. **Act 5 — The Origin & 180° Spin (26–33 s)**: Tight 180° orbital camera swing crossing behind a translucent octahedron shard to swap Hero (`+Z`) into Villain (`-Z`) in real 3D space.
6. **Act 6 — Checkmate Finale (33–41 s)**: Dramatic crane pull-back over a metallic 8×8 chessboard as the Villain King topples the Hero King inside an expanding shockwave beneath the looming Villain.

## Step-by-Step Pipeline (Single or Batch)

### 1. Write Episodes (`weeks/YYYY-MM-DD/scripts.json` or `batch/episode_scripts.json`)

Add entries with `slug`, `title`, `hero`, `villain`, `watcher` (pick from the 17 builders in `batch/characters.js`: `ironman`, `doom`, `loki`, `thanos`, `celestial`, `strange`, `wanda`, `magneto`, `deadpool`, `wolverine`, `spidey`, `venom`, `ultron`, `hulk`, `thor`, `surfer`, `cap`), accent hex colors, `stamp` / `stampSub`, `keywordsHero`, `keywordsVillain`, and a 6-sentence `script`.

### 2. Voice-Over, `large-v3-turbo` Alignment & Dual Audio Audit

Run `python3 batch/prepare_batch_audio.py` (reads voice/rate/pitch from `prefs.json`; pass `--scripts`, `--out-dir`, `--manifest` for a new week so existing `batch/episodes_manifest.json` manual fixes are preserved; or standalone `python3 tools/transcribe_words.py <in.mp3> <out.json>`):

1. Generates `vo.mp3` via `edge-tts` (`prefs.voice`, `prefs.voice_rate`, `prefs.voice_pitch`).
2. Transcribes with `large-v3-turbo` (`vad_filter=True`, `word_timestamps=True`, `ffmpeg` PCM decode).
3. **Voice Audit #1**: Verifies word recall vs script (`≥ 94%`), strictly monotonic timestamps (`s < e`, zero overlaps), and valid `cues` ordering (`0 < t_act2 < t_act3 < t_act4 < t_failed < t_act5 < t_act6 < duration`).
4. **Voice Audit #2 (Manual/Diff Check)**: Run a `difflib` diff of `words` against `script` — fix hyphen splits (`X-Men`, `Spider-Man`, `cover-up.`), proper nouns (`Vormir.`, `Doctor`), and tense accuracy (avoid global swaps that break past tense like `"flipped"` vs `"flips"`).
5. Synthesizes the stereo dark minor drone, 120 BPM sub pulse, risers, whooshes, booms, and slams ducked beneath the voice, masters via two-pass `ffmpeg loudnorm=I=-14.5:TP=-1.5:LRA=11` to AAC 192 kbps stereo `48 kHz`, and verifies LUFS (`-14.0` to `-15.5`) + `true_peak_db` (`clipping: false`).

### 3. Pass 1 Visual QA (Before Rendering)

```bash
node batch/render_all.mjs qa  # optional: --manifest ... --videos-dir ... --qa-dir ...
```

Runs `readcheck.mjs --aspect 9:16` on every episode (must pass with `0` issues) and creates `qa_grid_part*.jpg` (5 episodes per grid). Visually inspect every act of every episode before rendering.

### 4. Render & Pass 2 Post-Render Audit

```bash
# Render in chunks of 2 to stay safely inside cloud command timeouts (~6 min per pair)
node batch/render_all.mjs render --from 0 --to 2
# Build final MP4 verification grids once all episodes finish
node batch/render_all.mjs grids
```

`render_4x.mjs` captures `1080×1920` JPEG quality-92 frames across 4 parallel headless Chromium workers and muxes H.264 (`yuv420p`, `CRF 20`, `+faststart`) + AAC copy.

Verify every final MP4 (Pass 2):
- `ffprobe`: `1080×1920`, `30/1`, `yuv420p`, stereo `aac`, duration matches `cues.duration` within `0.35s`, size `< 95 MB` (GitHub 100 MB per-file cap).
- `ffmpeg -v error -i <mp4> -f null -`: `0` decode errors.
- `ebur128`: integrated loudness `-14.0` to `-15.5 LUFS`.
- Visually inspect `mp4_grid_part*.jpg` (inside `--qa-dir`, default `batch/qa/`) extracted straight from the encoded MP4s.

*(Optional 720p preview for fast review/Drive: `ffmpeg -y -i final.mp4 -vf scale=-2:720 -c:v libx264 -crf 28 -preset veryfast -c:a aac -b:a 96k preview.mp4`.)*

## Key Files
- `tools/transcribe_words.py` — Reusable `faster-whisper large-v3-turbo` word timestamp extractor
- `batch/characters.js` — 17 stylized Three.js chibi character builders
- `batch/episode_engine.html` — Parameterized 6-act Three.js composition (`?ep=<slug>`)
- `batch/prepare_batch_audio.py` — Batch VO, Whisper alignment, dual audio audit & mastering
- `batch/render_all.mjs` — Pass 1 QA, resumable 4-worker render orchestrator, Pass 2 audit & grids
- `render_4x.mjs` — Core 4-worker Chromium renderer supporting `--qa-strip`, `?ep=<slug>`, and CRF arg
