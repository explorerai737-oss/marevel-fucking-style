/**
 * Dual-Pass QA + Parallel Batch Render Orchestrator (any batch size).
 * Modes:
 *   node batch/render_all.mjs qa     [--manifest F] [--videos-dir D] [--qa-dir D]
 *   node batch/render_all.mjs render [--manifest F] [--videos-dir D] [--qa-dir D] [--from N] [--to M]
 *   node batch/render_all.mjs grids  [--manifest F] [--videos-dir D] [--qa-dir D]
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const batchDir = __dirname;

function getFlag(name, fallback) {
  const idx = process.argv.indexOf(name);
  if (idx < 0) return fallback;
  const val = process.argv[idx + 1];
  if (!val || val.startsWith("--")) {
    throw new Error(`Missing value for flag ${name}`);
  }
  return path.resolve(val);
}

const mode = process.argv[2] || "qa";
if (!["qa", "render", "grids"].includes(mode)) {
  console.error(`Unknown mode "${mode}". Use qa, render, or grids.`);
  process.exit(1);
}
const manifestPath = getFlag("--manifest", path.join(batchDir, "episodes_manifest.json"));
const runtimeDir = process.env.THREE_RUNTIME_ROOT
  ? path.resolve(process.env.THREE_RUNTIME_ROOT)
  : path.join(os.homedir(), ".local/skills-src/explainer-video");
const projectDir = path.join(runtimeDir, "projects/marvel-batch");
const videosDir = getFlag("--videos-dir", path.join(repoRoot, "videos"));
const qaDir = getFlag("--qa-dir", path.join(batchDir, "qa"));
const render4x = path.join(repoRoot, "render_4x.mjs");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));

fs.mkdirSync(videosDir, { recursive: true });
fs.mkdirSync(qaDir, { recursive: true });

if (mode !== "grids") {
  fs.mkdirSync(projectDir, { recursive: true });
  // Stage engine files cleanly inside explainer-video runtime
  fs.copyFileSync(path.join(batchDir, "episode_engine.html"), path.join(projectDir, "index.html"));
  fs.copyFileSync(path.join(batchDir, "characters.js"), path.join(projectDir, "characters.js"));
  fs.copyFileSync(manifestPath, path.join(projectDir, "episodes_manifest.json"));
}

function makeGrid(strips, outPath) {
  if (strips.length === 0) return;
  if (strips.length === 1) {
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", strips[0], "-vf", "scale=1080:192", "-q:v", "3", outPath], { stdio: "inherit" });
    return;
  }
  const inputs = strips.flatMap((p) => ["-i", p]);
  const filter = strips.map((_, i) => `[${i}:v]scale=1080:192[v${i}]`).join(";") +
    ";" + strips.map((_, i) => `[v${i}]`).join("") + `vstack=inputs=${strips.length}[out]`;
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...inputs, "-filter_complex", filter, "-map", "[out]", "-q:v", "3", outPath], { stdio: "inherit" });
}

function makeGrids(strips, prefix) {
  const written = [];
  for (let i = 0; i < strips.length; i += 5) {
    const part = Math.floor(i / 5) + 1;
    const outPath = path.join(qaDir, `${prefix}_part${part}.jpg`);
    makeGrid(strips.slice(i, i + 5), outPath);
    written.push(outPath);
  }
  return written;
}

if (mode === "qa") {
  const strips = [];
  const report = [];
  for (const ep of manifest) {
    const target = `projects/marvel-batch/index.html?ep=${ep.slug}`;
    const c = ep.cues;
    const times = [
      (c.t_snap_hook + 0.5).toFixed(2),
      ((c.t_act2 + c.t_act3) * 0.5).toFixed(2),
      ((c.t_act3 + c.t_act4) * 0.5).toFixed(2),
      (c.t_failed + 0.25).toFixed(2),
      (c.t_act6 - 1.2).toFixed(2),
      (c.t_board + 0.45).toFixed(2),
    ].join(",");

    // Run readcheck
    const rcOut = execFileSync("node", ["core/render/readcheck.mjs", target, "--aspect", "9:16"], {
      cwd: runtimeDir,
      encoding: "utf-8",
    });
    const rc = JSON.parse(rcOut);
    const stripPath = path.join(qaDir, `qa_${ep.slug}.jpg`);
    execFileSync("node", [render4x, target, "--qa-strip", stripPath, String(c.duration), times], {
      cwd: runtimeDir,
      stdio: "inherit",
    });
    strips.push(stripPath);
    report.push({
      slug: ep.slug,
      passed: rc.passed,
      minPixelStd: rc.aspects["9:16"].minPixelStd,
      maxMotionDiff: rc.aspects["9:16"].maxMotionDiff,
      issues: rc.aspects["9:16"].issues,
    });
    console.log(`QA ${rc.passed ? "PASS" : "FAIL"}: ${ep.slug} (std=${rc.aspects["9:16"].minPixelStd}, diff=${rc.aspects["9:16"].maxMotionDiff})`);
  }
  const grids = makeGrids(strips, "qa_grid");
  fs.writeFileSync(path.join(qaDir, "qa_pass1_report.json"), JSON.stringify(report, null, 2));
  console.log(`Pass 1 QA complete. Grids written: ${grids.join(", ")}`);
} else if (mode === "render") {
  const fromFlag = process.argv.indexOf("--from");
  const toFlag = process.argv.indexOf("--to");
  const fromIdx = fromFlag >= 0 ? Number(process.argv[fromFlag + 1]) : 0;
  const toIdx = toFlag >= 0 ? Number(process.argv[toFlag + 1]) : manifest.length;
  if (!Number.isInteger(fromIdx) || !Number.isInteger(toIdx) || fromIdx < 0 || toIdx < fromIdx) {
    throw new Error(`Invalid --from/--to range: from=${fromIdx}, to=${toIdx}`);
  }
  const auditPath = path.join(qaDir, "render_audit_pass2.json");
  const existing = fs.existsSync(auditPath) ? JSON.parse(fs.readFileSync(auditPath, "utf-8")) : [];
  const bySlug = new Map(existing.map((r) => [r.slug, r]));

  for (let i = fromIdx; i < Math.min(toIdx, manifest.length); i++) {
    const ep = manifest[i];
    const target = `projects/marvel-batch/index.html?ep=${ep.slug}`;
    const outMp4 = path.join(videosDir, `${ep.slug}.mp4`);
    const mixPath = path.isAbsolute(ep.mix_aac) ? ep.mix_aac : path.join(repoRoot, ep.mix_aac);
    console.log(`\n=== [${i + 1}/${manifest.length}] Rendering ${ep.slug} (${ep.cues.duration}s) ===`);
    execFileSync("node", [render4x, target, mixPath, outMp4, String(ep.cues.duration), "20"], {
      cwd: runtimeDir,
      stdio: "inherit",
    });

    // Pass 2 Post-Render ffprobe Audit
    const probeJson = execFileSync("ffprobe", [
      "-v", "error",
      "-show_entries", "format=duration,size,bit_rate:stream=codec_name,codec_type,width,height,r_frame_rate,pix_fmt,sample_rate,channels",
      "-of", "json", outMp4,
    ], { encoding: "utf-8" });
    const probe = JSON.parse(probeJson);
    const vSt = probe.streams.find((s) => s.codec_type === "video");
    const aSt = probe.streams.find((s) => s.codec_type === "audio");
    const dur = Number(probe.format.duration);
    const sizeMb = Number((Number(probe.format.size) / (1024 * 1024)).toFixed(2));
    const ok = vSt && aSt && vSt.width === 1080 && vSt.height === 1920 && vSt.r_frame_rate === "30/1" &&
      vSt.pix_fmt === "yuv420p" && aSt.codec_name === "aac" && aSt.channels === 2 &&
      Math.abs(dur - ep.cues.duration) <= 0.35 && sizeMb > 1 && sizeMb < 95;

    // Extract 6-frame verification strip directly from encoded MP4
    const c = ep.cues;
    const fnums = [
      c.t_snap_hook + 0.5,
      (c.t_act2 + c.t_act3) * 0.5,
      (c.t_act3 + c.t_act4) * 0.5,
      c.t_failed + 0.25,
      c.t_act6 - 1.2,
      c.t_board + 0.45,
    ].map((t) => Math.max(0, Math.min(Math.floor(dur * 30) - 2, Math.round(t * 30))));
    const sel = fnums.map((n) => `eq(n\\,${n})`).join("+");
    const stripOut = path.join(qaDir, `mp4_${ep.slug}.jpg`);
    execFileSync("ffmpeg", [
      "-y", "-loglevel", "error", "-i", outMp4,
      "-vf", `select='${sel}',scale=360:640,tile=6x1:padding=4:color=0x05070C`,
      "-fps_mode", "vfr", "-frames:v", "1", "-q:v", "3", stripOut,
    ]);

    bySlug.set(ep.slug, {
      slug: ep.slug,
      title: ep.title,
      hero: ep.hero,
      villain: ep.villain,
      stamp: ep.stamp,
      file: path.relative(repoRoot, outMp4),
      duration_sec: Number(dur.toFixed(2)),
      size_mb: sizeMb,
      width: vSt.width,
      height: vSt.height,
      fps: vSt.r_frame_rate,
      pix_fmt: vSt.pix_fmt,
      audio_lufs: ep.audio_audit.lufs,
      voice_recall: ep.voice_audit.word_recall,
      passed_audit: ok,
    });
    const ordered = manifest.map((m) => bySlug.get(m.slug)).filter(Boolean);
    fs.writeFileSync(auditPath, JSON.stringify(ordered, null, 2));
    console.log(`MP4 Audit #2 ${ok ? "PASS" : "FAIL"}: ${ep.slug} -> ${sizeMb} MB, ${dur.toFixed(2)}s, ${vSt.width}x${vSt.height}@${vSt.r_frame_rate}`);
  }
} else if (mode === "grids") {
  const mp4Strips = manifest.map((ep) => path.join(qaDir, `mp4_${ep.slug}.jpg`));
  const missing = mp4Strips.filter((p) => !fs.existsSync(p));
  if (missing.length) {
    console.error(`Missing MP4 strips for grids mode:\n  ${missing.join("\n  ")}`);
    process.exit(1);
  }
  const grids = makeGrids(mp4Strips, "mp4_grid");
  console.log(`Final MP4 grids written: ${grids.join(", ")}`);
}
