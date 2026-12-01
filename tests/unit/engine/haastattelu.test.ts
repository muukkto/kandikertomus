import { describe, expect, it } from "vitest";
import { assembleById } from "../../../src/engine/assemble";
import { evaluate } from "../../../src/engine/evaluate";
import { interviewView } from "../../../src/engine/interview";
import type { ResolvedTemplate } from "../../../src/engine/types";
import { realLibrary } from "./helpers";

// Haastattelun rakenne (arviointi-anamneesi.md, H1–H5): anamneesi neljässä vaiheessa, ja jokainen lohko tulee
// vasta sen jälkeen, kun sen ehdon tarvitsema tieto on kysytty.

const T: ResolvedTemplate = assembleById(realLibrary(), "yleiskertomus");
const steps = T.interview!.steps;
const order = steps.flatMap((s) => s.blocks);
const ev = evaluate(T, { answers: {}, blocks: {} });
const at = (path: string) => {
  const i = order.indexOf(path);
  expect(i, path).toBeGreaterThanOrEqual(0);
  return i;
};
const E = "anamneesi.esitiedot.";
const N = "anamneesi.nykysairaus.";

describe("haastattelun vaiheet (H2, H3)", () => {
  it("anamneesi on neljässä vaiheessa ja status seuraa sitä entisessä järjestyksessä", () => {
    expect(steps.map((s) => s.id)).toEqual(["paaoire", "oirekysely", "esitiedot", "asiakirjat", "alkutarkastelu", "paan_hermosto", "kaula", "rintakeha_ja_sydan", "vatsa", "raajat", "lopuksi"]);
    expect(steps.slice(0, 4).map((s) => s.title)).toEqual(["Perustiedot ja pääoire", "Oirekysely", "Esitiedot", "Tutkimustulokset ja hoito"]);
  });

  it("jokaisella vaiheella on otsikko ja ohje, eikä yksikään vaihe ole liian pitkä", () => {
    for (const s of steps) {
      expect(s.title, s.id).toBeTruthy();
      expect(s.hint, s.id).toBeTruthy();
      expect(s.blocks.length, s.id).toBeLessThanOrEqual(18); // aiempi Anamneesi-vaihe oli 29 lohkoa
    }
  });

  it("vaiheiden ohjeet kertovat työjärjestyksen: pääoire ennen kyselyä, kysely vaiheittain, asiakirjat omana vaiheenaan", () => {
    const hint = (id: string) => steps.find((s) => s.id === id)!.hint!;
    expect(hint("paaoire")).toMatch(/ikä, sukupuoli ja tietolähde/);
    expect(hint("paaoire")).toMatch(/Muut oireet kysytään seuraavassa vaiheessa/);
    expect(hint("oirekysely")).toMatch(/Merkitse vastaamattomat: Ei/);
    expect(hint("esitiedot")).toMatch(/Arkaluonteiset kysymykset/);
    expect(hint("asiakirjat")).toMatch(/potilasasiakirjoista/);
  });

  it("vaiheen sisältö: pääoire, kysely, esitiedot ja asiakirjat", () => {
    expect(steps[0]!.blocks).toEqual([E + "perustiedot", E + "tietolahde", "anamneesi.tulosyy.syy", N + "oireet", N + "kulku"]);
    expect(steps[1]!.blocks[0]).toBe(N + "yleisoireet");
    expect(steps[1]!.blocks.slice(-2)).toEqual([E + "toimintakyky", N + "toiminnot"]);
    expect(steps[2]!.blocks).toEqual(["sairaudet", "leikkaukset", "laakitys", "yliherkkyydet", "herediteetti", "sosiaalinen", "elintavat", "sukupuolielama", "gynekologiset", "matkat"].map((b) => E + b));
    expect(steps[3]!.blocks).toEqual(["anamneesi.tutkimustulokset.ekg", "anamneesi.tutkimustulokset.laboratorio", "anamneesi.tutkimustulokset.kuvantaminen", "anamneesi.sairaalassa.hoidot", "anamneesi.sairaalassa.hoitovaste"]);
  });

  it("lähtötason toimintakyky kysytään heti ennen sairauden vaikutusta (vertailu lähtötasoon)", () => {
    expect(at(N + "toiminnot") - at(E + "toimintakyky")).toBe(1);
  });
});

