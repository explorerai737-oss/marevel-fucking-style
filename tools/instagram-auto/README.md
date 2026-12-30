# Hermes Instagram auto-poster (Zernio, $0)

Post to Instagram from Hermes (or the command line) through **Zernio** (getlate.dev).
Zernio runs the Instagram OAuth login and token refresh for you, so this needs **no Facebook account, no Facebook Page and no Meta developer app**.

- **Cost:** $0. Zernio's free plan includes **2 connected social accounts free forever, unlimited posts, the full API and no credit card** (checked 19 Dec 2026).
- **Login:** Instagram Login (`loginMethod: instagram_login`) — you sign in with the Instagram account itself.
- **Requirement:** the Instagram account must be a **professional account (Business or Creator)**. Free Zernio plan allows 1 profile and 2 connected accounts.
- **SDK:** official `@zernio/node` 0.4.266 (API v2: `https://api.zernio.com/v2`). Node 18+ (this PC has Node 26).

Why not the others (checked 19 Dec 2026): **Buffer** free plan does have an API (3 channels, ~1,000 requests/channel per 30 days, 10 scheduled posts/channel) — usable fallback. **Metricool** free plan has no API access (API is paid-only). **Instagram Graph API directly** needs a Facebook account/Page, which is why it was dropped.

---

## One-time setup (about 5 minutes)

Do these steps **yourself**; never paste the API key into a chat.

### 1. Create a free Zernio account
Open <https://zernio.com/signup> in Brave and sign up (Google login or email; no card needed).

### 2. Create an API key
Open <https://zernio.com/dashboard/api-keys> → create a key → copy it. It starts with `sk_` and is **shown only once**. Give it full access (read-write, all profiles).

### 3. Save the key in `.env`
`.env` is already created in `C:\opencode\instagram-auto` (copied from `.env.example`). Open it in Notepad and paste the key after the `=`:

```
ZERNIO_API_KEY=sk_your_key_here
```
Keep `ZERNIO_PROFILE_NAME=Hermes Instagram` as it is. Save.

(If `.env` is missing: copy `.env.example` to `.env` first. `.env` is git-ignored. This project never prints the key.)

### 4. Check the key
```powershell
cd C:\opencode\instagram-auto
node src/cli.js verify
```
Expected: `API key works.` with permission `read-write`.

### 5. Connect Instagram
```powershell
node src/cli.js login --open
```
- This creates the Zernio profile (first time), starts the official Instagram Login and **opens the login page in Brave** (also prints the link).
- Log in with the Instagram professional account and approve.
- Then check:
```powershell
node src/cli.js status
```
Expected: `READY. Posting will use @yourname (accountId ...).`

If the login says `awaiting_selection` (only happens with Facebook Login), run `node src/cli.js complete <optionId>` with the id shown.

---

## Everyday use

### Dry run (safe, no API key needed, nothing is posted)
```powershell
node src/cli.js test-post
```

### One real test post
```powershell
node src/cli.js test-post --yes
```
It generates a 1080x1350 test card (`scripts/make-test-card.py`, saved to `work/test-card.jpg`), uploads it to Zernio storage, publishes it to Instagram, waits for the result and prints the permalink. The default caption ends with the UTC time, so repeated tests are not rejected as duplicates.

### Post your own photo/video

**Local file** (uploaded to Zernio storage first, then posted):
```powershell
# video -> Reel by default
node src/cli.js post --caption "Hello from Hermes #test" --media-path "C:\path\to\video.mp4"
# long caption with line breaks and hashtags: keep it in a text file (UTF-8)
node src/cli.js post --caption-file "C:\path\caption.txt" --media-path "C:\path\to\video.mp4" --media-type reel
```

**Public link**:
```powershell
node src/cli.js post --caption "Hello from Hermes #test" --media-url "https://example.com/photo.jpg" --media-type image
```
- `--media-type image` → feed photo (JPEG/PNG, max 8 MB)
- `--media-type video` or `reel` → Reel (MP4/MOV, max 300 MB, 3 s – 15 min); default for video files
- `--media-type story` → Story (image or video)
- `--schedule "2026-12-20T18:00:00+05:30"` → schedule instead of posting now (always include the offset)
- `--dry-run` → show the exact request only (nothing is uploaded or posted)
- `--account <accountId>` → pick a specific account if several are connected

