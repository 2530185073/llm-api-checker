import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadDetector } from "lmfpd-sdk";

const staging = await mkdtemp(join(tmpdir(), "checker-workers-"));
try {
  const cache = join(staging, "data.bin");
  await loadDetector({ cache });
  const bytes = await readFile(cache);
  const end = 4 + bytes.readUInt32LE(0);
  const bank = JSON.parse(bytes.subarray(4, end));
  const assets = ".open-next/assets/checker-data";
  await mkdir(assets, { recursive: true });
  await Promise.all([
    writeFile(join(assets, "fingerprint.bin"), bytes),
    writeFile(join(assets, "fingerprint.json"), JSON.stringify({
      modelCount: bank.models.length,
      builtAt: bank.built_at,
    })),
  ]);
  console.log("Workers fingerprint reference: %d models (%s)", bank.models.length, bank.built_at);
} finally {
  await rm(staging, { recursive: true, force: true });
}
