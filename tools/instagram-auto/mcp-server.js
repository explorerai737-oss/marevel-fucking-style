#!/usr/bin/env node
// Hermes MCP server (stdio, JSON-RPC 2.0, newline-delimited) for the
// Zernio-based Instagram auto-poster. stdout = protocol only; logs -> stderr.
import {
  AppError,
  getStatus,
  startConnect,
  getConnectionStatus,
  listAllAccounts,
  getClient,
  publishPost,
  publishFile,
  planPost,
  planLocalPost,
  getPostStatus,
  testPost,
  errorPayload,
} from './src/core.js';

const SERVER = { name: 'instagram-zernio', version: '1.0.0' };

const TOOLS = [
  {
    name: 'instagram_status',
    description:
      "Check Instagram auto-posting readiness: Zernio API key, profile, pending login and connected Instagram accounts. Start here when a post fails.",
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'instagram_connect',
    description:
      "Start the free Zernio login to connect the owner's Instagram professional (Business/Creator) account. Returns an authUrl the OWNER must open and approve in a browser (never ask for their password). No Facebook account needed. Already connected -> says so; pass force=true to reconnect or add another account.",
    inputSchema: {
      type: 'object',
      properties: {
        force: { type: 'boolean', description: 'Start a new login even if an account is already connected.' },
        open: { type: 'boolean', description: 'Open authUrl in the browser on the owner\'s machine (Brave if installed). Default false.' },
        force_reauth: { type: 'boolean', description: 'Instagram Login only: ask for username/password instead of reusing the logged-in Instagram session.' },
      },
    },
  },
  {
    name: 'instagram_connection_status',
    description:
      'Check the pending Zernio connection after the owner finishes the browser login (status: awaiting_authorization, awaiting_selection, connected, failed, expired). If awaiting_selection, pass option_ids to pick the account(s).',
    inputSchema: {
      type: 'object',
      properties: {
        connection_id: { type: 'string', description: 'Defaults to the saved connection.' },
        option_ids: { type: 'array', items: { type: 'string' }, description: 'Option ids to complete an awaiting_selection connection.' },
      },
    },
  },
  {
    name: 'instagram_accounts',
    description: 'List connected Zernio accounts (all platforms, or one with platform="instagram"). Shows accountId, username, status.',
    inputSchema: {
      type: 'object',
      properties: { platform: { type: 'string', description: 'Optional platform filter, e.g. instagram.' } },
    },
  },
  {
    name: 'instagram_post',
    description:
      "Publish or schedule an Instagram post through Zernio (Instagram must be connected first; media required). Give media_url (public link) OR media_path (local file on this PC, uploaded to Zernio storage first). media_type: image = feed photo, video or reel = Reel, story = Story. Caption max 2200 chars. Use dry_run=true to preview the exact request without posting. Identical content within 24 h is rejected (change the caption/image).",
    inputSchema: {
      type: 'object',
      properties: {
        caption: { type: 'string', description: 'Post caption (max 2200 characters, newlines and hashtags allowed).' },
        media_url: { type: 'string', description: 'Public http(s) URL of the image (JPEG/PNG <= 8 MB) or video (MP4/MOV <= 300 MB, Reels up to 15 min).' },
        media_path: { type: 'string', description: 'Local file path on this PC (JPEG/PNG image or MP4/MOV video). Uploaded to Zernio storage, then posted. Use instead of media_url.' },
        media_type: { type: 'string', enum: ['image', 'video', 'reel', 'story'], description: 'Default: reel for local video, image otherwise.' },
        account_id: { type: 'string', description: 'Optional Instagram accountId; defaults to the connected account.' },
        schedule_at: { type: 'string', description: 'Optional ISO 8601 time (include offset, e.g. 2026-12-20T18:00:00+05:30) to schedule instead of posting now.' },
        dry_run: { type: 'boolean', description: 'true = only return the planned API request. Nothing is uploaded or posted.' },
      },
      required: ['caption'],
    },
  },
  {
    name: 'instagram_test_post',
    description:
      'Manual test post: publishes ONE real Instagram post using a generated 1080x1350 test card (or a supplied media_url). Default is dry_run=true (only shows what would be posted). To really post, pass dry_run=false AND confirm=true. The default caption includes a UTC timestamp so repeated tests are not blocked as duplicates.',
    inputSchema: {
      type: 'object',
      properties: {
        dry_run: { type: 'boolean', description: 'Default true. Must be false (with confirm=true) to publish.' },
        confirm: { type: 'boolean', description: 'Must be true together with dry_run=false to really publish.' },
        caption: { type: 'string', description: 'Optional caption; default "Hermes test post via Zernio - <UTC time>".' },
        media_url: { type: 'string', description: 'Optional public image/video URL to use instead of the generated test card.' },
        media_type: { type: 'string', enum: ['image', 'video', 'reel', 'story'], description: 'Only used with media_url. Default image.' },
      },
    },
  },
  {
    name: 'instagram_post_status',
    description: 'Check a Zernio post by post id: Instagram leg status, permalink (url), publish time, error. wait=true polls until published/failed (up to ~3 min).',
    inputSchema: {
      type: 'object',
      properties: {
        post_id: { type: 'string' },
        wait: { type: 'boolean', description: 'Poll until the Instagram leg finishes. Default false.' },
      },
      required: ['post_id'],
    },
  },
];

