#!/usr/bin/env node
// Käännöksen (dist) tarkistus ennen julkaisua. Suojaa pysyviä rajoitteita (CLAUDE.md):
//  - TS-01, TS-02: sovellus ei ota yhteyttä muihin osoitteisiin kuin omaan alkuperäänsä, ei CDN:iä, analytiikkaa
//    eikä ulkoisia fontteja. Käännöksestä ei saa löytyä ulkoisia osoitteita, ellei se ole tässä nimenomaisesti sallittu.
//  - CSP: index.html:ssä on Content-Security-Policy, joka ei salli eval-kutsua, inline-skriptejä eikä ulkoisia lähteitä.
//  - GitHub Pages: kaikki polut, manifestin start_url ja scope ovat julkaisun alipolun (base) alla ja viitatut tiedostot ovat olemassa.
//
// Käyttö: node tools/check-build.mjs [dist] [--base=/kandikertomus/]   (oletus: dist ja ympäristömuuttuja BASE_PATH tai /)
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

/**
 * Osoitteet, jotka saavat esiintyä käännöksessä. Kaikki ovat kirjastojen kommentteja, nimiavaruuksia tai tunnisteita,
 * joihin ei tehdä verkkopyyntöjä. Uusi osoite on aina tarkistettava ennen kuin se lisätään tähän.
 */
export const ALLOWED_HOSTS = {
  "www.w3.org": "XML- ja SVG-nimiavaruudet (React, pdfmake)",
  "w3.org": "XML- ja SVG-nimiavaruudet",
  "json-schema.org": "JSON Schema -tunniste validaattoreissa",
  "ns.adobe.com": "PDF-metatiedon nimiavaruus (pdfmake)",
  "www.aiim.org": "PDF/A-nimiavaruus (pdfmake)",
  "purl.org": "Dublin Core -nimiavaruus (pdfmake)",
  "tools.ietf.org": "RFC-viittaukset kommenteissa (pdfmake)",
  "github.com": "Lisenssi- ja ohjeviittaukset kommenteissa (core-js)",
  "bit.ly": "Ohjeviittaus kommentissa (workbox)",
  "react.dev": "Virheilmoituksen ohjeosoite tekstinä (React)",
};

