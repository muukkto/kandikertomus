#!/usr/bin/env node
// Muuntaa THL:n Tautiluokitus ICD-10:n Kanta-koodistopalvelun XML-julkaisun vaihtoehtolähteeksi (KEN-10).
// Käyttö: node tools/convert-icd10.mjs [icd10_thl.xml] [--retrieved=VVVV-KK-PP] [--version=1.0.0]
// Tulos: public/pohjat/icd10-<versio>.json. Aja sen jälkeen `npm run index`.
// Tiedoston versio on 1.x.y: pohjat viittaavat lähteeseen pääversiolla (`icd10@1`), joten uusi THL-julkaisu
// nostaa vain minor- tai patch-numeroa (`--version=1.1.0`), ja julkaisun versio on `origin.version`-kentässä.
//
// Mukaan otetaan lehtisolmut (`Lehtisolmu` = T), joilla on tavallinen koodi, mahdollisesti perässä ' + * # &' -merkki.
// Luvut, koodivälit ("A00-B99") ja kategoriat, joilla on alakoodeja ("I21"), jätetään pois, samoin yhdistelmäkoodit
// ("A01.0+G01"). Vanhentuneet koodit tulevat mukaan `deprecated`-merkinnällä. Englanninkielinen nimi on hakusana.
import { readFileSync, writeFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const args = process.argv.slice(2);
const input = args.find((a) => !a.startsWith("--")) ?? join(root, "icd10_thl.xml");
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

const xml = readFileSync(input, "utf8");
const head = xml.slice(0, xml.indexOf("<termitementry"));
const lastModified = /lastmodifieddate="(\d{4}-\d{2}-\d{2})/.exec(head)?.[1];
const longName = /<attribute type="longname"[^>]*>([^<]*)</.exec(head)?.[1];

const attr = (body, type) => {
  const m = new RegExp(`<attribute type="${type}"[^>]*?(?:/>|>([^<]*)</attribute>)`).exec(body);
  return m?.[1] ? decode(m[1]).trim() : "";
};

const CODE = /^[A-Z][0-9A-Z]{2}(?:\.[0-9]{1,2})?[+*#&]?$/;
const items = [];
const seen = new Set();
const skipped = { vali: 0, ei_lehti: 0, yhdistelma: 0, ilman_nimea: 0 };
const now = Date.now();

for (const m of xml.matchAll(/<termitementry id="([^"]+)"([^>]*)>([\s\S]*?)<\/termitementry>/g)) {
  const code = decode(m[1]);
  const body = m[3];
  if (/^[A-Z0-9]{3}-[A-Z0-9]{3}$/.test(code)) {
    skipped.vali++;
    continue;
  }
  if (attr(body, "Lehtisolmu") !== "T") {
    skipped.ei_lehti++;
    continue;
  }
  if (!CODE.test(code)) {
    skipped.yhdistelma++;
    continue;
  }
  const label = attr(body, "longname");
  if (!label) {
    skipped.ilman_nimea++;
    continue;
  }
  if (seen.has(code)) continue;
  seen.add(code);
  const exp = /expirationdate="(\d{4}-\d{2}-\d{2})/.exec(m[2])?.[1];
  const en = attr(body, "Long_name");
  const item = { code, label };
  if (en && en.toLowerCase() !== label.toLowerCase()) item.search = [en];
  if (exp && Date.parse(exp) < now) item.deprecated = true;
  items.push(item);
}

items.sort((a, b) => a.code.localeCompare(b.code, "en"));
if (!items.length) throw new Error("Yhtään koodia ei löytynyt: onko tiedosto koodistopalvelun ICD-10-julkaisu?");

const file = {
  $schema: "../schema/source.schema.json",
  schemaVersion: 1,
  id: "icd10",
  version: semver,
  title: "ICD-10",
  origin: {
    name: `THL – ${longName ?? "Tautiluokitus ICD-10"}`,
    oid: "1.2.246.537.6.1",
    url: "https://koodistopalvelu.kanta.fi/codeserver/pages/classification-view-page.xhtml?classificationKey=23&versionKey=58",
    ...(lastModified ? { version: `muokattu ${lastModified}` } : {}),
    retrieved,
  },
  textTemplate: "{label} ({code})",
  items: "__ITEMS__",
};
const out = join(root, "public", "pohjat", `icd10-${semver}.json`);
const rows = items.map((i) => "    " + JSON.stringify(i)).join(",\n");
writeFileSync(out, JSON.stringify(file, null, 2).replace('"__ITEMS__"', `[\n${rows}\n  ]`) + "\n");
console.log(`${out}\n  ${items.length} koodia (${items.filter((i) => i.deprecated).length} vanhentunutta); pois: ${JSON.stringify(skipped)}`);
