# Save Parser — GitHub Pages bundle

Hosts the **RPG Maker & Ren'Py Save Parser** at a public URL and makes it work **completely offline**
after the first visit (service worker + app manifest + installable PWA).

| File | Purpose |
|---|---|
| `index.html` | the whole app, with the offline runtime injected. Generated — do not hand-edit |
| `sw.js` | service worker: caches the app, serves it offline, offers an update when you redeploy |
| `manifest.webmanifest` | makes "Install / Add to Home Screen" work (standalone window, icon) |
| `offline-runtime.html` | the injected snippet (SW registration, update banner, install prompt, status pill) |
| `build.py` | regenerates `index.html` from the single-file deliverable and syncs the cache version |
| `icon-192.png`, `icon-512.png` | app icons |
| `.nojekyll` | tells GitHub Pages to serve files as-is (no Jekyll processing) |

## Deploy (5 minutes)

1. Create a **public** repo, e.g. `save-parser`. (Pages on a private repo needs a paid plan.)
2. Upload the *contents* of this `hosting/` folder to the **root** of the repo
   (drag-and-drop on github.com works; `git` also fine).
3. **Settings → Pages → Build and deployment → Source: Deploy from a branch → `main` / `/ (root)` → Save.**
4. Wait ~1 minute. The app lives at `https://<your-user>.github.io/save-parser/`
   (all paths are relative, so a project subfolder works as well as a user root site).

First visit online = it caches itself. After that it opens with **no network at all**, and Chrome/Edge
will offer to install it, Android/iOS via "Add to Home Screen".

## Updating the app

```bash
# 1. rebuild from the new single-file deliverable
python3 build.py          # rewrites index.html, syncs the VERSION in sw.js

# 2. commit + push
git add -A && git commit -m "new build" && git push
```

Open tabs show **"A newer build of the Save Parser is ready → Reload"**; the old cache is deleted after
the new one activates. Nothing is ever swapped underneath an open session.

## What works where

| Capability | GitHub Pages (https) | `file://` download | Arena preview iframe |
|---|---|---|---|
| Parse / compare / re-encode saves | ✅ | ✅ | ✅ |
| Opens with no connection | ✅ after one visit | ✅ (it's a local file) | ❌ |
| Remember recent files & folders (IndexedDB) | ✅ | ❌ | ❌ |
| Install as an app | ✅ | ❌ | ❌ |

## Privacy

Everything runs in the browser. The service worker only caches this page's own three files from its own
origin — no third-party requests, no analytics, no uploads. Save files you open never leave the machine.

## Deploying into a subdirectory of an existing user site

If you already publish at `stoltzld.github.io` (a `<user>.github.io` repo), this app is designed to drop
straight into a subfolder — **all paths inside it are relative**, so nothing breaks at any depth.

```bash
cd ~/code/stoltzld.github.io          # your existing clone
mkdir -p save-parser
cp -r /path/to/hosting/* save-parser/
touch .nojekyll                       # at the REPO ROOT, not inside save-parser/
git add save-parser .nojekyll
git commit -m "Add Save Parser at /save-parser/"
git push
```

Or use the helper (copies, stages, and optionally commits + pushes):

```bash
./deploy-to-subdir.sh ~/code/stoltzld.github.io            # -> save-parser/
./deploy-to-subdir.sh ~/code/stoltzld.github.io saves --push   # -> saves/, then push
```

Result: `https://stoltzld.github.io/save-parser/`

### Things that matter with a subdirectory

| Item | Why |
|---|---|
| Use the **trailing slash** (`/save-parser/`) | `…/save-parser` redirects to `…/save-parser/`; the page works either way, but the slash is what the service worker scope is registered under |
| Do **not** put the files at the repo root *and* in a subfolder | two copies → two service workers, two caches; pick one |
| Check for an existing root service worker | if your user site already registers one at `/`, it can intercept requests outside its own scope. Ours is scoped to `/save-parser/` and won't touch the rest of your site |
| `.nojekyll` at the repo root | stops GitHub Pages running Jekyll over the repo; without it, any file or folder starting with `_` gets dropped |
| Renaming the folder | safe — the app has no absolute paths. Only `SHELL` in `sw.js` (which is relative: `./index.html`) would need editing if you also rename `index.html` |

Verified in Chromium served from `/save-parser/`: SW scope `…/save-parser/`, cache contains only
`/save-parser/`, `/save-parser/index.html`, `/save-parser/manifest.webmanifest`, a sibling path on the same
origin is **not** intercepted, and with the server shut down the app still loads, parses two saves, and diffs them.

## Notes / gotchas

- Service workers need **https:// or localhost**. GitHub Pages is https, so you're fine; `file://` cannot
  register one (the page still works, the status pill says `offline: n/a`).
- Browsers only allow one scope per origin+path; hosting this in a subfolder (`/save-parser/`) keeps it
  isolated from any other project on the same `github.io` account.
- If you rename `index.html`, update `SHELL` in `sw.js`.
- Hard-refresh (Ctrl/Cmd+Shift+R) is never required after a redeploy — the update banner handles it.
