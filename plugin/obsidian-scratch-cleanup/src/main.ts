import { Plugin, TFile } from "obsidian";
import { cleanupEntry } from "./cleanup";
import { findOrphans } from "./reconcile";
import {
  DEFAULT_SETTINGS,
  ScratchCleanupSettings,
  ScratchCleanupSettingTab,
} from "./settings";

interface ObsidianFileSystemAdapter {
  getBasePath(): string;
}

export default class ScratchCleanupPlugin extends Plugin {
  settings: ScratchCleanupSettings = DEFAULT_SETTINGS;
  private trackedByPath = new Map<string, string>();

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
    const adapter = this.app.vault.adapter as unknown as ObsidianFileSystemAdapter;
    return adapter.getBasePath();
  }

  trackOpen(path: string): void {
    const hash = leadingHash(path);
    if (hash !== null) this.trackedByPath.set(path, hash);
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
    for (const [path, hash] of this.trackedByPath) {
      if (!openPaths.has(path) && !openHashes.has(hash)) {
        cleanupEntry(this.vaultRoot(), hash);
        this.trackedByPath.delete(path);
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
