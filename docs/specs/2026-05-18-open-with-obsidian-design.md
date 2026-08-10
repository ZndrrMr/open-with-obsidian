# open-with-obsidian — Design

**Date:** 2026-05-18
**Status:** Approved
**Target platform:** macOS (Apple Silicon + Intel)

## Goal

Let the user double-click any markdown file in macOS Finder and have it open in
Obsidian — even when the file lives outside any Obsidian vault — without
permanently polluting the user's vault list.

## User experience

1. User sets `OpenWithObsidian.app` as the default opener for `.md` files
   (and optionally `.markdown`, `.txt`, `.canvas`) in Finder.
2. From then on, double-clicking a markdown file launches Obsidian and opens
   that file in a new window (or new tab, if the appropriate vault is already
   the foreground window).
3. The user edits and saves normally. Saves go to the original file on disk.
4. When the user closes the tab/window, any temporary symlink the system
   created is cleaned up automatically.
5. No new vaults appear permanently in the Obsidian vault chooser other than a
   single hidden `ScratchVault` used for non-vault files.

## Architecture

Two components.

### 1. `OpenWithObsidian.app` — native macOS Swift app

- Built as an Xcode project under `wrapper/OpenWithObsidian/`.
- `Info.plist` declares it as a viewer/editor for the document types listed
  under "File types" below, so macOS Launch Services lists it under
  "Open With…" and lets the user pick it as the default handler.
- Subscribes to `NSApplicationDelegate.application(_:open:)` to receive file
  open events from Finder, Spotlight, `open` CLI, etc.
- Has no visible window. Runs only long enough to dispatch the file, then
  terminates.

Responsibilities:

1. Read `~/Library/Application Support/obsidian/obsidian.json` to enumerate
   registered Obsidian vaults.
2. If the incoming file's canonical path is inside a registered vault, build
   an `obsidian://open?vault=<name>&file=<rel>` URL and call
   `NSWorkspace.shared.open(_:)` on it. Done.
3. Otherwise: ensure the scratch vault exists and is registered, create a
   per-file symlink folder inside it, record a sidecar mapping, then open
   the symlinked path in Obsidian.

### 2. `obsidian-scratch-cleanup` — Obsidian community plugin

- Lives at `plugin/obsidian-scratch-cleanup/` with a normal Obsidian
  TypeScript plugin layout (`manifest.json`, `main.ts`, `esbuild.config.mjs`,
  `package.json`).
- Activates only inside the scratch vault. Doesn't interfere with the user's
  primary vaults — it isn't installed there.

Responsibilities:

1. On `workspace` leaf close, identify whether the closed leaf was viewing a
   file inside a hash subfolder (`<hash>/...`). If so, look up the matching
   sidecar in `.openwith/<hash>.json`, then delete the hash subfolder and
   the sidecar.
2. On plugin load, scan `.openwith/` for sidecars whose matching hash folder
   either no longer has any open leaves, or whose symlink target no longer
   exists on disk. Clean those up too.
3. Expose a command "Open With Obsidian: clean stale entries" that runs the
   same reconciliation on demand.
4. Settings panel with one toggle (auto-clean on close) and one button
   (run cleanup now). Vault location is fixed (the vault hosting the plugin).

## Scratch vault layout

```
~/Library/Application Support/OpenWithObsidian/ScratchVault/
├── .obsidian/
│   ├── app.json
│   ├── community-plugins.json     # enables obsidian-scratch-cleanup
│   └── plugins/
│       └── obsidian-scratch-cleanup/
│           ├── manifest.json
│           ├── main.js
│           └── styles.css         # (if any)
├── .openwith/                     # our metadata; hidden from Obsidian tree
│   ├── <hash1>.json
│   └── <hash2>.json
├── <hash1>/
│   └── report.md → /Users/zndrr/Desktop/report.md
└── <hash2>/
    └── ideas.markdown → /Users/zndrr/Downloads/ideas.markdown
```

- Vault root: `~/Library/Application Support/OpenWithObsidian/ScratchVault/`.
  Lives under Application Support so it doesn't appear in Finder sidebars
  but Obsidian can read it.
- `.openwith/` is added to `.obsidian/app.json` `userIgnoreFilters` so it
  stays out of file explorer / quick switcher.
- Hashes are the first 12 hex chars of SHA-256 of the absolute canonical
  source path. Stable across opens of the same file.
- Each sidecar JSON: `{ "source": "<absolute path>", "openedAt": <unix> }`.

## Vault detection logic (wrapper)

Given an input file path P:

1. Resolve P to its canonical absolute path (follow symlinks via
   `URL.resolvingSymlinksInPath`).
2. Read `obsidian.json`. For each registered vault, resolve its `path` to
   canonical absolute form.
3. If canonical(P) starts with canonical(vault)/ for some vault, choose
   that vault. Compute the relative path. Build:
   `obsidian://open?vault=<urlencoded vault name>&file=<urlencoded rel path>`
   The vault "name" is the basename of the vault path. Open it.
4. Otherwise, route through scratch vault flow.

Edge cases:

- Multiple matching vaults: prefer the longest path match (most specific).
- Vault registered but path no longer exists on disk: skip during matching.
- File is the scratch vault itself or inside it: treat as a scratch-vault
  open (use existing hash folder if found, otherwise create new).

## Scratch vault flow (wrapper)

1. `scratchVault = ~/Library/Application Support/OpenWithObsidian/ScratchVault/`
2. If the directory doesn't exist:
   a. Create it.
   b. Copy bundled `scratch-vault-template/` contents into it (this brings
      the cleanup plugin pre-installed and pre-enabled).
   c. Add an entry to `obsidian.json` with a new 16-hex-char ID, path =
      scratchVault path, `ts` = now.
