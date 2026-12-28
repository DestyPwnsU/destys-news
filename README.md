# Desty's News content

Public content feed for **Desty's Modular Dashboard**, published with GitHub Pages. The dashboard source repository stays private; only public announcements and rights-cleared media belong here.

## Published URLs

- Dashboard on Steam Workshop: <https://steamcommunity.com/sharedfiles/filedetails/?id=3863270750>
- Feed: <https://destypwnsu.github.io/destys-news/feed.json>
- Doughcon: <https://destypwnsu.github.io/destys-news/doughcon.json>
- Media: `media/` (optional)

## Files

- `feed.json` - Desty's News entries (schema version 1).
- `doughcon.json` - manual Doughcon value and as-of date (schema version 1).
- `media/` - optional rights-cleared raster images referenced by feed entries.
- `scripts/validate-feed.mjs` - local validation before publishing.

## How the dashboard displays this content

- Desty's News shows each entry's `category`, `date` and `title` as plain text in a scrollable list. `body` is required and validated but is not displayed in the current text-only panel layout. A URL in a title shows as plain text only; the wallpaper does not make it clickable.
- Optional `image` and `video` fields are validated by the publishing script and by the dashboard's schema check. The current v1 panel renders text fields only; it does not display feed images or play video, and invalid/missing optional media never breaks the feed. Image display and direct video playback remain deferred until verified in the actual Wallpaper Engine runtime.
- Category, date and title are treated as untrusted text and rendered with `textContent`/text nodes only. No HTML, links, scripts or executable content are rendered. The dashboard merges the live feed with its bundled update history, so old feed entries can be removed after they are no longer needed.
- Requests to the feed URLs reveal the requester's IP address to GitHub Pages, as with any web request. No trackers, analytics or API keys are included. The dashboard refreshes Desty's News about every 10 minutes and caches the last normalized result locally. Doughcon is shown in the Signal Nexus widget from `signalgarden.json`; `doughcon.json` is kept as a simple manual copy.

## Updating content

1. Edit `feed.json`, `doughcon.json` or add rights-cleared media under `media/`.
2. Run `node scripts/validate-feed.mjs` from this repository root; fix every reported error.
3. Review the exact public diff: no private notes, personal data, credentials, API keys or unlicensed media.
4. Commit and push to `main`; GitHub Pages publishes the updated JSON without rebuilding the wallpaper.
5. Check that <https://destypwnsu.github.io/destys-news/feed.json> returns the new `updatedAt`. Pages deploy and CDN caching can take a few minutes; the dashboard picks up changes on its refresh cadence.

## `feed.json` schema (version 1)

| Field | Rule |
|---|---|
| `schemaVersion` | Integer `1`. Unknown major versions are rejected by the dashboard. |
| `updatedAt` | ISO 8601 UTC timestamp, for example `2026-12-16T20:00:00Z`. |
| `items` | Array of 0-50 entries, newest first. The dashboard keeps up to 30 entries after merging the live feed with its bundled history. |
| `items[].id` | Unique lowercase `a-z`, digits and hyphens; 1-64 characters. |
| `items[].date` | `YYYY-MM-DD` display date. |
| `items[].category` | Single-line plain text, 1-32 characters. |
| `items[].title` | Single-line plain text, 1-120 characters. |
| `items[].body` | Plain text, 1-500 characters; newlines and tabs allowed. |
| `items[].image` | Optional. Relative path inside this repository or an `https://` URL; WebP, PNG, JPEG or GIF only. Relative files must exist. |
| `items[].video` | Optional and deferred: relative path or `https://` URL with an MP4/WebM extension. Validated and ignored by the dashboard. |

The dashboard rejects responses larger than 256 KB, validates the schema independently, ignores unknown fields, caps the displayed entries and renders all text with `textContent`/text nodes only - never `innerHTML`, `eval` or executable content. No links are clickable in the wallpaper UI; a URL in a title or body shows as plain text only.

## `doughcon.json` schema (version 1)

| Field | Rule |
|---|---|
| `schemaVersion` | Integer `1`. |
| `updatedAt` | ISO 8601 UTC timestamp. |
| `asOf` | `YYYY-MM-DD` date the manual value is stated as of. |
| `value` | Single-line plain text, 1-40 characters. |
| `label` | Optional single-line plain text, 0-40 characters. |
| `note` | Optional plain text, 0-200 characters; newlines and tabs allowed. |

Doughcon is an informal, manually maintained creator indicator. The dashboard labels it `MANUAL` with `AS OF <date>` and never presents it as live, official, verified or predictive. If the file is unreachable it shows a cached manual value marked `STALE` or a bundled fallback labeled `SAMPLE`/`OFFLINE`.
