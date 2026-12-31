# Marvel 3D Unfiltered Shorts — Production Summary

Total videos produced: **11** (1 initial Short + 10 batch Shorts)  
Total runtime: **413.33 seconds (6 min 53 s)** · Average: **37.58 s/video**  
Total video size: **197.61 MiB** (`207.21 MB` SI; `1080×1920`, `30 fps`, H.264 `yuv420p`, AAC `48 kHz` stereo)  
Voice-over & mastering: `edge-tts` (`en-US-ChristopherNeural`, `+6%`, `-2 Hz`) · `faster-whisper large-v3-turbo` word alignment · `-14.8` to `-15.0 LUFS`  
Storage locations:
- **GitHub Repository**: [explorerai737-oss/marevel-fucking-style](https://github.com/explorerai737-oss/marevel-fucking-style)
- **Google Drive Folder**: [Marvel 3D Unfiltered Shorts](https://drive.google.com/drive/folders/1cgUWD671r3IKB0ktVWS3s9UMm1S_dTUf)

## Full Video Catalog (11 Videos)

| # | Episode Title | Matchup | Stamp | Duration | Size | Loudness | Decode & Audit | Drive Link |
|---|---|---|---|---:|---:|---:|---|---|
| 01 | Why Tony Stark's Snap Created Doctor Doom | Iron Man vs Doctor Doom | FAILED | 41.83 s | 27.19 MB | -14.8 LUFS | PASS (0 errs) | [Watch 01](https://drive.google.com/file/d/1ChAGVKbwMfhMQDteRkxG-7tPVUqaJu1V/view) |
| 02 | Why Thanos Didn't Snap For Resources — He Snapped To Stop A Celestial | Thanos vs Celestial | COVER-UP | 39.30 s | 18.48 MB | -14.8 LUFS | PASS (0 errs) | [Watch 02](https://drive.google.com/file/d/1nnH2DcytvkPGu66wg0yjHdvNPmuxw9Vf/view) |
| 03 | Why Doctor Strange Actually Rigged Tony Stark's Death | Doctor Strange vs Iron Man | RIGGED | 36.87 s | 17.50 MB | -14.8 LUFS | PASS (0 errs) | [Watch 03](https://drive.google.com/file/d/1RJuZ2e3-Zi3gsgY9QypuW706YOkmBSgo/view) |
| 04 | How Wanda's Breakdown Secretly Dragged The X-Men Into The MCU | Scarlet Witch vs Magneto | DELETED | 38.03 s | 16.57 MB | -14.9 LUFS | PASS (0 errs) | [Watch 04](https://drive.google.com/file/d/1yk_jvfqEx1ekxb0q7s6A4AFJFXFeomut/view) |
| 05 | Why Deadpool Accidentally Destroyed The TVA's Whole Damn System | Deadpool vs Wolverine | FAILED | 37.30 s | 17.06 MB | -14.9 LUFS | PASS (0 errs) | [Watch 05](https://drive.google.com/file/d/1ehDH0C8eMwKM1cZcbAtMoZc3tYsfB4oI/view) |
| 06 | Why Peter Parker's Spell Cracked Open Venom's Universe | Spider-Man vs Venom | BROKEN | 37.16 s | 16.63 MB | -15.0 LUFS | PASS (0 errs) | [Watch 06](https://drive.google.com/file/d/1mokBkcPVt5vKWRTaOxp48hQjREQ10KfC/view) |
| 07 | Why Tony Built Ultron Using A Blueprint That Screams Doctor Doom | Ultron vs Doctor Doom | LEAKED | 36.20 s | 16.73 MB | -15.0 LUFS | PASS (0 errs) | [Watch 07](https://drive.google.com/file/d/15wHH-meCmApcvjVo3SGyLAZ82XDWzfh8/view) |
| 08 | Why Loki Holding The Multiverse Made Him Doom's Easiest Target | Loki vs Doctor Doom | TRAPPED | 36.30 s | 17.45 MB | -14.8 LUFS | PASS (0 errs) | [Watch 08](https://drive.google.com/file/d/1_qO_Dz_UieSTPILvODjvtJq3BKRV_xP7/view) |
| 09 | Why The Hulk's Snap Quietly Rewrote His Entire Future | Hulk vs Thanos | NERFED | 37.23 s | 16.67 MB | -14.9 LUFS | PASS (0 errs) | [Watch 09](https://drive.google.com/file/d/1WWg61dIkcUJULb3INhhbj64VssMWFkZ4/view) |
| 10 | Why Thor Destroying Asgard Painted A Target For Galactus | Thor vs Silver Surfer | EXPOSED | 38.17 s | 16.92 MB | -14.9 LUFS | PASS (0 errs) | [Watch 10](https://drive.google.com/file/d/13EiY70GID207mJNqOixeL0LZ_gBV8p4z/view) |
| 11 | Why Captain America Never Actually Put The Soul Stone Back | Captain America vs Doctor Doom | LIED | 34.93 s | 16.40 MB | -14.8 LUFS | PASS (0 errs) | [Watch 11](https://drive.google.com/file/d/18xAcN3CzdDOb3_U6qK7Qapiz6-glssLJ/view) |

## Two-Pass QA Verification Summary

### Voice & Audio Verification
- **Pass 1 (`large-v3-turbo` alignment & recall)**: All 10 batch voice-overs transcribed via `tools/transcribe_words.py` (`SYSTRAN/faster-whisper` `1.2.1`, `large-v3-turbo`, `vad_filter=True`, `word_timestamps=True`, `ffmpeg` PCM decode). Word recall measured `94.6%–99.0%` with strictly monotonic timestamps and zero overlaps.
- **Pass 2 (Script diff + independent subagent audit + `ebur128`)**: Word-by-word `difflib` review fixed hyphenated splits and proper-noun variants (`cover-up.`, `X-Men`, `Spider-Man`, `Doctor`, `Vormir.`, `golden-horned`, `two.`). An independent auditor subagent caught a tense regression in Episode 05 where a global replacement had altered Act 6 `"flipped"` (`34.16 s`) to `"flips"` (while Act 5 correctly says `"flips"` at `28.50 s`), which was fixed and re-rendered. All 11 final muxed MP4s passed `ebur128` (`-14.8` to `-15.0 LUFS`, `48 kHz` stereo).

### Visual & Render Verification
- **Pass 1 (Pre-render `readcheck` + 60-act visual inspection)**: Every episode passed `readcheck.mjs --aspect 9:16` with `0` issues (`minPixelStd: 30.2–41.8`, `maxMotionDiff: 36.8–46.7`). Visual inspection caught and fixed cape orientation on Doom/Loki (Ep 01), ACES emissive saturation, karaoke subtitle word spacing (`2.15×`), and the Celestial halo rotation axis (Ep 02).
- **Pass 2 (Post-render `ffprobe` + decode integrity + encoded MP4 grids)**: All 11 final MP4 files passed `ffmpeg -v error` decoding with `0` errors, exact `1080×1920 @ 30/1` `yuv420p`, and visual inspection across both encoded MP4 overview grids (`batch/qa/mp4_grid_part1.jpg` and `batch/qa/mp4_grid_part2.jpg`).

## Key Repository Artifacts
- `tony-stark-snap-created-doctor-doom.mp4` — Episode 01
- `videos/02-*.mp4` through `videos/11-*.mp4` — Episodes 02–11
- `tools/transcribe_words.py` — Reusable `faster-whisper large-v3-turbo` script (auto CUDA/CPU detection, `ffmpeg` decode)
- `batch/characters.js` — 17 pure-code Three.js stylized chibi Marvel character builders
- `batch/episode_scripts.json` & `batch/episodes_manifest.json` — Scripts, word timestamps, 6-act cues, and dual audit records
- `batch/episode_engine.html` — Parameterized 6-act Three.js rendering engine
- `batch/prepare_batch_audio.py` — Batch VO, Whisper alignment, synth/SFX mixing, and LUFS audit
- `batch/render_all.mjs` — Dual-pass QA, resumable batch render orchestrator, and MP4 grid generator