const TEXT = /\.(js|mjs|css|html|webmanifest)$/;
const SCHEME_URL = /https?:\/\/([a-z0-9][a-z0-9.-]*\.[a-z]{2,})(?::\d+)?/gi;
const PROTOCOL_RELATIVE = /["'(=]\/\/([a-z0-9][a-z0-9.-]*\.[a-z]{2,})/gi;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const decode = (s) => s.replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const normBase = (b) => (b.startsWith("/") ? b : "/" + b).replace(/\/*$/, "/");

/** Tarkistaa CSP:n ja palauttaa virheet. */
export function checkCsp(html) {
  const errors = [];
  const m = /<meta[^>]*http-equiv=["']Content-Security-Policy["'][^>]*content="([^"]*)"/i.exec(html) ?? /<meta[^>]*content="([^"]*)"[^>]*http-equiv=["']Content-Security-Policy["']/i.exec(html);
  if (!m) return ["index.html: Content-Security-Policy -meta puuttuu."];
  const policy = {};
  for (const part of decode(m[1]).split(";").map((x) => x.trim()).filter(Boolean)) {
    const [name, ...tokens] = part.split(/\s+/);
    policy[name.toLowerCase()] = tokens;
  }
  const has = (d, t) => (policy[d] ?? []).includes(t);
  if (!has("default-src", "'self'")) errors.push("CSP: default-src puuttuu tai ei ole 'self'.");
  for (const [d, tokens] of Object.entries(policy)) {
    for (const t of tokens) {
      if (/^(https?:|wss?:|\*)/i.test(t) || t.includes("://")) errors.push(`CSP: ${d} sallii ulkoisen lähteen ${t}.`);
    }
  }
  for (const t of ["'unsafe-inline'", "'unsafe-eval'", "'wasm-unsafe-eval'"]) {
    if (has("script-src", t) || (!policy["script-src"] && has("default-src", t))) errors.push(`CSP: script-src sallii ${t}.`);
  }
  if (!policy["script-src"] && !policy["default-src"]) errors.push("CSP: script-src puuttuu.");
  const connect = policy["connect-src"] ?? policy["default-src"] ?? [];
  if (connect.some((t) => t !== "'self'")) errors.push(`CSP: connect-src saa sallia vain 'self' (nyt: ${connect.join(" ")}).`);
  if (!has("object-src", "'none'")) errors.push("CSP: object-src ei ole 'none'.");
  return errors;
}

/** Tarkistaa käännöshakemiston ja palauttaa virheilmoitukset (tyhjä lista = kunnossa). */
export function checkBuild(dist, { base = "/" } = {}) {
  const errors = [];
  const b = normBase(base);
  const root = resolve(dist);
  const html = join(root, "index.html");
  if (!existsSync(html)) return [`${dist}/index.html puuttuu. Aja ensin npm run build.`];
  const page = readFileSync(html, "utf8");

  errors.push(...checkCsp(page));
  if (/<script\b(?![^>]*\bsrc\s*=)[^>]*>/i.test(page)) errors.push("index.html: inline-skripti (CSP ei salli).");
  if (/\son[a-z]+\s*=\s*["']/i.test(page.replace(/<script[\s\S]*?<\/script>/gi, ""))) errors.push("index.html: inline-tapahtumakäsittelijä (CSP ei salli).");

  // Viitatut tiedostot: ei ulkoisia, base-polun alla ja olemassa
  for (const [, url] of page.matchAll(/\s(?:src|href)="([^"]+)"/gi)) {
    if (url.startsWith("#") || url.startsWith("data:")) continue;
    if (/^(https?:)?\/\//i.test(url)) {
      errors.push(`index.html: ulkoinen viittaus ${url}.`);
      continue;
    }
    let rel = decodeURIComponent(url.split(/[?#]/)[0]);
    if (rel.startsWith("/")) {
      if (!rel.startsWith(b)) {
        errors.push(`index.html: polku ${url} ei ole julkaisun alipolun ${b} alla.`);
        continue;
      }
      rel = rel.slice(b.length);
    }
    if (!existsSync(join(root, rel))) errors.push(`index.html: viitattua tiedostoa ${url} ei ole käännöksessä.`);
  }

  // Manifesti: start_url ja scope julkaisun alipolussa, kuvakkeet olemassa
  const mf = join(root, "manifest.webmanifest");
  if (!existsSync(mf)) errors.push("manifest.webmanifest puuttuu.");
  else {
    const manifest = JSON.parse(readFileSync(mf, "utf8"));
    for (const k of ["start_url", "scope"]) {
      const v = decodeURIComponent(manifest[k] ?? "");
      if (v !== b) errors.push(`manifest.webmanifest: ${k} on "${v}", odotettiin "${b}".`);
    }
    for (const icon of manifest.icons ?? []) if (!existsSync(join(root, decodeURIComponent(icon.src)))) errors.push(`manifest.webmanifest: kuvaketta ${icon.src} ei ole.`);
  }
  if (!existsSync(join(root, "sw.js"))) errors.push("sw.js puuttuu (offline-käyttö).");
  if (!existsSync(join(root, "pohjat", "index.json"))) errors.push("pohjat/index.json puuttuu.");

  // Ulkoiset osoitteet kaikissa teksti- ja koodiresursseissa (TS-01, TS-02)
  const found = new Map();
  for (const file of walk(root).filter((f) => TEXT.test(f))) {
    const text = readFileSync(file, "utf8");
    for (const re of [SCHEME_URL, PROTOCOL_RELATIVE]) {
      re.lastIndex = 0;
      for (const m of text.matchAll(re)) {
        const host = m[1].toLowerCase();
        if (host in ALLOWED_HOSTS) continue;
        const key = `${host}`;
        const files = found.get(key) ?? new Set();
        files.add(file.slice(root.length + 1).split("\\").join("/"));
        found.set(key, files);
      }
    }
  }
  for (const [host, files] of found) errors.push(`Ulkoinen osoite ${host} käännöksessä (${[...files].slice(0, 3).join(", ")}). Sovellus ei saa ottaa yhteyttä ulkoisiin palveluihin; jos osoite on vaaraton (kommentti tai nimiavaruus), lisää se ALLOWED_HOSTS-listaan perusteluineen.`);
  return errors;
}

function main() {
  const args = process.argv.slice(2);
  const baseArg = args.find((a) => a.startsWith("--base="));
  const dist = args.find((a) => !a.startsWith("--")) ?? "dist";
  const base = baseArg ? baseArg.slice(7) : (process.env.BASE_PATH ?? "/");
  const errors = checkBuild(dist, { base });
  if (errors.length) {
    console.error(`Käännöksen tarkistus epäonnistui (${errors.length}):`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log(`Käännöksen tarkistus kunnossa (${dist}, base ${normBase(base)}).`);
}

if (process.argv[1] && process.argv[1].split("\\").join("/").endsWith("tools/check-build.mjs")) main();