### Check a post
```powershell
node src/cli.js verify-post <postId> --wait
```
Shows the Instagram leg status, permalink (`url`), publish time and any error.

### Other commands
| Command | What it does |
|---|---|
| `node src/cli.js status` | Key + profile + pending login + connected Instagram accounts |
| `node src/cli.js accounts` | All connected accounts (`--platform instagram` to filter) |
| `node src/cli.js login --force --open` | Start a fresh login (reconnect, or connect a second account) |
| `node src/cli.js complete <optionId>` | Finish an `awaiting_selection` connection |
| `node src/cli.js help` | Command list |
| `--json` | Any command prints raw JSON |

---

## Use from Hermes (MCP server)

`mcp-server.js` is a zero-dependency stdio MCP server (same protocol as the old Instagram MCP server). Hermes config entry (already switched from the old Meta server):

```yaml
mcp_servers:
  instagram:
    command: node
    args: ["C:\\opencode\\instagram-auto\\mcp-server.js"]
    timeout: 180
```

Tools exposed:

| Tool | Purpose |
|---|---|
| `instagram_status` | Readiness check: key, profile, pending login, connected accounts |
| `instagram_connect` | Start the Zernio/Instagram login; returns `authUrl` for the owner to open (`open: true` opens the browser) |
| `instagram_connection_status` | Check the login after the owner approves; `option_ids` completes `awaiting_selection` |
| `instagram_accounts` | List connected accounts |
| `instagram_post` | Publish/schedule: `caption`, `media_url` (public link) or `media_path` (local file), `media_type` (`image`/`video`/`reel`/`story`), optional `schedule_at`, `dry_run` |
| `instagram_test_post` | Manual test post: dry run by default; publishes only with `dry_run: false, confirm: true` |
| `instagram_post_status` | Check a post by id (`wait: true` polls until done) |

The API key is read from `.env` by the server itself; it is never put in `config.yaml`.

---

## How it works (API mapping)

| Step | Zernio API v2 | SDK call |
|---|---|---|
| Check key | `GET /auth/verify` | `z.v2.auth.verifyAuth()` |
| Find/create profile | `GET /profiles`, `POST /profiles` | `z.v2.profiles.listProfiles()`, `createProfile()` |
| Start Instagram login | `POST /connections` `{platform:'instagram', profileId, loginMethod:'instagram_login'}` | `z.v2.connections.createConnection()` |
| Check login | `GET /connections/{id}` (+ `POST /connections/{id}/complete`) | `z.v2.connections.getConnection()`, `completeConnection()` |
| Upload local media (test card, `--media-path`, `media_path`) | `POST /media/uploads` → PUT file → `POST /media/uploads/{id}/complete` | `z.v2.media.createMediaUpload()`, `completeMediaUpload()` |
| Publish | `POST /posts` `{content, mediaItems:[{type,url}], platforms:[{platform:'instagram', accountId}], publishNow:true}` | `z.v2.posts.createPost()` |
| Check result | `GET /posts/{postId}` | `z.v2.posts.getPost()` |

State (profile id, connection id, account id, username) is saved in `data/state.json`; the key lives only in `.env`.

### Instagram rules enforced by Instagram/Zernio (surfaced as plain errors)
- Media is required — no text-only posts. Caption max 2,200 characters.
- Images: JPEG/PNG, max 8 MB. Videos: MP4/MOV, max 300 MB; Reels 3 s – 15 min. A single video is published as a Reel.
- Max **100 posts per rolling 24 hours**.
- **409 `duplicate_content`** if the same content was already posted or scheduled within 24 hours — change the caption or image.
- Account must stay a Business/Creator account.

---

## Files

