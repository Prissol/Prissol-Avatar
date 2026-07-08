import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";

const nextDir = join(process.cwd(), ".next");

if (!existsSync(nextDir)) {
  process.exit(0);
}

// Production `next build` leaves BUILD_ID + server chunks that break `next dev`.
const hasProductionBuild = existsSync(join(nextDir, "BUILD_ID"));
const hasServerBundle = existsSync(join(nextDir, "server"));

if (hasProductionBuild && hasServerBundle) {
  rmSync(nextDir, { recursive: true, force: true });
  console.log("Removed stale production .next cache (fixes webpack runtime errors in dev).");
}
