import { mkdtempSync, rmSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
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
    mkdirSync(sidecarDir(vault), { recursive: true });
    writeFileSync(p, "{not json");
    expect(readSidecar(vault, "bad")).toBeNull();
    expect(existsSync(p)).toBe(false);
  });
});