| File | What it is |
|---|---|
| `src/core.js` | All logic: verify key, profile, login flow, upload, publish, test post |
| `src/cli.js` | Command line (`verify`, `login`, `status`, `complete`, `accounts`, `post`, `test-post`, `verify-post`) |
| `src/env.js` | Tiny `.env` loader and config |
| `mcp-server.js` | Hermes MCP server (tools above) |
| `scripts/make-test-card.py` | Generates the 1080x1350 JPEG test card (Python + Pillow) |
| `.env.example` | Template for `.env` |
| `data/state.json` | Created at runtime: ids + username only |
| `work/test-card.jpg` | Test card image (regenerated on each real test post) |

The older direct-Meta project in `C:\opencode\instagram\` is superseded by this folder; nothing here depends on it.

---

## Tested so far (honest status)

- Checked live on 19 Dec 2026: Zernio site/API up (401 without key), docs for v2 connections/posts/media/Instagram rules, SDK installed (`@zernio/node` 0.4.266), npm metadata, free-tier terms.
- Tested locally without a key: syntax checks, `help`, `status`/`verify` friendly "no key" errors, dry-run plans (`test-post`, `post --dry-run`), media-type validation, test-card generation (`work/test-card.jpg`), MCP handshake + `tools/list` + dry-run/error tool calls.
- Tested end-to-end against a **local mock Zernio v2 server** (28/28 checks): verify key, create profile, start login (`instagram_login`), auth header on every call, pending/connected state, "already connected" short-circuit, `awaiting_selection` + `complete`, accounts list, 3-step media upload, `POST /posts` bodies (image, local video with `--caption-file`, scheduled story, reel→video), polling `GET /posts/{id}` to `published`, permalink display, dry-run makes no API calls.
- Checked with a fake key against real Zernio: the request reaches `https://api.zernio.com/v2/auth/verify` and the 401 is reported in plain words.
- **Real live run on 19 Dec 2026 (Zernio + @letmeexplain737):**
  - API key verified (`read-write`, scope `full`); the Instagram account connected in the Zernio dashboard was picked up automatically (`Default` profile).
  - **Real Reel published:** `doom-lifestory-9x16.mp4` (1080x1920, 49.5 s, 15.6 MB) with its 575-character caption and 30 hashtags from `C:\opencode\hermes-notes\ig-doom-caption.txt` — 3-step upload, `POST /v2/posts`, polled to `published`.
  - Post id `6b26ade47d4da3a60dc589ef`, permalink <https://www.instagram.com/reel/DhIvRhQBcx3/>, confirmed live in Brave on the profile.
  - Not run live yet: the synthetic test-card post (`test-post --yes` uses the same upload/publish code that the Reel just exercised), video Stories, scheduling to a future time, carousels, the `awaiting_selection` branch on real Zernio.

## Troubleshooting

| Message | Fix |
|---|---|
| `No ZERNIO_API_KEY found` | Save the key in `C:\opencode\instagram-auto\.env` (step 3). |
| `401 invalid_credentials` | Key is wrong or revoked — make a new one at <https://zernio.com/dashboard/api-keys>. |
| `read-only` key warning | Create a read-write key with all profiles. |
| `409 duplicate_content` | Same content inside 24 h — change caption/image. |
| `reconnect_required` | `node src/cli.js login --force --open` |
| Login link expired | Start again: `node src/cli.js login --force --open` |
| `No connected Instagram account found` | Finish the login (step 5), then `node src/cli.js status`. |
| Post stays `pending`/`processing` after 3 min | Instagram is slow: `node src/cli.js verify-post <postId> --wait` |
| Free plan limit (`usage_limit_reached` / 403) | Free plan: 1 profile, 2 connected accounts. |

## Where secrets live

- **API key:** only in `C:\opencode\instagram-auto\.env` (line `ZERNIO_API_KEY=`), created at <https://zernio.com/dashboard/api-keys>.
- **Instagram access:** you log in yourself in the browser; Zernio stores and refreshes the token. This project never sees your password.
- Never commit `.env`; if a key leaks, delete it in the Zernio dashboard and create a new one.
