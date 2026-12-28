<div align="center">

<p>
  <img src="https://raw.githubusercontent.com/kirasync2748/kiraiptv/refs/heads/main/public/images/kiraiptv.png"
    alt="KiraIPTV Logo"
    width="256"
  />
</p>

<p>
  <a href="https://github.com/kirasync2748/kiraiptv/actions/workflows/update-channels.yml">
    <img src="https://github.com/kirasync2748/kiraiptv/actions/workflows/update-channels.yml/badge.svg" alt="IPTV Channel Collector">
  </a>
  <a href="https://github.com/kirasync2748/kiraiptv/actions/workflows/ci.yml">
    <img src="https://github.com/kirasync2748/kiraiptv/actions/workflows/ci.yml/badge.svg" alt="CI">
  </a>
  <a href="https://github.com/kirasync2748/kiraiptv">
    <img src="https://img.shields.io/badge/Cloudflare-Worker-orange?logo=cloudflare" alt="Cloudflare Worker">
  </a>
  <a href="https://github.com/kirasync2748/kiraiptv">
    <img src="https://img.shields.io/badge/Deploy-Vercel-black?logo=vercel" alt="Vercel Deployment">
  </a>
  <a href="https://github.com/kirasync2748/kiraiptv">
    <img src="https://img.shields.io/badge/Deploy-Netlify-00C7B7?logo=netlify&logoColor=white" alt="Netlify Deployment">
  </a>
</p>

<p><strong>Live television in your browser, with multiple sources and no account required.</strong></p>

<p>
  KiraIPTV brings publicly available IPTV links together in a browser player. It can try alternate
  sources and use a relay when needed. Catalogue and health information reflect the most recent
  published refresh; individual streams can become unavailable or be restricted by their providers.
</p>

</div>

## What it does

- **One player, many sources.** The web player can try alternate sources when a stream fails.
  Auto mode may start through the relay for HTTP or recommended sources, or retry through it after
  a direct failure.

- **No account required.** A random tab identifier supports an approximate active-viewer count
  kept in server instance memory. A deployment may also use analytics; stream providers receive
  connection information when contacted.

- **A curated catalogue.** Channels are grouped by country and shelf (news, drama, movies, music,
  kids & anime, sport), and reorderable by drag, long-press or arrow keys.

- **Health you can check.** The server checks sources until one responds for each channel. The
  result is a snapshot and can differ from playback on your device.

- **Local artwork.** Channel logos are stored once in `public/logos` and served from the app itself,
  so the grid never depends on a third-party image host at render time.
- **Installable.** A web manifest, icons and a service worker give the player an app-like shell.

- **Playlist export.** The footer links to `/playlist`, where the original project's published
  `master.m3u` can be copied or downloaded. It contains one source per channel; the web player can
  try additional sources.

## Stack

| Layer    | Choice                                                              |
| -------- | ------------------------------------------------------------------- |
| App      | Next.js 16 (App Router), React 19, TypeScript, SCSS modules         |
| Player   | `hls.js` with native HLS fallback                                   |
| Tooling  | Bun for installs and scripts, Python 3.15 for the channel collector |
| Delivery | Vercel, Netlify, Cloudflare Workers via OpenNext, or a Node server  |

## Getting started

```bash
# Bun is the package manager and script runner for this repository.
bun install

bun run dev            # http://localhost:3000
bun run build          # optimized build
bun run start          # serve the built app
```

The version files select the project's target runtimes: Node 26 and Python 3.15. Site metadata,
the sitemap and robots file use the request origin automatically. Set `NEXT_PUBLIC_SITE_URL` only
when a deployment needs a single canonical origin across multiple domains.

## Deploy KiraIPTV

Deploy your own KiraIPTV instance with one click.

<p align="center">
  <a href="https://vercel.com/new/clone?repository-url=https://github.com/kirasync2748/kiraiptv">
    <img src="https://vercel.com/button" alt="Deploy with Vercel" />
  </a>
  &nbsp;&nbsp;
  <a href="https://app.netlify.com/start/deploy?repository=https://github.com/kirasync2748/kiraiptv">
    <img src="https://www.netlify.com/img/deploy/button.svg" alt="Deploy to Netlify" />
  </a>
  &nbsp;&nbsp;
  <a href="https://deploy.workers.cloudflare.com/?url=https://github.com/kirasync2748/kiraiptv">
    <img src="https://deploy.workers.cloudflare.com/button" alt="Deploy to Cloudflare" />
  </a>
