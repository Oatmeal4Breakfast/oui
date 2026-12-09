import { formatMac, type MacInfo } from "./lookup.ts";

const ANSI = {
  reset: 0,
  bold: 1,
  dim: 2,
  red: 31,
  green: 32,
  yellow: 33,
  cyan: 36,
} as const;

export interface Colors {
  bold(text: string): string;
  dim(text: string): string;
  red(text: string): string;
  green(text: string): string;
  yellow(text: string): string;
  cyan(text: string): string;
}

function paint(enabled: boolean, code: number, text: string): string {
  return enabled ? `\u001b[${code}m${text}\u001b[0m` : text;
}

export function createColors(enabled: boolean): Colors {
  return {
    bold: (text) => paint(enabled, ANSI.bold, text),
    dim: (text) => paint(enabled, ANSI.dim, text),
    red: (text) => paint(enabled, ANSI.red, text),
    green: (text) => paint(enabled, ANSI.green, text),
    yellow: (text) => paint(enabled, ANSI.yellow, text),
    cyan: (text) => paint(enabled, ANSI.cyan, text),
  };
}

/** Decide whether to emit ANSI colors for a stream. */
export function shouldUseColor(
  stream: { isTTY?: boolean } = process.stdout,
  noColorFlag = false,
): boolean {
  if (noColorFlag || process.env.NO_COLOR !== undefined) {
    return false;
  }

  if (
    process.env.FORCE_COLOR !== undefined &&
    process.env.FORCE_COLOR !== "0"
  ) {
    return true;
  }

  return Boolean(stream.isTTY);
}

/** Wrap text to a maximum width, splitting words that are too long. */
export function wrapText(text: string, width: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";

  const pushLongWord = (word: string): string => {
    let rest = word;

    while (rest.length > width) {
      lines.push(rest.slice(0, width));
      rest = rest.slice(width);
    }

    return rest;
  };

  for (const word of words) {
    if (line.length === 0) {
      line = pushLongWord(word);
    } else if (line.length + 1 + word.length <= width) {
      line += ` ${word}`;
    } else {
      lines.push(line);
      line = pushLongWord(word);
    }
  }

  if (line.length > 0) {
    lines.push(line);
  }

  return lines.length > 0 ? lines : [""];
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

export interface RenderOptions {
  color?: boolean;
  width?: number;
}

/** Render a lookup result as a legible card. */
export function renderInfo(
  info: MacInfo,
  queryHex: string,
  options: RenderOptions = {},
): string {
  const c = createColors(options.color ?? false);
  const columns = options.width ?? process.stdout.columns ?? 80;
  const width = Math.max(36, Math.min(columns - 2, 76));
  const indent = "  ";
  const labelWidth = 9;
  const valueWidth = Math.max(20, width - labelWidth);
  const lines: string[] = [];

  const title = formatMac(queryHex);
  const kind = info.found && info.blockType ? `  ·  ${info.blockType}` : "";
  lines.push(`${indent}${c.bold(c.cyan(title))}${c.dim(kind)}`);
  lines.push(`${indent}${c.dim("─".repeat(width))}`);

  const field = (
    label: string,
    value: string,
    style: (text: string) => string = (text) => text,
  ): void => {
    wrapText(value, valueWidth).forEach((chunk, index) => {
      const prefix =
        index === 0
          ? `${indent}${c.dim(label.padEnd(labelWidth))}`
          : `${indent}${" ".repeat(labelWidth)}`;
      lines.push(prefix + style(chunk));
    });
  };

  if (!info.found) {
    lines.push(
      `${indent}${c.yellow("No vendor registered for this address.")}`,
    );

    if (info.isRand) {
      lines.push(`${indent}${c.dim("It appears to be a randomized address.")}`);
    } else {
      lines.push(
        `${indent}${c.dim("The prefix is not in the public OUI registry.")}`,
      );
    }

    return lines.join("\n");
  }

  field("Company", info.company || "Unknown", c.bold);

  if (info.country) {
    field("Country", info.country);
  }

  if (info.address) {
    field("Address", info.address);
  }

  if (info.blockStart && info.blockEnd) {
    const range = `${formatMac(info.blockStart)} – ${formatMac(info.blockEnd)}`;
    field("Block", range);
  }

  if (info.blockType) {
    const size = info.blockSize
      ? `  ·  ${formatNumber(info.blockSize)} addresses`
      : "";
    field("Type", `${info.blockType}${size}`);
  }

  if (info.updated) {
    field("Updated", info.updated);
  }

  if (info.isPrivate) {
    lines.push(`${indent}${c.dim("Registration details are marked private.")}`);
  }

  if (info.isRand) {
    lines.push(`${indent}${c.dim("This address appears to be randomized.")}`);
  }

  return lines.join("\n");
}
