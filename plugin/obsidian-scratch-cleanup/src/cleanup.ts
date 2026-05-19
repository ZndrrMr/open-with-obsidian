import { rmSync } from "node:fs";
import { join } from "node:path";
import { deleteSidecar } from "./sidecar";

export function cleanupEntry(vaultRoot: string, hash: string): void {
  rmSync(join(vaultRoot, hash), { recursive: true, force: true });
  deleteSidecar(vaultRoot, hash);
}
