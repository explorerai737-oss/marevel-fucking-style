---
name: ig-weekly
description: >-
  Run the weekly Instagram Reels automation workflow for Marvel 3D Unfiltered Shorts inside marevel-fucking-style. Use whenever the user says "run my Instagram week", "plan my week", "what should I post", "make all 7 reels", "make today's reel", "upload previews to Drive", "schedule all", "post it", "add this topic", "change the voice / post time / account", or asks what's getting views. Audits recent performance via ig-audit, researches niche hooks via ig-viral, plans 7 unfiltered Marvel/superhero theory Shorts (hooks scored with ig-reel/hookscore.py), builds every Reel in the locked marvel-3d-unfiltered-shorts pure-code Three.js 3D style (zero static AI background images, blunt en-US-ChristopherNeural VO, faster-whisper large-v3-turbo karaoke subtitles, -14.5 LUFS synth/SFX mix, 2-pass voice & render QA), creates captions with ig-caption + ig-human, uploads previews to Google Drive, and schedules/posts through Zernio (tools/instagram-auto) ONLY after explicit final OK.
---

# Instagram Weekly Routine — Marvel 3D Unfiltered Shorts Edition

Run the complete weekly Instagram Reels workflow inside **`marevel-fucking-style`**. Every Reel is rendered exclusively in the **`marvel-3d-unfiltered-shorts`** pure-code Three.js 3D animation style (continuous 3D camera choreography, zero static AI background images, blunt unfiltered voice-over, bold karaoke word-highlighted subtitles, dramatic D-minor synth/SFX mix).

Companion skills live next to this folder in `.agents/skills/`:
- **`marvel-3d-unfiltered-shorts`** — the sole animation, voice, audio, dual-pass QA & rendering engine
- **`ig-audit`** — performance audit & outlier scoring
- **`ig-viral`** — niche research & swipe file updates
- **`ig-reel`** — hook formulas (`hooks.json`), `hookscore.py`, `beats.py`
- **`ig-caption`** — Instagram caption structuring & hashtag linting (`caption.py`)
- **`ig-human`** — AI-slop stripping & humanization (`humanize.py`, `detect.py`)

Defaults (all editable via `python3 scripts/weekly.py` and stored in `prefs.json`):
- **7 Reels/week**, one per day, **`20:00` IST (`Asia/Kolkata`)**
- **Account**: `prefs.account` (initially `YOUR_IG_HANDLE` — update anytime via `python3 scripts/weekly.py set account=<handle>`)
- **Style**: locked to **`marvel-3d-unfiltered-shorts`**
- **Voice**: `en-US-ChristopherNeural` (`+6%`, `-2Hz`), English, blunt unfiltered storytelling tone
- **Format**: `1080×1920`, `30 fps`, H.264 `yuv420p` + AAC `48 kHz` stereo (`-14.5 LUFS`), **34–42 s** (90–115 words, 6 acts)

## Hard Rules

- **Keep replies crisp and plain.** Outside the plan / `BATCH READY` / `REEL READY` blocks, keep updates short and clear. Never dump raw logs or invent metrics, views, permalinks, Drive links, or QA claims.
- **Explicit approval gates — never post or schedule silently.**
  - Plan approval is **not** permission to schedule or post.
  - Schedule or post through Zernio (`tools/instagram-auto/src/cli.js`) **only** after the user explicitly approves the exact rendered previews and final captions (`"schedule all"`, `"post it"`).
  - If `account` is still `YOUR_IG_HANDLE` or `ZERNIO_API_KEY` is not configured, complete Stages 1–3 cleanly (plan, render, QA, captions, Drive previews, git push) and state plainly that posting/scheduling is ready once Instagram & `ZERNIO_API_KEY` are connected. Never ask the user to paste keys in chat.
- **Zero static AI background images.** Always render with `marvel-3d-unfiltered-shorts` (`batch/characters.js`, `batch/episode_engine.html`, `render_4x.mjs`, `batch/render_all.mjs`).
- **Dual-pass verification is mandatory on every batch:**
  - **Voice Pass 1 & 2**: `large-v3-turbo` recall + monotonic timestamps + manual `difflib` diff vs script + `ebur128` (`-14.5 LUFS`, `peak=true`) check.
  - **Render Pass 1 & 2**: `readcheck.mjs --aspect 9:16` + 6-act QA strip inspection pre-render + `ffprobe` / `ffmpeg -v error` decode / MP4-extracted frame grid inspection post-render.
