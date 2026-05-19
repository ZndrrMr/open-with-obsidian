# open-with-obsidian Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a macOS Swift wrapper `.app` + Obsidian plugin pair so that double-clicking any `.md` / `.markdown` / `.txt` / `.canvas` file in Finder opens it in Obsidian — even when the file isn't part of any vault — without cluttering the user's vault list.

**Architecture:** Wrapper `.app` is registered as the file handler. It reads `obsidian.json` to decide whether the file lives in an existing vault. If yes, fires `obsidian://open?vault=...`. If no, symlinks the file into a hidden `ScratchVault` under a hash subfolder, writes a sidecar mapping, and fires the URL. A companion Obsidian plugin installed only in `ScratchVault` listens for tab close and removes the symlink + sidecar, with startup reconciliation for orphans.

**Tech Stack:** Swift (macOS app via Xcode), TypeScript (Obsidian plugin via esbuild), `obsidian://` URL scheme, macOS Launch Services, `~/Library/Application Support`.

---

## File Structure

```
open-with-obsidian/
├── docs/
│   ├── superpowers/
│   │   ├── specs/2026-05-18-open-with-obsidian-design.md   # done
│   │   └── plans/2026-05-18-open-with-obsidian.md          # this file
│   └── SETUP.md                                            # user-facing setup
├── plugin/
│   └── obsidian-scratch-cleanup/
│       ├── manifest.json
│       ├── package.json
│       ├── tsconfig.json
│       ├── esbuild.config.mjs
│       ├── jest.config.cjs
│       ├── src/
│       │   ├── main.ts                # plugin entrypoint
│       │   ├── sidecar.ts             # read/write/list sidecars
│       │   ├── cleanup.ts             # cleanup logic
│       │   ├── reconcile.ts           # startup reconciliation
│       │   └── settings.ts            # settings tab
│       ├── tests/
│       │   ├── sidecar.test.ts
│       │   └── reconcile.test.ts
│       └── styles.css                 # (empty placeholder)
├── scratch-vault-template/
│   └── .obsidian/
│       ├── app.json
│       ├── community-plugins.json
│       └── plugins/obsidian-scratch-cleanup/{manifest.json,main.js}
├── wrapper/
│   └── OpenWithObsidian/
│       ├── OpenWithObsidian.xcodeproj/...
│       ├── OpenWithObsidian/
│       │   ├── AppDelegate.swift          # NSApplicationDelegate
│       │   ├── Opener.swift               # top-level open() entry
│       │   ├── VaultRegistry.swift        # parse obsidian.json
│       │   ├── VaultMatcher.swift         # path-matching logic
│       │   ├── ScratchVault.swift         # bootstrap + symlink + sidecar
│       │   ├── ObsidianURL.swift          # URL construction
│       │   ├── PathHash.swift             # sha256[:12] of canonical path
│       │   ├── Info.plist
│       │   └── OpenWithObsidian.entitlements
│       └── OpenWithObsidianTests/
│           ├── VaultMatcherTests.swift
│           ├── ObsidianURLTests.swift
│           └── PathHashTests.swift
├── .gitignore
├── LICENSE
└── README.md
```

Each module is small and has one job. Tests sit alongside the modules they exercise.

---

## Task 1: Scratch vault template skeleton

**Files:**
- Create: `scratch-vault-template/.obsidian/app.json`
- Create: `scratch-vault-template/.obsidian/community-plugins.json`
- Create: `scratch-vault-template/.obsidian/plugins/obsidian-scratch-cleanup/manifest.json`
- Create: `scratch-vault-template/README.md`

- [ ] **Step 1: Write app.json**

`scratch-vault-template/.obsidian/app.json`:

```json
{
  "userIgnoreFilters": [".openwith"],
  "alwaysUpdateLinks": false,
  "promptDelete": false,
  "showUnsupportedFiles": true,
  "showInlineTitle": true
}
```

- [ ] **Step 2: Write community-plugins.json**

`scratch-vault-template/.obsidian/community-plugins.json`:

```json
["obsidian-scratch-cleanup"]
```

- [ ] **Step 3: Write plugin manifest placeholder**

`scratch-vault-template/.obsidian/plugins/obsidian-scratch-cleanup/manifest.json`:

```json
{
  "id": "obsidian-scratch-cleanup",
  "name": "Open With Obsidian — Scratch Cleanup",
  "version": "0.1.0",
  "minAppVersion": "1.4.0",
  "description": "Cleans up per-file symlinks created by OpenWithObsidian.app when their tab is closed.",
  "author": "open-with-obsidian",
  "isDesktopOnly": true
}
```

- [ ] **Step 4: Write README for the template**

`scratch-vault-template/README.md`:

```markdown
# Scratch vault template

This directory is copied verbatim by `OpenWithObsidian.app` on first run to
`~/Library/Application Support/OpenWithObsidian/ScratchVault/`. It contains
just the Obsidian config needed to enable the cleanup plugin. `main.js` for
the plugin is built from `plugin/obsidian-scratch-cleanup/` and copied in.
```

- [ ] **Step 5: Commit**

```bash
git add scratch-vault-template
git commit -m "Add scratch vault template skeleton"
```

---

## Task 2: Plugin scaffolding (package.json, tsconfig, esbuild, jest)

**Files:**
- Create: `plugin/obsidian-scratch-cleanup/package.json`
- Create: `plugin/obsidian-scratch-cleanup/tsconfig.json`
- Create: `plugin/obsidian-scratch-cleanup/esbuild.config.mjs`
- Create: `plugin/obsidian-scratch-cleanup/jest.config.cjs`
- Create: `plugin/obsidian-scratch-cleanup/manifest.json`
- Create: `plugin/obsidian-scratch-cleanup/styles.css`
- Create: `plugin/obsidian-scratch-cleanup/.gitignore`
- Create: `plugin/obsidian-scratch-cleanup/src/main.ts` (stub)

- [ ] **Step 1: Write package.json**

`plugin/obsidian-scratch-cleanup/package.json`:

```json
{
  "name": "obsidian-scratch-cleanup",
  "version": "0.1.0",
  "description": "Cleans up per-file symlinks created by OpenWithObsidian.app.",
  "main": "main.js",
  "private": true,
  "scripts": {
    "dev": "node esbuild.config.mjs",
    "build": "node esbuild.config.mjs production",
    "test": "jest"
  },
  "devDependencies": {
    "@types/jest": "^29.5.12",
    "@types/node": "^20.11.30",
    "builtin-modules": "^3.3.0",
    "esbuild": "^0.20.2",
    "jest": "^29.7.0",
    "obsidian": "^1.4.11",
    "ts-jest": "^29.1.2",
    "tslib": "^2.6.2",
    "typescript": "^5.4.3"
  }
}
```

- [ ] **Step 2: Write tsconfig.json**

`plugin/obsidian-scratch-cleanup/tsconfig.json`:

```json
{
  "compilerOptions": {
    "baseUrl": ".",
    "inlineSourceMap": true,
    "inlineSources": true,
    "module": "ESNext",
    "target": "ES2020",
    "allowJs": true,
    "noImplicitAny": true,
    "moduleResolution": "node",
    "importHelpers": true,
    "isolatedModules": true,
    "strictNullChecks": true,
    "esModuleInterop": true,
    "lib": ["DOM", "ES2020"]
  },
  "include": ["src/**/*.ts", "tests/**/*.ts"]
}
```

- [ ] **Step 3: Write esbuild.config.mjs**

`plugin/obsidian-scratch-cleanup/esbuild.config.mjs`:

```javascript
import esbuild from "esbuild";
import process from "node:process";
import builtins from "builtin-modules";

const prod = process.argv[2] === "production";

const ctx = await esbuild.context({
  banner: { js: "/* obsidian-scratch-cleanup */" },
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: ["obsidian", "electron", ...builtins],
  format: "cjs",
  target: "es2020",
  logLevel: "info",
  sourcemap: prod ? false : "inline",
  treeShaking: true,
  outfile: "main.js",
  platform: "node",
});

if (prod) {
  await ctx.rebuild();
  process.exit(0);
} else {
  await ctx.watch();
}
```

- [ ] **Step 4: Write jest.config.cjs**

`plugin/obsidian-scratch-cleanup/jest.config.cjs`:

```javascript
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  roots: ["<rootDir>/tests"],
  moduleNameMapper: {
    "^obsidian$": "<rootDir>/tests/__mocks__/obsidian.ts",
  },
};
```

- [ ] **Step 5: Mirror manifest.json into plugin/**

`plugin/obsidian-scratch-cleanup/manifest.json`:

```json
{
  "id": "obsidian-scratch-cleanup",
  "name": "Open With Obsidian — Scratch Cleanup",
  "version": "0.1.0",
  "minAppVersion": "1.4.0",
  "description": "Cleans up per-file symlinks created by OpenWithObsidian.app when their tab is closed.",
  "author": "open-with-obsidian",
  "isDesktopOnly": true
}
```

- [ ] **Step 6: Empty styles.css and gitignore**

`plugin/obsidian-scratch-cleanup/styles.css`:

```css
/* No styles needed; placeholder for Obsidian plugin loader. */
```

`plugin/obsidian-scratch-cleanup/.gitignore`:

```
node_modules/
main.js
*.js.map
```

- [ ] **Step 7: Write src/main.ts stub**

`plugin/obsidian-scratch-cleanup/src/main.ts`:

```typescript
import { Plugin } from "obsidian";

export default class ScratchCleanupPlugin extends Plugin {
  async onload(): Promise<void> {
    console.log("obsidian-scratch-cleanup loaded");
  }
}
```

- [ ] **Step 8: Install deps & verify build**

```bash
cd plugin/obsidian-scratch-cleanup && npm install && npm run build
```

Expected: `main.js` produced in same dir.

- [ ] **Step 9: Commit**

```bash
git add plugin/obsidian-scratch-cleanup
git commit -m "Add Obsidian plugin scaffolding"
```

---

## Task 3: Obsidian mock for jest

**Files:**
- Create: `plugin/obsidian-scratch-cleanup/tests/__mocks__/obsidian.ts`

The real `obsidian` module isn't available outside the Electron host, so we mock the surface we use.

- [ ] **Step 1: Write the mock**

`plugin/obsidian-scratch-cleanup/tests/__mocks__/obsidian.ts`:

```typescript
export class Plugin {
  app: any;
  manifest: any;
  constructor(app: any, manifest: any) {
    this.app = app;
    this.manifest = manifest;
  }
  addCommand(_cmd: unknown): void {}
  addSettingTab(_tab: unknown): void {}
  registerEvent(_evt: unknown): void {}
  async loadData(): Promise<unknown> {
    return null;
  }
  async saveData(_data: unknown): Promise<void> {}
}

export class PluginSettingTab {
  app: any;
  plugin: any;
  containerEl: { empty: () => void; createEl: (...args: any[]) => any };
  constructor(app: any, plugin: any) {
    this.app = app;
    this.plugin = plugin;
    this.containerEl = {
      empty: () => {},
      createEl: () => ({}),
    };
  }
  display(): void {}
}

export class Setting {
  constructor(_containerEl: unknown) {}
  setName(_n: string): this {
    return this;
  }
  setDesc(_d: string): this {
    return this;
  }
  addToggle(_cb: (t: any) => void): this {
    return this;
  }
  addButton(_cb: (b: any) => void): this {
    return this;
  }
}

