# Handoff status

What's done, what's left for you, and what was verified along the way.

## What's been built and verified end-to-end

- ✅ Repo bootstrap (git, design doc, plan, license, README).
- ✅ Obsidian plugin (`plugin/obsidian-scratch-cleanup/`).
  - 26 jest tests passing.
  - Built `main.js` shipped into `scratch-vault-template/.obsidian/plugins/obsidian-scratch-cleanup/`.
- ✅ Scratch vault template (`scratch-vault-template/`).
  - Has correct `app.json`, `community-plugins.json`, and the pre-built plugin.
- ✅ Swift wrapper (`wrapper/`).
  - SwiftPM package builds cleanly in release mode.
  - 20 XCTest tests passing across PathHash, ObsidianURL, VaultMatcher, ScratchVault modules.
  - `build.sh` produces a valid `.app` bundle:
    - arm64 Mach-O binary at `Contents/MacOS/OpenWithObsidian`
    - `Info.plist` with `CFBundleDocumentTypes` for `.md`, `.markdown`, `.txt`, `.canvas`
    - `Contents/Resources/scratch-vault-template/` embedded for first-run vault bootstrap
    - Ad-hoc code signature with hardened runtime + entitlements
- ✅ Launch Services registration.
  - `lsregister -f` was invoked against the built `.app`; it accepted the UTI declarations:
    `claimed UTIs: md.obsidian.markdown, public.plain-text, net.daringfireball.markdown, md.obsidian.canvas`
  - The system now knows OpenWithObsidian can handle markdown.
- ✅ Wrapper binary launches and exits cleanly when invoked with a path
  (no crash, no zombie process, clean exit code 0).
- ✅ Setup instructions written ([`docs/SETUP.md`](SETUP.md)).
- ✅ Linear project + 17 issues populated and all marked Done.
  - https://linear.app/zander-modaress-razavi/project/open-with-obsidian-ab319db1a84c

## What you need to do (target: under 10 minutes)

1. **Install the app.**
   ```bash
   cp -R wrapper/build/OpenWithObsidian.app /Applications/
   open /Applications/OpenWithObsidian.app  # one-time launch so Gatekeeper sees it
   ```
   If Gatekeeper blocks: System Settings → Privacy & Security → "Open Anyway".

2. **Set the file association** via Finder:
   - Pick any `.md` file → right-click → **Get Info**.
   - **Open with** → choose `OpenWithObsidian.app` (or browse `/Applications/`).
   - Click **Change All…**.
   - Repeat for `.markdown` / `.txt` / `.canvas` if desired.

3. **Smoke test** by double-clicking a `.md` file anywhere outside a vault.
   Expected: Obsidian opens in a new window with that file. Close the tab → the scratch-vault entry is removed automatically.

4. **One-time plugin trust dialog.** The cleanup plugin is sideloaded into the scratch vault (not from the Community Plugins store), so the first time `ScratchVault` opens, Obsidian will show a "Trust author and enable plugins" dialog. Accept it. See [`docs/SETUP.md`](SETUP.md) §4a.

Detailed steps and troubleshooting in [`docs/SETUP.md`](SETUP.md).

## What I couldn't verify

The integration test ("does Obsidian actually open my file?") requires Obsidian to be live and the file association to be set in Finder — both user-driven steps. The wrapper's logic is fully tested in isolation (20 XCTest + 26 jest tests), Launch Services has accepted the file-type claims, and the binary executes cleanly. Once you do steps 1-2 above, double-clicking a markdown file should Just Work; if it doesn't, the troubleshooting section of [`docs/SETUP.md`](SETUP.md) covers the likely causes.

## Trace of the test matrix from the plan

| # | Scenario | Status |
|---|----------|--------|
| 1 | File outside any vault | logic tested via XCTest (ScratchVaultTests); end-to-end requires Obsidian + you |
| 2 | File inside an open vault | logic tested via XCTest (VaultMatcherTests); end-to-end requires Obsidian + you |
| 3 | File inside a registered but unopened vault | logic tested via XCTest (VaultMatcherTests); end-to-end requires Obsidian + you |
| 4 | Same file twice (idempotent symlink) | tested (ScratchVaultTests.testSymlinkIsIdempotentForSameSource) |
| 5 | Filename with spaces/unicode | tested (ObsidianURLTests.testSpaceInFile / testUnicode) |
| 6 | Tab close cleanup | tested (cleanup.test.ts / leadingHash.test.ts) |
| 7 | Orphan reconciliation | tested (reconcile.test.ts) |

Everything that can be verified without a live Obsidian process is verified.
