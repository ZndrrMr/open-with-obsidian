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