</p>

<p align="center">
  <strong>Vercel · Netlify · Cloudflare Workers</strong>
</p>

> [!NOTE]
> Each platform may require additional configuration.
> Cloudflare deployment uses OpenNext. Check deployment settings and build compatibility before deploying.

> [!IMPORTANT]
> Both collector workflows currently use manual dispatch. Configure a schedule and repository write
> permissions before enabling automated updates with `.github/workflows/update-channels2.yml`.
> The other workflow requires a private bot toolkit and its associated secrets.

## Channel catalogue

`channels/seed_sources.json` is the single source of truth. Each entry carries its display name,
country, shelf, language, brand colours, artwork path and one or more stream mirrors. Re-running any
collector step is safe: duplicates are folded into mirrors instead of becoming second cards.

### Refresh the catalogue

```bash
python3 channels/collect_channels.py     # top up mirrors, capture artwork, rebuild every playlist
python3 channels/check_links.py          # probe streams, reorder working mirrors
```

The collector reads the curated seed, pulls the public iptv-org country and category playlists to
top up the mirrors of the channels it already carries, then writes `master.m3u`, the per-country and
per-category playlists and `channels_index.json` atomically — a running server never reads a
half-written catalogue.

The catalogue is closed: the seed decides which channels exist. An upstream feed can add a mirror to
a known channel, never a new channel, and a channel removed from the seed stays removed.

### Add a channel

Append one record to `channels/seed_sources.json` and re-run the collector. It validates the entry,
folds a repeated name into the existing card, ranks the mirrors and, when the channel has no local
logo yet, stores the upstream artwork under `public/logos/`. `--local-only` rebuilds from the seed
without contacting the upstream feeds.

### Channel artwork

Artwork comes from the public iptv-org logo index (`https://iptv-org.github.io/api/logos.json`). A
channel without local artwork is matched by its unique name, and the best candidate is stored once
in `public/logos/<channel-id>.<ext>`.

- The file is written **once**: if any artwork file already exists for that channel id, it is reused
  and nothing is downloaded or overwritten.
- A logo that cannot be downloaded leaves the channel on the app's generated badge; the run still
  succeeds.
- `--no-logos` skips artwork entirely, which is useful for a data-only run on a slow connection.

### Link health

```bash
python3 channels/check_links.py --workers 8 --timeout 7.0
```

The command-line checker probes mirrors concurrently, records status and latency, and ranks each
channel's sources. `--dry-run` reports results without writing files. The website's separate
server-side verifier checks sources until one responds per channel; neither check guarantees
playback from a visitor's network.

### Tests

```bash
python3 -m unittest discover -s channels -p "test_*.py"   # collector, health checks, artwork
bun run test                                              # channel logic and ordering
```

## Scripts

| Command                      | What it does                        |
| ---------------------------- | ----------------------------------- |
| `bun run dev`                | Start the dev server                |
| `bun run build`              | Optimized build                     |
| `bun run start`              | Serve the built app                 |
| `bun run lint`               | ESLint                              |
| `bun run lint:fix`           | ESLint with autofix                 |
| `bun run typecheck`          | Next typegen + TypeScript           |
| `bun run test`               | Channel logic unit tests            |
| `bun run format`             | Format the repository with Prettier |
| `bun run format:check`       | Verify formatting                   |
| `bun run build:cloudflare`   | Build the Cloudflare Workers bundle |
| `bun run preview:cloudflare` | Build and run the Worker locally    |
| `bun run deploy:cloudflare`  | Build and deploy to Cloudflare      |
| `bun run cf-typegen`         | Generate Worker binding types       |

## Content policy

The collector drops channels that match the project's exclusion list (religious and devotional
feeds) before anything is written, and the app applies the same filter when it loads the catalogue.
`master.m3u` and the generated playlists are derived data — edit `channels/seed_sources.json`, not the
generated files.

## Disclaimer

KiraIPTV indexes publicly available links to third-party streams. It does not host or control the
channels; the optional relay fetches and forwards stream data. Channel names, logos and links belong
to their respective owners.
