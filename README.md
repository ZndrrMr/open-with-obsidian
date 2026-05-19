# open-with-obsidian

Double-click any markdown file on macOS and have it open in Obsidian — even when the file isn't part of any Obsidian vault.

**→ [Setup instructions](docs/SETUP.md)** (under 10 minutes).

## How it works

Two components:

- **`OpenWithObsidian.app`** — a tiny native Swift macOS app that registers as a `.md` / `.markdown` / `.txt` / `.canvas` file handler in `Info.plist`. When you double-click a markdown file, the OS hands it to this app, which decides whether the file already lives in one of your Obsidian vaults. If yes, it opens the file there. If no, it symlinks the file into a hidden "scratch" vault and opens it from there.

- **`obsidian-scratch-cleanup`** — an Obsidian community plugin installed only in the hidden scratch vault. It removes the per-file symlinks when their tab closes, so the scratch vault never accumulates clutter.

## Layout

```
.
├── docs/
│   ├── SETUP.md                                                # user-facing setup
│   └── superpowers/
│       ├── specs/2026-05-18-open-with-obsidian-design.md       # design doc
│       └── plans/2026-05-18-open-with-obsidian.md              # implementation plan
├── plugin/obsidian-scratch-cleanup/                            # TypeScript Obsidian plugin
│   ├── src/                                                    # main, sidecar, cleanup, reconcile, settings, pathHash
│   └── tests/                                                  # 26 jest tests
├── scratch-vault-template/                                     # bundled .obsidian/ for the scratch vault
│   └── .obsidian/plugins/obsidian-scratch-cleanup/             # pre-built main.js ships here
└── wrapper/                                                    # Swift Package wrapper
    ├── Package.swift
    ├── Sources/OpenWithObsidianKit/                            # PathHash, ObsidianURL, VaultRegistry, VaultMatcher, ScratchVault
    ├── Sources/OpenWithObsidianApp/                            # main, AppDelegate, Opener
    ├── Tests/OpenWithObsidianKitTests/                         # 20 XCTest tests
    ├── AppResources/                                           # Info.plist, entitlements
    └── build.sh                                                # produces build/OpenWithObsidian.app
```

## Testing

```bash
# Plugin
cd plugin/obsidian-scratch-cleanup && npm test

# Wrapper
cd wrapper && swift test
```

Together: 46 tests across the two components.

## Design + plan

- [`docs/superpowers/specs/2026-05-18-open-with-obsidian-design.md`](docs/superpowers/specs/2026-05-18-open-with-obsidian-design.md)
- [`docs/superpowers/plans/2026-05-18-open-with-obsidian.md`](docs/superpowers/plans/2026-05-18-open-with-obsidian.md)
