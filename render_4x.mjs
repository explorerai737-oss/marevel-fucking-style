/**
 * 4-worker parallel headless Chromium renderer for 1080x1920 30fps Three.js Shorts.
 * Run from $HOME/.local/skills-src/explainer-video:
 *   node /path/to/render_4x.mjs <targetHtml> <audioPath> <outMp4> <durationSec>
 * Or capture a 6-frame QA strip first:
 *   node /path/to/render_4x.mjs <targetHtml> --qa-strip <strip.jpg> <durationSec> [t0,t1,t2,t3,t4,t5]
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

const runtimeRoot = process.env.THREE_RUNTIME_ROOT
  ? path.resolve(process.env.THREE_RUNTIME_ROOT)
  : fs.existsSync(path.join(process.cwd(), "core/render/server.mjs"))
    ? process.cwd()
    : path.join(os.homedir(), ".local/skills-src/explainer-video");
const { startStaticServer, REPO_ROOT } = await import(pathToFileURL(path.join(runtimeRoot, "core/render/server.mjs")).href);
const { launchHeadlessBrowser, resolveTargetUrl } = await import(pathToFileURL(path.join(runtimeRoot, "core/render/browser.mjs")).href);

const args = process.argv.slice(2);
const targetHtml = args[0];
if (!targetHtml) {
  console.error("Usage: node render_4x.mjs <targetHtml> <audioPath> <outMp4> <durationSec>");
  process.exit(1);
}

const isQaMode = args[1] === "--qa-strip";

if (isQaMode) {
  if (!args[2]) {
    console.error("Usage: node render_4x.mjs <targetHtml> --qa-strip <strip.jpg> <durationSec> [t0,t1,...]");
    process.exit(1);
  }
  const outStrip = path.resolve(args[2]);
  const dur = Number(args[3] || 41.8);
  const times = args[4]
    ? args[4].split(",").map(Number)
    : [0.05, 0.2, 0.38, 0.62, 0.77, 0.93].map((u) => Number((u * dur).toFixed(2)));

  const qaDir = fs.mkdtempSync(path.join(path.dirname(outStrip), "_qa_frames_tmp-"));
  const resolved = resolveTargetUrl(targetHtml, "", REPO_ROOT);
  const srv = await startStaticServer({ rootDir: REPO_ROOT, extraMount: resolved.extraMount });
  const extraQ = resolved.extraQuery ? `&${resolved.extraQuery}` : "";
  const url = `${srv.baseUrl}${resolved.urlPath}?aspect=9:16&capture=1${extraQ}`;
  const errors = [];
  let browser;
  try {
    browser = await launchHeadlessBrowser();
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    page.on("pageerror", (e) => errors.push(`PAGEERROR: ${e.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(`CONSOLE_ERROR: ${msg.text()}`);
    });

    await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });
    await page.waitForFunction(() => window.READY === true && typeof window.seekTo === "function", null, { timeout: 20000 });

    for (let i = 0; i < times.length; i++) {
      const ts = times[i];
      await page.evaluate((t) => window.seekTo(t), ts);
      const outPath = path.join(qaDir, `qa_${String(i).padStart(2, "0")}.jpg`);
      await page.screenshot({ path: outPath, type: "jpeg", quality: 92 });
      console.log(`Captured QA frame ${i + 1}/${times.length} at t=${ts}s`);
    }

    if (errors.length) {
      console.error("Browser errors detected during QA capture:\n" + errors.join("\n"));
      process.exitCode = 1;
    }

    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-i", path.join(qaDir, "qa_%02d.jpg"),
        "-vf", `scale=360:640,tile=${times.length}x1:padding=6:color=0x05070C`,
        "-frames:v", "1",
        "-q:v", "3",
        outStrip,
      ],
      { stdio: "inherit" }
    );
    console.log(`QA strip written: ${outStrip}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
    fs.rmSync(qaDir, { recursive: true, force: true });
  }
  process.exit(errors.length ? 1 : 0);
}

const [, audioPath, outMp4, durArg, crfArg] = args;
if (!audioPath || !outMp4) {
  console.error("Usage: node render_4x.mjs <targetHtml> <audioPath> <outMp4> <durationSec> [crf]");
  process.exit(1);
}
const FPS = 30;
const DUR = Number(durArg || 41.8);
const CRF = String(crfArg || 18);
const TOTAL = Math.ceil(DUR * FPS);
const WORKERS = 4;
const absOut = path.resolve(outMp4);
const absAudio = path.resolve(audioPath);
const framesDir = fs.mkdtempSync(path.join(path.dirname(absOut), "_frames_tmp-"));

const t0 = Date.now();
const resolved = resolveTargetUrl(targetHtml, "", REPO_ROOT);
const srv = await startStaticServer({ rootDir: REPO_ROOT, extraMount: resolved.extraMount });
const extraQ = resolved.extraQuery ? `&${resolved.extraQuery}` : "";
const url = `${srv.baseUrl}${resolved.urlPath}?aspect=9:16&capture=1${extraQ}`;
const chunk = Math.ceil(TOTAL / WORKERS);

console.log(`Rendering ${TOTAL} frames (${DUR}s @ ${FPS}fps, 1080x1920, CRF ${CRF}) across ${WORKERS} workers...`);
let completed = 0;

try {
  await Promise.all(
    Array.from({ length: WORKERS }, async (_, wIdx) => {
      const startF = wIdx * chunk;
      const endF = Math.min(TOTAL, startF + chunk);
      if (startF >= endF) return;
      const browser = await launchHeadlessBrowser();
      try {
        const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
        const errors = [];
        page.on("pageerror", (e) => errors.push(`PAGEERROR: ${e.message}`));
        page.on("console", (msg) => {
          if (msg.type() === "error") errors.push(`CONSOLE_ERROR: ${msg.text()}`);
        });
        await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });
        await page.waitForFunction(() => window.READY === true && typeof window.seekTo === "function", null, { timeout: 25000 });

        for (let f = startF; f < endF; f++) {
          await page.evaluate((ts) => window.seekTo(ts), f / FPS);
          await page.screenshot({
            path: path.join(framesDir, `frame_${String(f).padStart(5, "0")}.jpg`),
            type: "jpeg",
            quality: 92,
          });
          completed++;
          if (completed % 250 === 0 || completed === TOTAL) {
            const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
            console.log(`Progress: ${completed}/${TOTAL} frames (${((completed / TOTAL) * 100).toFixed(1)}%) - ${elapsed}s`);
          }
        }
        if (errors.length) {
          throw new Error(`Worker ${wIdx} JS errors: ${errors.join("; ")}`);
        }
      } finally {
        await browser.close().catch(() => {});
      }
    })
  );

  const renderElapsed = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`All ${TOTAL} frames captured in ${renderElapsed}s. Muxing MP4 with ffmpeg...`);

  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-framerate", String(FPS),
      "-i", path.join(framesDir, "frame_%05d.jpg"),
      "-i", absAudio,
      "-c:v", "libx264",
      "-preset", "medium",
      "-crf", CRF,
      "-pix_fmt", "yuv420p",
      "-c:a", "copy",
      "-shortest",
      "-movflags", "+faststart",
      absOut,
    ],
    { stdio: "inherit" }
  );

  const totalElapsed = ((Date.now() - t0) / 1000).toFixed(1);
  const szMb = (fs.statSync(absOut).size / (1024 * 1024)).toFixed(2);
  console.log(`Done! ${absOut} (${szMb} MB) in ${totalElapsed}s`);
} finally {
  srv.close();
  fs.rmSync(framesDir, { recursive: true, force: true });
}