- **Caption limits**: max `5` hashtags (`prefs.max_hashtags`), no em dashes or AI-slop phrasing, no invented stats.
- **Persist work in Git** (`UTF-8` files): commit and push `prefs.json`, `data/`, `weeks/<date>/` (including `manifest.json`, scripts, QA audits, and final MP4s; keep every file `< 95 MB`). Never commit `.env`, API keys, or `node_modules/`.

## Preflight (Run First Every Conversation)

1. Locate repo root: `ROOT=$(git rev-parse --show-toplevel)` and run commands from `$ROOT`.
2. Check tools in one call:
   - `python3 --version`, `node --version`, `ffmpeg -version | head -1`, `which google-chrome chromium chromium-browser || true`
   - `ls "$HOME/.local/skills-src/explainer-video/core/render/readcheck.mjs" tools/instagram-auto/node_modules || true`
   - If anything is missing, run `bash .agents/setup.sh`.
3. Read prefs: `python3 scripts/weekly.py --root "$ROOT" show`
4. Check Instagram posting readiness (non-blocking):
   - If `prefs.account == "YOUR_IG_HANDLE"`, note: "Instagram handle not configured yet — running Stages 1–3 only."
   - Otherwise run `node tools/instagram-auto/src/cli.js status`. Never print or store `ZERNIO_API_KEY`.
5. Google Drive folder: **`Marvel 3D Unfiltered Shorts`** (create a subfolder per week, e.g. `2026-12-30`). If Drive CLI isn't available, keep previews in `weeks/<date>/` and report plainly.

## Stage 1 — Evidence

1. Read `prefs.json`, `data/log.md`, `data/swipe.md`, `data/voice.md`.
2. **Audit own posts (`ig-audit`)**: if metrics or screenshots are provided (or Zernio is connected), compute outlier multiple (`views / median views`), skip rate, avg watch time, saves/sends per reach. If none exist yet, write **"Audit: no insights yet"** and continue.
3. **Niche research (`ig-viral`)**: reuse `data/swipe.md` if fresh (`< 35` days). Otherwise refresh when browsing is available (superhero/Marvel theory Reels, ranking by outlier multiple via `swipe.py`); if browsing is unavailable, fall back to the 26 hook formulas in `.agents/skills/ig-reel/hooks.json`.
4. Write a concise **"Evidence this week"** summary.

## Stage 2 — The 7-Day Marvel Theory Plan (Then Stop for Approval)

1. Schedule `prefs.posts_per_week` (default 7) consecutive days starting today in `prefs.timezone` if `prefs.post_time` is still ahead, otherwise tomorrow.
2. Build each slot with:
   - **Topic + angle**: bold Marvel/superhero theory with a clear twist (don't repeat any topic from the last 14 days in `data/log.md`). Include every `one_off_topics` item and rotate `custom_topics`.
   - **Matchup (`hero` / `villain` / `watcher`)**: pick from the 17 characters in `batch/characters.js` (`ironman`, `doom`, `loki`, `thanos`, `celestial`, `strange`, `wanda`, `magneto`, `deadpool`, `wolverine`, `spidey`, `venom`, `ultron`, `hulk`, `thor`, `surfer`, `cap`).
   - **Stamp text**: short punchy Act 4 stamp (`FAILED`, `COVER-UP`, `RIGGED`, `DELETED`, `BROKEN`, `LEAKED`, `TRAPPED`, `NERFED`, `EXPOSED`, `LIED`, etc.).
   - **Hook line**: first spoken sentence (`< 12` words, bold premise or contradiction). Score hooks with `python3 .agents/skills/ig-reel/hookscore.py hooks.txt --json`; rewrite weak hooks.
   - **Style**: `marvel-3d-unfiltered-shorts` (locked).
   - **CTA**: short debate question tied to the theory (under 3 s to answer).
3. Save `weeks/YYYY-MM-DD/plan.json` (`status: "awaiting_approval"`) and `data/plan.md` (+ copy in `weeks/YYYY-MM-DD/plan.md`). Commit + push in cloud.
4. Show the plan and stop for explicit approval (`"Reply OK or tell me what to change. Nothing is rendered or posted yet."`).
5. On approval: set `status: "approved"`, clear used one-off topics via `python3 scripts/weekly.py clear-oneoff`.

## Stage 3 — Batch Production, Dual-Pass QA & Drive Previews

Follow `.agents/skills/marvel-3d-unfiltered-shorts/SKILL.md`:

1. Write the week's 6-sentence unfiltered scripts (`90–115` words, `34–42 s`) and matchup/palette entries to `weeks/YYYY-MM-DD/scripts.json` (leave `batch/episode_scripts.json` and `batch/episodes_manifest.json` untouched so existing Ep 02–11 manual fixes aren't overwritten).
2. Run **`python3 batch/prepare_batch_audio.py --scripts weeks/YYYY-MM-DD/scripts.json --out-dir weeks/YYYY-MM-DD/audio --manifest weeks/YYYY-MM-DD/manifest.json`**:
   - Generates `edge-tts` VO using `prefs.json` (`voice`, `voice_rate`, `voice_pitch`).
   - Extracts word-level timestamps using `tools/transcribe_words.py` (`faster-whisper large-v3-turbo`, `vad_filter=True`).
   - Runs automated **Voice Audit #1** (`recall`, monotonic timestamps, strict 6-act cue ordering) and **Audio Audit #2** (`ffprobe`, two-pass `loudnorm`, `ebur128` `-14.5 LUFS`, `peak=true` clipping check).
   - Then perform **manual Voice Audit #2**: run a `difflib` diff of `manifest.json` `words` against `scripts.json` and fix hyphen splits, proper nouns, and verb tense (without altering past-tense verbs like `"flipped"`).
