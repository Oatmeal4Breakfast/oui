#!/usr/bin/env bun
import { createHash } from "node:crypto";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

interface Target {
  asset: string;
  bunTarget: string;
}

const root = join(import.meta.dir, "..");
const dist = join(root, "dist");

const targets: Target[] = [
  { asset: "oui-darwin-arm64", bunTarget: "bun-darwin-arm64" },
  { asset: "oui-darwin-x64", bunTarget: "bun-darwin-x64" },
  { asset: "oui-linux-arm64", bunTarget: "bun-linux-arm64" },
  { asset: "oui-linux-x64", bunTarget: "bun-linux-x64" },
  {
    asset: "oui-windows-arm64.exe",
    bunTarget: "bun-windows-arm64",
  },
  {
    asset: "oui-windows-x64.exe",
    bunTarget: "bun-windows-x64",
  },
];

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

for (const { asset, bunTarget } of targets) {
  console.log(`\nBuilding ${asset}...`);

  const args = [
    "build",
    "--compile",
    `--target=${bunTarget}`,
    join(root, "index.ts"),
    `--outfile=${join(dist, asset)}`,
  ];

  const result = Bun.spawn(["bun", ...args], {
    cwd: root,
    stdout: "inherit",
    stderr: "inherit",
  });

  const exitCode = await result.exited;
  if (exitCode !== 0) {
    throw new Error(`Failed to build ${asset} (exit code ${exitCode}).`);
  }
}

const assets = (await readdir(dist)).sort();
const checksums: string[] = [];

for (const asset of assets) {
  const bytes = await Bun.file(join(dist, asset)).arrayBuffer();
  const hash = createHash("sha256").update(Buffer.from(bytes)).digest("hex");
  checksums.push(`${hash}  ${asset}`);
}

await writeFile(join(dist, "SHA256SUMS"), `${checksums.join("\n")}\n`);

console.log(`\nWrote ${assets.length} binaries and SHA256SUMS to dist/`);
