#!/usr/bin/env node
// Pohjien versiotarkistus (POH-01, POH-02): julkaistu versiotiedosto on muuttumaton.
//
// Tiedosto `public/pohjat/<id>-<versio>.json` ei saa muuttua, kun se on päätynyt päähaaraan. Sisällön muutos tehdään
// uutena versiona (esim. `nykytila-1.0.1.json`), koska laitteet tallentavat tiedostot versioittain ja kertomus
// säilyttää kootun pohjan kopion. Tarkistus vertaa muutoksia perushaaraan:
//   - muutettu versiotiedosto → virhe
//   - uusi versiotiedosto → version on oltava suurempi kuin saman tunnuksen aiemmat versiot, ja tiedoston `id` ja
//     `version` täsmäävät tiedostonimeen
//   - poistettu versiotiedosto → sallittu vain, jos tunnuksesta on jäljellä suurempi versio
// `index.json` saa muuttua (tiivisteet päivitetään komennolla `npm run index`).
//
// Käyttö: node tools/check-versions.mjs <perushaara>   esim. origin/main
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const DIR = "public/pohjat";
const FILE = /^public\/pohjat\/(.+)-(\d+\.\d+\.\d+)\.json$/;

/** Versiotiedoston tunnus ja versio polusta; undefined, jos polku ei ole versiotiedosto (esim. index.json). */
export function parseVersionFile(path) {
  const m = FILE.exec(path.replace(/\\/g, "/"));
  return m ? { id: m[1], version: m[2] } : undefined;
}

/** Semver-vertailu (vain numeeriset osat): negatiivinen, jos a < b. */
export function compareVersions(a, b) {
  const x = a.split(".").map(Number);
  const y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

/**
 * Tarkistaa muutokset ja palauttaa virheilmoitukset (tyhjä lista = kunnossa).
 * @param {{ changes: { status: string; path: string }[]; baseFiles: string[]; headFiles: string[]; read(path: string): { id?: string; version?: string } | undefined }} input
 */
export function checkChanges({ changes, baseFiles, headFiles, read }) {
  const errors = [];
  const versionsOf = (files, id) => files.map(parseVersionFile).filter((f) => f && f.id === id).map((f) => f.version);
  const highest = (versions) => versions.sort(compareVersions).at(-1);

  for (const { status, path } of changes) {
    const f = parseVersionFile(path);
    if (!f) continue;
    const name = `${f.id}-${f.version}.json`;
    const s = status[0];
    if (s === "M" || s === "T") {
      errors.push(`${name}: olemassa olevaa versiota ei saa muuttaa. Tee muutos uutena versiona (esim. ${f.id}-${bump(f.version)}.json) ja jätä vanha tiedosto ennalleen.`);
    } else if (s === "A") {
      const older = versionsOf(baseFiles, f.id);
      const top = highest([...older]);
      if (top && compareVersions(f.version, top) <= 0) errors.push(`${name}: uuden version pitää olla suurempi kuin nykyinen ${top}.`);
      const data = read(path);
      if (!data) errors.push(`${name}: tiedostoa ei voitu lukea.`);
      else {
        if (data.id !== f.id) errors.push(`${name}: kenttä id on "${data.id}", mutta tiedostonimen tunnus on "${f.id}".`);
        if (data.version !== f.version) errors.push(`${name}: kenttä version on "${data.version}", mutta tiedostonimen versio on "${f.version}".`);
      }
    } else if (s === "D") {
      const top = highest(versionsOf(headFiles, f.id));
      if (!top || compareVersions(top, f.version) <= 0) errors.push(`${name}: viimeisintä versiota ei voi poistaa. Poista vain vanhoja versioita, joista on jäljellä uudempi.`);
    }
  }
  return errors;
}

const bump = (v) => {
  const [a, b, c] = v.split(".").map(Number);
  return `${a}.${b}.${c + 1}`;
};

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

function main() {
  const base = process.argv[2];
  if (!base) {
    console.error("Käyttö: node tools/check-versions.mjs <perushaara>, esim. origin/main");
    process.exit(2);
  }
  let mergeBase;
  try {
    mergeBase = git("merge-base", base, "HEAD").trim();
  } catch {
    console.log(`Perushaaraa ${base} ei löydy (ensimmäinen julkaisu?). Versiotarkistus ohitetaan.`);
    return;
  }
  const changes = git("diff", "--name-status", "--no-renames", `${mergeBase}`, "HEAD", "--", DIR)
    .split("\n")
    .filter(Boolean)
    .map((l) => {
      const [status, ...rest] = l.split("\t");
      return { status, path: rest.join("\t") };
    });
  const ls = (ref) => git("ls-tree", "-r", "--name-only", ref, "--", DIR).split("\n").filter(Boolean);
  const errors = checkChanges({
    changes,
    baseFiles: ls(mergeBase),
    headFiles: ls("HEAD"),
    read: (p) => {
      const full = join(process.cwd(), p);
      return existsSync(full) ? JSON.parse(readFileSync(full, "utf8")) : undefined;
    },
  });
  const touched = changes.filter((c) => parseVersionFile(c.path)).length;
  if (errors.length) {
    console.error(`Pohjien versiotarkistus epäonnistui (${errors.length}):`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log(`Pohjien versiotarkistus kunnossa (${touched} versiotiedoston muutosta verrattuna ${base}).`);
}

// Ajetaan vain komentoriviltä, ei tuotaessa (testit).
if (process.argv[1] && process.argv[1].split("\\").join("/").endsWith("tools/check-versions.mjs")) main();
