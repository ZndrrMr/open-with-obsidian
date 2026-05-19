import { Plugin } from "obsidian";

export default class ScratchCleanupPlugin extends Plugin {
  async onload(): Promise<void> {
    console.log("obsidian-scratch-cleanup loaded");
  }
}
