// Loads C:\opencode\instagram-auto\.env and exposes the project settings.
// No dependencies. The API key is never printed or returned to callers that log.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let loaded = false;

export function loadEnv() {
  if (loaded) return;
  loaded = true;
  const file = path.join(ROOT, '.env');
  if (!fs.existsSync(file)) return;
  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let val = m[2].trim();
    if (
      (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
      (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
    ) {
      val = val.slice(1, -1);
    } else {
      val = val.replace(/\s+#.*$/, '').trim();
    }
    // Real environment variables win over .env
    if (process.env[m[1]] === undefined || process.env[m[1]] === '') {
      process.env[m[1]] = val;
    }
  }
}

export function getConfig() {
  loadEnv();
  return {
    root: ROOT,
    apiKey: (process.env.ZERNIO_API_KEY || '').trim(),
    profileName: (process.env.ZERNIO_PROFILE_NAME || 'Hermes Instagram').trim(),
    profileIdOverride: (process.env.ZERNIO_PROFILE_ID || '').trim(),
    timezone: (process.env.ZERNIO_TIMEZONE || '').trim() || undefined,
    redirectUrl: (process.env.ZERNIO_REDIRECT_URL || '').trim() || undefined,
    envFile: path.join(ROOT, '.env'),
    stateFile: path.join(ROOT, 'data', 'state.json'),
  };
}
