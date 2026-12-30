# marevel-fucking-style — Marvel 3D Unfiltered Shorts & IG Weekly Workspace

Self-contained repository for producing `1080×1920` `30 fps` pure-code Three.js 3D vertical Shorts and running the weekly Instagram Reels automation workflow.

**Start by reading `.agents/skills/ig-weekly/SKILL.md` (weekly planning, batch QA, captions, Drive previews, optional Zernio scheduling) and `.agents/skills/marvel-3d-unfiltered-shorts/SKILL.md` (3D animation, voice, audio, and dual-pass QA pipeline).**

Companion skills bundled under `.agents/skills/`:
- `marvel-3d-unfiltered-shorts` — sole animation style & rendering pipeline (zero static AI background images)
- `ig-weekly` — 4-stage weekly Instagram workflow (`plan -> approve -> batch + QA + Drive -> schedule`)
- `ig-audit` — Instagram metrics & outlier analysis
- `ig-viral` — niche research & swipe file tracking
- `ig-reel` — hook formulas, `hookscore.py`, `beats.py`
- `ig-caption` — caption structuring & hashtag linting (`caption.py`)
- `ig-human` — AI-slop stripping & humanizer (`humanize.py`, `detect.py`)

Basics:
- Settings live in `prefs.json` (manage via `python3 scripts/weekly.py ...`). Default style is locked to **`marvel-3d-unfiltered-shorts`** with `en-US-ChristopherNeural` (`+6%`, `-2Hz`), `faster-whisper large-v3-turbo` (`tools/transcribe_words.py`), and `-14.5 LUFS` D-minor synth/SFX mastering.
- Bootstrap a fresh Linux cloud environment with `bash .agents/setup.sh` (installs the Three.js stage runtime into `$HOME/.local/skills-src/explainer-video`, Python deps, `ffmpeg`, `fonts-inter`, and `tools/instagram-auto` deps).
- Instagram posting (`tools/instagram-auto/src/cli.js`) is ready to plug in later via `ZERNIO_API_KEY` (environment variable only — never commit `.env` or paste keys in chat) and `python3 scripts/weekly.py set account=<your_handle>`.
- **Never post or schedule without explicit final OK on the exact rendered previews and final captions.**
- **Always run dual-pass voice and render QA** (`large-v3-turbo` + `difflib` + `ebur128` + `readcheck.mjs` + `ffprobe` + `ffmpeg -v error` decode + MP4 visual grids).
