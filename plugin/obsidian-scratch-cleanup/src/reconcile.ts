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
        return readlinkSync(full);
      }
    } catch {
      continue;
    }
  }
  return null;
}