describe("kysymysten järjestys (H1)", () => {
  it("ikä ja sukupuoli ovat ensimmäisenä, tietolähde heti perässä ja tulosyy sen jälkeen", () => {
    expect(order.slice(0, 3)).toEqual([E + "perustiedot", E + "tietolahde", "anamneesi.tulosyy.syy"]);
  });

  it("jokainen lohko tulee vasta sen jälkeen, kun sen ehdon tarvitsema konteksti on kysytty", () => {
    const blockJson = new Map(ev.flat.flatMap((s) => s.blocks).map((b) => [b.path, JSON.stringify(b.block)]));
    let checked = 0;
    for (const [name, source] of Object.entries(T.context ?? {})) {
      const sourceBlock = source.split(".").slice(0, 3).join("."); // käyttökerta.lohko
      for (const path of order) {
        if (!blockJson.get(path)!.includes(`"context":"${name}"`)) continue;
        expect(at(path), `${path} käyttää kontekstia ${name}`).toBeGreaterThan(at(sourceBlock));
        checked++;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(10); // sukupuolesta riippuvat urogenitaalilohkot, gynekologiset tiedot ja kyselyn tulosyy
  });

  it("oirekysely ja tulosyy tulevat vasta pääoireiden jälkeen, koska ne piilottavat jo kuvatut oireet", () => {
    const main = at(N + "oireet");
    const ros = order.filter((p) => p.startsWith(N) && !["oireet", "kulku", "toiminnot"].some((x) => p === N + x));
    expect(ros.length).toBe(9);
    for (const p of ros) expect(at(p), p).toBeGreaterThan(main);
    expect(at(N + "oireet")).toBeGreaterThan(at("anamneesi.tulosyy.syy"));
  });

  it("tulosyy tulee ennen statusta, jotta säännöt ehtivät laajentaa statuksen", () => {
    for (const p of order.filter((x) => x.startsWith("nykytila."))) expect(at(p), p).toBeGreaterThan(at("anamneesi.tulosyy.syy"));
    expect(at("anamneesi.sairaalassa.hoitovaste")).toBeLessThan(at("nykytila.ajankohta"));
  });
});

describe("kattavuus (H4)", () => {
  it("kaikki anamneesin ja statuksen lohkot ovat haastattelussa tasan kerran", () => {
    const blocks = ev.flat.flatMap((s) => s.blocks).map((b) => b.path);
    const expected = blocks.filter((p) => p.startsWith("anamneesi.") || p.startsWith("nykytila."));
    expect(expected.length).toBeGreaterThan(90);
    expect([...order].sort()).toEqual([...expected].sort());
    expect(new Set(order).size).toBe(order.length);
  });

  it("vain suunnitelma, lääkelista ja opettajan palaute jäävät tekstinäkymään", () => {
    const blocks = ev.flat.flatMap((s) => s.blocks).map((b) => b.path);
    const outside = blocks.filter((p) => !order.includes(p));
    expect(outside.every((p) => /^(suunnitelma|laakelista|palaute)\./.test(p))).toBe(true);
    expect(outside.length).toBe(7);
    expect(T.interview!.description).toMatch(/Suunnitelma, lääkelista ja opettajan palaute jäävät täytettäväksi tekstinäkymässä/);
  });

  it("sairaalassa-osio on haastattelussa, ja sen lohkot näkyvät vaiheessa Tutkimustulokset ja hoito", () => {
    const view = interviewView(ev, T)!;
    const docs = view.find((s) => s.id === "asiakirjat")!;
    expect(docs.blocks.map((b) => b.path)).toEqual(expect.arrayContaining(["anamneesi.sairaalassa.hoidot", "anamneesi.sairaalassa.hoitovaste"]));
  });
});

describe("PDF-järjestys (H5)", () => {
  it("haastattelun järjestys ei muuta kertomuksen järjestystä: PDF:ssä anamneesin osiot ovat edelleen tulosyy, esitiedot, nykysairaus", () => {
    const anamneesi = T.sections.find((s) => s.as === "anamneesi")!;
    expect(anamneesi.sections!.map((s) => s.as).slice(0, 3)).toEqual(["tulosyy", "esitiedot", "nykysairaus"]);
    expect(steps[0]!.blocks[0]).toBe(E + "perustiedot"); // mutta haastattelu alkaa perustiedoista
  });
});
