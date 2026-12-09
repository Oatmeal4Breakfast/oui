export const DEFAULT_API_BASE = "https://api.maclookup.app/v2/macs";

export interface MacInfo {
  success: true;
  found: boolean;
  macPrefix: string;
  company: string;
  address: string;
  country: string;
  blockStart: string;
  blockEnd: string;
  blockSize: number;
  blockType: string;
  updated: string;
  isRand: boolean;
  isPrivate: boolean;
}

export interface ApiFailure {
  success: false;
  error: string;
  errorCode: number;
  moreInfo?: string;
}

export class LookupError extends Error {
  readonly code?: number;
  readonly moreInfo?: string;

  constructor(
    message: string,
    options: { code?: number; moreInfo?: string; cause?: unknown } = {},
  ) {
    super(message, { cause: options.cause });
    this.name = "LookupError";
    this.code = options.code;
    this.moreInfo = options.moreInfo;
  }
}

/**
 * Normalize user input to an uppercase hex MAC address or prefix.
 * Accepts the same separators as the API: ":", "-", ".", and spaces.
 * Returns null when the input cannot be a MAC address or prefix.
 */
export function normalizeMac(input: string): string | null {
  const hex = input.replace(/[\s:.-]/g, "").toUpperCase();

  if (!/^[0-9A-F]{6,12}$/.test(hex)) {
    return null;
  }

  return hex;
}

/** Format a hex string as a colon-separated MAC address. */
export function formatMac(hex: string): string {
  return (
    hex
      .toUpperCase()
      .match(/.{1,2}/g)
      ?.join(":") ?? hex.toUpperCase()
  );
}

export interface LookupOptions {
  baseUrl?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
}

/** Look up a normalized MAC address or prefix. */
export async function lookupMac(
  hex: string,
  options: LookupOptions = {},
): Promise<MacInfo> {
  const baseUrl = (
    options.baseUrl ??
    process.env.MACLOOKUP_API_BASE ??
    DEFAULT_API_BASE
  ).replace(/\/+$/, "");
  const url = `${baseUrl}/${encodeURIComponent(hex)}`;
  const timeout = AbortSignal.timeout(options.timeoutMs ?? 15_000);
  const signal = options.signal
    ? AbortSignal.any([options.signal, timeout])
    : timeout;

  let response: Response;
  try {
    response = await fetch(url, {
      headers: { accept: "application/json" },
      signal,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError")
    ) {
      throw new LookupError(
        "The lookup timed out. Check your connection and try again.",
        { cause: error },
      );
    }

    throw new LookupError(
      "Could not reach maclookup.app. Check your connection and try again.",
      { cause: error },
    );
  }

  let data: MacInfo | ApiFailure;
  try {
    data = (await response.json()) as MacInfo | ApiFailure;
  } catch (error) {
    throw new LookupError(
      `Unexpected response from the API (HTTP ${response.status}).`,
      { code: response.status, cause: error },
    );
  }

  if (data.success) {
    return data;
  }

  if (data.errorCode === 429 || response.status === 429) {
    throw new LookupError("Rate limit reached. Wait a moment and try again.", {
      code: 429,
      moreInfo: data.moreInfo,
    });
  }

  throw new LookupError(
    data.error || `The API request failed (HTTP ${response.status}).`,
    { code: data.errorCode, moreInfo: data.moreInfo },
  );
}
