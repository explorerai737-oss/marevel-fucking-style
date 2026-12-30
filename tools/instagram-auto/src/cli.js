#!/usr/bin/env node
// Command line for the Hermes <-> Zernio Instagram auto-poster.
// Run: node src/cli.js help
import fs from 'node:fs';
import path from 'node:path';
import {
  AppError,
  describeError,
  errorPayload,
  verifyKey,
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
} from './core.js';

const bool = (v) => v === true || /^(1|true|yes|on)$/i.test(String(v ?? ''));

function parseArgs(argv) {
  const positional = [];
  const flags = { option: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') {
      positional.push(...argv.slice(i + 1));
      break;
    }
    if (a.startsWith('--')) {
      let key;
      let val;
      const eq = a.indexOf('=');
      if (eq > 0) {
        key = a.slice(2, eq);
        val = a.slice(eq + 1);
      } else {
        key = a.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('--')) {
          val = next;
          i++;
        } else {
          val = true;
        }
      }
      if (key === 'option') flags.option.push(String(val));
      else flags[key] = val;
    } else {
      positional.push(a);
    }
  }
  return { positional, flags };
}

const line = (k, v) => `${k.padEnd(9)}: ${v}`;

function formatVerify(r) {
  const scope = r.scope === 'full' ? 'full access to all profiles' : `selected profiles only (${r.profileIds.length})`;
  return [
    'API key works.',
    line('keyId', r.apiKeyId || '(oauth token)'),
    line('permission', r.permission || 'n/a'),
    line('scope', `${r.scope || 'n/a'} (${scope})`),
    line('limited', r.disabledResourceGroups?.length ? `disabled groups: ${r.disabledResourceGroups.join(', ')}` : 'no disabled permission groups'),
  ].join('\n');
}

function formatStatus(r) {
  const out = [];
  if (!r.apiKeyPresent) {
    out.push('No API key yet.');
    out.push('Hint: ' + r.hint);
    return out.join('\n');
  }
  if (r.key) {
    out.push(line('API key', `OK (${r.key.permission || '?'}, scope ${r.key.scope || '?'}${r.key.permission === 'read' ? ' - READ-ONLY! create a read-write key' : ''})`));
  } else {
    out.push(line('API key', 'FAILED'));
    if (r.error) out.push(line('error', `${r.error.message}${r.error.hint ? ' Hint: ' + r.error.hint : ''}`));
    return out.join('\n');
  }
  out.push(line('Profile', r.profile ? `${r.profile.name} (${r.profile.id})` : 'none yet (created automatically at login)'));
  if (r.connection && r.connection.status !== 'connected') {
    out.push(line('Login', `${r.connection.status}${r.connection.expiresAt ? ` (expires ${r.connection.expiresAt})` : ''}`));
    if (r.connection.authUrl) out.push(line('authUrl', r.connection.authUrl));
    if (r.connection.options?.length) {
      out.push(line('options', r.connection.options.map((o) => `${o.optionId}${o.username ? ` (@${o.username})` : ` (${o.name})`}`).join(', ')));
    }
    if (r.connection.error?.message) out.push(line('error', r.connection.error.message));
  }
  const accounts = r.accounts || [];
  if (!accounts.length) out.push(line('Instagram', 'no accounts connected'));
  for (const a of accounts) {
    const tags = [a.status];
    if (a.platformStatus && a.platformStatus !== 'active') tags.push(a.platformStatus);
    if (a.needsReconnection) tags.push('NEEDS RECONNECT');
    out.push(line('Instagram', `@${a.username || '?'} - ${tags.join(', ')} - accountId ${a.accountId}`));
  }
  if (r.ready) {
    out.push('');
    out.push(`READY. Posting will use @${r.selectedAccount.username} (${r.selectedAccount.accountId}).`);
  } else {
    out.push('');
    out.push('NOT READY - no connected Instagram account.');
    if (r.hint) out.push('Hint: ' + r.hint);
  }
  if (r.accountsError) out.push(line('accounts', `error: ${r.accountsError}`));
  return out.join('\n');
}

function formatConnection(r) {
  if (!r.connectionId) {
    return r.account
      ? `Connected: @${r.account.username} (accountId ${r.account.accountId}).`
      : `No connection found. ${r.hint || ''}`;
  }
  const out = [line('connection', r.connectionId), line('status', r.status)];
  if (r.authUrl) out.push(line('authUrl', r.authUrl));
  if (r.expiresAt) out.push(line('expires', r.expiresAt));
  if (r.account) out.push(line('account', `@${r.account.username} (${r.account.accountId})`));
  if (r.options?.length) {
    out.push(line('options', ''));
    for (const o of r.options) out.push(`  - ${o.optionId}${o.username ? ` (@${o.username})` : ''} ${o.name || ''}`.trimEnd());
  }
  if (r.error?.message) out.push(line('error', `${r.error.code ? r.error.code + ' - ' : ''}${r.error.message}`));
  if (r.next) out.push(line('next', r.next));
  return out.join('\n');
}