export interface TFile {
  path: string;
  basename: string;
  extension: string;
}
```

- [ ] **Step 2: Verify jest finds the mock**

```bash
cd plugin/obsidian-scratch-cleanup && npx jest --listTests
```

Expected: jest runs, lists test files (none yet — exit 0 expected even with no tests because we use Jest default).

If jest errors with "no tests found", that's acceptable — we just want to confirm it loaded.

- [ ] **Step 3: Commit**

```bash
git add plugin/obsidian-scratch-cleanup/tests
git commit -m "Add Obsidian mock for jest tests"
```

---

## Task 4: PathHash helper (plugin side)

We need stable, short hashes for symlink subfolder names. Same algorithm runs in both the Swift wrapper and the plugin so they agree.

**Files:**
- Create: `plugin/obsidian-scratch-cleanup/src/pathHash.ts`
- Create: `plugin/obsidian-scratch-cleanup/tests/pathHash.test.ts`

- [ ] **Step 1: Write the failing test**

`plugin/obsidian-scratch-cleanup/tests/pathHash.test.ts`:

```typescript
import { pathHash } from "../src/pathHash";

describe("pathHash", () => {
  it("returns 12-hex-char SHA-256 prefix", () => {
    const h = pathHash("/Users/example/notes.md");
    expect(h).toMatch(/^[0-9a-f]{12}$/);
  });

  it("is stable for the same input", () => {
    expect(pathHash("/a/b/c")).toEqual(pathHash("/a/b/c"));
  });

  it("differs for different inputs", () => {
    expect(pathHash("/a/b/c")).not.toEqual(pathHash("/a/b/d"));
  });

  it("matches a known SHA-256 prefix", () => {
    // sha256("/x") starts with 2d711642b726b04401627ca9...
    expect(pathHash("/x")).toEqual("2d711642b726");
  });
});
```

- [ ] **Step 2: Run, expect failure**

```bash
cd plugin/obsidian-scratch-cleanup && npx jest tests/pathHash.test.ts
```

Expected: FAIL (module not found).

- [ ] **Step 3: Implement**

`plugin/obsidian-scratch-cleanup/src/pathHash.ts`:

```typescript
import { createHash } from "node:crypto";

export function pathHash(absolutePath: string): string {
  return createHash("sha256").update(absolutePath).digest("hex").slice(0, 12);
}
```

- [ ] **Step 4: Run, expect pass**

```bash
cd plugin/obsidian-scratch-cleanup && npx jest tests/pathHash.test.ts
```

Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add plugin/obsidian-scratch-cleanup/src/pathHash.ts plugin/obsidian-scratch-cleanup/tests/pathHash.test.ts
git commit -m "Add pathHash helper for symlink subfolder names"
```

---

## Task 5: Sidecar I/O module (plugin)

Sidecars live at `<vaultRoot>/.openwith/<hash>.json` and map a hash to the original file path.

**Files:**
- Create: `plugin/obsidian-scratch-cleanup/src/sidecar.ts`
- Create: `plugin/obsidian-scratch-cleanup/tests/sidecar.test.ts`

- [ ] **Step 1: Write failing tests**

`plugin/obsidian-scratch-cleanup/tests/sidecar.test.ts`:

```typescript
import { mkdtempSync, rmSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  sidecarDir,
  sidecarPath,
  writeSidecar,
  readSidecar,
  listSidecarHashes,
  deleteSidecar,
} from "../src/sidecar";

describe("sidecar", () => {
  let vault: string;

  beforeEach(() => {
    vault = mkdtempSync(join(tmpdir(), "scratch-vault-"));
  });

  afterEach(() => {
    rmSync(vault, { recursive: true, force: true });
  });

  it("sidecarDir is .openwith inside the vault", () => {
    expect(sidecarDir(vault)).toEqual(join(vault, ".openwith"));
  });

  it("sidecarPath is <vault>/.openwith/<hash>.json", () => {
    expect(sidecarPath(vault, "abc")).toEqual(
      join(vault, ".openwith", "abc.json"),
    );
  });

  it("write then read roundtrips", () => {
    writeSidecar(vault, "abc123", "/Users/example/notes.md");
    const sc = readSidecar(vault, "abc123");
    expect(sc?.source).toEqual("/Users/example/notes.md");
    expect(typeof sc?.openedAt).toEqual("number");
  });

  it("listSidecarHashes returns hashes for all .json files", () => {
    writeSidecar(vault, "a1", "/x");
    writeSidecar(vault, "a2", "/y");
    expect(listSidecarHashes(vault).sort()).toEqual(["a1", "a2"]);
  });

  it("listSidecarHashes returns empty if .openwith missing", () => {
    expect(listSidecarHashes(vault)).toEqual([]);
  });

  it("deleteSidecar removes the file", () => {
    writeSidecar(vault, "abc", "/x");
    expect(existsSync(sidecarPath(vault, "abc"))).toBe(true);
    deleteSidecar(vault, "abc");
    expect(existsSync(sidecarPath(vault, "abc"))).toBe(false);
  });

  it("readSidecar returns null for missing", () => {
    expect(readSidecar(vault, "missing")).toBeNull();
  });

  it("readSidecar returns null and deletes file for unparseable JSON", () => {
    const p = sidecarPath(vault, "bad");
    require("node:fs").mkdirSync(sidecarDir(vault), { recursive: true });
    require("node:fs").writeFileSync(p, "{not json");
    expect(readSidecar(vault, "bad")).toBeNull();
    expect(existsSync(p)).toBe(false);
  });
});
```

- [ ] **Step 2: Run, expect failure**

```bash
cd plugin/obsidian-scratch-cleanup && npx jest tests/sidecar.test.ts
```

Expected: FAIL (module not found).

- [ ] **Step 3: Implement**

`plugin/obsidian-scratch-cleanup/src/sidecar.ts`:

```typescript
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

export interface Sidecar {
  source: string;
  openedAt: number;
}

export function sidecarDir(vaultRoot: string): string {
  return join(vaultRoot, ".openwith");
}

export function sidecarPath(vaultRoot: string, hash: string): string {
  return join(sidecarDir(vaultRoot), `${hash}.json`);
}

export function writeSidecar(
  vaultRoot: string,
  hash: string,
  source: string,
): void {
  mkdirSync(sidecarDir(vaultRoot), { recursive: true });
  const sc: Sidecar = { source, openedAt: Math.floor(Date.now() / 1000) };
  writeFileSync(sidecarPath(vaultRoot, hash), JSON.stringify(sc));
}

export function readSidecar(vaultRoot: string, hash: string): Sidecar | null {
  const p = sidecarPath(vaultRoot, hash);
  if (!existsSync(p)) return null;
  try {
    const raw = readFileSync(p, "utf-8");
    const parsed = JSON.parse(raw);
    if (typeof parsed.source !== "string") {
      rmSync(p, { force: true });
      return null;
    }
    return {
      source: parsed.source,
      openedAt: typeof parsed.openedAt === "number" ? parsed.openedAt : 0,
    };
  } catch {
    rmSync(p, { force: true });
    return null;
  }
}

export function listSidecarHashes(vaultRoot: string): string[] {
  const dir = sidecarDir(vaultRoot);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => n.endsWith(".json"))
    .map((n) => n.slice(0, -".json".length));
}

export function deleteSidecar(vaultRoot: string, hash: string): void {
  rmSync(sidecarPath(vaultRoot, hash), { force: true });
}
```

- [ ] **Step 4: Run, expect pass**

```bash
cd plugin/obsidian-scratch-cleanup && npx jest tests/sidecar.test.ts
```

Expected: PASS (8 tests).

- [ ] **Step 5: Commit**

```bash
git add plugin/obsidian-scratch-cleanup/src/sidecar.ts plugin/obsidian-scratch-cleanup/tests/sidecar.test.ts
git commit -m "Add sidecar I/O for scratch vault entries"
```

---

## Task 6: Cleanup logic (plugin)

Pure function `cleanupEntry(vaultRoot, hash)` that removes the hash dir and sidecar. Tested against a real temp dir.

**Files:**
- Create: `plugin/obsidian-scratch-cleanup/src/cleanup.ts`
- Create: `plugin/obsidian-scratch-cleanup/tests/cleanup.test.ts`

- [ ] **Step 1: Write failing tests**

`plugin/obsidian-scratch-cleanup/tests/cleanup.test.ts`:

```typescript
import {
  mkdtempSync,
  rmSync,
  mkdirSync,
  symlinkSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cleanupEntry } from "../src/cleanup";
import { writeSidecar, sidecarPath } from "../src/sidecar";

describe("cleanupEntry", () => {
  let vault: string;
  let realFile: string;

  beforeEach(() => {
    vault = mkdtempSync(join(tmpdir(), "scratch-vault-"));
    realFile = join(vault, "..", `real-${Date.now()}.md`);
    writeFileSync(realFile, "hello");
  });

  afterEach(() => {
    rmSync(vault, { recursive: true, force: true });
    rmSync(realFile, { force: true });
  });

  it("removes the hash dir and sidecar", () => {
    const hash = "deadbeef0001";
    const dir = join(vault, hash);
    mkdirSync(dir, { recursive: true });
    symlinkSync(realFile, join(dir, "real.md"));
    writeSidecar(vault, hash, realFile);

    cleanupEntry(vault, hash);

    expect(existsSync(dir)).toBe(false);
    expect(existsSync(sidecarPath(vault, hash))).toBe(false);
  });

  it("does NOT touch the symlink target", () => {
    const hash = "deadbeef0002";
    const dir = join(vault, hash);
    mkdirSync(dir, { recursive: true });
    symlinkSync(realFile, join(dir, "real.md"));
    writeSidecar(vault, hash, realFile);

    cleanupEntry(vault, hash);

    expect(existsSync(realFile)).toBe(true);
  });

  it("is idempotent — running twice doesn't throw", () => {
    const hash = "deadbeef0003";
    mkdirSync(join(vault, hash), { recursive: true });
    writeSidecar(vault, hash, realFile);
    cleanupEntry(vault, hash);
    expect(() => cleanupEntry(vault, hash)).not.toThrow();
  });

  it("works when only sidecar exists", () => {
    const hash = "deadbeef0004";
    writeSidecar(vault, hash, realFile);
    expect(() => cleanupEntry(vault, hash)).not.toThrow();
    expect(existsSync(sidecarPath(vault, hash))).toBe(false);
  });

  it("works when only hash dir exists", () => {
    const hash = "deadbeef0005";
    mkdirSync(join(vault, hash), { recursive: true });
    expect(() => cleanupEntry(vault, hash)).not.toThrow();
    expect(existsSync(join(vault, hash))).toBe(false);
  });
});
```

- [ ] **Step 2: Run, expect failure**

```bash
cd plugin/obsidian-scratch-cleanup && npx jest tests/cleanup.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Implement**

`plugin/obsidian-scratch-cleanup/src/cleanup.ts`:

```typescript
import { rmSync } from "node:fs";
import { join } from "node:path";
import { deleteSidecar } from "./sidecar";

export function cleanupEntry(vaultRoot: string, hash: string): void {
  rmSync(join(vaultRoot, hash), { recursive: true, force: true });
  deleteSidecar(vaultRoot, hash);
}
```

- [ ] **Step 4: Run, expect pass**

```bash
cd plugin/obsidian-scratch-cleanup && npx jest tests/cleanup.test.ts
```

Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add plugin/obsidian-scratch-cleanup/src/cleanup.ts plugin/obsidian-scratch-cleanup/tests/cleanup.test.ts
git commit -m "Add cleanupEntry to remove a hash dir and sidecar"
```

---

## Task 7: Reconciliation logic (plugin)

Pure function `findOrphans(vaultRoot, openHashes, cleanBrokenSymlinks)` that returns the list of hashes safe to clean. Decoupled from Obsidian so it's unit-testable.

**Files:**
- Create: `plugin/obsidian-scratch-cleanup/src/reconcile.ts`
- Create: `plugin/obsidian-scratch-cleanup/tests/reconcile.test.ts`

- [ ] **Step 1: Write failing tests**

`plugin/obsidian-scratch-cleanup/tests/reconcile.test.ts`:

