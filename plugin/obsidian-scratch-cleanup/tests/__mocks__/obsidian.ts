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
