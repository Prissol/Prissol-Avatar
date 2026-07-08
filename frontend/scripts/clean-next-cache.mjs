import { rmSync, existsSync } from "node:fs";
import { join } from "node:path";

const targets = [".next", ".turbo"];

for (const dir of targets) {
  const path = join(process.cwd(), dir);
  if (!existsSync(path)) continue;
  rmSync(path, { recursive: true, force: true });
  console.log(`Removed ${dir}`);
}

console.log("Frontend cache cleared.");