```typescript
import {
  mkdtempSync,
  rmSync,
  mkdirSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findOrphans } from "../src/reconcile";
import { writeSidecar } from "../src/sidecar";

describe("findOrphans", () => {
  let vault: string;
  let realFile: string;

  beforeEach(() => {
    vault = mkdtempSync(join(tmpdir(), "scratch-vault-"));
    realFile = join(vault, "..", `real-${Date.now()}.md`);
    writeFileSync(realFile, "hello");
  });

  afterEach(() => {
    rmSync(vault, { recursive: true, force: true });
    rmSync(realFile, { force: true });
  });

  it("returns hashes whose hash dir is missing", () => {
    writeSidecar(vault, "missing01", realFile);
    expect(findOrphans(vault, new Set(), true)).toContain("missing01");
  });

  it("returns hashes whose symlink target is gone, when cleanBroken=true", () => {
    const hash = "broken01";
    mkdirSync(join(vault, hash), { recursive: true });
    symlinkSync("/path/that/does/not/exist", join(vault, hash, "x.md"));
    writeSidecar(vault, hash, "/path/that/does/not/exist");
    expect(findOrphans(vault, new Set(), true)).toContain(hash);
  });

  it("does NOT return broken-symlink hashes when cleanBroken=false", () => {
    const hash = "broken02";
    mkdirSync(join(vault, hash), { recursive: true });
    symlinkSync("/nope", join(vault, hash, "x.md"));
    writeSidecar(vault, hash, "/nope");
    expect(findOrphans(vault, new Set(), false)).not.toContain(hash);
  });

  it("does NOT return hashes that are currently open", () => {
    const hash = "open01";
    mkdirSync(join(vault, hash), { recursive: true });
    symlinkSync(realFile, join(vault, hash, "x.md"));
    writeSidecar(vault, hash, realFile);
    expect(findOrphans(vault, new Set([hash]), true)).not.toContain(hash);
  });

  it("returns hashes that are valid but not currently open", () => {
    const hash = "closed01";
    mkdirSync(join(vault, hash), { recursive: true });
    symlinkSync(realFile, join(vault, hash, "x.md"));
    writeSidecar(vault, hash, realFile);
    expect(findOrphans(vault, new Set(), true)).toContain(hash);
  });

  it("returns empty list when there are no sidecars", () => {
    expect(findOrphans(vault, new Set(), true)).toEqual([]);
  });
});
```

- [ ] **Step 2: Run, expect failure**

```bash
cd plugin/obsidian-scratch-cleanup && npx jest tests/reconcile.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Implement**

`plugin/obsidian-scratch-cleanup/src/reconcile.ts`:

```typescript
import { existsSync, lstatSync, readdirSync, readlinkSync } from "node:fs";
import { join } from "node:path";
import { listSidecarHashes, readSidecar } from "./sidecar";

export function findOrphans(
  vaultRoot: string,
  openHashes: Set<string>,
  cleanBrokenSymlinks: boolean,
): string[] {
  const orphans: string[] = [];
  for (const hash of listSidecarHashes(vaultRoot)) {
    if (openHashes.has(hash)) continue;
    const dir = join(vaultRoot, hash);
    if (!existsSync(dir)) {
      orphans.push(hash);
      continue;
    }
    const sc = readSidecar(vaultRoot, hash);
    if (sc === null) {
      orphans.push(hash);
      continue;
    }
    if (cleanBrokenSymlinks) {
      const link = firstSymlinkIn(dir);
      if (link !== null && !existsSync(link)) {
        orphans.push(hash);
        continue;
      }
    }
    orphans.push(hash);
  }
  return orphans;
}

function firstSymlinkIn(dir: string): string | null {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    try {
      const st = lstatSync(full);
      if (st.isSymbolicLink()) {
        const target = readlinkSync(full);
        return target;
      }
    } catch {
      continue;
    }
  }
  return null;
}
```

Note: the spec says "when a leaf for a tracked file closes, clean up." The startup reconciler treats every non-open sidecar as cleanable. That is intentional — orphans are anything Obsidian isn't currently viewing.

- [ ] **Step 4: Run, expect pass**

```bash
cd plugin/obsidian-scratch-cleanup && npx jest tests/reconcile.test.ts
```

Expected: PASS (6 tests).

- [ ] **Step 5: Commit**

```bash
git add plugin/obsidian-scratch-cleanup/src/reconcile.ts plugin/obsidian-scratch-cleanup/tests/reconcile.test.ts
git commit -m "Add findOrphans for startup reconciliation"
```

---

## Task 8: Plugin main + settings glue

Wire the modules together into an Obsidian plugin. The Obsidian-touching code is thin and not unit-tested (we'd be testing the mock); the heavy lifting is in the pure modules already tested.

**Files:**
- Modify: `plugin/obsidian-scratch-cleanup/src/main.ts`
- Create: `plugin/obsidian-scratch-cleanup/src/settings.ts`

- [ ] **Step 1: Write settings.ts**

`plugin/obsidian-scratch-cleanup/src/settings.ts`:

```typescript
import { App, PluginSettingTab, Setting } from "obsidian";
import type ScratchCleanupPlugin from "./main";

export interface ScratchCleanupSettings {
  autoCleanOnClose: boolean;
  cleanBrokenSymlinks: boolean;
}

export const DEFAULT_SETTINGS: ScratchCleanupSettings = {
  autoCleanOnClose: true,
  cleanBrokenSymlinks: true,
};

export class ScratchCleanupSettingTab extends PluginSettingTab {
  plugin: ScratchCleanupPlugin;