3. Run **Render Pass 1 QA**: `node batch/render_all.mjs qa --manifest weeks/YYYY-MM-DD/manifest.json --videos-dir weeks/YYYY-MM-DD/videos --qa-dir weeks/YYYY-MM-DD/qa`. Visually inspect every act on `qa_grid_part*.jpg`; fix any geometry/spacing/framing defect before rendering.
4. Render all approved videos in safe chunks of 2 (`node batch/render_all.mjs render --manifest weeks/YYYY-MM-DD/manifest.json --videos-dir weeks/YYYY-MM-DD/videos --qa-dir weeks/YYYY-MM-DD/qa --from N --to M`), then `node batch/render_all.mjs grids --manifest weeks/YYYY-MM-DD/manifest.json --videos-dir weeks/YYYY-MM-DD/videos --qa-dir weeks/YYYY-MM-DD/qa`.
5. Run **Render Pass 2 QA**: `ffprobe` (`1080×1920 @ 30/1`, `yuv420p`, stereo AAC), `ffmpeg -v error -i <mp4> -f null -` (`0` decode errors), `ebur128` loudness on final muxed MP4s, and visual inspection of `mp4_grid_part*.jpg`.
6. Write captions (`caption.txt`) via `.agents/skills/ig-caption/SKILL.md` + lint (`caption.py`) and `.agents/skills/ig-human/SKILL.md` (`humanize.py --report` + `detect.py`).
7. Upload videos (or 720p previews) + captions + summary doc to Google Drive folder **`Marvel 3D Unfiltered Shorts/<week_start>/`** via `gdrive` / `gdocs` when available. Commit + push updated repo files to GitHub.
8. Show the **`BATCH READY`** table with real Drive links, durations, sizes, LUFS, and captions — and **stop for final OK**.

## Stage 4 — Schedule / Post (Only After Explicit Final OK + IG Setup)

1. Confirm `prefs.account` is set and run `node tools/instagram-auto/src/cli.js status`. Expect `READY`. If missing, tell the user plainly how to connect `ZERNIO_API_KEY` and set their handle (`python3 scripts/weekly.py set account=<handle>`).
2. Compute each slot's timestamp (`date + prefs.post_time + timezone offset`); never schedule in the past.
3. Dry-run once on the first Reel:
   `node tools/instagram-auto/src/cli.js post --caption-file "<caption.txt>" --media-path "<final.mp4>" --media-type reel --schedule "<ISO>" --dry-run`
4. Run real posts using the final `1080×1920` MP4 (never a 720p preview or Drive link), then verify every post via `node tools/instagram-auto/src/cli.js verify-post <postId> --wait`.
5. Update `plan.json` and append verified permalinks to `data/log.md` via `python3 scripts/weekly.py log ...`. Commit + push.

## Preference Commands

Change settings strictly via `python3 scripts/weekly.py`:

```bash
python3 scripts/weekly.py show
python3 scripts/weekly.py paths
python3 scripts/weekly.py set account=myhandle post_time=20:00 timezone=Asia/Kolkata
python3 scripts/weekly.py add-topic "Doctor Doom vs Reed Richards"
python3 scripts/weekly.py add-topic "Secret Wars Incursion" --one-off
python3 scripts/weekly.py remove-topic "Doctor Doom vs Reed Richards"
python3 scripts/weekly.py log --date 2026-12-30 --topic "..." --status posted --style marvel-3d-unfiltered-shorts --hook-formula "#1 ..." --permalink "https://..."
```
