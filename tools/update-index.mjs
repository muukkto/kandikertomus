#!/usr/bin/env node
// Päivittää public/pohjat/index.json (POH-01, POH-02):
// - laskee sha256-tiivisteet uudelleen
// - lisää luetteloon kansion JSON-tiedostot, joita siinä ei vielä ole
// - poistaa rivit, joiden tiedostoa ei enää ole
// Käyttö: npm run index
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { join, basename } from "node:path";

const dir = join(import.meta.dirname, "..", "public", "pohjat");
const indexPath = join(dir, "index.json");
const index = JSON.parse(readFileSync(indexPath, "utf8"));
const kinds = ["template", "component", "calculator", "source", "theme", "interview"];

const sha256 = (file) => createHash("sha256").update(readFileSync(join(dir, file))).digest("hex");

function kindOf(data, file) {
  const s = typeof data.$schema === "string" ? basename(data.$schema) : "";
  const k = s.replace(".schema.json", "");
  if (kinds.includes(k)) return k;
  throw new Error(`${file}: tiedostotyyppiä ei tunnistettu $schema-kentästä`);
}

const before = index.files.length;
index.files = index.files.filter((f) => existsSync(join(dir, f.path)));
const removed = before - index.files.length;

const listed = new Set(index.files.map((f) => f.path));
let added = 0;
for (const file of readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "index.json").sort()) {
  if (listed.has(file)) continue;
  const data = JSON.parse(readFileSync(join(dir, file), "utf8"));
  const entry = { kind: kindOf(data, file), id: data.id, version: data.version, path: file };
  if (entry.kind === "template") {
    entry.title = data.title;
    if (data.description) entry.description = data.description;
  }
  index.files.push(entry);
  added++;
}

let changed = 0;
for (const f of index.files) {
  const h = sha256(f.path);
  if (f.sha256 !== h) changed++;
  f.sha256 = h;
}

if (added || removed || changed) {
  index.generated = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  writeFileSync(indexPath, JSON.stringify(index, null, 2) + "\n");
}
console.log(`index.json: ${index.files.length} tiedostoa, lisätty ${added}, poistettu ${removed}, tiiviste muuttui ${changed}`);