function okText(obj) {
  return { content: [{ type: 'text', text: JSON.stringify(obj) }], isError: false };
}
function errText(e) {
  return { content: [{ type: 'text', text: JSON.stringify(errorPayload(e)) }], isError: true };
}

async function callTool(name, a = {}) {
  switch (name) {
    case 'instagram_status':
      return okText(await getStatus());

    case 'instagram_connect':
      return okText(await startConnect({ force: !!a.force, open: !!a.open, forceReauth: !!a.force_reauth }));

    case 'instagram_connection_status':
      return okText(
        await getConnectionStatus({
          connectionId: a.connection_id || undefined,
          completeOptionIds: Array.isArray(a.option_ids) ? a.option_ids.map(String) : undefined,
        })
      );

    case 'instagram_accounts': {
      const z = getClient();
      const accounts = await listAllAccounts(z, { platform: a.platform || undefined });
      return okText({ ok: true, count: accounts.length, accounts });
    }

    case 'instagram_post': {
      const caption = a.caption !== undefined ? String(a.caption) : '';
      const mediaType = a.media_type ? String(a.media_type).toLowerCase() : undefined;
      const hasUrl = !!a.media_url;
      const hasPath = !!a.media_path;
      if (hasUrl === hasPath) {
        throw new AppError(
          'Give exactly one media source: media_url (public link) or media_path (local file).',
          'Instagram posts always need media.'
        );
      }
      const common = { caption, mediaType, accountId: a.account_id, scheduledFor: a.schedule_at };
      if (a.dry_run) {
        return okText(
          hasPath
            ? planLocalPost({ ...common, filePath: String(a.media_path) })
            : planPost({ ...common, mediaUrl: String(a.media_url) })
        );
      }
      return okText(
        hasPath
          ? await publishFile({ ...common, filePath: String(a.media_path) })
          : await publishPost({ ...common, mediaUrl: String(a.media_url) })
      );
    }

    case 'instagram_test_post':
      return okText(
        await testPost({
          dryRun: a.dry_run !== false,
          yes: a.confirm === true,
          caption: a.caption,
          mediaUrl: a.media_url,
          mediaType: String(a.media_type || 'image').toLowerCase(),
        })
      );

    case 'instagram_post_status':
      if (!a.post_id) throw new Error('post_id is required.');
      return okText(await getPostStatus(String(a.post_id), { wait: !!a.wait }));

    default:
      return { content: [{ type: 'text', text: `Unknown tool: ${name}` }], isError: true };
  }
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

async function handle(msg) {
  const { id, method, params } = msg || {};
  const isNotification = id === undefined || id === null;
  try {
    switch (method) {
      case 'initialize': {
        const proto = (params && params.protocolVersion) || '2025-06-18';
        send({
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: proto,
            capabilities: { tools: {} },
            serverInfo: SERVER,
            instructions:
              'Instagram posting via Zernio (free tier: 2 connected accounts, unlimited posts). Check instagram_status first. Never ask the owner for their Instagram/Zernio password: instagram_connect returns an authUrl the owner opens themselves. Prefer dry_run=true previews before posting.',
          },
        });
        return;
      }
      case 'notifications/initialized':
      case 'notifications/cancelled':
        return;
      case 'ping':
        if (!isNotification) send({ jsonrpc: '2.0', id, result: {} });
        return;
      case 'tools/list':
        send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
        return;
      case 'tools/call': {
        const { name, arguments: args } = params || {};
        let result;
        try {
          result = await callTool(name, args || {});
        } catch (e) {
          result = errText(e);
        }
        send({ jsonrpc: '2.0', id, result });
        return;
      }
      case 'resources/list':
        send({ jsonrpc: '2.0', id, result: { resources: [] } });
        return;
      case 'prompts/list':
        send({ jsonrpc: '2.0', id, result: { prompts: [] } });
        return;
      default:
        if (!isNotification) send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
    }
  } catch (e) {
    if (!isNotification) send({ jsonrpc: '2.0', id, error: { code: -32603, message: String((e && e.message) || e) } });
    else process.stderr.write(`[instagram-zernio-mcp] notification error: ${e && e.message}\n`);
  }
}

// Keep track of in-flight requests so a client that closes stdin right after
// sending its last request still gets every response before we exit.
const active = new Set();
let ended = false;

function dispatch(msg) {
  const p = Promise.resolve()
    .then(() => handle(msg))
    .catch((e) => process.stderr.write(`[instagram-zernio-mcp] handler error: ${e && e.message}\n`))
    .finally(() => {
      active.delete(p);
      if (ended && active.size === 0) process.exit(0);
    });
  active.add(p);
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buf += chunk;
  let idx;
  while ((idx = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, idx).trim();
    buf = buf.slice(idx + 1);
    if (!line) continue;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      process.stderr.write('[instagram-zernio-mcp] bad JSON line ignored\n');
      continue;
    }
    if (Array.isArray(msg)) msg.forEach((m) => dispatch(m));
    else dispatch(msg);
  }
});
process.stdin.on('end', () => {
  ended = true;
  if (active.size === 0) process.exit(0);
});
process.stderr.write(`[instagram-zernio-mcp] ready (${SERVER.name} ${SERVER.version})\n`);
