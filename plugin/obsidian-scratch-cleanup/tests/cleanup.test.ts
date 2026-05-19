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
    realFile = join(vault, "..", `real-${Date.now()}-${Math.random()}.md`);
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
