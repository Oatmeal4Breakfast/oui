#!/usr/bin/env bun
import pkg from "./package.json" with { type: "json" };
import {
  formatMac,
  LookupError,
  lookupMac,
  normalizeMac,
} from "./src/lookup.ts";
import { createColors, renderInfo, shouldUseColor } from "./src/render.ts";
import { cleanupOldBinary, upgrade } from "./src/upgrade.ts";

interface CliOptions {
  json: boolean;
  noColor: boolean;
  help: boolean;
  version: boolean;
  macs: string[];
}

const HELP = `oui ${pkg.version} — MAC address vendor lookup

Usage
  oui <mac> [<mac> ...] [options]
  oui upgrade [--json]

Arguments
  <mac>  MAC address or OUI prefix, e.g. 00:1A:2B or 00-1A-2B-3C-4D-5E
         Separators ":", "-", ".", and spaces are optional.

Commands
  upgrade  Replace this binary with the latest GitHub release

Options
  -j, --json      Print the raw API response as JSON
      --no-color  Disable colored output
  -h, --help      Show this help
  -v, --version   Show the version

Examples
  oui 00:1A:2B:3C:4D:5E
  oui 001A.2B3C.4D5E 3C:5A:B4:00:00:00
  oui --json a4:83:e7

Data from https://maclookup.app
`;

function parseArgs(args: string[]): CliOptions {
  const options: CliOptions = {
    json: false,
    noColor: false,
    help: false,
    version: false,
    macs: [],
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]!;

    if (arg === "--") {
      options.macs.push(...args.slice(index + 1));
      break;
    }

    switch (arg) {
      case "-j":
      case "--json":
        options.json = true;
        break;
      case "--no-color":
        options.noColor = true;
        break;
      case "-h":
      case "--help":
        options.help = true;
        break;
      case "-v":
      case "--version":
        options.version = true;
        break;
      default:
        if (arg.startsWith("-") && arg !== "-") {
          throw new Error(`Unknown option "${arg}".`);
        }
        options.macs.push(arg);
    }
  }

  return options;
}

function invalidMacMessage(raw: string): string[] {
  return [
    `Invalid MAC address "${raw}".`,
    "Provide at least 6 hexadecimal digits, e.g. 00:1A:2B or 00:1A:2B:3C:4D:5E.",
  ];
}

async function readInstalledVersion(path: string): Promise<string | null> {
  try {
    const proc = Bun.spawn([path, "--version"], {
      stdout: "pipe",
      stderr: "ignore",
    });
    const [output] = await Promise.all([
      new Response(proc.stdout).text(),
      proc.exited,
    ]);
    const version = output.trim();

    return version || null;
  } catch {
    return null;
  }
}

async function runUpgrade(json: boolean, color: boolean): Promise<number> {
  const c = createColors(color);

  if (!json) {
    console.log(c.dim("Checking for the latest release..."));
  }

  try {
    const result = await upgrade();

    if (json) {
      const version = result.updated
        ? await readInstalledVersion(result.path)
        : pkg.version;
      console.log(
        JSON.stringify(
          {
            success: true,
            updated: result.updated,
            path: result.path,
            version,
          },
          null,
          2,
        ),
      );
      return 0;
    }

    if (result.updated) {
      const version = await readInstalledVersion(result.path);
      console.log(
        `${c.green("✔")} Updated oui${version ? ` to ${version}` : ""}.`,
      );
      console.log(`  ${c.dim(result.path)}`);
    } else {
      console.log(`${c.green("✔")} oui ${pkg.version} is already up to date.`);
    }

    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    if (json) {
      console.log(JSON.stringify({ success: false, error: message }, null, 2));
    } else {
      console.error(`  ${c.red("✖")} ${message}`);
    }

    return 1;
  }
}

async function main(): Promise<number> {
  await cleanupOldBinary();

  let options: CliOptions;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`oui: ${message}`);
    console.error("Run 'oui --help' for usage.");
    return 1;
  }

  if (options.help) {
    console.log(HELP);
    return 0;
  }

  if (options.version) {
    console.log(pkg.version);
    return 0;
  }

  if (options.macs.length === 0) {
    console.log(HELP);
    return 0;
  }

  const stdoutColor = shouldUseColor(process.stdout, options.noColor);
  const stderrColor = shouldUseColor(process.stderr, options.noColor);
  const err = createColors(stderrColor);
  const results: unknown[] = [];
  let failures = 0;

  if (options.macs[0]?.toLowerCase() === "upgrade") {
    if (options.macs.length > 1) {
      console.error(
        `  ${err.red("✖")} The upgrade command takes no arguments.`,
      );
      return 1;
    }

    return runUpgrade(options.json, stdoutColor);
  }

  for (const [index, raw] of options.macs.entries()) {
    const hex = normalizeMac(raw);

    if (!options.json && index > 0) {
      console.log();
    }

    if (!hex) {
      failures += 1;
      const [first, second] = invalidMacMessage(raw);

      if (options.json) {
        results.push({ success: false, query: raw, error: first });
      } else {
        console.error(`  ${err.red("✖")} ${err.bold(raw)}  ${first}`);
        console.error(`    ${err.dim(second!)}`);
      }

      continue;
    }

    try {
      const info = await lookupMac(hex);

      if (options.json) {
        results.push(info);
      } else {
        console.log(renderInfo(info, hex, { color: stdoutColor }));
      }
    } catch (error) {
      failures += 1;
      const message = error instanceof Error ? error.message : String(error);

      if (options.json) {
        results.push({
          success: false,
          query: formatMac(hex),
          error: message,
        });
        continue;
      }

      console.error(
        `  ${err.red("✖")} ${err.bold(formatMac(hex))}  ${message}`,
      );

      if (error instanceof LookupError && error.moreInfo) {
        console.error(`    ${err.dim(error.moreInfo)}`);
      }
    }
  }

  if (options.json) {
    const payload: unknown = results.length === 1 ? results[0] : results;
    console.log(JSON.stringify(payload, null, 2));
  }

  return failures > 0 ? 1 : 0;
}

process.exitCode = await main();
