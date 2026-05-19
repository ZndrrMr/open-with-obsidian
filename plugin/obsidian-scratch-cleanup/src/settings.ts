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
    containerEl.createEl("h2", {
      text: "Open With Obsidian — Scratch Cleanup",
    });

    new Setting(containerEl)
      .setName("Auto-clean on tab close")
      .setDesc("Remove the symlink and sidecar when the file's tab is closed.")
      .addToggle((t) =>
        t
          .setValue(this.plugin.settings.autoCleanOnClose)
          .onChange(async (v) => {
            this.plugin.settings.autoCleanOnClose = v;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Clean broken symlinks on startup")
      .setDesc(
        "If the original file has been deleted or moved, remove the scratch-vault entry.",
      )
      .addToggle((t) =>
        t
          .setValue(this.plugin.settings.cleanBrokenSymlinks)
          .onChange(async (v) => {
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
