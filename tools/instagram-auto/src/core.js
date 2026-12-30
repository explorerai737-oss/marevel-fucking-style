// Core helpers for the Hermes <-> Zernio (getlate.dev) Instagram integration.
// API reference: https://docs.zernio.com  (v2 base: https://api.zernio.com/v2)
//
// Nothing here prints or returns the API key. State lives in data/state.json
// and holds only ids / usernames / connection info.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import Zernio from '@zernio/node';
import { ROOT, getConfig } from './env.js';

export class AppError extends Error {
  constructor(message, hint) {
    super(message);
    this.name = 'AppError';
    this.hint = hint || null;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const nowIso = () => new Date().toISOString();
const utcStamp = () => new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
const API_KEYS_URL = 'https://zernio.com/dashboard/api-keys';

// ---------------------------------------------------------------------------
// Local state (data/state.json)
// ---------------------------------------------------------------------------

export function readState() {
  const { stateFile } = getConfig();
  try {
    const data = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

export function saveState(patch) {
  const { stateFile } = getConfig();
  const next = { ...readState(), ...patch, updatedAt: nowIso() };
  fs.mkdirSync(path.dirname(stateFile), { recursive: true });
  fs.writeFileSync(stateFile, JSON.stringify(next, null, 2) + '\n', 'utf8');
  return next;
}

// ---------------------------------------------------------------------------
// Errors -> plain English
// ---------------------------------------------------------------------------

function hintFor(status, code) {
  if (code === 'missing_api_key') {
    return `Add ZERNIO_API_KEY=sk_... to C:\\opencode\\instagram-auto\\.env (key from ${API_KEYS_URL}).`;
  }
  if (code === 'invalid_credentials' || status === 401) {
    return `The API key is wrong or revoked. Make a new key at ${API_KEYS_URL} and update ZERNIO_API_KEY in C:\\opencode\\instagram-auto\\.env`;
  }
  if (code === 'usage_limit_reached') {
    return 'Your Zernio plan limit was reached (the free plan allows 2 connected accounts and 1 profile).';
  }
  if (code === 'duplicate_content') {
    return 'The same content was already posted or scheduled in the last 24 hours. Change the caption or the image.';
  }
  if (code === 'reconnect_required') {
    return 'Instagram needs to be reconnected: run "node src/cli.js login --force --open".';
  }
  if (code === 'insufficient_permissions' || code === 'missing_scope' || code === 'unclassified_resource') {
    return `This API key lacks a permission or profile access. Create a full-access key at ${API_KEYS_URL} (or give the key access to the profile).`;
  }
  if (code === 'account_mismatch' || code === 'instagram_identity_unconfirmed') {
    return 'The Instagram login finished on a different account. Run login again and sign in with the intended Instagram professional account.';
  }
  if (code === 'invalid_field_value' || code === 'unknown_field') {
    return 'Zernio rejected a field value. Check the caption (max 2200 characters) and the media URL.';
  }
  if (code === 'oauth_sign_in_consumed' || code === 'invalid_resource_state') {
    return 'This login link was already used or expired. Run "node src/cli.js login --force --open" to get a fresh one.';
  }
  if (status === 429) return 'Rate limited by Zernio. Wait a minute and try again.';
  if (status >= 500) return 'Zernio returned a server error. Try again in a minute.';
  if (status === 403) return 'Not allowed for this key or plan in Zernio.';
  if (status === 404) return 'Not found in this Zernio workspace.';
  if (status === 409) return 'Conflict with data already in Zernio.';
  return null;
}

export function describeError(err) {
  if (!err) return 'Unknown error';
  if (err instanceof AppError) return err.hint ? `${err.message} ${err.hint}` : err.message;
  const status = err.status ?? null;
  const code = err.code ?? null;
  const msg = err.message || String(err);
  let text;
  if (status || code) {
    text = `Zernio API error (${[status ? `HTTP ${status}` : null, code].filter(Boolean).join(' ')})`;
  } else {
    text = err.name || 'Error';
  }
  text += `: ${msg}`;
  if (err.param) text += ` [field: ${err.param}]`;
  if (Array.isArray(err.issues) && err.issues.length) {
    text += ` Details: ${JSON.stringify(err.issues).slice(0, 300)}`;
  }
  const hint = hintFor(status, code);
  if (hint) text += ` Hint: ${hint}`;
  return text;
}

export function errorPayload(err) {
  const status = err?.status ?? null;
  const code = err?.code ?? null;
  const out = {
    ok: false,
    error: {
      message: err?.message || String(err),
      status,
      code,
      hint: err instanceof AppError ? err.hint || null : hintFor(status, code),
    },
  };
  if (!(err instanceof AppError)) {
    if (err?.param) out.error.param = err.param;
    if (Array.isArray(err?.issues) && err.issues.length) out.error.issues = err.issues.slice(0, 5);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Client
// ---------------------------------------------------------------------------

export function requireApiKey() {
  const cfg = getConfig();
  if (!cfg.apiKey) {
    throw new AppError(
      'No ZERNIO_API_KEY found.',
      `Create a free API key at ${API_KEYS_URL} and save it in ${cfg.envFile} as: ZERNIO_API_KEY=sk_...`
    );
  }
  return cfg;
}

export function getClient() {
  const cfg = requireApiKey();
  const opts = { apiKey: cfg.apiKey };
  // Test hook only: point the v2 client at a local mock server.
  const v2Base = (process.env.ZERNIO_V2_BASE_URL || '').trim();
  if (v2Base) opts.v2 = { baseURL: v2Base };
  return new Zernio(opts);
}

async function verifyWith(z) {
  const info = await z.v2.auth.verifyAuth();
  const key = info?.key || null;
  return {
    apiKeyId: info?.apiKeyId ?? key?.id ?? null,
    permission: key?.permission ?? null,
    scope: key?.scope ?? null,
    profileIds: key?.profileIds ?? [],
    disabledResourceGroups: key?.disabledResourceGroups ?? [],
    isOAuthToken: !key && !!info?.oauthToken,
  };
}

/** Checks the key with GET /v2/auth/verify. Never returns the key itself. */
export async function verifyKey() {
  const z = getClient();
  return { ok: true, ...(await verifyWith(z)) };
}

// ---------------------------------------------------------------------------
// Profiles & accounts
// ---------------------------------------------------------------------------

/** Finds the Zernio profile to use; creates it only when create=true. */
export async function findProfile(z, { create = false } = {}) {
  const cfg = getConfig();
  const state = readState();

  const ids = [...new Set([cfg.profileIdOverride, state.profileId].filter(Boolean))];
  for (const id of ids) {
    try {
      const p = await z.v2.profiles.getProfile({ path: { profileId: id } });
      if (p?.id) {
        if (p.id !== state.profileId) saveState({ profileId: p.id, profileName: p.name });
        return p;
      }
    } catch (e) {
      if (e?.status !== 404) throw e;
      if (id === state.profileId) saveState({ profileId: null });
    }
  }

  const list = await z.v2.profiles.listProfiles({ query: { limit: 100 } });
  const rows = list?.data || [];
  const found = rows.find((p) => p.name === cfg.profileName) || rows[0] || null;
  if (found) {
    if (found.id !== state.profileId) saveState({ profileId: found.id, profileName: found.name });
    return found;
  }
  if (!create) return null;

  const body = { name: cfg.profileName };
  if (cfg.timezone) body.timezone = cfg.timezone;
  const created = await z.v2.profiles.createProfile({
    body,
    headers: { 'idempotency-key': randomUUID() },
  });
  saveState({ profileId: created.id, profileName: created.name });
  return created;
}

export async function ensureProfile(z) {
  return findProfile(z, { create: true });
}

function summarizeAccount(a) {
  return {
    accountId: a.id,
    platform: a.platform,
    username: a.username ?? null,
    displayName: a.displayName ?? null,
    status: a.status,
    platformStatus: a.platformStatus ?? null,
    isActive: a.isActive !== false,
    needsReconnection: !!a.needsReconnection,
    profileId: a.profileId ?? null,
    platformUserId: a.platformUserId ?? null,
    profilePicture: a.profilePicture ?? null,
  };
}

export async function listAllAccounts(z, { platform, profileId } = {}) {
  const query = { limit: 100 };
  if (platform) query.platform = platform;
  if (profileId) query.profileId = profileId;
  const res = await z.v2.accounts.listAccounts({ query });
  return (res?.data || []).map(summarizeAccount);
}

export function listInstagramAccounts(z, { profileId } = {}) {
  return listAllAccounts(z, { platform: 'instagram', profileId });
}

const isConnected = (a) => a.status === 'connected' && a.isActive !== false;

/** Returns the Instagram account to post to (explicit id > saved id > first active). */
export async function resolveInstagramAccount(z, { accountId, profileId } = {}) {
  const state = readState();
  const wanted = accountId || state.accountId;
  if (wanted) {
    try {
      const acct = await z.v2.accounts.getAccount({ path: { accountId: wanted } });
      if (acct && acct.platform === 'instagram') {
        const sum = summarizeAccount(acct);
        if (isConnected(sum)) {
          if (sum.accountId !== state.accountId) saveState({ accountId: sum.accountId, username: sum.username });
          return sum;
        }
        if (accountId) {
          throw new AppError(
            `Instagram account ${accountId} is not connected (status: ${sum.status}).`,
            'Run "node src/cli.js login --force --open" to reconnect it.'
          );
        }
      }
    } catch (e) {
      if (e instanceof AppError) throw e;
      if (e?.status !== 404) throw e;
    }
  }

  const accounts = await listInstagramAccounts(z, { profileId: profileId || state.profileId });
  const active = accounts.filter(isConnected);
  if (!active.length) {
    throw new AppError(
      'No connected Instagram account found.',
      'Run "node src/cli.js login --open" and finish the Instagram login in your browser.'
    );
  }
  const chosen = active[0];
  saveState({ accountId: chosen.accountId, username: chosen.username });
  return chosen;
}

// ---------------------------------------------------------------------------
// Connection flow (OAuth hosted by Zernio)
// ---------------------------------------------------------------------------

/** Opens a URL in Brave (if installed) or the default browser. Local machine helper. */
export function openInBrowser(url) {
  const brave =
    process.env.BRAVE_PATH ||
    (process.platform === 'win32'
      ? 'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe'
      : null);
  try {
    if (brave && fs.existsSync(brave)) {
      const child = spawn(brave, [url], { detached: true, stdio: 'ignore' });
      child.unref();
      return 'Brave';
    }
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
      return 'default browser';
    }
    const cmd = process.platform === 'darwin' ? 'open' : 'xdg-open';
    spawn(cmd, [url], { detached: true, stdio: 'ignore' }).unref();
    return 'default browser';
  } catch {
    return null;
  }
}

/**
 * Starts the "Connect Instagram" flow.
 * Default loginMethod is instagram_login: signs in with the Instagram professional
 * account directly, NO Facebook account or Page needed.
 */
export async function startConnect({ force = false, open = false, forceReauth = false, loginMethod = 'instagram_login' } = {}) {
  const cfg = requireApiKey();
  const z = getClient();
  await verifyWith(z);
  const profile = await ensureProfile(z);
  const state = readState();

  if (!force) {
    const accounts = await listInstagramAccounts(z, { profileId: profile.id });
    const active = accounts.filter(isConnected);
    const mine = active.find((a) => a.accountId === state.accountId) || active[0];
    if (mine) {
      saveState({ profileId: profile.id, accountId: mine.accountId, username: mine.username });
      return {
        ok: true,
        alreadyConnected: true,
        profileId: profile.id,
        profileName: profile.name,
        account: mine,
        connectionId: null,
        status: 'connected',
        authUrl: null,
        opened: null,
      };
    }
  }

  const body = { platform: 'instagram', profileId: profile.id, loginMethod };
  if (cfg.redirectUrl) body.redirectUrl = cfg.redirectUrl;
  if (forceReauth) body.forceReauth = true;

  const conn = await z.v2.connections.createConnection({ body });
  saveState({
    profileId: profile.id,
    profileName: profile.name,
    connectionId: conn.id,
    connectionStatus: conn.status,
    authUrl: conn.authUrl ?? null,
  });

  let opened = null;
  if (open && conn.authUrl) opened = openInBrowser(conn.authUrl);

  const out = {
    ok: true,
    alreadyConnected: false,
    profileId: profile.id,
    profileName: profile.name,
    connectionId: conn.id,
    status: conn.status,
    authUrl: conn.authUrl ?? null,
    expiresAt: conn.expiresAt ?? null,
    opened,
    next: 'Open authUrl in a browser, log in with the Instagram professional account, approve. Then run status (or the instagram_connection_status tool).',
  };

  if (conn.status === 'connected' && Array.isArray(conn.accountIds) && conn.accountIds.length) {
    const acct = await z.v2.accounts.getAccount({ path: { accountId: conn.accountIds[0] } });
    const sum = summarizeAccount(acct);
    saveState({ accountId: sum.accountId, username: sum.username, connectionStatus: 'connected' });
    out.account = sum;
    out.alreadyConnected = true;
  } else if (conn.status === 'awaiting_selection') {
    out.options = (conn.options || []).map(mapOption);
  }
  return out;
}

function mapOption(o) {
  return {
    optionId: o.id,
    name: o.name ?? null,
    kind: o.kind ?? null,
    detail: o.detail ?? null,
    username: o.metadata?.username ?? null,
  };
}

/**
 * Reads a connection (GET /v2/connections/{id}). If it is awaiting_selection and
 * optionIds are supplied, completes it with POST /v2/connections/{id}/complete.
 */
export async function getConnectionStatus({ connectionId, completeOptionIds, profileId } = {}) {
  const z = getClient();
  const state = readState();
  const id = connectionId || state.connectionId;

  if (!id) {
    const accounts = await listInstagramAccounts(z, { profileId: profileId || state.profileId });
    const active = accounts.filter(isConnected);
    return {
      ok: true,
      connectionId: null,
      status: active.length ? 'connected' : 'none',
      account: active[0] || null,
      accounts,
      hint: active.length ? null : 'No connection started yet. Run startConnect / "node src/cli.js login --open".',
    };
  }

  let conn = await z.v2.connections.getConnection({ path: { connectionId: id } });

  if (conn.status === 'awaiting_selection' && Array.isArray(completeOptionIds) && completeOptionIds.length) {
    conn = await z.v2.connections.completeConnection({
      path: { connectionId: id },
      body: { optionIds: completeOptionIds },
    });
  }

  const out = {
    ok: true,
    connectionId: conn.id,
    profileId: conn.profileId ?? null,
    status: conn.status,
    authUrl: conn.authUrl ?? null,
    expiresAt: conn.expiresAt ?? null,
    options: conn.options ? conn.options.map(mapOption) : null,
    error: conn.error ? { code: conn.error.code ?? null, message: conn.error.message ?? null } : null,
    accountIds: conn.accountIds ?? [],
    account: null,
  };

  if (conn.status === 'connected' && out.accountIds.length) {
    try {
      const acct = await z.v2.accounts.getAccount({ path: { accountId: out.accountIds[0] } });
      out.account = summarizeAccount(acct);
      saveState({
        profileId: conn.profileId || state.profileId,
        connectionStatus: 'connected',
        accountId: out.account.accountId,
        username: out.account.username,
      });
    } catch (e) {
      out.accountError = describeError(e);
    }
  } else if (id === state.connectionId) {
    saveState({ connectionStatus: conn.status });
  }

  if (out.status === 'awaiting_authorization') {
    out.next = 'Open authUrl in the browser and finish the Instagram login, then check again.';
  } else if (out.status === 'awaiting_selection') {
    out.next =
      'More than one choice is available. Call again with completeOptionIds: [optionId] (or run "node src/cli.js complete <optionId>") to pick one.';
  } else if (out.status === 'failed' || out.status === 'expired') {
    out.next = 'The login failed or expired. Start a new one with "node src/cli.js login --force --open".';
  }
  return out;
}

/** Full picture: key, profile, pending connection, connected Instagram accounts. */
export async function getStatus() {
  const cfg = getConfig();
  const out = {
    ok: true,
    apiKeyPresent: !!cfg.apiKey,
    envFile: cfg.envFile,
    key: null,
    profile: null,
    connection: null,
    accounts: [],
    selectedAccount: null,
    ready: false,
  };
  if (!cfg.apiKey) {
    out.ok = false;
    out.hint = `No ZERNIO_API_KEY yet. Create a free key at ${API_KEYS_URL} and save it in ${cfg.envFile} as ZERNIO_API_KEY=sk_...`;
    return out;
  }

  const z = getClient();
  try {
    out.key = await verifyWith(z);
  } catch (e) {
    out.ok = false;
    out.error = errorPayload(e).error;
    return out;
  }

  try {
    const profile = await findProfile(z, { create: false });
    if (profile) out.profile = { id: profile.id, name: profile.name, timezone: profile.timezone ?? null };
  } catch (e) {
    out.profileError = describeError(e);
  }

  const state = readState();
  try {
    out.accounts = await listInstagramAccounts(z, { profileId: out.profile?.id });
  } catch (e) {
    out.accountsError = describeError(e);
  }

  if (state.connectionId) {
    try {
      const c = await getConnectionStatus({ connectionId: state.connectionId });
      out.connection = {
        connectionId: c.connectionId,
        status: c.status,
        authUrl: c.authUrl ?? null,
        expiresAt: c.expiresAt ?? null,
        options: c.options ?? null,
        error: c.error ?? null,
        account: c.account ?? null,
        next: c.next ?? null,
      };
    } catch (e) {
      out.connection = { connectionId: state.connectionId, status: 'unknown', error: errorPayload(e).error };
    }
  }

  const active = out.accounts.filter(isConnected);
  const fresh = readState();
  const selected = active.find((a) => a.accountId === fresh.accountId) || active[0] || null;
  out.selectedAccount = selected;
  out.ready = !!selected;
  if (selected && selected.accountId !== fresh.accountId) {
    saveState({ accountId: selected.accountId, username: selected.username });
  }
  if (!out.ready) {
    out.hint = out.connection?.authUrl
      ? 'Login is pending: open connection.authUrl in a browser (or run "node src/cli.js login --open") and finish the Instagram login.'
      : 'No Instagram account connected yet. Run "node src/cli.js login --open".';
  }
  return out;
}

// ---------------------------------------------------------------------------
// Media
// ---------------------------------------------------------------------------

export function inferMediaKind(urlOrPath, fallback = 'image') {
  const clean = String(urlOrPath || '').split(/[?#]/)[0].toLowerCase();
  const ext = path.extname(clean);
  if (['.mp4', '.mov', '.m4v', '.webm'].includes(ext)) return 'video';
  if (['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext)) return 'image';
  return fallback;
}

const MIME_BY_EXT = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
};

/** Uploads a local file to Zernio storage (POST /v2/media/uploads -> PUT -> complete) and returns its public URL. */
export async function uploadLocalMedia(z, filePath) {
  const abs = path.resolve(filePath);
  if (!fs.existsSync(abs)) throw new AppError(`Media file not found: ${abs}`);
  const buf = fs.readFileSync(abs);
  const ext = path.extname(abs).toLowerCase();
  const contentType = MIME_BY_EXT[ext];
  if (!contentType) {
    throw new AppError(
      `Unsupported media file type: ${ext || '(no extension)'}`,
      'Use a JPEG/PNG image or an MP4/MOV video.'
    );
  }
  if (buf.length > 5 * 1024 * 1024 * 1024) throw new AppError('Media file is larger than Zernio\'s 5 GB upload limit.');

  const created = await z.v2.media.createMediaUpload({
    body: { filename: path.basename(abs), contentType, size: buf.length },
    headers: { 'idempotency-key': randomUUID() },
  });
  if (!created?.uploadUrl || !created?.url || !created?.id) {
    throw new AppError('Zernio did not return an upload URL.', JSON.stringify(created || {}).slice(0, 300));
  }
  const put = await fetch(created.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body: buf,
  });
  if (!put.ok) {
    const detail = await put.text().catch(() => '');
    throw new AppError(`Uploading the file to Zernio storage failed (HTTP ${put.status}).`, detail.slice(0, 300));
  }
  const done = await z.v2.media.completeMediaUpload({ path: { uploadId: created.id } });
  return {
    publicUrl: done?.url || created.url,
    bytes: buf.length,
    filename: path.basename(abs),
    contentType,
    uploadId: created.id,
  };
}

/** Generates the 1080x1350 test card with Python + Pillow (scripts/make-test-card.py). */
export function generateTestCard(outFile) {
  const script = path.join(ROOT, 'scripts', 'make-test-card.py');
  const py = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const r = spawnSync(py, [script, outFile], { encoding: 'utf8', timeout: 60000 });
  if (r.status !== 0 || !fs.existsSync(outFile)) {
    const detail = `${r.error?.message || ''} ${r.stderr || ''} ${r.stdout || ''}`.replace(/\s+/g, ' ').trim();
    throw new AppError(
      'Could not generate the test image with Python + Pillow.',
      detail.slice(0, 400) || 'Check that "python" and Pillow are installed, or pass --media-url / --image instead.'
    );
  }
  return outFile;
}

// ---------------------------------------------------------------------------
// Posting
// ---------------------------------------------------------------------------

const MEDIA_TYPES = ['image', 'video', 'reel', 'story'];

/** Builds the POST /v2/posts body for an Instagram destination. */
export function buildPostBody({ caption = '', mediaUrl, mediaType = 'image', accountId, scheduledFor, timezone } = {}) {
  const type = String(mediaType || 'image').toLowerCase();
  if (!MEDIA_TYPES.includes(type)) {
    throw new AppError(`Unsupported mediaType "${mediaType}".`, 'Use one of: image, video, reel, story.');
  }
  if (!accountId) throw new AppError('accountId is required to build a post.');
  if (!mediaUrl || !/^https?:\/\//i.test(String(mediaUrl))) {
    throw new AppError(
      'A public media URL is required (http:// or https://).',
      'Instagram feed, story and reel posts always need media; text-only posts are not allowed.'
    );
  }
  const text = String(caption ?? '');
  if (text.length > 2200) {
    throw new AppError(`Caption is ${text.length} characters; Instagram allows at most 2200.`);
  }
  const kind = type === 'image' ? 'image' : type === 'story' ? inferMediaKind(mediaUrl, 'image') : 'video';
  const destination = { platform: 'instagram', accountId };
  if (type === 'story') destination.platformOptions = { contentType: 'story' };

  const body = {
    content: text,
    mediaItems: [{ type: kind, url: String(mediaUrl) }],
    platforms: [destination],
  };
  if (scheduledFor) {
    body.scheduledFor = String(scheduledFor);
    if (timezone) body.timezone = String(timezone);
  } else {
    body.publishNow = true;
  }
  return body;
}

export function summarizePost(post) {
  const legs = (post?.platforms || []).map((p) => ({
    platform: p.platform ?? null,
    accountId: p.accountId ?? null,
    username: p.username ?? null,
    status: p.status ?? null,
    platformPostId: p.platformPostId ?? null,
    url: p.platformPostUrl ?? null,
    publishedAt: p.publishedAt ?? null,
    error: p.error ? { message: p.error.message ?? String(p.error), category: p.error.category ?? null } : null,
  }));
  return {
    postId: post?.id ?? null,
    status: post?.status ?? null,
    scheduledFor: post?.scheduledFor ?? null,
    createdAt: post?.createdAt ?? null,
    url: legs.find((l) => l.url)?.url ?? null,
    legs,
  };
}

const LEG_DONE = ['published', 'failed', 'cancelled'];

/** Polls GET /v2/posts/{id} until the Instagram leg finishes or the timeout passes. */
export async function waitForPublish(z, postId, { timeoutMs = 180000, intervalMs = 4000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  let post = await z.v2.posts.getPost({ path: { postId } });
  for (;;) {
    const leg = (post?.platforms || [])[0];
    if (leg) {
      if (LEG_DONE.includes(leg.status)) return post;
    } else if (LEG_DONE.includes(post?.status)) {
      return post;
    }
    if (Date.now() >= deadline) return post;
    await sleep(intervalMs);
    post = await z.v2.posts.getPost({ path: { postId } });
  }
}

/**
 * Publishes (or schedules) one Instagram post now.
 * Args: { caption, mediaUrl, mediaType, accountId?, scheduledFor?, timezone?, wait?, timeoutMs? }
 */
export async function publishPost({
  caption = '',
  mediaUrl,
  mediaType = 'image',
  accountId,
  scheduledFor,
  timezone,
  wait = true,
  timeoutMs = 180000,
  intervalMs = 4000,
} = {}) {
  const body = buildPostBody({ caption, mediaUrl, mediaType, accountId: accountId || 'pending', scheduledFor, timezone });
  const z = getClient();
  const account = await resolveInstagramAccount(z, { accountId });
  body.platforms[0].accountId = account.accountId;

  const post = await z.v2.posts.createPost({
    body,
    headers: { 'idempotency-key': randomUUID() },
  });

  const out = {
    ok: true,
    postId: post.id,
    status: post.status ?? null,
    scheduledFor: post.scheduledFor ?? null,
    account: { accountId: account.accountId, username: account.username },
    result: summarizePost(post),
    waited: false,
  };

  if (scheduledFor || !wait) return out;

  const final = await waitForPublish(z, post.id, { timeoutMs, intervalMs });
  out.result = summarizePost(final);
  out.waited = true;
  const leg = out.result.legs[0];
  if (leg && leg.status === 'published') {
    out.ok = true;
    out.status = out.result.status || 'published';
  } else if (leg && ['failed', 'cancelled'].includes(leg.status)) {
    out.ok = false;
    out.status = leg.status;
    out.error = leg.error || { message: 'Instagram leg failed.' };
  } else {
    out.status = leg?.status || out.result.status || 'pending';
    out.note = 'Not finished yet. Check again with getPostStatus (CLI: node src/cli.js verify-post <postId>).';
  }
  return out;
}

/**
 * Uploads a local image/video to Zernio storage, then publishes it.
 * mediaType defaults to reel for videos and image for images.
 */
export async function publishFile({
  caption = '',
  filePath,
  mediaType,
  accountId,
  scheduledFor,
  timezone,
  wait = true,
  timeoutMs = 180000,
  intervalMs = 4000,
} = {}) {
  if (!filePath) throw new AppError('A local media file path is required.');
  const abs = path.resolve(filePath);
  if (!fs.existsSync(abs)) throw new AppError(`Media file not found: ${abs}`);
  const kind = inferMediaKind(abs, '');
  if (!kind) {
    throw new AppError(`Unsupported media file: ${path.basename(abs)}`, 'Use a JPEG/PNG image or an MP4/MOV video.');
  }
  const type = String(mediaType || (kind === 'video' ? 'reel' : 'image')).toLowerCase();
  if (!MEDIA_TYPES.includes(type)) {
    throw new AppError(`Unsupported mediaType "${mediaType}".`, 'Use one of: image, video, reel, story.');
  }
  if (kind === 'video' && type === 'image') {
    throw new AppError('mediaType image needs an image file.', 'For a video use reel, video or story.');
  }
  if (kind === 'image' && (type === 'reel' || type === 'video')) {
    throw new AppError(`mediaType ${type} needs an MP4 or MOV video.`, 'For an image use image or story.');
  }
  const text = String(caption ?? '');
  if (text.length > 2200) {
    throw new AppError(`Caption is ${text.length} characters; Instagram allows at most 2200.`);
  }

  const z = getClient();
  const up = await uploadLocalMedia(z, abs);
  const res = await publishPost({
    caption: text,
    mediaUrl: up.publicUrl,
    mediaType: type,
    accountId,
    scheduledFor,
    timezone,
    wait,
    timeoutMs,
    intervalMs,
  });
  return { ...res, upload: up, mediaType: type };
}

/** Dry-run preview for posting a local file (no API calls, no upload). */
export function planLocalPost({ caption = '', filePath, mediaType, accountId, scheduledFor, timezone } = {}) {
  if (!filePath) throw new AppError('A local media file path is required.');
  const abs = path.resolve(filePath);
  if (!fs.existsSync(abs)) throw new AppError(`Media file not found: ${abs}`);
  const kind = inferMediaKind(abs, '');
  if (!kind) {
    throw new AppError(`Unsupported media file: ${path.basename(abs)}`, 'Use a JPEG/PNG image or an MP4/MOV video.');
  }
  const type = String(mediaType || (kind === 'video' ? 'reel' : 'image')).toLowerCase();
  const state = readState();
  const body = buildPostBody({
    caption,
    mediaUrl: `https://storage.zernio.com/<uploaded>/${encodeURIComponent(path.basename(abs))}`,
    mediaType: type,
    accountId: accountId || state.accountId || '<connected account id>',
    scheduledFor,
    timezone,
  });
  return {
    ok: true,
    dryRun: true,
    mediaType: type,
    media: {
      type: 'local file (uploaded to Zernio storage first, then posted)',
      file: abs,
      bytes: fs.statSync(abs).size,
    },
    account: accountId
      ? { accountId, username: null }
      : state.accountId
        ? { accountId: state.accountId, username: state.username || null }
        : null,
    plannedRequest: { method: 'POST', url: 'https://api.zernio.com/v2/posts', body },
    note: 'Dry run only: nothing was uploaded or posted.',
  };
}

/** Checks one post (optionally waits for the Instagram leg to finish). */
export async function getPostStatus(postId, { wait = false, timeoutMs = 180000 } = {}) {
  if (!postId) throw new AppError('postId is required.');
  const z = getClient();
  const post = wait
    ? await waitForPublish(z, postId, { timeoutMs })
    : await z.v2.posts.getPost({ path: { postId } });
  return { ok: true, ...summarizePost(post) };
}

/** Dry-run preview for the post command (no API calls). */
export function planPost({ caption = '', mediaUrl, mediaType = 'image', accountId, scheduledFor, timezone } = {}) {
  const state = readState();
  const body = buildPostBody({
    caption,
    mediaUrl,
    mediaType,
    accountId: accountId || state.accountId || '<connected account id>',
    scheduledFor,
    timezone,
  });
  return {
    ok: true,
    dryRun: true,
    mediaType: String(mediaType || 'image').toLowerCase(),
    plannedRequest: { method: 'POST', url: 'https://api.zernio.com/v2/posts', body },
    account: accountId || state.accountId ? { accountId: accountId || state.accountId, username: state.username || null } : null,
    note: 'Dry run only: nothing was sent to Zernio and nothing was posted.',
  };
}

// ---------------------------------------------------------------------------
// Manual test post
// ---------------------------------------------------------------------------

export const DEFAULT_TEST_CAPTION = 'Hermes test post via Zernio';

/**
 * Manual test-post function.
 * Default is a dry run (no API call, no upload). To publish for real pass
 * { dryRun: false, yes: true }. By default it generates a local 1080x1350
 * test card, uploads it to Zernio storage, then publishes it to Instagram.
 */
export async function testPost({
  dryRun = true,
  yes = false,
  caption,
  mediaUrl,
  mediaType = 'image',
  imagePath,
  accountId,
  wait = true,
  timeoutMs = 180000,
} = {}) {
  const cfg = getConfig();
  const text = caption && String(caption).trim() ? String(caption) : `${DEFAULT_TEST_CAPTION} - ${utcStamp()}`;
  const savedState = readState();
  const savedAccount = savedState.accountId
    ? { accountId: savedState.accountId, username: savedState.username || null }
    : null;

  if (mediaUrl) {
    const body = buildPostBody({ caption: text, mediaUrl, mediaType, accountId: accountId || '<connected account id>' });
    const plan = {
      ok: true,
      dryRun: !!dryRun,
      apiKeyPresent: !!cfg.apiKey,
      caption: text,
      mediaType,
      account: accountId ? { accountId, username: null } : savedAccount,
      media: { type: 'public URL', url: mediaUrl },
      plannedRequest: { method: 'POST', url: 'https://api.zernio.com/v2/posts', body },
    };
    if (dryRun) {
      plan.note = 'Dry run only: nothing was uploaded or posted.';
      plan.next = cfg.apiKey
        ? 'Publish for real: node src/cli.js test-post --yes' + (accountId ? ` --account ${accountId}` : '')
        : 'Save ZERNIO_API_KEY in .env first (see README.md), then run login.';
      return plan;
    }
    if (!yes) {
      throw new AppError(
        'Refusing to publish the test post without confirmation.',
        'Re-run with --yes (CLI) or pass confirm: true (MCP) to really post it.'
      );
    }
  }

  const card = imagePath ? path.resolve(imagePath) : path.join(ROOT, 'work', 'test-card.jpg');
  if (imagePath && !fs.existsSync(card)) throw new AppError(`Image not found: ${card}`);

  if (dryRun) {
    const plan = {
      ok: true,
      dryRun: true,
      apiKeyPresent: !!cfg.apiKey,
      caption: text,
      mediaType: 'image',
      account: accountId ? { accountId, username: null } : savedAccount,
      media: {
        type: 'local image (generated on publish, uploaded to Zernio storage, then posted)',
        file: card,
        generate: !imagePath,
      },
      plannedRequest: {
        method: 'POST',
        url: 'https://api.zernio.com/v2/posts',
        body: {
          content: text,
          mediaItems: [{ type: 'image', url: '<publicUrl from Zernio media upload>' }],
          platforms: [{ platform: 'instagram', accountId: accountId || '<connected account id>' }],
          publishNow: true,
        },
      },
      note: 'Dry run only: nothing was uploaded or posted.',
      next: cfg.apiKey
        ? 'Publish for real: node src/cli.js test-post --yes'
        : 'Save ZERNIO_API_KEY in .env first (see README.md), then log in.',
    };
    return plan;
  }

  if (!yes) {
    throw new AppError(
      'Refusing to publish the test post without confirmation.',
      'Re-run with --yes (CLI) or pass confirm: true (MCP) to really post it.'
    );
  }

  // ---- real publish ----
  const z = getClient();
  if (!imagePath) generateTestCard(card);
  else if (inferMediaKind(card, 'image') !== 'image') {
    throw new AppError('imagePath must be a JPEG/PNG image.', 'For video/reels pass mediaUrl + mediaType instead.');
  }

  const account = await resolveInstagramAccount(z, { accountId });
  let publicUrl = mediaUrl || null;
  let uploaded = null;
  if (!publicUrl) {
    const up = await uploadLocalMedia(z, card);
    publicUrl = up.publicUrl;
    uploaded = { publicUrl: up.publicUrl, bytes: up.bytes, filename: up.filename };
  }

  const result = await publishPost({
    caption: text,
    mediaUrl: publicUrl,
    mediaType: mediaUrl ? mediaType : 'image',
    accountId: account.accountId,
    wait,
    timeoutMs,
  });

  return {
    ok: result.ok,
    dryRun: false,
    caption: text,
    media: uploaded || { type: 'public URL', url: publicUrl },
    ...result,
  };
}
