import { createHash } from "node:crypto";
import { chmod, realpath, rename, rm } from "node:fs/promises";
import { basename, dirname, join } from "node:path";

export const REPO = "Oatmeal4Breakfast/oui";
export const DEFAULT_RELEASES_BASE = `https://github.com/${REPO}/releases`;

const DOWNLOAD_TIMEOUT_MS = 5 * 60 * 1000;
const CHECKSUM_TIMEOUT_MS = 30 * 1000;

export class UpgradeError extends Error {
  constructor(message: string, options: { cause?: unknown } = {}) {
    super(message, { cause: options.cause });
    this.name = "UpgradeError";
  }
}

export interface UpgradeOptions {
  baseUrl?: string;
  execPath?: string;
  assetName?: string;
}

export interface UpgradeResult {
  updated: boolean;
  path: string;
}

/** Map the current platform to a release asset name. */
export function platformAsset(
  platform: string = process.platform,
  arch: string = process.arch,
): string | null {
  const osName =
    platform === "darwin"
      ? "darwin"
      : platform === "linux"
        ? "linux"
        : platform === "win32"
          ? "windows"
          : null;

  if (!osName || (arch !== "x64" && arch !== "arm64")) {
    return null;
  }

  const extension = platform === "win32" ? ".exe" : "";
  return `oui-${osName}-${arch}${extension}`;
}

/** True when running as a compiled oui binary rather than through Bun. */
export function isStandaloneExecutable(execPath: string): boolean {
  const name = (execPath.split(/[\\/]/).pop() ?? "").toLowerCase();
  return name !== "bun" && name !== "bun.exe";
}

function sha256(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function checksumFor(sums: string, asset: string): string | null {
  for (const line of sums.split(/\r?\n/)) {
    const [hash, name] = line.trim().split(/\s+/);

    if (hash && name === asset) {
      return hash.toLowerCase();
    }
  }

  return null;
}

async function download(url: string, timeoutMs: number): Promise<Uint8Array> {
  let response: Response;

  try {
    response = await fetch(url, {
      headers: { accept: "application/octet-stream" },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError")
    ) {
      throw new UpgradeError(`Timed out downloading ${url}.`, { cause: error });
    }

    throw new UpgradeError(
      `Could not download ${url}. Check your connection and try again.`,
      { cause: error },
    );
  }

  if (!response.ok) {
    throw new UpgradeError(
      `Download failed with HTTP ${response.status}: ${url}`,
    );
  }

  return new Uint8Array(await response.arrayBuffer());
}

function replacementError(targetPath: string, error: unknown): UpgradeError {
  if (error instanceof UpgradeError) {
    return error;
  }

  const code = (error as { code?: string } | undefined)?.code;
  if (code === "EACCES" || code === "EPERM") {
    return new UpgradeError(
      `Cannot update ${targetPath}: permission denied. Reinstall using the install script.`,
      { cause: error },
    );
  }

  const message = error instanceof Error ? error.message : String(error);
  return new UpgradeError(`Could not update ${targetPath}: ${message}`, {
    cause: error,
  });
}

/** On Windows a running executable cannot be overwritten, only renamed. */
async function replaceOnWindows(
  targetPath: string,
  tempPath: string,
): Promise<void> {
  const oldPath = `${targetPath}.old`;

  await rm(oldPath, { force: true }).catch(() => {});
  await rename(targetPath, oldPath);

  try {
    await rename(tempPath, targetPath);
  } catch (error) {
    await rename(oldPath, targetPath).catch(() => {});
    throw error;
  }

  // The old image stays locked until this process exits. It is removed on
  // the next startup by cleanupOldBinary().
  await rm(oldPath, { force: true }).catch(() => {});
}

async function replaceBinary(
  targetPath: string,
  bytes: Uint8Array,
): Promise<void> {
  const tempPath = join(
    dirname(targetPath),
    `.${basename(targetPath)}.new-${process.pid}-${Date.now()}`,
  );

  try {
    await Bun.write(tempPath, bytes);
    await chmod(tempPath, 0o755);

    if (process.platform === "win32") {
      await replaceOnWindows(targetPath, tempPath);
    } else {
      await rename(tempPath, targetPath);
    }
  } catch (error) {
    throw replacementError(targetPath, error);
  } finally {
    await rm(tempPath, { force: true }).catch(() => {});
  }
}

/** Remove the renamed old binary left behind by a Windows upgrade. */
export async function cleanupOldBinary(): Promise<void> {
  if (
    process.platform !== "win32" ||
    !isStandaloneExecutable(process.execPath)
  ) {
    return;
  }

  await rm(`${process.execPath}.old`, { force: true }).catch(() => {});
}

/** Download and install the latest release binary over the current one. */
export async function upgrade(
  options: UpgradeOptions = {},
): Promise<UpgradeResult> {
  const requestedPath = options.execPath ?? process.execPath;

  if (!isStandaloneExecutable(requestedPath)) {
    throw new UpgradeError(
      "oui upgrade only works from an installed binary. Reinstall using the install script.",
    );
  }

  let targetPath = requestedPath;
  try {
    targetPath = await realpath(requestedPath);
  } catch {
    // Keep the original path if it cannot be resolved.
  }

  if (!isStandaloneExecutable(targetPath)) {
    throw new UpgradeError(
      "oui upgrade only works from an installed binary. Reinstall using the install script.",
    );
  }

  const asset = options.assetName ?? platformAsset();
  if (!asset) {
    throw new UpgradeError(
      `Unsupported platform: ${process.platform}-${process.arch}.`,
    );
  }

  const baseUrl = (
    options.baseUrl ??
    process.env.OUI_BASE_URL ??
    DEFAULT_RELEASES_BASE
  ).replace(/\/+$/, "");
  const releaseBase = `${baseUrl}/latest/download`;

  const [binary, sumsFile] = await Promise.all([
    download(`${releaseBase}/${asset}`, DOWNLOAD_TIMEOUT_MS),
    download(`${releaseBase}/SHA256SUMS`, CHECKSUM_TIMEOUT_MS),
  ]);

  const expected = checksumFor(new TextDecoder().decode(sumsFile), asset);
  if (!expected) {
    throw new UpgradeError(`No checksum found for ${asset} in the release.`);
  }

  const actual = sha256(binary);
  if (actual !== expected) {
    throw new UpgradeError(
      "The downloaded binary failed checksum verification. Aborting.",
    );
  }

  const current = new Uint8Array(await Bun.file(targetPath).arrayBuffer());
  if (sha256(current) === actual) {
    return { updated: false, path: targetPath };
  }

  await replaceBinary(targetPath, binary);
  return { updated: true, path: targetPath };
}