function formatAccounts(r) {
  if (!r.accounts.length) return 'No accounts connected. Run: node src/cli.js login --open';
  return r.accounts
    .map((a) => `${a.platform.padEnd(10)} @${a.username || '?'}  ${a.status}${a.needsReconnection ? ' (needs reconnect)' : ''}  accountId=${a.accountId}  profile=${a.profileId || '-'}`)
    .join('\n');
}

function formatPostResult(r) {
  if (r.dryRun) return formatPlan(r);
  const out = [line('postId', r.postId ?? '(none)'), line('status', r.status ?? '(unknown)')];
  if (r.account) out.push(line('account', `@${r.account.username || '?'} (${r.account.accountId})`));
  if (r.scheduledFor) out.push(line('scheduled', r.scheduledFor));
  const leg = r.result?.legs?.[0];
  if (leg) {
    out.push(line('instagram', `${leg.status}${leg.username ? ` as @${leg.username}` : ''}`));
    if (leg.url) out.push(line('url', leg.url));
    if (leg.publishedAt) out.push(line('published', leg.publishedAt));
    if (leg.error?.message) out.push(line('error', `${leg.error.message}${leg.error.category ? ` (${leg.error.category})` : ''}`));
  }
  if (r.note) out.push(line('note', r.note));
  if (!r.ok && r.error?.message) out.push(line('error', r.error.message));
  return out.join('\n');
}

function formatPlan(r) {
  const out = ['DRY RUN - nothing was sent to Zernio or posted.'];
  if (r.dryRun === false) out.length = 0;
  if (r.media) out.push(line('media', r.media.type === 'public URL' ? r.media.url : `${r.media.file}${r.media.willGenerate ? ' (generated on publish)' : ''}`));
  out.push(line('caption', JSON.stringify(r.caption ?? r.plannedRequest?.body?.content ?? '')));
  out.push(line('mediaType', r.mediaType || r.plannedRequest?.body?.mediaItems?.[0]?.type || 'image'));
  if (r.account) out.push(line('account', `@${r.account.username || '?'} (${r.account.accountId})`));
  out.push('');
  out.push('Request that will be sent:');
  out.push(JSON.stringify(r.plannedRequest, null, 2));
  if (r.note) out.push(r.note);
  if (r.next) out.push('Next: ' + r.next);
  return out.join('\n');
}

function formatVerifyPost(r) {
  const out = [line('postId', r.postId), line('status', r.status)];
  const leg = r.legs?.[0];
  if (leg) {
    out.push(line('instagram', `${leg.status}${leg.username ? ` as @${leg.username}` : ''}`));
    if (leg.url) out.push(line('url', leg.url));
    if (leg.publishedAt) out.push(line('published', leg.publishedAt));
    if (leg.error?.message) out.push(line('error', leg.error.message));
  }
  if (r.scheduledFor) out.push(line('scheduled', r.scheduledFor));
  return out.join('\n');
}

function help() {
  return `Hermes Instagram auto-poster (Zernio API v2, free tier) - node src/cli.js <command>

  verify                         Check that ZERNIO_API_KEY works
  login [--force] [--open]       Connect Instagram (opens the Zernio/Instagram login; --open opens Brave)
  status                         Key + profile + login state + connected Instagram accounts
  complete <optionId...>         Pick option(s) if the connection says awaiting_selection
  accounts [--platform <name>]   List connected accounts
  post (--caption "..." | --caption-file FILE) (--media-url "https://..." | --media-path "C:\\file.mp4")
       [--media-type image|video|reel|story] [--schedule 2026-12-20T18:00:00+05:30] [--account <accountId>]
       [--dry-run] [--no-wait]
       Local files are uploaded to Zernio storage first; video defaults to reel, image to image.
  test-post [--yes] [--dry-run] [--caption "..."] [--media-url "..."] [--image <file>]
            Without --yes it only prints the plan (dry run). --yes publishes ONE real post.
  verify-post <postId> [--wait]  Check a post (and its Instagram permalink)

Flags: --json prints raw JSON.`
}