3. Compute `hash = sha256(canonical(P)).hex[:12]`.
4. `entryDir = scratchVault/<hash>/`
5. `symlink = entryDir/<basename(P)>`
6. If `entryDir` exists and `symlink` exists and resolves to canonical(P):
   reuse. Otherwise: ensure `entryDir` exists, create symlink (replacing
   if pointing elsewhere — name conflict only happens if file at same
   path was deleted and a new file with same name moved in).
7. Write `scratchVault/.openwith/<hash>.json` with `source` and `openedAt`.
8. Build URL: `obsidian://open?vault=ScratchVault&file=<hash>/<basename>`.
   URL-encode `<basename>` (spaces, unicode, etc.).
9. `NSWorkspace.shared.open(URL(string: ...)!)`.
10. Exit.

## Cleanup plugin internals

State held in memory:

- `Map<leafId, { hash, sourcePath }>` populated as leaves open onto
  symlinks inside the vault.

Event handlers:

- `workspace.on("file-open")`: when a markdown view opens a file at
  `<hash>/...`, register the mapping if the hash has a corresponding
  sidecar.
- `workspace.on("layout-change")` or use `WorkspaceLeaf.onunload`: detect
  leaf close. When a leaf for a tracked file closes and no other open leaf
  in the workspace references the same hash folder, run cleanup for that
  hash:
  1. Remove the symlink at `<hash>/<basename>`.
  2. Remove the `<hash>/` directory if empty.
  3. Remove `.openwith/<hash>.json`.

Startup reconciliation (`onload`):

- List `.openwith/`. For each `<hash>.json`:
  1. Check the symlink at `<hash>/<basename>` exists and is a symlink.
     If not, treat as orphan — remove the directory and sidecar.
  2. Check the symlink target exists. If it doesn't, treat as orphan
     (configurable; default = clean up).
  3. Check whether any open leaf in `workspace` currently references a
     file inside `<hash>/`. If not, clean up.

Command palette command: `Open With Obsidian: Clean stale scratch entries`
runs the same reconciliation on demand.

Settings:

- `autoCleanOnClose: boolean` (default true)
- `cleanBrokenSymlinks: boolean` (default true)

## File types

`Info.plist` `CFBundleDocumentTypes` entries for:

| Extension   | UTI                       | Role   |
| ----------- | ------------------------- | ------ |
| `.md`       | `net.daringfireball.markdown` | Editor |
| `.markdown` | `net.daringfireball.markdown` | Editor |
| `.txt`      | `public.plain-text`       | Editor |
| `.canvas`   | (custom: `md.obsidian.canvas`) | Editor |

The standard `net.daringfireball.markdown` UTI is the de-facto markdown UTI
on macOS.

## Error handling

Wrapper:

- `obsidian.json` missing or unreadable → fall back to scratch vault flow
  (treats as "no registered vaults").
- Scratch vault bootstrap fails (permissions etc.) → log to syslog via
  `os_log`, show a single `NSAlert`, exit non-zero.
- `NSWorkspace.shared.open` returns false → log + alert.
- Input file doesn't exist → log + alert, exit.

Plugin:

- Symlink removal fails → log to console, leave the sidecar (next startup
  reconciliation will retry).
- Sidecar JSON unparseable → delete it.

No interactive prompts. Failures either succeed silently or show one alert.

## YAGNI / explicitly out of scope

- Code signing & notarization (user builds locally; can be added when
  distributing).
- App Store / DMG packaging.
- Auto-updater.
- Multi-user / iCloud sync of scratch vault.
- Windows or Linux support.
- A wrapper GUI.
- Configurable scratch vault location in the wrapper (plugin can show it
  read-only; not a user-facing knob in v1).
- File extensions beyond the four listed above.

## Testing approach

Wrapper unit-testable bits (Swift):

- Vault detection: feed synthetic `obsidian.json` + path, assert chosen
  vault and relative path, including longest-match tiebreaker and
  non-match fallback.
- URL construction: assert correct percent-encoding for spaces, unicode,
  and reserved characters in filenames and vault names.
- Hash computation: stable hex slice of SHA-256.

Plugin unit-testable bits (TypeScript, via Jest or equivalent — see plan):

- Sidecar parse/write roundtrip.
- Reconciliation logic with mocked filesystem.

Manual end-to-end matrix (documented in README):

1. File outside any vault → opens in new ScratchVault window; closing tab
   removes symlink and sidecar.
2. File inside an open vault → opens as new tab in that vault.
3. File inside a registered but unopened vault → opens new window for that
   vault, file selected.
4. Same file opened twice → second open focuses existing leaf, no
   duplicate symlink.
5. Filename with spaces/unicode → opens correctly.
6. Quit Obsidian without closing the tab, relaunch → reconciliation
   removes orphan on plugin load.
7. Source file deleted while symlink-vault open → cleanup happens on next
   reconciliation.

## Implementation phases (informs the plan)

1. Repo bootstrap (git, README skeleton, gitignore, license).
2. Scratch vault template directory.
3. Plugin scaffolding (manifest, package.json, esbuild, tsconfig).
4. Plugin: sidecar I/O + hash module.
5. Plugin: leaf-close cleanup.
6. Plugin: startup reconciliation + manual command.
7. Plugin: settings tab.
8. Plugin: build pipeline + ship `main.js` into scratch-vault-template.
9. Swift wrapper Xcode project scaffolding.
10. Wrapper: vault detection module.
11. Wrapper: scratch vault bootstrap.
12. Wrapper: symlink + URL launch.
13. Wrapper: `AppDelegate` + Info.plist UTI declarations.
14. Build & install README with the user's last-mile checklist.
