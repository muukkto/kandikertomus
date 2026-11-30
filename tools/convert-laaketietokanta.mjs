#!/usr/bin/env node
// Muuntaa Kanta-palveluiden Lääketietokannan (Laaketietokanta2022-skeema) XML-julkaisun vaihtoehtolähteeksi (KEN-10).
// Käyttö: node tools/convert-laaketietokanta.mjs [2022_kanta_laaketietokanta_*.xml] [--retrieved=VVVV-KK-PP] [--version=1.0.0]
// Tulos: public/pohjat/laakkeet-<versio>.json. Aja sen jälkeen `npm run index`.
// Tiedoston versio on 1.x.y (pohjat viittaavat pääversiolla `laakkeet@1`); Lääketietokannan julkaisun versio
// (esim. 2026.022) on `origin.version`-kentässä. Uusi julkaisu: `--version=1.1.0`.
//
// Pakkauksia on tuhansia, mutta potilaan lääkelistalla riittää valmiste: kauppanimi, vahvuus ja lääkemuoto.
// Pakkaukset yhdistetään siksi valmisteiksi. Valmisteen koodi on ensimmäisen pakkauksen yksilöintitunnus (VNR),
// ja hakusanoina ovat vaikuttavat aineet ja ATC-koodi. Lääkelistan taulukko täyttää sarakkeensa kohteen `data`-tiedoista
// (kauppanimi, vaikuttava_aine, vahvuus). Hintoja ja muita pakkaustietoja ei oteta mukaan.
import { readFileSync, writeFileSync, statSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const args = process.argv.slice(2);
const found = readdirSync(root).find((f) => /^2022_kanta_laaketietokanta_.*\.xml$/.test(f));
const input = args.find((a) => !a.startsWith("--")) ?? (found && join(root, found));
if (!input) throw new Error("Anna lääketietokannan XML-tiedosto argumenttina.");
const semver = args.find((a) => a.startsWith("--version="))?.slice(10) ?? "1.0.0";
const retrieved = args.find((a) => a.startsWith("--retrieved="))?.slice(12) ?? statSync(input).mtime.toISOString().slice(0, 10);

const decode = (s) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_m, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_m, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");

const xml = readFileSync(input, "utf8").replace(/^﻿/, "");
const version = /<Versionumero>([^<]+)</.exec(xml)?.[1]?.trim();
const validFrom = /<Alkupvm>([^<]+)</.exec(xml)?.[1];
const validTo = /<Loppupvm>([^<]+)</.exec(xml)?.[1];
if (!version) throw new Error("Versionumeroa ei löytynyt: onko tiedosto Lääketietokannan julkaisu?");

const text = (body, tag) => {
  const m = new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(body);
  return m ? decode(m[1]).trim() : "";
};
const attrOf = (body, tag, name) => {
  const m = new RegExp(`<${tag}\\b[^>]*?\\b${name}="([^"]*)"`).exec(body);
  return m ? decode(m[1]).trim() : "";
};

const products = new Map();
let packages = 0;
for (const m of xml.matchAll(/<Laakepakkaus>([\s\S]*?)<\/Laakepakkaus>/g)) {
  packages++;
  const body = m[1];
  const id = /<Yksilointitiedot>([\s\S]*?)<\/Yksilointitiedot>/.exec(body)?.[1] ?? "";
  const code = text(id, "Yksilointitunnus");
  const name = text(id, "Kauppanimi");
  if (!code || !name) continue;
  const strength = text(id.replace(/<VaikuttavaAine>[\s\S]*?<\/VaikuttavaAine>/g, ""), "Vahvuus");
  const form = attrOf(id, "Laakemuoto", "suomeksi");
  const substances = [...id.matchAll(/<Laakeaine\b[^>]*?\bsuomeksi="([^"]*)"/g)].map((s) => decode(s[1]).trim()).filter(Boolean);
  const atc = attrOf(body, "ATC", "koodi");
  const label = [name, strength, form].filter(Boolean).join(" ");
  const key = [name, strength, form, substances.join("|")].join("\u0001");
  if (products.has(key)) continue;
  products.set(key, {
    code,
    label,
    search: [...new Set([...substances, ...(atc ? [atc] : [])])],
    data: { kauppanimi: name, ...(substances.length ? { vaikuttava_aine: [...new Set(substances)].join(", ") } : {}), ...(strength ? { vahvuus: strength } : {}) },
  });
}

const items = [...products.values()]
  .map((p) => ({ code: p.code, label: p.label, ...(p.search.length ? { search: p.search } : {}), data: p.data }))
  .sort((a, b) => a.label.localeCompare(b.label, "fi") || a.code.localeCompare(b.code));
// Yksilöintitunnus on koodi: kahdella valmisteella ei saa olla samaa (saman VNR:n eri riviä ei pitäisi olla).
const byCode = new Map();
for (const i of items) if (!byCode.has(i.code)) byCode.set(i.code, i);
const unique = [...byCode.values()];
if (!unique.length) throw new Error("Yhtään valmistetta ei löytynyt.");

const file = {
  $schema: "../schema/source.schema.json",
  schemaVersion: 1,
  id: "laakkeet",
  version: semver,
  title: "Lääkevalmisteet",
  origin: {
    name: "Kanta – Lääketietokanta",
    version: `${version}${validFrom && validTo ? ` (voimassa ${validFrom}–${validTo})` : ""}`,
    retrieved,
  },
  textTemplate: "{label}",
  items: "__ITEMS__",
};
const out = join(root, "public", "pohjat", `laakkeet-${semver}.json`);
const rows = unique.map((i) => "    " + JSON.stringify(i)).join(",\n");
writeFileSync(out, JSON.stringify(file, null, 2).replace('"__ITEMS__"', `[\n${rows}\n  ]`) + "\n");
console.log(`${out}\n  ${packages} pakkausta -> ${unique.length} valmistetta (versio ${version})`);
