import { describe, expect, test } from "bun:test";
import { formatMac, normalizeMac, type MacInfo } from "../src/lookup.ts";
import { renderInfo, wrapText } from "../src/render.ts";

describe("normalizeMac", () => {
  test("accepts common separators, case-insensitively", () => {
    const expected = "001A2B3C4D5E";

    for (const input of [
      "001A2B3C4D5E",
      "00:1a:2b:3c:4d:5e",
      "00-1A-2B-3C-4D-5E",
      "001A.2B3C.4D5E",
      "00.1A.2B.3C.4D.5E",
      "00 1A 2B 3C 4D 5E",
      "0:0:1:A:2:B:3:C:4:D:5:E",
    ]) {
      expect(normalizeMac(input)).toBe(expected);
    }
  });

  test("accepts six-digit prefixes", () => {
    expect(normalizeMac("001a2b")).toBe("001A2B");
    expect(normalizeMac("00:1A:2B")).toBe("001A2B");
  });

  test("rejects invalid input", () => {
    for (const input of [
      "",
      "00:1A",
      "GGGGGG",
      "00:1A:2B:3C:4D:5E:6F",
      "hello world",
    ]) {
      expect(normalizeMac(input)).toBeNull();
    }
  });
});

describe("formatMac", () => {
  test("groups hex digits into pairs", () => {
    expect(formatMac("001A2B")).toBe("00:1A:2B");
    expect(formatMac("001a2b3c4d5e")).toBe("00:1A:2B:3C:4D:5E");
  });
});

describe("wrapText", () => {
  test("wraps on word boundaries", () => {
    expect(wrapText("the quick brown fox", 12)).toEqual([
      "the quick",
      "brown fox",
    ]);
  });

  test("hard-splits long words", () => {
    expect(wrapText("abcdefghij", 4)).toEqual(["abcd", "efgh", "ij"]);
  });

  test("returns an empty line for empty text", () => {
    expect(wrapText("", 20)).toEqual([""]);
  });
});

const sample: MacInfo = {
  success: true,
  found: true,
  macPrefix: "001A2B",
  company: "Ayecom Technology Co., Ltd.",
  address: "No. 25, R&D Road 2, Science-Based Industrial Park, Hsinchu 300, TW",
  country: "TW",
  blockStart: "001A2B000000",
  blockEnd: "001A2BFFFFFF",
  blockSize: 16777215,
  blockType: "MA-L",
  updated: "2015-11-17",
  isRand: false,
  isPrivate: false,
};

describe("renderInfo", () => {
  test("renders vendor details without ANSI codes", () => {
    const output = renderInfo(sample, "001A2B3C4D5E", {
      color: false,
      width: 80,
    });

    expect(output).toContain("00:1A:2B:3C:4D:5E");
    expect(output).toContain("Ayecom Technology Co., Ltd.");
    expect(output).toContain("00:1A:2B:00:00:00 – 00:1A:2B:FF:FF:FF");
    expect(output).toContain("MA-L");
    expect(output).toContain("16,777,215 addresses");
    expect(output).toContain("2015-11-17");
    expect(output).not.toContain("\u001b[");
  });

  test("renders a not-found address", () => {
    const output = renderInfo(
      {
        ...sample,
        found: false,
        company: "",
        address: "",
        country: "",
        blockStart: "",
        blockEnd: "",
        blockSize: 0,
        blockType: "",
        updated: "",
        isRand: true,
      },
      "AABBCCDDEEFF",
      { color: false },
    );

    expect(output).toContain("AA:BB:CC:DD:EE:FF");
    expect(output).toContain("No vendor registered");
    expect(output).toContain("randomized");
  });

  test("emits ANSI codes when color is enabled", () => {
    const output = renderInfo(sample, "001A2B", { color: true });

    expect(output).toContain("\u001b[");
  });
});
