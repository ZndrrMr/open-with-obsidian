# Setting up open-with-obsidian

Estimated time: **under 10 minutes**, most of which is the first Swift build.

The repo ships with a pre-built plugin (`scratch-vault-template/.obsidian/plugins/obsidian-scratch-cleanup/main.js`) so you only have to build the macOS wrapper app yourself.

## Prerequisites

- macOS 12 (Monterey) or later.
- **Xcode Command Line Tools** (`xcode-select --install`). Full Xcode is fine but not required.
- **Obsidian** installed and launched at least once (so `~/Library/Application Support/obsidian/obsidian.json` exists).

You do not need Node.js unless you want to rebuild the plugin.

## 1. Build `OpenWithObsidian.app`

From the repo root:

```bash
cd wrapper
./build.sh release
```

This calls `swift build -c release` and assembles the `.app` bundle. First build is slow (~30 s); subsequent builds are nearly instant. The output lands at:

```
wrapper/build/OpenWithObsidian.app
```

## 2. Install the app

```bash
cp -R wrapper/build/OpenWithObsidian.app /Applications/
```

Then **launch it once from Finder** so macOS registers its UTI declarations with Launch Services:

```bash
open /Applications/OpenWithObsidian.app
```

The app has no UI; it just exits after about 1.5 seconds. That's correct.

If Gatekeeper blocks the first launch ("`OpenWithObsidian.app cannot be opened because it is from an unidentified developer`"), open **System Settings → Privacy & Security → Security** and click **Open Anyway** for OpenWithObsidian. Then re-run `open /Applications/OpenWithObsidian.app`.

## 3. Set as default opener for markdown files

This is the only step where Finder is required.

1. In Finder, pick any `.md` file (or create one: `touch ~/Desktop/test.md`).
2. Right-click → **Get Info**.
3. Expand the **Open with** section.
4. From the dropdown, pick `OpenWithObsidian.app`. If it isn't listed, choose **Other…** and navigate to `/Applications/OpenWithObsidian.app` — set the *Enable* filter to **All Applications** if it appears greyed out.
5. Click **Change All…** and confirm.

Repeat for `.markdown`, `.txt`, and/or `.canvas` if you want those to open through Obsidian too.

## 4. Smoke test

```bash
echo "# hello from open-with-obsidian" > /tmp/owo-smoke.md
open /tmp/owo-smoke.md
```

Expected:
- Obsidian launches (or focuses) and shows the file in a new window backed by a hidden `ScratchVault`.
- After you close that tab, the per-file symlink and sidecar in the scratch vault are removed automatically.

> **If the first attempt errors with "Unable to find a vault for the URL"** — Obsidian was already running when the wrapper added `ScratchVault` to its registry, and Obsidian caches the registered-vault list in memory at startup. Cmd-Q to fully quit Obsidian and try again. After that one-time restart, the vault is permanently registered and every subsequent open works without a restart.

### 4a. First-run plugin trust (one time only)

The cleanup plugin is sideloaded into the scratch vault — it is **not** distributed through the Obsidian Community Plugins store. The first time `ScratchVault` opens, Obsidian will show a "**Trust author and enable plugins**" dialog because the vault contains a community plugin it hasn't seen before. Click through it:

1. Settings (cog icon) → **Community plugins**.
2. If you see a "Turn on community plugins" / "Trust author and enable" prompt, accept it.
3. Confirm `Open With Obsidian — Scratch Cleanup` is listed under **Installed plugins** and toggled **on**.

This is a one-time security gate that Obsidian enforces for any community plugin not installed through its marketplace. After you accept it once, the plugin auto-loads on every future scratch-vault open.

If the plugin doesn't appear cleaning up symlinks after you close a tab, check this first — it almost certainly means the trust dialog wasn't accepted yet.

## How it decides what to do

When you open a markdown file via the wrapper:

1. The wrapper reads `~/Library/Application Support/obsidian/obsidian.json` to find your registered vaults.
2. If the file lives **inside** one of those vaults, it's opened directly in that vault (new tab if the vault is the currently open window, new window otherwise).
3. If the file lives **outside** any vault, the wrapper symlinks it into a hidden vault at `~/Library/Application Support/OpenWithObsidian/ScratchVault/<hash>/<filename>` and opens it from there. Saves go through the symlink to the original file. When you close the tab, the cleanup plugin removes the symlink so the scratch vault never accumulates clutter.

## Troubleshooting

### Obsidian doesn't launch / opens but no file shown

Check the wrapper's log output:

```bash
log stream --predicate 'subsystem == "com.openwithobsidian.app"' --level debug
```

Then open a file. Look for messages like:
- `opening in existing vault: obsidian://...`
- `opening in scratch vault: obsidian://...`
- `file does not exist: ...`
- `scratch flow failed: ...`

### Files keep opening in TextEdit / VS Code instead

Gatekeeper may not have registered the UTI declarations yet. Try:

```bash
# Force Launch Services to rescan the .app
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister \
    -f /Applications/OpenWithObsidian.app

# Confirm it's listed as a handler for .md
mdls -name kMDItemContentTypeTree ~/Desktop/test.md
```

Then redo step 3 (Get Info → Open with → Change All).

### Symlinks pile up in the scratch vault

Make sure the cleanup plugin is enabled in the scratch vault:

1. Open Obsidian → switch to **ScratchVault** (it should appear in the vault chooser).
2. Settings → Community plugins.
3. If "Open With Obsidian — Scratch Cleanup" is listed but disabled, enable it.

The plugin only runs while the scratch vault is open in Obsidian. To force a one-off cleanup, open the scratch vault and run the command **Open With Obsidian: Clean stale scratch entries** from the command palette.

### The scratch vault never appears in Obsidian's vault chooser

The wrapper registers it the first time you open a non-vault file. If for some reason that didn't happen, you can add it manually:

```bash
mkdir -p ~/Library/Application\ Support/OpenWithObsidian/ScratchVault
cp -R wrapper/build/OpenWithObsidian.app/Contents/Resources/scratch-vault-template/.obsidian \
      ~/Library/Application\ Support/OpenWithObsidian/ScratchVault/
```

Then in Obsidian, **Open** → **Open folder as vault** → pick `~/Library/Application Support/OpenWithObsidian/ScratchVault/`.

## (Optional) Rebuild the cleanup plugin

If you want to modify the plugin:

```bash
cd plugin/obsidian-scratch-cleanup
npm install                       # first time only
npm run build
cp main.js manifest.json \
    ~/Library/Application\ Support/OpenWithObsidian/ScratchVault/.obsidian/plugins/obsidian-scratch-cleanup/
```

Then in Obsidian (with the scratch vault open): **Settings → Community plugins** → toggle the plugin off and back on.

## (Optional) Open in Xcode

The Swift code lives in a Swift Package; open it in Xcode with:

```bash
open wrapper/Package.swift
```

This gives you debugger access, autocomplete, and the ability to run XCTest from within Xcode. The `build.sh` script remains the canonical way to assemble the distributable `.app` bundle.
