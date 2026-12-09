import { afterEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  isStandaloneExecutable,
  platformAsset,
  upgrade,
} from "../src/upgrade.ts";

const tempDirs: string[] = [];

afterEach(async () => {
  for (const dir of tempDirs.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
});

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "oui-upgrade-"));
  tempDirs.push(dir);
  return dir;
}

function sha256(value: string | Uint8Array): string {
  return createHash("sha256").update(value).digest("hex");
}

function serveRelease(
  asset: string,
  binary: Uint8Array,
  checksum = `${sha256(binary)}  ${asset}\n`,
): ReturnType<typeof Bun.serve> {
  return Bun.serve({
    port: 0,
    fetch(request) {
      const path = new URL(request.url).pathname;

      if (path === `/latest/download/${asset}`) {
        return new Response(binary);
      }

      if (path === "/latest/download/SHA256SUMS") {
        return new Response(checksum);
      }

      return new Response("Not found", { status: 404 });
    },
  });
}

describe("platformAsset", () => {
  test("maps supported platforms to release assets", () => {
    expect(platformAsset("darwin", "arm64")).toBe("oui-darwin-arm64");
    expect(platformAsset("darwin", "x64")).toBe("oui-darwin-x64");
    expect(platformAsset("linux", "x64")).toBe("oui-linux-x64");
    expect(platformAsset("linux", "arm64")).toBe("oui-linux-arm64");
    expect(platformAsset("win32", "x64")).toBe("oui-windows-x64.exe");
    expect(platformAsset("win32", "arm64")).toBe("oui-windows-arm64.exe");
  });

  test("rejects unsupported platforms", () => {
    expect(platformAsset("freebsd", "x64")).toBeNull();
    expect(platformAsset("darwin", "ia32")).toBeNull();
  });
});

describe("isStandaloneExecutable", () => {
  test("detects Bun runtimes", () => {
    expect(isStandaloneExecutable("/opt/homebrew/bin/bun")).toBe(false);
    expect(isStandaloneExecutable("C:\\Bun\\bun.exe")).toBe(false);
    expect(isStandaloneExecutable("/usr/local/bin/oui")).toBe(true);
    expect(isStandaloneExecutable("/usr/local/bin/oui.exe")).toBe(true);
  });
});

describe("upgrade", () => {
  test("replaces the binary after verifying its checksum", async () => {
    const dir = await makeTempDir();
    const target = join(dir, "oui");
    const asset = "oui-test-asset";
    const binary = new TextEncoder().encode("#!/bin/sh\necho 9.9.9\n");
    await writeFile(target, "old binary");

    const server = serveRelease(asset, binary);

    try {
      const result = await upgrade({
        execPath: target,
        assetName: asset,
        baseUrl: server.url.href,
      });

      expect(result.updated).toBe(true);
      expect(await readFile(target, "utf8")).toBe(
        new TextDecoder().decode(binary),
      );
      expect((await stat(target)).mode & 0o777).toBe(0o755);
    } finally {
      server.stop(true);
    }
  });

  test("reports when the binary is already up to date", async () => {
    const dir = await makeTempDir();
    const target = join(dir, "oui");
    const asset = "oui-test-asset";
    const binary = new TextEncoder().encode("current binary");
    await writeFile(target, binary);

    const server = serveRelease(asset, binary);

    try {
      const result = await upgrade({
        execPath: target,
        assetName: asset,
        baseUrl: server.url.href,
      });

      expect(result.updated).toBe(false);
      expect(await readFile(target, "utf8")).toBe("current binary");
    } finally {
      server.stop(true);
    }
  });

  test("does not replace the binary when the checksum is wrong", async () => {
    const dir = await makeTempDir();
    const target = join(dir, "oui");
    const asset = "oui-test-asset";
    const binary = new TextEncoder().encode("new binary");
    await writeFile(target, "old binary");

    const server = serveRelease(asset, binary, `${"0".repeat(64)}  ${asset}\n`);

    try {
      await expect(
        upgrade({
          execPath: target,
          assetName: asset,
          baseUrl: server.url.href,
        }),
      ).rejects.toThrow("checksum verification");

      expect(await readFile(target, "utf8")).toBe("old binary");
    } finally {
      server.stop(true);
    }
  });

  test("refuses to upgrade when running through Bun", async () => {
    await expect(
      upgrade({
        execPath: "/opt/homebrew/bin/bun",
        assetName: "oui-test-asset",
        baseUrl: "http://127.0.0.1:1",
      }),
    ).rejects.toThrow("installed binary");
  });
});
