import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import * as v from "../../src/generated/validators.js";

const dir = join(import.meta.dirname, "..", "..", "public", "pohjat");
const read = (file: string) => JSON.parse(readFileSync(join(dir, file), "utf8"));
const index = read("index.json");

const validators = {
  template: v.validateTemplate,
  component: v.validateComponent,
  calculator: v.validateCalculator,
  source: v.validateSource,
  theme: v.validateTheme,
  interview: v.validateInterview,
} as const;

describe("public/pohjat", () => {
  it("index.json vastaa skeemaa", () => {
    expect(v.validateIndex(index), JSON.stringify(v.validateIndex.errors)).toBe(true);
  });

  it("jokainen kansion tiedosto on luettelossa", () => {
    const listed = new Set(index.files.map((f: { path: string }) => f.path));
    const missing = readdirSync(dir).filter((f: string) => f.endsWith(".json") && f !== "index.json" && !listed.has(f));
    expect(missing, "aja npm run index").toEqual([]);
  });

  for (const entry of index.files as { kind: keyof typeof validators; path: string; sha256: string; id: string; version: string }[]) {
    it(`${entry.path}: tiiviste, tunniste ja skeema`, () => {
      const bytes = readFileSync(join(dir, entry.path));
      expect(createHash("sha256").update(bytes).digest("hex"), "aja npm run index").toBe(entry.sha256);
      const data = JSON.parse(bytes.toString("utf8"));
      expect(data.id).toBe(entry.id);
      expect(data.version).toBe(entry.version);
      const validate = validators[entry.kind];
      expect(validate(data), JSON.stringify(validate.errors?.slice(0, 3))).toBe(true);
    });
  }
});

describe("tests/fixtures", () => {
  it("esimerkkipotilas vastaa vientiskeemaa", () => {
    const file = join(import.meta.dirname, "..", "fixtures", "export.esimerkki-rintakipu.json");
    const data = JSON.parse(readFileSync(file, "utf8"));
    expect(v.validateExport(data), JSON.stringify(v.validateExport.errors?.slice(0, 3))).toBe(true);
  });
});
