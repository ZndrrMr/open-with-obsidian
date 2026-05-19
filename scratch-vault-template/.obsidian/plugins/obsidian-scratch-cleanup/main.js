/* obsidian-scratch-cleanup */
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => ScratchCleanupPlugin,
  leadingHash: () => leadingHash
});
module.exports = __toCommonJS(main_exports);
var import_obsidian2 = require("obsidian");

// src/cleanup.ts
var import_node_fs2 = require("fs");
var import_node_path2 = require("path");

// src/sidecar.ts
var import_node_fs = require("fs");
var import_node_path = require("path");
function sidecarDir(vaultRoot) {
  return (0, import_node_path.join)(vaultRoot, ".openwith");
}
function sidecarPath(vaultRoot, hash) {
  return (0, import_node_path.join)(sidecarDir(vaultRoot), `${hash}.json`);
}
function readSidecar(vaultRoot, hash) {
  const p = sidecarPath(vaultRoot, hash);
  if (!(0, import_node_fs.existsSync)(p))
    return null;
  try {
    const raw = (0, import_node_fs.readFileSync)(p, "utf-8");
    const parsed = JSON.parse(raw);
    if (typeof parsed.source !== "string") {
      (0, import_node_fs.rmSync)(p, { force: true });
      return null;
    }
    return {
      source: parsed.source,
      openedAt: typeof parsed.openedAt === "number" ? parsed.openedAt : 0
    };
  } catch {
    (0, import_node_fs.rmSync)(p, { force: true });
    return null;
  }
}
function listSidecarHashes(vaultRoot) {
  const dir = sidecarDir(vaultRoot);
  if (!(0, import_node_fs.existsSync)(dir))
    return [];
  return (0, import_node_fs.readdirSync)(dir).filter((n) => n.endsWith(".json")).map((n) => n.slice(0, -".json".length));
}
function deleteSidecar(vaultRoot, hash) {
  (0, import_node_fs.rmSync)(sidecarPath(vaultRoot, hash), { force: true });
}

// src/cleanup.ts
function cleanupEntry(vaultRoot, hash) {
  (0, import_node_fs2.rmSync)((0, import_node_path2.join)(vaultRoot, hash), { recursive: true, force: true });
  deleteSidecar(vaultRoot, hash);
}

// src/reconcile.ts
var import_node_fs3 = require("fs");
var import_node_path3 = require("path");
function findOrphans(vaultRoot, openHashes, cleanBrokenSymlinks) {
  const orphans = [];
  for (const hash of listSidecarHashes(vaultRoot)) {
    if (openHashes.has(hash))
      continue;
    const dir = (0, import_node_path3.join)(vaultRoot, hash);
    if (!(0, import_node_fs3.existsSync)(dir)) {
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
      if (link !== null && !(0, import_node_fs3.existsSync)(link)) {
        orphans.push(hash);
        continue;
      }
    }
    orphans.push(hash);
  }
  return orphans;
}
function firstSymlinkIn(dir) {
  for (const entry of (0, import_node_fs3.readdirSync)(dir)) {
    const full = (0, import_node_path3.join)(dir, entry);
    try {
      const st = (0, import_node_fs3.lstatSync)(full);
      if (st.isSymbolicLink()) {
        return (0, import_node_fs3.readlinkSync)(full);
      }
    } catch {
      continue;
    }
  }
  return null;
}

// src/settings.ts
var import_obsidian = require("obsidian");
var DEFAULT_SETTINGS = {
  autoCleanOnClose: true,
  cleanBrokenSymlinks: true
};
var ScratchCleanupSettingTab = class extends import_obsidian.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", {
      text: "Open With Obsidian \u2014 Scratch Cleanup"
    });
    new import_obsidian.Setting(containerEl).setName("Auto-clean on tab close").setDesc("Remove the symlink and sidecar when the file's tab is closed.").addToggle(
      (t) => t.setValue(this.plugin.settings.autoCleanOnClose).onChange(async (v) => {
        this.plugin.settings.autoCleanOnClose = v;
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("Clean broken symlinks on startup").setDesc(
      "If the original file has been deleted or moved, remove the scratch-vault entry."
    ).addToggle(
      (t) => t.setValue(this.plugin.settings.cleanBrokenSymlinks).onChange(async (v) => {
        this.plugin.settings.cleanBrokenSymlinks = v;
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("Run cleanup now").setDesc("Force a reconciliation pass.").addButton(
      (b) => b.setButtonText("Run").onClick(() => this.plugin.reconcileNow())
    );
  }
};

// src/main.ts
var ScratchCleanupPlugin = class extends import_obsidian2.Plugin {
  constructor() {
    super(...arguments);
    this.settings = DEFAULT_SETTINGS;
    this.trackedByPath = /* @__PURE__ */ new Map();
  }
  async onload() {
    await this.loadSettings();
    this.addSettingTab(new ScratchCleanupSettingTab(this.app, this));
    this.addCommand({
      id: "scratch-cleanup-now",
      name: "Clean stale scratch entries",
      callback: () => this.reconcileNow()
    });
    this.registerEvent(
      // @ts-ignore - workspace.on signature is loose
      this.app.workspace.on("file-open", (file) => {
        if (!file)
          return;
        this.trackOpen(file.path);
      })
    );
    this.registerEvent(
      // @ts-ignore
      this.app.workspace.on("layout-change", () => {
        if (!this.settings.autoCleanOnClose)
          return;
        this.cleanupClosed();
      })
    );
    this.app.workspace.onLayoutReady(() => this.reconcileNow());
  }
  vaultRoot() {
    const adapter = this.app.vault.adapter;
    return adapter.getBasePath();
  }
  trackOpen(path) {
    const hash = leadingHash(path);
    if (hash !== null)
      this.trackedByPath.set(path, hash);
  }
  cleanupClosed() {
    const openPaths = /* @__PURE__ */ new Set();
    this.app.workspace.iterateAllLeaves((leaf) => {
      const file = leaf?.view?.file;
      if (file)
        openPaths.add(file.path);
    });
    const openHashes = /* @__PURE__ */ new Set();
    for (const p of openPaths) {
      const h = leadingHash(p);
      if (h !== null)
        openHashes.add(h);
    }
    for (const [path, hash] of this.trackedByPath) {
      if (!openPaths.has(path) && !openHashes.has(hash)) {
        cleanupEntry(this.vaultRoot(), hash);
        this.trackedByPath.delete(path);
      }
    }
  }
  reconcileNow() {
    const openHashes = /* @__PURE__ */ new Set();
    this.app.workspace.iterateAllLeaves((leaf) => {
      const file = leaf?.view?.file;
      if (!file)
        return;
      const h = leadingHash(file.path);
      if (h !== null)
        openHashes.add(h);
    });
    const orphans = findOrphans(
      this.vaultRoot(),
      openHashes,
      this.settings.cleanBrokenSymlinks
    );
    for (const hash of orphans) {
      cleanupEntry(this.vaultRoot(), hash);
    }
  }
  async loadSettings() {
    const loaded = await this.loadData();
    this.settings = { ...DEFAULT_SETTINGS, ...loaded ?? {} };
  }
  async saveSettings() {
    await this.saveData(this.settings);
  }
};
function leadingHash(vaultPath) {
  const m = vaultPath.match(/^([0-9a-f]{12})\//);
  return m ? m[1] : null;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  leadingHash
});