async function run() {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const cmd = (positional[0] || 'help').toLowerCase();
  const json = bool(flags.json);
  const emit = (res, fmt) => console.log(json ? JSON.stringify(res, null, 2) : fmt(res));

  switch (cmd) {
    case 'help':
    case '-h':
    case '--help':
      console.log(help());
      return;

    case 'verify':
      emit(await verifyKey(), formatVerify);
      return;

    case 'login':
    case 'connect': {
      const r = await startConnect({
        force: bool(flags.force),
        open: bool(flags.open),
        forceReauth: bool(flags['force-reauth']),
        loginMethod: flags['facebook-login'] ? 'facebook_login' : 'instagram_login',
      });
      if (r.alreadyConnected) {
        console.log(`Already connected: @${r.account.username} (accountId ${r.account.accountId}).`);
        console.log('Nothing to do. Use --force to start a new login (or connect a second account).');
        return;
      }
      const out = [];
      out.push('Login started (Zernio connection ' + r.connectionId + ', status: ' + r.status + ').');
      if (r.authUrl) {
        out.push('');
        out.push('1. Open this link in your browser:');
        out.push('   ' + r.authUrl);
        out.push('');
        out.push('2. Log in with the Instagram professional (Business/Creator) account and approve.');
        if (r.opened) out.push('   (Opened in ' + r.opened + '.)');
        out.push('3. Back here, run: node src/cli.js status');
        if (r.expiresAt) out.push('   Link expires: ' + r.expiresAt);
      }
      if (r.options?.length) out.push(line('options', r.options.map((o) => `${o.optionId}${o.username ? ` (@${o.username})` : ''}`).join(', ')));
      console.log(out.join('\n'));
      return;
    }

    case 'status': {
      const r = await getStatus();
      emit(r, formatStatus);
      if (!r.ok || !r.ready) process.exitCode = 1;
      return;
    }

    case 'connection': {
      const r = await getConnectionStatus({ connectionId: flags.connection });
      emit(r, formatConnection);
      return;
    }

    case 'complete': {
      const ids = [...positional.slice(1), ...flags.option].filter(Boolean);
      if (!ids.length) throw new AppError('No option id given.', 'Usage: node src/cli.js complete <optionId> [more ids]');
      const r = await getConnectionStatus({ connectionId: flags.connection, completeOptionIds: ids });
      emit(r, formatConnection);
      if (r.status !== 'connected') process.exitCode = 1;
      return;
    }

    case 'accounts': {
      const z = getClient();
      const accounts = await listAllAccounts(z, { platform: flags.platform || undefined });
      emit({ ok: true, count: accounts.length, accounts }, formatAccounts);
      return;
    }

    case 'post': {
      let caption = flags.caption !== undefined ? String(flags.caption) : positional.slice(1).join(' ');
      if (flags['caption-file']) {
        const cf = path.resolve(String(flags['caption-file']));
        if (!fs.existsSync(cf)) throw new AppError(`Caption file not found: ${cf}`);
        caption = fs
          .readFileSync(cf, 'utf8')
          .replace(/^\uFEFF/, '')
          .replace(/\r\n/g, '\n')
          .replace(/\s+$/, '');
      }
      const mediaUrl = flags['media-url'] || flags.media;
      const mediaPath = flags['media-path'] || flags.file;
      const mediaType = flags['media-type'] !== undefined ? String(flags['media-type']).toLowerCase() : undefined;
      const hasUrl = !!mediaUrl && mediaUrl !== true;
      const hasPath = !!mediaPath && mediaPath !== true;
      if ((mediaUrl === true || mediaPath === true) || (hasUrl && hasPath) || (!hasUrl && !hasPath)) {
        throw new AppError(
          'Give exactly one media source: --media-url "https://..." or --media-path "C:\\path\\file.mp4".',
          'Usage: node src/cli.js post --caption "..." (--media-url URL | --media-path FILE) [--media-type image|video|reel|story] [--caption-file FILE] [--schedule ISO] [--dry-run]'
        );
      }
      const common = {
        caption,
        mediaType,
        accountId: flags.account,
        scheduledFor: flags.schedule,
        timezone: flags.timezone,
      };
      if (bool(flags['dry-run'])) {
        emit(hasPath ? planLocalPost({ ...common, filePath: String(mediaPath) }) : planPost({ ...common, mediaUrl: String(mediaUrl) }), formatPlan);
        return;
      }
      const r = hasPath
        ? await publishFile({ ...common, filePath: String(mediaPath), wait: !bool(flags['no-wait']) })
        : await publishPost({ ...common, mediaUrl: String(mediaUrl), wait: !bool(flags['no-wait']) });
      emit(r, formatPostResult);
      if (!r.ok) process.exitCode = 1;
      return;
    }

    case 'test-post':
    case 'test': {
      const yes = bool(flags.yes) || bool(flags.publish) || bool(flags.send);
      const dryRun = bool(flags['dry-run']) || !yes;
      const r = await testPost({
        dryRun,
        yes,
        caption: flags.caption,
        mediaUrl: flags['media-url'] || flags.media,
        mediaType: String(flags['media-type'] || 'image').toLowerCase(),
        imagePath: flags.image,
        accountId: flags.account,
        wait: !bool(flags['no-wait']),
      });
      emit(r, dryRun ? formatPlan : formatPostResult);
      if (!dryRun && !r.ok) process.exitCode = 1;
      return;
    }

    case 'verify-post':
    case 'post-status': {
      const postId = positional[1] || flags.post || flags.id;
      if (!postId) throw new AppError('Missing post id.', 'Usage: node src/cli.js verify-post <postId> [--wait]');
      const r = await getPostStatus(String(postId), { wait: bool(flags.wait) });
      emit(r, formatVerifyPost);
      return;
    }

    default:
      console.error(`Unknown command: ${cmd}\n`);
      console.error(help());
      process.exitCode = 1;
  }
}

run().catch((err) => {
  const json = process.argv.includes('--json');
  if (json) {
    console.log(JSON.stringify(errorPayload(err), null, 2));
  } else {
    console.error('Error: ' + describeError(err));
  }
  process.exitCode = 1;
});