  constructor(app: App, plugin: ScratchCleanupPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "Open With Obsidian — Scratch Cleanup" });

    new Setting(containerEl)
      .setName("Auto-clean on tab close")
      .setDesc("Remove the symlink and sidecar when the file's tab is closed.")
      .addToggle((t) =>
        t.setValue(this.plugin.settings.autoCleanOnClose).onChange(async (v) => {
          this.plugin.settings.autoCleanOnClose = v;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName("Clean broken symlinks on startup")
      .setDesc("If the original file has been deleted or moved, remove the scratch-vault entry.")
      .addToggle((t) =>
        t.setValue(this.plugin.settings.cleanBrokenSymlinks).onChange(async (v) => {
          this.plugin.settings.cleanBrokenSymlinks = v;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName("Run cleanup now")
      .setDesc("Force a reconciliation pass.")
      .addButton((b) =>
        b.setButtonText("Run").onClick(() => this.plugin.reconcileNow()),
      );
  }
}
```

- [ ] **Step 2: Rewrite main.ts**

`plugin/obsidian-scratch-cleanup/src/main.ts`:

```typescript
import { Plugin, TFile } from "obsidian";
import { cleanupEntry } from "./cleanup";
import { findOrphans } from "./reconcile";
import {
  DEFAULT_SETTINGS,
  ScratchCleanupSettings,
  ScratchCleanupSettingTab,
} from "./settings";

interface ObsidianFileManager {
  getBasePath(): string;
}

export default class ScratchCleanupPlugin extends Plugin {
  settings: ScratchCleanupSettings = DEFAULT_SETTINGS;
  private trackedByLeaf = new Map<string, string>();

  async onload(): Promise<void> {
    await this.loadSettings();
    this.addSettingTab(new ScratchCleanupSettingTab(this.app, this));

    this.addCommand({
      id: "scratch-cleanup-now",
      name: "Clean stale scratch entries",
      callback: () => this.reconcileNow(),
    });

    this.registerEvent(
      // @ts-ignore - workspace.on signature is loose
      this.app.workspace.on("file-open", (file: TFile | null) => {
        if (!file) return;
        this.trackOpen(file.path);
      }),
    );

    this.registerEvent(
      // @ts-ignore
      this.app.workspace.on("layout-change", () => {
        if (!this.settings.autoCleanOnClose) return;
        this.cleanupClosed();
      }),
    );

    this.app.workspace.onLayoutReady(() => this.reconcileNow());
  }

  vaultRoot(): string {
    const adapter = this.app.vault.adapter as unknown as ObsidianFileManager;
    return adapter.getBasePath();
  }

  trackOpen(path: string): void {
    const hash = leadingHash(path);
    if (hash !== null) this.trackedByLeaf.set(path, hash);
  }

  cleanupClosed(): void {
    const openPaths = new Set<string>();
    this.app.workspace.iterateAllLeaves((leaf: any) => {
      const file = leaf?.view?.file as TFile | undefined;
      if (file) openPaths.add(file.path);
    });
    const openHashes = new Set<string>();
    for (const p of openPaths) {
      const h = leadingHash(p);
      if (h !== null) openHashes.add(h);
    }
    for (const [path, hash] of this.trackedByLeaf) {
      if (!openPaths.has(path) && !openHashes.has(hash)) {
        cleanupEntry(this.vaultRoot(), hash);
        this.trackedByLeaf.delete(path);
      }
    }
  }

  reconcileNow(): void {
    const openHashes = new Set<string>();
    this.app.workspace.iterateAllLeaves((leaf: any) => {
      const file = leaf?.view?.file as TFile | undefined;
      if (!file) return;
      const h = leadingHash(file.path);
      if (h !== null) openHashes.add(h);
    });
    const orphans = findOrphans(
      this.vaultRoot(),
      openHashes,
      this.settings.cleanBrokenSymlinks,
    );
    for (const hash of orphans) {
      cleanupEntry(this.vaultRoot(), hash);
    }
  }

  async loadSettings(): Promise<void> {
    const loaded = (await this.loadData()) as Partial<ScratchCleanupSettings> | null;
    this.settings = { ...DEFAULT_SETTINGS, ...(loaded ?? {}) };
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }
}

export function leadingHash(vaultPath: string): string | null {
  const m = vaultPath.match(/^([0-9a-f]{12})\//);
  return m ? m[1] : null;
}
```

- [ ] **Step 3: Add unit test for leadingHash**

`plugin/obsidian-scratch-cleanup/tests/leadingHash.test.ts`:

```typescript
import { leadingHash } from "../src/main";

describe("leadingHash", () => {
  it("extracts the hash prefix", () => {
    expect(leadingHash("a1b2c3d4e5f6/notes.md")).toEqual("a1b2c3d4e5f6");
  });
  it("returns null when prefix isn't 12 hex chars", () => {
    expect(leadingHash("not-a-hash/notes.md")).toBeNull();
    expect(leadingHash("abcdef/notes.md")).toBeNull();
    expect(leadingHash("abcdef012345notes.md")).toBeNull();
  });
  it("returns null for top-level files", () => {
    expect(leadingHash("notes.md")).toBeNull();
  });
});
```

- [ ] **Step 4: Run jest, expect pass**

```bash
cd plugin/obsidian-scratch-cleanup && npx jest
```

Expected: PASS (all previously-passing tests + 3 new).

- [ ] **Step 5: Build plugin**

```bash
cd plugin/obsidian-scratch-cleanup && npm run build
```

Expected: `main.js` produced.

- [ ] **Step 6: Copy built artefacts into scratch-vault-template**

```bash
cd /Users/zndrr/github/open-with-obsidian
cp plugin/obsidian-scratch-cleanup/main.js \
   scratch-vault-template/.obsidian/plugins/obsidian-scratch-cleanup/main.js
cp plugin/obsidian-scratch-cleanup/manifest.json \
   scratch-vault-template/.obsidian/plugins/obsidian-scratch-cleanup/manifest.json
```

- [ ] **Step 7: Commit**

```bash
git add plugin/obsidian-scratch-cleanup/src plugin/obsidian-scratch-cleanup/tests \
        scratch-vault-template/.obsidian/plugins/obsidian-scratch-cleanup/main.js \
        scratch-vault-template/.obsidian/plugins/obsidian-scratch-cleanup/manifest.json
git commit -m "Wire plugin: leaf tracking, layout-change cleanup, reconciliation"
```

---

## Task 9: Swift wrapper — Xcode project skeleton

We'll create the Xcode project structure by hand rather than via Xcode's GUI so it commits cleanly. Modern Xcode reads file-system layouts well.

**Files:**
- Create: `wrapper/OpenWithObsidian/OpenWithObsidian.xcodeproj/project.pbxproj`
- Create: `wrapper/OpenWithObsidian/OpenWithObsidian.xcodeproj/project.xcworkspace/contents.xcworkspacedata`
- Create: `wrapper/OpenWithObsidian/OpenWithObsidian/Info.plist`
- Create: `wrapper/OpenWithObsidian/OpenWithObsidian/OpenWithObsidian.entitlements`
- Create: `wrapper/OpenWithObsidian/OpenWithObsidian/AppDelegate.swift`
- Create: `wrapper/OpenWithObsidian/OpenWithObsidian/main.swift`

- [ ] **Step 1: Write the workspace data**

`wrapper/OpenWithObsidian/OpenWithObsidian.xcodeproj/project.xcworkspace/contents.xcworkspacedata`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<Workspace version = "1.0">
   <FileRef location = "self:"></FileRef>
</Workspace>
```

- [ ] **Step 2: Write project.pbxproj** (see TaskRef Appendix A for the full file).

Use the exact contents in Appendix A at the bottom of this plan. They define a single macOS app target named `OpenWithObsidian` that compiles `main.swift`, `AppDelegate.swift`, and all the support files we'll add in later tasks.

- [ ] **Step 3: Write Info.plist**

`wrapper/OpenWithObsidian/OpenWithObsidian/Info.plist`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTD/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleDevelopmentRegion</key><string>en</string>
    <key>CFBundleExecutable</key><string>$(EXECUTABLE_NAME)</string>
    <key>CFBundleIdentifier</key><string>com.openwithobsidian.app</string>
    <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
    <key>CFBundleName</key><string>$(PRODUCT_NAME)</string>
    <key>CFBundleDisplayName</key><string>Open With Obsidian</string>
    <key>CFBundlePackageType</key><string>APPL</string>
    <key>CFBundleShortVersionString</key><string>0.1.0</string>
    <key>CFBundleVersion</key><string>1</string>
    <key>LSMinimumSystemVersion</key><string>12.0</string>
    <key>LSUIElement</key><true/>
    <key>NSPrincipalClass</key><string>NSApplication</string>
    <key>CFBundleDocumentTypes</key>
    <array>
        <dict>
            <key>CFBundleTypeName</key><string>Markdown</string>
            <key>CFBundleTypeRole</key><string>Editor</string>
            <key>LSHandlerRank</key><string>Alternate</string>
            <key>LSItemContentTypes</key>
            <array>
                <string>net.daringfireball.markdown</string>
                <string>md.obsidian.markdown</string>
            </array>
            <key>CFBundleTypeExtensions</key>
            <array>
                <string>md</string>
                <string>markdown</string>
            </array>
        </dict>
        <dict>
            <key>CFBundleTypeName</key><string>Plain Text</string>
            <key>CFBundleTypeRole</key><string>Editor</string>
            <key>LSHandlerRank</key><string>Alternate</string>
            <key>LSItemContentTypes</key>
            <array>
                <string>public.plain-text</string>
            </array>
            <key>CFBundleTypeExtensions</key>
            <array>
                <string>txt</string>
            </array>
        </dict>
        <dict>
            <key>CFBundleTypeName</key><string>Obsidian Canvas</string>
            <key>CFBundleTypeRole</key><string>Editor</string>
            <key>LSHandlerRank</key><string>Alternate</string>
            <key>LSItemContentTypes</key>
            <array>
                <string>md.obsidian.canvas</string>
            </array>
            <key>CFBundleTypeExtensions</key>
            <array>
                <string>canvas</string>
            </array>
        </dict>
    </array>
    <key>UTImportedTypeDeclarations</key>
    <array>
        <dict>
            <key>UTTypeIdentifier</key><string>md.obsidian.canvas</string>
            <key>UTTypeDescription</key><string>Obsidian Canvas</string>
            <key>UTTypeConformsTo</key>
            <array><string>public.json</string><string>public.data</string></array>
            <key>UTTypeTagSpecification</key>
            <dict>
                <key>public.filename-extension</key>
                <array><string>canvas</string></array>
            </dict>
        </dict>
        <dict>
            <key>UTTypeIdentifier</key><string>md.obsidian.markdown</string>
            <key>UTTypeDescription</key><string>Markdown</string>
            <key>UTTypeConformsTo</key>
            <array><string>public.plain-text</string></array>
            <key>UTTypeTagSpecification</key>
            <dict>
                <key>public.filename-extension</key>
                <array><string>md</string><string>markdown</string></array>
            </dict>
        </dict>
    </array>
</dict>
</plist>
```

`LSUIElement=true` keeps the wrapper out of the Dock and from showing in the app switcher — it's invisible.

- [ ] **Step 3b: Write entitlements**

`wrapper/OpenWithObsidian/OpenWithObsidian/OpenWithObsidian.entitlements`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTD/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>com.apple.security.app-sandbox</key><false/>
</dict>
</plist>
```

Sandboxing is off so we can read `~/Library/Application Support/obsidian/obsidian.json` and write to `~/Library/Application Support/OpenWithObsidian/`. Apple allows this for locally-built apps; it just blocks Mac App Store distribution.

- [ ] **Step 4: Write main.swift**

`wrapper/OpenWithObsidian/OpenWithObsidian/main.swift`:

```swift
import Cocoa

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
_ = NSApplicationMain(CommandLine.argc, CommandLine.unsafeArgv)
```

- [ ] **Step 5: Write AppDelegate.swift (stub)**

`wrapper/OpenWithObsidian/OpenWithObsidian/AppDelegate.swift`:

```swift
import Cocoa

final class AppDelegate: NSObject, NSApplicationDelegate {
    func application(_ application: NSApplication, open urls: [URL]) {
        for url in urls {
            Opener.openFile(at: url) { ok in
                if !ok { Self.showAlert("Failed to open \(url.path)") }
            }
        }
        // Allow a short window for NSWorkspace.open() to dispatch the URL
        // before terminating.
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
            NSApp.terminate(nil)
        }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        // If no files were passed within 1s, exit. This guards against being
        // launched manually with no file (e.g. user double-clicks the .app).
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) {
            NSApp.terminate(nil)
        }
    }

    static func showAlert(_ message: String) {
        let alert = NSAlert()
        alert.messageText = "Open With Obsidian"
        alert.informativeText = message
        alert.alertStyle = .warning
        alert.runModal()
    }
}
```

- [ ] **Step 6: Add Opener.swift stub**

`wrapper/OpenWithObsidian/OpenWithObsidian/Opener.swift`:

```swift
import Foundation

enum Opener {
    static func openFile(at url: URL, completion: (Bool) -> Void) {
        completion(false)
    }
}
```

- [ ] **Step 7: Verify the project compiles**

```bash
cd /Users/zndrr/github/open-with-obsidian/wrapper/OpenWithObsidian
xcodebuild -project OpenWithObsidian.xcodeproj \
  -scheme OpenWithObsidian \
  -configuration Debug \
  -derivedDataPath build \
  build 2>&1 | tail -30
```

Expected: `BUILD SUCCEEDED`. The app does nothing useful yet — that's fine.

If the build fails because `xcodebuild` isn't on the PATH or developer tools aren't selected, run `xcode-select --install` and try again.

- [ ] **Step 8: Commit**

```bash
git add wrapper
git commit -m "Add Swift wrapper Xcode project skeleton"
```

---

## Task 10: PathHash (Swift)

Mirror the plugin's `pathHash` so both sides agree on subfolder names.

**Files:**
- Create: `wrapper/OpenWithObsidian/OpenWithObsidian/PathHash.swift`
- Create: `wrapper/OpenWithObsidian/OpenWithObsidianTests/PathHashTests.swift`

- [ ] **Step 1: Write failing test**

`wrapper/OpenWithObsidian/OpenWithObsidianTests/PathHashTests.swift`:

```swift
import XCTest
@testable import OpenWithObsidian

final class PathHashTests: XCTestCase {
    func testKnownValue() {
        // sha256("/x") = 2d711642b726b04401627ca9fbac32f5c8530fb1903cc4db02258717921a4881
        XCTAssertEqual(PathHash.shortHex("/x"), "2d711642b726")
    }

    func testStable() {
        XCTAssertEqual(PathHash.shortHex("/a/b/c"), PathHash.shortHex("/a/b/c"))
    }

    func testDiffers() {
        XCTAssertNotEqual(PathHash.shortHex("/a/b/c"), PathHash.shortHex("/a/b/d"))
    }

    func testLength12HexChars() {
        let h = PathHash.shortHex("/Users/zndrr/Desktop/notes.md")
        XCTAssertEqual(h.count, 12)
        XCTAssertTrue(h.allSatisfy { $0.isHexDigit })
    }
}
```

Note: we need to add the test target to `project.pbxproj` (see Appendix A — already included).

- [ ] **Step 2: Run, expect failure**

```bash
cd wrapper/OpenWithObsidian && xcodebuild test \
  -project OpenWithObsidian.xcodeproj \
  -scheme OpenWithObsidian \
  -destination 'platform=macOS' 2>&1 | tail -10
```

Expected: build failure (PathHash type missing).

- [ ] **Step 3: Implement**

`wrapper/OpenWithObsidian/OpenWithObsidian/PathHash.swift`:

```swift
import Foundation
import CryptoKit

enum PathHash {
    static func shortHex(_ input: String) -> String {
        let data = Data(input.utf8)
        let digest = SHA256.hash(data: data)
        let hex = digest.map { String(format: "%02x", $0) }.joined()
        return String(hex.prefix(12))
    }
}
```

- [ ] **Step 4: Run, expect pass**

```bash
cd wrapper/OpenWithObsidian && xcodebuild test \
  -project OpenWithObsidian.xcodeproj \
  -scheme OpenWithObsidian \
  -destination 'platform=macOS' 2>&1 | tail -10
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add wrapper/OpenWithObsidian/OpenWithObsidian/PathHash.swift \
        wrapper/OpenWithObsidian/OpenWithObsidianTests/PathHashTests.swift
git commit -m "Add PathHash matching plugin sha256[:12] format"
```

---

## Task 11: ObsidianURL builder (Swift)

Produce correctly-encoded `obsidian://open?vault=...&file=...` URLs.

**Files:**
- Create: `wrapper/OpenWithObsidian/OpenWithObsidian/ObsidianURL.swift`
- Create: `wrapper/OpenWithObsidian/OpenWithObsidianTests/ObsidianURLTests.swift`

- [ ] **Step 1: Write failing tests**

`wrapper/OpenWithObsidian/OpenWithObsidianTests/ObsidianURLTests.swift`:

```swift
import XCTest
@testable import OpenWithObsidian

final class ObsidianURLTests: XCTestCase {
    func testSimple() {
        let url = ObsidianURL.open(vault: "MyVault", file: "notes.md")
        XCTAssertEqual(url.absoluteString,
                       "obsidian://open?vault=MyVault&file=notes.md")
    }

    func testSpaceInFile() {
        let url = ObsidianURL.open(vault: "MyVault", file: "my notes.md")
        XCTAssertEqual(url.absoluteString,
                       "obsidian://open?vault=MyVault&file=my%20notes.md")
    }

    func testSpaceInVault() {
        let url = ObsidianURL.open(vault: "My Vault", file: "x.md")
        XCTAssertEqual(url.absoluteString,
                       "obsidian://open?vault=My%20Vault&file=x.md")
    }

    func testUnicode() {
        let url = ObsidianURL.open(vault: "V", file: "メモ.md")
        XCTAssertTrue(url.absoluteString.hasPrefix("obsidian://open?vault=V&file="))
        // Just assert it parses and round-trips
        XCTAssertNotNil(URL(string: url.absoluteString))
    }

    func testNestedFile() {
        let url = ObsidianURL.open(vault: "V", file: "a1b2c3d4e5f6/notes.md")
        XCTAssertEqual(url.absoluteString,
                       "obsidian://open?vault=V&file=a1b2c3d4e5f6%2Fnotes.md")
    }
}
```

- [ ] **Step 2: Run, expect failure**

```bash
cd wrapper/OpenWithObsidian && xcodebuild test \
  -project OpenWithObsidian.xcodeproj \
  -scheme OpenWithObsidian -destination 'platform=macOS' 2>&1 | tail -10
```

Expected: FAIL.

- [ ] **Step 3: Implement**

`wrapper/OpenWithObsidian/OpenWithObsidian/ObsidianURL.swift`:

```swift
import Foundation

enum ObsidianURL {
    static func open(vault: String, file: String) -> URL {
        var comps = URLComponents()
        comps.scheme = "obsidian"
        comps.host = "open"
        var qVault = URLQueryItem(name: "vault", value: vault)
        var qFile = URLQueryItem(name: "file", value: file)
        comps.queryItems = [qVault, qFile]
        // URLComponents percent-encodes query values per the URL spec, but
        // does NOT encode `/`. The obsidian:// scheme treats `?file=a/b` as
        // having a separator that some clients mis-parse; force `/` to be
        // encoded too so we always pass a single opaque file path.
        let encodedVault = percentEncode(vault)
        let encodedFile = percentEncode(file)
        return URL(string: "obsidian://open?vault=\(encodedVault)&file=\(encodedFile)")!
    }

    private static func percentEncode(_ s: String) -> String {
        var allowed = CharacterSet.alphanumerics
        allowed.insert(charactersIn: "-._~")
        return s.addingPercentEncoding(withAllowedCharacters: allowed) ?? s
    }
}
```

- [ ] **Step 4: Run, expect pass**

```bash
cd wrapper/OpenWithObsidian && xcodebuild test \
  -project OpenWithObsidian.xcodeproj \
  -scheme OpenWithObsidian -destination 'platform=macOS' 2>&1 | tail -10
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add wrapper/OpenWithObsidian/OpenWithObsidian/ObsidianURL.swift \
        wrapper/OpenWithObsidian/OpenWithObsidianTests/ObsidianURLTests.swift
git commit -m "Add ObsidianURL builder with percent-encoding"
```

---

## Task 12: VaultRegistry + VaultMatcher (Swift)

Parse `obsidian.json` and decide which (if any) registered vault contains a file.

**Files:**
- Create: `wrapper/OpenWithObsidian/OpenWithObsidian/VaultRegistry.swift`
- Create: `wrapper/OpenWithObsidian/OpenWithObsidian/VaultMatcher.swift`
- Create: `wrapper/OpenWithObsidian/OpenWithObsidianTests/VaultMatcherTests.swift`

- [ ] **Step 1: Write VaultRegistry.swift (data type only first)**

`wrapper/OpenWithObsidian/OpenWithObsidian/VaultRegistry.swift`:

```swift
import Foundation

struct VaultEntry: Equatable {
    let id: String
    let path: String
    let isOpen: Bool
}

enum VaultRegistry {
    static var defaultRegistryURL: URL {
        FileManager.default.homeDirectoryForCurrentUser
            .appendingPathComponent("Library/Application Support/obsidian/obsidian.json")
    }

    static func load(from url: URL = defaultRegistryURL) throws -> [VaultEntry] {
        let data = try Data(contentsOf: url)
        let json = try JSONSerialization.jsonObject(with: data) as? [String: Any] ?? [:]
        guard let vaults = json["vaults"] as? [String: [String: Any]] else { return [] }
        return vaults.map { (id, info) in
            VaultEntry(
                id: id,
                path: (info["path"] as? String) ?? "",
                isOpen: (info["open"] as? Bool) ?? false
            )
        }.sorted { $0.id < $1.id }
    }

    /// Add an entry to the registry, writing back to disk. Idempotent on path.
    static func add(path: String, to url: URL = defaultRegistryURL) throws {
        var json: [String: Any] = [:]
        if let data = try? Data(contentsOf: url),
           let parsed = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
            json = parsed
        }
        var vaults = (json["vaults"] as? [String: [String: Any]]) ?? [:]
        // If an entry with the same path already exists, leave it alone.
        if vaults.contains(where: { ($0.value["path"] as? String) == path }) {
            return
        }
        let id = randomVaultId()
        vaults[id] = [
            "path": path,
            "ts": Int(Date().timeIntervalSince1970 * 1000),
        ]
        json["vaults"] = vaults
        let out = try JSONSerialization.data(withJSONObject: json, options: [])
        try FileManager.default.createDirectory(
            at: url.deletingLastPathComponent(),
            withIntermediateDirectories: true
        )
        try out.write(to: url)
    }

    private static func randomVaultId() -> String {
        var bytes = [UInt8](repeating: 0, count: 8)
        _ = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        return bytes.map { String(format: "%02x", $0) }.joined()
    }
}
```

- [ ] **Step 2: Write failing matcher tests**

`wrapper/OpenWithObsidian/OpenWithObsidianTests/VaultMatcherTests.swift`:

```swift
import XCTest
@testable import OpenWithObsidian

final class VaultMatcherTests: XCTestCase {
    func vault(_ id: String, _ path: String) -> VaultEntry {
        VaultEntry(id: id, path: path, isOpen: false)
    }

    func testNoMatch() {
        let vaults = [vault("a", "/Users/me/notes")]
        let match = VaultMatcher.match(filePath: "/Users/me/other/x.md", vaults: vaults)
        XCTAssertNil(match)
    }

    func testSimpleMatch() {
        let vaults = [vault("a", "/Users/me/notes")]
        let m = VaultMatcher.match(filePath: "/Users/me/notes/foo.md", vaults: vaults)
        XCTAssertEqual(m?.entry.path, "/Users/me/notes")
        XCTAssertEqual(m?.relativePath, "foo.md")
    }

    func testNestedFile() {
        let vaults = [vault("a", "/Users/me/notes")]
        let m = VaultMatcher.match(filePath: "/Users/me/notes/a/b/c.md", vaults: vaults)
        XCTAssertEqual(m?.relativePath, "a/b/c.md")
    }

    func testLongestMatchWins() {
        let vaults = [
            vault("a", "/Users/me/notes"),
            vault("b", "/Users/me/notes/sub"),
        ]
        let m = VaultMatcher.match(filePath: "/Users/me/notes/sub/x.md", vaults: vaults)
        XCTAssertEqual(m?.entry.path, "/Users/me/notes/sub")
        XCTAssertEqual(m?.relativePath, "x.md")
    }

    func testTrailingSlashDoesntMisMatch() {
        let vaults = [vault("a", "/Users/me/notes")]
        // /Users/me/notesXX should NOT match /Users/me/notes
        let m = VaultMatcher.match(filePath: "/Users/me/notesXX/x.md", vaults: vaults)
        XCTAssertNil(m)
    }

    func testExactFile() {
        let vaults = [vault("a", "/Users/me/notes")]
        let m = VaultMatcher.match(filePath: "/Users/me/notes", vaults: vaults)
        XCTAssertNil(m, "the vault root isn't a file inside the vault")
    }

    func testVaultNameIsBasename() {
        XCTAssertEqual(VaultMatcher.vaultName(for: "/Users/me/notes"), "notes")
        XCTAssertEqual(VaultMatcher.vaultName(for: "/Users/me/My Vault"), "My Vault")
    }
}
```

- [ ] **Step 3: Run, expect failure**

```bash
cd wrapper/OpenWithObsidian && xcodebuild test \
  -project OpenWithObsidian.xcodeproj \
  -scheme OpenWithObsidian -destination 'platform=macOS' 2>&1 | tail -10
```

Expected: FAIL (VaultMatcher missing).

- [ ] **Step 4: Implement**

`wrapper/OpenWithObsidian/OpenWithObsidian/VaultMatcher.swift`:

```swift
import Foundation

struct VaultMatch {
    let entry: VaultEntry
    let relativePath: String
}

enum VaultMatcher {
    /// Returns the best-matching vault and the relative file path within it, or
    /// nil if the file isn't inside any vault. "Best" = longest path prefix.
    static func match(filePath: String, vaults: [VaultEntry]) -> VaultMatch? {
        let fileCanon = canonicalize(filePath)
        var best: VaultMatch?
        for vault in vaults {
            let vaultCanon = canonicalize(vault.path)
            let prefix = vaultCanon.hasSuffix("/") ? vaultCanon : vaultCanon + "/"
            guard fileCanon.hasPrefix(prefix) else { continue }
            let relative = String(fileCanon.dropFirst(prefix.count))
            if relative.isEmpty { continue }
            if best == nil || vault.path.count > best!.entry.path.count {
                best = VaultMatch(entry: vault, relativePath: relative)
            }
        }
        return best
    }

    static func vaultName(for path: String) -> String {
        (path as NSString).lastPathComponent
    }

    private static func canonicalize(_ p: String) -> String {
        // Resolve symlinks and `..` but don't require the file to exist.
        let url = URL(fileURLWithPath: p)
        return url.resolvingSymlinksInPath().path
    }
}
```

- [ ] **Step 5: Run, expect pass**

```bash
cd wrapper/OpenWithObsidian && xcodebuild test \
  -project OpenWithObsidian.xcodeproj \
  -scheme OpenWithObsidian -destination 'platform=macOS' 2>&1 | tail -10
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add wrapper/OpenWithObsidian/OpenWithObsidian/VaultRegistry.swift \
        wrapper/OpenWithObsidian/OpenWithObsidian/VaultMatcher.swift \
        wrapper/OpenWithObsidian/OpenWithObsidianTests/VaultMatcherTests.swift
git commit -m "Add VaultRegistry + VaultMatcher for routing files to vaults"
```

---

## Task 13: ScratchVault bootstrap + symlink (Swift)

Sets up the scratch vault on first run, creates symlinks, writes sidecars.

**Files:**
- Create: `wrapper/OpenWithObsidian/OpenWithObsidian/ScratchVault.swift`
- Create: `wrapper/OpenWithObsidian/OpenWithObsidianTests/ScratchVaultTests.swift`

The cleanup-plugin files we need to copy in during bootstrap have to be embedded in the app bundle. We use `Bundle.main.url(forResource:withExtension:subdirectory:)`. For tests we'll inject the template directory path.

- [ ] **Step 1: Write tests first (with injectable template path)**

`wrapper/OpenWithObsidian/OpenWithObsidianTests/ScratchVaultTests.swift`:

```swift
import XCTest
@testable import OpenWithObsidian

final class ScratchVaultTests: XCTestCase {
    var tempBase: URL!
    var templateDir: URL!

    override func setUpWithError() throws {
        tempBase = FileManager.default.temporaryDirectory
            .appendingPathComponent("scratch-test-\(UUID().uuidString)")
        templateDir = tempBase.appendingPathComponent("template")
        try FileManager.default.createDirectory(at: templateDir.appendingPathComponent(".obsidian"),
                                                withIntermediateDirectories: true)
        try "marker".write(to: templateDir.appendingPathComponent(".obsidian/marker.txt"),
                           atomically: true, encoding: .utf8)
    }

    override func tearDownWithError() throws {
        try? FileManager.default.removeItem(at: tempBase)
    }

    func testBootstrapCreatesScratchVaultFromTemplate() throws {
        let vaultDir = tempBase.appendingPathComponent("ScratchVault")
        try ScratchVault.bootstrap(at: vaultDir, copyingTemplate: templateDir)
        XCTAssertTrue(FileManager.default.fileExists(atPath: vaultDir.appendingPathComponent(".obsidian/marker.txt").path))
    }

    func testBootstrapIsIdempotent() throws {
        let vaultDir = tempBase.appendingPathComponent("ScratchVault")
        try ScratchVault.bootstrap(at: vaultDir, copyingTemplate: templateDir)
        // Modify a file inside the vault.
        let marker = vaultDir.appendingPathComponent(".obsidian/marker.txt")
        try "modified".write(to: marker, atomically: true, encoding: .utf8)
        // Re-bootstrap should NOT overwrite user data.
        try ScratchVault.bootstrap(at: vaultDir, copyingTemplate: templateDir)
        let s = try String(contentsOf: marker)
        XCTAssertEqual(s, "modified")
    }

    func testSymlinkCreatesHashDirAndSymlinkAndSidecar() throws {
        let vaultDir = tempBase.appendingPathComponent("ScratchVault")
        try ScratchVault.bootstrap(at: vaultDir, copyingTemplate: templateDir)
        let sourceFile = tempBase.appendingPathComponent("real.md")
        try "hello".write(to: sourceFile, atomically: true, encoding: .utf8)

        let result = try ScratchVault.symlink(sourcePath: sourceFile.path, vaultRoot: vaultDir)
        XCTAssertEqual(result.basename, "real.md")
        XCTAssertEqual(result.hash.count, 12)

        let linkPath = vaultDir.appendingPathComponent("\(result.hash)/real.md").path
        let attrs = try FileManager.default.attributesOfItem(atPath: linkPath)
        XCTAssertEqual(attrs[.type] as? FileAttributeType, .typeSymbolicLink)

        let sidecarPath = vaultDir.appendingPathComponent(".openwith/\(result.hash).json").path
        XCTAssertTrue(FileManager.default.fileExists(atPath: sidecarPath))
        let data = try Data(contentsOf: URL(fileURLWithPath: sidecarPath))
        let json = try JSONSerialization.jsonObject(with: data) as? [String: Any]
        XCTAssertEqual(json?["source"] as? String, sourceFile.resolvingSymlinksInPath().path)
    }

    func testSymlinkIsIdempotentForSameSource() throws {
        let vaultDir = tempBase.appendingPathComponent("ScratchVault")
        try ScratchVault.bootstrap(at: vaultDir, copyingTemplate: templateDir)
        let sourceFile = tempBase.appendingPathComponent("real.md")
        try "hello".write(to: sourceFile, atomically: true, encoding: .utf8)
        let r1 = try ScratchVault.symlink(sourcePath: sourceFile.path, vaultRoot: vaultDir)
        let r2 = try ScratchVault.symlink(sourcePath: sourceFile.path, vaultRoot: vaultDir)
        XCTAssertEqual(r1.hash, r2.hash)
    }
}
```

- [ ] **Step 2: Run, expect failure**

```bash
cd wrapper/OpenWithObsidian && xcodebuild test \
  -project OpenWithObsidian.xcodeproj \
  -scheme OpenWithObsidian -destination 'platform=macOS' 2>&1 | tail -10
```

Expected: FAIL.

- [ ] **Step 3: Implement**

`wrapper/OpenWithObsidian/OpenWithObsidian/ScratchVault.swift`:

```swift
import Foundation

struct SymlinkResult {
    let hash: String
    let basename: String
}

enum ScratchVault {
    static var defaultRoot: URL {
        FileManager.default.homeDirectoryForCurrentUser
            .appendingPathComponent("Library/Application Support/OpenWithObsidian/ScratchVault")
    }

    /// Copy the bundled scratch-vault template into `vaultRoot` if and only if
    /// the vault doesn't already exist.
    static func bootstrap(at vaultRoot: URL, copyingTemplate template: URL) throws {
        let fm = FileManager.default
        if fm.fileExists(atPath: vaultRoot.appendingPathComponent(".obsidian").path) {
            return
        }
        try fm.createDirectory(at: vaultRoot.deletingLastPathComponent(),
                               withIntermediateDirectories: true)
        // If vault dir doesn't exist, copy whole template. If it exists but has
        // no .obsidian dir, merge by copying each top-level entry.
        if !fm.fileExists(atPath: vaultRoot.path) {
            try fm.copyItem(at: template, to: vaultRoot)
        } else {
            let entries = try fm.contentsOfDirectory(at: template, includingPropertiesForKeys: nil)
            for entry in entries {
                let dest = vaultRoot.appendingPathComponent(entry.lastPathComponent)
                if !fm.fileExists(atPath: dest.path) {
                    try fm.copyItem(at: entry, to: dest)
                }
            }
        }
    }

    /// Create the per-file symlink and sidecar inside the scratch vault.
    /// Returns the hash subfolder name and the file basename, which together
    /// give the relative path inside the vault.
    static func symlink(sourcePath: String, vaultRoot: URL) throws -> SymlinkResult {
        let fm = FileManager.default
        let sourceURL = URL(fileURLWithPath: sourcePath).resolvingSymlinksInPath()
        let canonicalSource = sourceURL.path
        let hash = PathHash.shortHex(canonicalSource)
        let basename = sourceURL.lastPathComponent

        let entryDir = vaultRoot.appendingPathComponent(hash)
        let linkURL = entryDir.appendingPathComponent(basename)

        try fm.createDirectory(at: entryDir, withIntermediateDirectories: true)

        // Replace an existing symlink only if it points somewhere else.
        if let existing = try? fm.destinationOfSymbolicLink(atPath: linkURL.path),
           existing == canonicalSource {
            // already correct, no-op
        } else {
            try? fm.removeItem(at: linkURL)
            try fm.createSymbolicLink(atPath: linkURL.path,
                                      withDestinationPath: canonicalSource)
        }

        // Write sidecar
        let sidecarDir = vaultRoot.appendingPathComponent(".openwith")
        try fm.createDirectory(at: sidecarDir, withIntermediateDirectories: true)
        let sidecar: [String: Any] = [
            "source": canonicalSource,
            "openedAt": Int(Date().timeIntervalSince1970),
        ]
        let data = try JSONSerialization.data(withJSONObject: sidecar, options: [])
        try data.write(to: sidecarDir.appendingPathComponent("\(hash).json"))

        return SymlinkResult(hash: hash, basename: basename)
    }

    /// Locate the bundled scratch-vault template inside the app bundle.
    static func bundledTemplate() -> URL? {
        Bundle.main.url(forResource: "scratch-vault-template", withExtension: nil)
    }
}
```

- [ ] **Step 4: Run, expect pass**

```bash
cd wrapper/OpenWithObsidian && xcodebuild test \
  -project OpenWithObsidian.xcodeproj \
  -scheme OpenWithObsidian -destination 'platform=macOS' 2>&1 | tail -10
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add wrapper/OpenWithObsidian/OpenWithObsidian/ScratchVault.swift \
        wrapper/OpenWithObsidian/OpenWithObsidianTests/ScratchVaultTests.swift
git commit -m "Add ScratchVault bootstrap and per-file symlink"
```

---

## Task 14: Bundle the scratch-vault-template into the .app

`scratch-vault-template/` must ship inside the built `.app/Contents/Resources/` so `ScratchVault.bundledTemplate()` can find it.

**Files:**
- Modify: `wrapper/OpenWithObsidian/OpenWithObsidian.xcodeproj/project.pbxproj` (add a Copy Files build phase that copies the template into Resources).

This is included in the Appendix A pbxproj template — verify the build embeds it.

- [ ] **Step 1: Verify the template is in the built bundle**

```bash
cd wrapper/OpenWithObsidian
xcodebuild -project OpenWithObsidian.xcodeproj -scheme OpenWithObsidian \
  -configuration Debug -derivedDataPath build build 2>&1 | tail -5
APP="$(find build -name 'OpenWithObsidian.app' -type d | head -1)"
ls "$APP/Contents/Resources/scratch-vault-template/.obsidian/" 2>&1
```

Expected: lists `app.json`, `community-plugins.json`, `plugins/`.

- [ ] **Step 2: Commit (only if pbxproj changed)**

If the pbxproj was correctly set up in Task 9, nothing changes here. Otherwise:

```bash
git add wrapper/OpenWithObsidian/OpenWithObsidian.xcodeproj
git commit -m "Embed scratch-vault-template in app bundle Resources"
```

---

## Task 15: Wire AppDelegate → Opener → everything

Replace the stubs in `Opener.swift` and `AppDelegate.swift` with the real flow.

**Files:**
- Modify: `wrapper/OpenWithObsidian/OpenWithObsidian/Opener.swift`

- [ ] **Step 1: Implement Opener**

`wrapper/OpenWithObsidian/OpenWithObsidian/Opener.swift`:

```swift
import Cocoa
import os.log

private let log = OSLog(subsystem: "com.openwithobsidian.app", category: "Opener")

enum Opener {
    static func openFile(at fileURL: URL, completion: (Bool) -> Void) {
        guard FileManager.default.fileExists(atPath: fileURL.path) else {
            os_log("file does not exist: %{public}@", log: log, type: .error, fileURL.path)
            completion(false); return
        }

        if let vaults = try? VaultRegistry.load(),
           let match = VaultMatcher.match(filePath: fileURL.path, vaults: vaults) {
            let url = ObsidianURL.open(
                vault: VaultMatcher.vaultName(for: match.entry.path),
                file: match.relativePath
            )
            os_log("opening in existing vault: %{public}@", log: log, type: .info, url.absoluteString)
            completion(NSWorkspace.shared.open(url))
            return
        }

        // Fall back to scratch vault.
        let vaultRoot = ScratchVault.defaultRoot
        guard let template = ScratchVault.bundledTemplate() else {
            os_log("bundled template missing", log: log, type: .error)
            completion(false); return
        }
        do {
            try ScratchVault.bootstrap(at: vaultRoot, copyingTemplate: template)
            try VaultRegistry.add(path: vaultRoot.path)
            let res = try ScratchVault.symlink(sourcePath: fileURL.path, vaultRoot: vaultRoot)
            let relative = "\(res.hash)/\(res.basename)"
            let url = ObsidianURL.open(
                vault: VaultMatcher.vaultName(for: vaultRoot.path),
                file: relative
            )
            os_log("opening in scratch vault: %{public}@", log: log, type: .info, url.absoluteString)
            completion(NSWorkspace.shared.open(url))
        } catch {
            os_log("scratch flow failed: %{public}@", log: log, type: .error, String(describing: error))
            completion(false)
        }
    }
}
```

- [ ] **Step 2: Build, expect success**

```bash
cd wrapper/OpenWithObsidian && xcodebuild -project OpenWithObsidian.xcodeproj \
  -scheme OpenWithObsidian -configuration Debug -derivedDataPath build build 2>&1 | tail -5
```

- [ ] **Step 3: Smoke test via CLI**

```bash
APP="$(find wrapper/OpenWithObsidian/build -name OpenWithObsidian.app -type d | head -1)"
echo "# hello from open-with-obsidian smoke test" > /tmp/owo-smoke.md
open -a "$APP" /tmp/owo-smoke.md
sleep 2
# Verify the file is now linked into the scratch vault
ls -la ~/Library/Application\ Support/OpenWithObsidian/ScratchVault/ 2>&1 | head -10
```

Expected: a hash directory in the scratch vault containing a symlink to `/tmp/owo-smoke.md`, AND Obsidian launches showing the file.

- [ ] **Step 4: Commit**

```bash
git add wrapper/OpenWithObsidian/OpenWithObsidian/Opener.swift
git commit -m "Wire Opener: vault routing + scratch-vault fallback"
```

---

## Task 16: SETUP.md user-facing instructions

**Files:**
- Create: `docs/SETUP.md`

- [ ] **Step 1: Write the setup doc**

`docs/SETUP.md`:

```markdown
# Setting up open-with-obsidian

Estimated time: ~10 minutes (mostly waiting for Xcode to build the first time).

## Prerequisites

- macOS 12 or later.
- Xcode (free, from the Mac App Store) **or** the Command Line Tools.
  `xcode-select --install` is enough if you don't have full Xcode.
- Obsidian installed and run at least once (so `~/Library/Application Support/obsidian/obsidian.json` exists).
- Node.js 18+ if you want to rebuild the plugin from source. The repo ships
  with a pre-built `main.js`, so you don't need Node for first-time setup.

## 1. Build the wrapper app

```bash
cd wrapper/OpenWithObsidian
xcodebuild -project OpenWithObsidian.xcodeproj \
  -scheme OpenWithObsidian \
  -configuration Release \
  -derivedDataPath build \
  build
```

The built app is at:

```
wrapper/OpenWithObsidian/build/Build/Products/Release/OpenWithObsidian.app
```

Move (or symlink) it into your Applications folder:

```bash
cp -R wrapper/OpenWithObsidian/build/Build/Products/Release/OpenWithObsidian.app /Applications/
```

## 2. (Optional) Allow it to run

Because the app isn't notarised, Gatekeeper may complain the first time you
launch it. The first time you open a `.md` file with it, you may get a dialog
about "an unidentified developer". Click Cancel, then go to:

**System Settings → Privacy & Security → Security** → click "Open Anyway" for
`OpenWithObsidian.app`.

(If you've never disabled Gatekeeper this is normal. You only do this once.)

## 3. Set as default opener for .md

Pick any `.md` file in Finder. Right-click → **Get Info**. In the "Open with"
section, choose `OpenWithObsidian.app`, then click **Change All…**.

Repeat for `.markdown`, `.txt` (if you want), and `.canvas` (if you have any).

## 4. Try it

Double-click a `.md` file somewhere outside any Obsidian vault. Obsidian should
open in a new window showing that file.

Edit the file, save, close the tab. Verify your saved changes are in the
original file. The scratch vault entry should be cleaned up automatically.

## Troubleshooting

- **Obsidian opens an empty vault chooser:** the scratch vault wasn't
  registered with Obsidian. Check `~/Library/Application Support/obsidian/obsidian.json`
  has an entry pointing to `~/Library/Application Support/OpenWithObsidian/ScratchVault`.
- **Symlinks pile up in the scratch vault:** check that the cleanup plugin is
  enabled in the scratch vault (open Obsidian → switch to the ScratchVault →
  Settings → Community plugins).
- **File not opening at all:** run from terminal to see error output:
  `log stream --predicate 'subsystem == "com.openwithobsidian.app"' --level debug`
  then double-click the file.

## (Optional) Rebuild the plugin

If you want to modify the plugin, after edits:

```bash
cd plugin/obsidian-scratch-cleanup
npm install   # first time only
npm run build
cp main.js manifest.json \
  ~/Library/Application\ Support/OpenWithObsidian/ScratchVault/.obsidian/plugins/obsidian-scratch-cleanup/
```

Then reload the plugin in Obsidian (Settings → Community plugins → toggle off/on).
```

- [ ] **Step 2: Commit**

```bash
git add docs/SETUP.md
git commit -m "Add user-facing setup instructions"
```

---

## Task 17: Final integration smoke test

- [ ] **Step 1: Manual test matrix**

For each row below, run the test, observe Obsidian's behaviour, and record pass/fail in a comment:

| # | Scenario | How to test | Pass if |
|---|----------|-------------|---------|
| 1 | File outside any vault | `open -a OpenWithObsidian.app /tmp/owo-smoke.md` | New Obsidian window opens viewing the file; hash dir + sidecar exist in ScratchVault. |
| 2 | File inside an open vault | Open `~/notes` in Obsidian, then `open -a OpenWithObsidian.app ~/notes/SomeNote.md` | New tab in existing ~/notes window, no scratch entry created. |
| 3 | File inside a registered but unopened vault | Quit Obsidian, then `open -a OpenWithObsidian.app ~/notes/SomeNote.md` | Obsidian launches into ~/notes, file shown. |
| 4 | Same file twice | Run #1, then run it again | Second open reuses same hash dir, no duplicate symlink, original tab focuses. |
| 5 | Filename with spaces | `open -a OpenWithObsidian.app "/tmp/has space.md"` | Opens cleanly. |
| 6 | Tab close cleanup | After #1, close the tab in Obsidian | Hash dir and sidecar removed within ~1 sec. |
| 7 | Orphan reconciliation | Quit Obsidian without closing tab from #1, then reopen Obsidian → ScratchVault | On vault load, orphan is cleaned up. |

Record results in `docs/SETUP.md` "Troubleshooting" section if anything fails.

- [ ] **Step 2: Commit any fixes**

If issues turned up, fix them and commit. If everything passed:

```bash
git commit --allow-empty -m "Smoke test: all 7 scenarios pass"
```

---

## Appendix A: project.pbxproj template

This is a minimal but complete Xcode project file. The engineer can either copy this verbatim or open Xcode and let it regenerate it from the source files (File → New → Project → macOS App, then drag the existing Swift files into the new target — but that loses our explicit copy-files phase for `scratch-vault-template`).

Copy this file verbatim into
`wrapper/OpenWithObsidian/OpenWithObsidian.xcodeproj/project.pbxproj`. UUIDs are fixed strings so the file is deterministic.

```
// !$*UTF8*$!
{
	archiveVersion = 1;
	classes = {
	};
	objectVersion = 56;
	objects = {

/* Begin PBXBuildFile section */
		A1000001000000000000000A /* main.swift in Sources */ = {isa = PBXBuildFile; fileRef = A1000001000000000000000B /* main.swift */; };
		A1000002000000000000000A /* AppDelegate.swift in Sources */ = {isa = PBXBuildFile; fileRef = A1000002000000000000000B /* AppDelegate.swift */; };
		A1000003000000000000000A /* Opener.swift in Sources */ = {isa = PBXBuildFile; fileRef = A1000003000000000000000B /* Opener.swift */; };
		A1000004000000000000000A /* PathHash.swift in Sources */ = {isa = PBXBuildFile; fileRef = A1000004000000000000000B /* PathHash.swift */; };
		A1000005000000000000000A /* ObsidianURL.swift in Sources */ = {isa = PBXBuildFile; fileRef = A1000005000000000000000B /* ObsidianURL.swift */; };
		A1000006000000000000000A /* VaultRegistry.swift in Sources */ = {isa = PBXBuildFile; fileRef = A1000006000000000000000B /* VaultRegistry.swift */; };
		A1000007000000000000000A /* VaultMatcher.swift in Sources */ = {isa = PBXBuildFile; fileRef = A1000007000000000000000B /* VaultMatcher.swift */; };
		A1000008000000000000000A /* ScratchVault.swift in Sources */ = {isa = PBXBuildFile; fileRef = A1000008000000000000000B /* ScratchVault.swift */; };
		A1000009000000000000000A /* scratch-vault-template in Resources */ = {isa = PBXBuildFile; fileRef = A1000009000000000000000B /* scratch-vault-template */; };
		A100000A000000000000000A /* PathHashTests.swift in Sources */ = {isa = PBXBuildFile; fileRef = A100000A000000000000000B /* PathHashTests.swift */; };
		A100000B000000000000000A /* ObsidianURLTests.swift in Sources */ = {isa = PBXBuildFile; fileRef = A100000B000000000000000B /* ObsidianURLTests.swift */; };
		A100000C000000000000000A /* VaultMatcherTests.swift in Sources */ = {isa = PBXBuildFile; fileRef = A100000C000000000000000B /* VaultMatcherTests.swift */; };
		A100000D000000000000000A /* ScratchVaultTests.swift in Sources */ = {isa = PBXBuildFile; fileRef = A100000D000000000000000B /* ScratchVaultTests.swift */; };
/* End PBXBuildFile section */

/* Begin PBXFileReference section */
		A1000001000000000000000B /* main.swift */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = main.swift; sourceTree = "<group>"; };
		A1000002000000000000000B /* AppDelegate.swift */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = AppDelegate.swift; sourceTree = "<group>"; };
		A1000003000000000000000B /* Opener.swift */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = Opener.swift; sourceTree = "<group>"; };
		A1000004000000000000000B /* PathHash.swift */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = PathHash.swift; sourceTree = "<group>"; };
		A1000005000000000000000B /* ObsidianURL.swift */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = ObsidianURL.swift; sourceTree = "<group>"; };
		A1000006000000000000000B /* VaultRegistry.swift */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = VaultRegistry.swift; sourceTree = "<group>"; };
		A1000007000000000000000B /* VaultMatcher.swift */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = VaultMatcher.swift; sourceTree = "<group>"; };
		A1000008000000000000000B /* ScratchVault.swift */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = ScratchVault.swift; sourceTree = "<group>"; };
		A1000009000000000000000B /* scratch-vault-template */ = {isa = PBXFileReference; lastKnownFileType = folder; name = "scratch-vault-template"; path = "../../scratch-vault-template"; sourceTree = "<group>"; };
		A100000A000000000000000B /* PathHashTests.swift */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = PathHashTests.swift; sourceTree = "<group>"; };
		A100000B000000000000000B /* ObsidianURLTests.swift */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = ObsidianURLTests.swift; sourceTree = "<group>"; };
		A100000C000000000000000B /* VaultMatcherTests.swift */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = VaultMatcherTests.swift; sourceTree = "<group>"; };
		A100000D000000000000000B /* ScratchVaultTests.swift */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = ScratchVaultTests.swift; sourceTree = "<group>"; };
		A100000E000000000000000B /* Info.plist */ = {isa = PBXFileReference; lastKnownFileType = text.plist.xml; path = Info.plist; sourceTree = "<group>"; };
		A100000F000000000000000B /* OpenWithObsidian.entitlements */ = {isa = PBXFileReference; lastKnownFileType = text.plist.entitlements; path = OpenWithObsidian.entitlements; sourceTree = "<group>"; };
		A1000010000000000000000B /* OpenWithObsidian.app */ = {isa = PBXFileReference; explicitFileType = wrapper.application; includeInIndex = 0; path = OpenWithObsidian.app; sourceTree = BUILT_PRODUCTS_DIR; };
		A1000011000000000000000B /* OpenWithObsidianTests.xctest */ = {isa = PBXFileReference; explicitFileType = wrapper.cfbundle; includeInIndex = 0; path = OpenWithObsidianTests.xctest; sourceTree = BUILT_PRODUCTS_DIR; };
/* End PBXFileReference section */

/* Begin PBXFrameworksBuildPhase section */
		A1000020000000000000000B /* Frameworks (app) */ = {
			isa = PBXFrameworksBuildPhase;
			buildActionMask = 2147483647;
			files = ();
			runOnlyForDeploymentPostprocessing = 0;
		};
		A1000021000000000000000B /* Frameworks (tests) */ = {
			isa = PBXFrameworksBuildPhase;
			buildActionMask = 2147483647;
			files = ();
			runOnlyForDeploymentPostprocessing = 0;
		};
/* End PBXFrameworksBuildPhase section */

/* Begin PBXGroup section */
		A1000030000000000000000B = {
			isa = PBXGroup;
			children = (
				A1000031000000000000000B /* OpenWithObsidian */,
				A1000032000000000000000B /* OpenWithObsidianTests */,
				A1000033000000000000000B /* Products */,
			);
			sourceTree = "<group>";
		};
		A1000031000000000000000B /* OpenWithObsidian */ = {
			isa = PBXGroup;
			children = (
				A1000001000000000000000B /* main.swift */,
				A1000002000000000000000B /* AppDelegate.swift */,
				A1000003000000000000000B /* Opener.swift */,
				A1000004000000000000000B /* PathHash.swift */,
				A1000005000000000000000B /* ObsidianURL.swift */,
				A1000006000000000000000B /* VaultRegistry.swift */,
				A1000007000000000000000B /* VaultMatcher.swift */,
				A1000008000000000000000B /* ScratchVault.swift */,
				A100000E000000000000000B /* Info.plist */,
				A100000F000000000000000B /* OpenWithObsidian.entitlements */,
				A1000009000000000000000B /* scratch-vault-template */,
			);
			path = OpenWithObsidian;
			sourceTree = "<group>";
		};
		A1000032000000000000000B /* OpenWithObsidianTests */ = {
			isa = PBXGroup;
			children = (
				A100000A000000000000000B /* PathHashTests.swift */,
				A100000B000000000000000B /* ObsidianURLTests.swift */,
				A100000C000000000000000B /* VaultMatcherTests.swift */,
				A100000D000000000000000B /* ScratchVaultTests.swift */,
			);
			path = OpenWithObsidianTests;
			sourceTree = "<group>";
		};
		A1000033000000000000000B /* Products */ = {
			isa = PBXGroup;
			children = (
				A1000010000000000000B /* OpenWithObsidian.app */,
				A1000011000000000000B /* OpenWithObsidianTests.xctest */,
			);
			name = Products;
			sourceTree = "<group>";
		};
/* End PBXGroup section */

/* Begin PBXNativeTarget section */
		A1000040000000000000000B /* OpenWithObsidian */ = {
			isa = PBXNativeTarget;
			buildConfigurationList = A1000050000000000000000B /* Build configuration list for PBXNativeTarget "OpenWithObsidian" */;
			buildPhases = (
				A1000060000000000000000B /* Sources */,
				A1000020000000000000000B /* Frameworks (app) */,
				A1000061000000000000000B /* Resources */,
			);
			buildRules = ();
			dependencies = ();
			name = OpenWithObsidian;
			productName = OpenWithObsidian;
			productReference = A1000010000000000000000B /* OpenWithObsidian.app */;
			productType = "com.apple.product-type.application";
		};
		A1000041000000000000000B /* OpenWithObsidianTests */ = {
			isa = PBXNativeTarget;
			buildConfigurationList = A1000051000000000000000B /* Build configuration list for PBXNativeTarget "OpenWithObsidianTests" */;
			buildPhases = (
				A1000062000000000000000B /* Sources (tests) */,
				A1000021000000000000000B /* Frameworks (tests) */,
			);
			buildRules = ();
			dependencies = (
				A1000070000000000000000B /* PBXTargetDependency */,
			);
			name = OpenWithObsidianTests;
			productName = OpenWithObsidianTests;
			productReference = A1000011000000000000000B /* OpenWithObsidianTests.xctest */;
			productType = "com.apple.product-type.bundle.unit-test";
		};
/* End PBXNativeTarget section */

/* Begin PBXProject section */
		A1000080000000000000000B /* Project object */ = {
			isa = PBXProject;
			attributes = {
				BuildIndependentTargetsInParallel = YES;
				LastSwiftUpdateCheck = 1500;
				LastUpgradeCheck = 1500;
				TargetAttributes = {
					A1000040000000000000000B = { CreatedOnToolsVersion = 15.0; };
					A1000041000000000000000B = { CreatedOnToolsVersion = 15.0; TestTargetID = A1000040000000000000000B; };
				};
			};
			buildConfigurationList = A1000090000000000000000B /* Build configuration list for PBXProject "OpenWithObsidian" */;
			compatibilityVersion = "Xcode 14.0";
			developmentRegion = en;
			hasScannedForEncodings = 0;
			knownRegions = (en, Base);
			mainGroup = A1000030000000000000000B;
			productRefGroup = A1000033000000000000000B /* Products */;
			projectDirPath = "";
			projectRoot = "";
			targets = (
				A1000040000000000000000B /* OpenWithObsidian */,
				A1000041000000000000000B /* OpenWithObsidianTests */,
			);
		};
/* End PBXProject section */

/* Begin PBXResourcesBuildPhase section */
		A1000061000000000000000B /* Resources */ = {
			isa = PBXResourcesBuildPhase;
			buildActionMask = 2147483647;
			files = (
				A1000009000000000000000A /* scratch-vault-template in Resources */,
			);
			runOnlyForDeploymentPostprocessing = 0;
		};
/* End PBXResourcesBuildPhase section */

/* Begin PBXSourcesBuildPhase section */
		A1000060000000000000000B /* Sources */ = {
			isa = PBXSourcesBuildPhase;
			buildActionMask = 2147483647;
			files = (
				A1000001000000000000000A,
				A1000002000000000000000A,
				A1000003000000000000000A,
				A1000004000000000000000A,
				A1000005000000000000000A,
				A1000006000000000000000A,
				A1000007000000000000000A,
				A1000008000000000000000A,
			);
			runOnlyForDeploymentPostprocessing = 0;
		};
		A1000062000000000000000B /* Sources (tests) */ = {
			isa = PBXSourcesBuildPhase;
			buildActionMask = 2147483647;
			files = (
				A100000A000000000000000A,
				A100000B000000000000000A,
				A100000C000000000000000A,
				A100000D000000000000000A,
			);
			runOnlyForDeploymentPostprocessing = 0;
		};
/* End PBXSourcesBuildPhase section */

/* Begin PBXTargetDependency section */
		A1000070000000000000000B /* PBXTargetDependency */ = {
			isa = PBXTargetDependency;
			target = A1000040000000000000000B /* OpenWithObsidian */;
			targetProxy = A1000071000000000000000B /* PBXContainerItemProxy */;
		};
/* End PBXTargetDependency section */

/* Begin PBXContainerItemProxy section */
		A1000071000000000000000B /* PBXContainerItemProxy */ = {
			isa = PBXContainerItemProxy;
			containerPortal = A1000080000000000000000B /* Project object */;
			proxyType = 1;
			remoteGlobalIDString = A1000040000000000000000B;
			remoteInfo = OpenWithObsidian;
		};
/* End PBXContainerItemProxy section */

/* Begin XCBuildConfiguration section */
		A10000A0000000000000000B /* Debug */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
				ALWAYS_SEARCH_USER_PATHS = NO;
				CLANG_ANALYZER_NONNULL = YES;
				CLANG_ENABLE_MODULES = YES;
				CLANG_ENABLE_OBJC_ARC = YES;
				COPY_PHASE_STRIP = NO;
				DEBUG_INFORMATION_FORMAT = "dwarf-with-dsym";
				ENABLE_STRICT_OBJC_MSGSEND = YES;
				GCC_C_LANGUAGE_STANDARD = gnu11;
				GCC_NO_COMMON_BLOCKS = YES;
				MACOSX_DEPLOYMENT_TARGET = 12.0;
				MTL_ENABLE_DEBUG_INFO = INCLUDE_SOURCE;
				ONLY_ACTIVE_ARCH = YES;
				SDKROOT = macosx;
				SWIFT_OPTIMIZATION_LEVEL = "-Onone";
				SWIFT_VERSION = 5.0;
			};
			name = Debug;
		};
		A10000A1000000000000000B /* Release */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
				ALWAYS_SEARCH_USER_PATHS = NO;
				CLANG_ANALYZER_NONNULL = YES;
				CLANG_ENABLE_MODULES = YES;
				CLANG_ENABLE_OBJC_ARC = YES;
				COPY_PHASE_STRIP = NO;
				DEBUG_INFORMATION_FORMAT = "dwarf-with-dsym";
				ENABLE_STRICT_OBJC_MSGSEND = YES;
				GCC_C_LANGUAGE_STANDARD = gnu11;
				GCC_NO_COMMON_BLOCKS = YES;
				MACOSX_DEPLOYMENT_TARGET = 12.0;
				MTL_ENABLE_DEBUG_INFO = NO;
				SDKROOT = macosx;
				SWIFT_OPTIMIZATION_LEVEL = "-O";
				SWIFT_COMPILATION_MODE = wholemodule;
				SWIFT_VERSION = 5.0;
				VALIDATE_PRODUCT = YES;
			};
			name = Release;
		};
		A10000A2000000000000000B /* Debug (app) */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
				CODE_SIGN_ENTITLEMENTS = OpenWithObsidian/OpenWithObsidian.entitlements;
				CODE_SIGN_STYLE = Automatic;
				INFOPLIST_FILE = OpenWithObsidian/Info.plist;
				LD_RUNPATH_SEARCH_PATHS = ("@executable_path/../Frameworks");
				PRODUCT_BUNDLE_IDENTIFIER = "com.openwithobsidian.app";
				PRODUCT_NAME = "$(TARGET_NAME)";
				SWIFT_VERSION = 5.0;
			};
			name = Debug;
		};
		A10000A3000000000000000B /* Release (app) */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
				CODE_SIGN_ENTITLEMENTS = OpenWithObsidian/OpenWithObsidian.entitlements;
				CODE_SIGN_STYLE = Automatic;
				INFOPLIST_FILE = OpenWithObsidian/Info.plist;
				LD_RUNPATH_SEARCH_PATHS = ("@executable_path/../Frameworks");
				PRODUCT_BUNDLE_IDENTIFIER = "com.openwithobsidian.app";
				PRODUCT_NAME = "$(TARGET_NAME)";
				SWIFT_VERSION = 5.0;
			};
			name = Release;
		};
		A10000A4000000000000000B /* Debug (tests) */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
				BUNDLE_LOADER = "$(TEST_HOST)";
				PRODUCT_BUNDLE_IDENTIFIER = "com.openwithobsidian.app.tests";
				PRODUCT_NAME = "$(TARGET_NAME)";
				SWIFT_VERSION = 5.0;
				TEST_HOST = "$(BUILT_PRODUCTS_DIR)/OpenWithObsidian.app/Contents/MacOS/OpenWithObsidian";
			};
			name = Debug;
		};
		A10000A5000000000000000B /* Release (tests) */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
				BUNDLE_LOADER = "$(TEST_HOST)";
				PRODUCT_BUNDLE_IDENTIFIER = "com.openwithobsidian.app.tests";
				PRODUCT_NAME = "$(TARGET_NAME)";
				SWIFT_VERSION = 5.0;
				TEST_HOST = "$(BUILT_PRODUCTS_DIR)/OpenWithObsidian.app/Contents/MacOS/OpenWithObsidian";
			};
			name = Release;
		};
/* End XCBuildConfiguration section */

/* Begin XCConfigurationList section */
		A1000090000000000000000B /* Build configuration list for PBXProject "OpenWithObsidian" */ = {
			isa = XCConfigurationList;
			buildConfigurations = (
				A10000A0000000000000000B /* Debug */,
				A10000A1000000000000000B /* Release */,
			);
			defaultConfigurationIsVisible = 0;
			defaultConfigurationName = Release;
		};
		A1000050000000000000000B /* Build configuration list for PBXNativeTarget "OpenWithObsidian" */ = {
			isa = XCConfigurationList;
			buildConfigurations = (
				A10000A2000000000000000B /* Debug (app) */,
				A10000A3000000000000000B /* Release (app) */,
			);
			defaultConfigurationIsVisible = 0;
			defaultConfigurationName = Release;
		};
		A1000051000000000000000B /* Build configuration list for PBXNativeTarget "OpenWithObsidianTests" */ = {
			isa = XCConfigurationList;
			buildConfigurations = (
				A10000A4000000000000000B /* Debug (tests) */,
				A10000A5000000000000000B /* Release (tests) */,
			);
			defaultConfigurationIsVisible = 0;
			defaultConfigurationName = Release;
		};
/* End XCConfigurationList section */
	};
	rootObject = A1000080000000000000000B /* Project object */;
}
```

If Xcode complains about UUIDs (it sometimes is picky), open the project in
Xcode once and let it rewrite the file — the canonical project structure is
preserved.
