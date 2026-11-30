import { describe, expect, it } from "vitest";
import { assembleById } from "../../../src/engine/assemble";
import { setAnswer } from "../../../src/engine/actions";
import { evaluate } from "../../../src/engine/evaluate";
import type { Field, RecordState, ResolvedTemplate } from "../../../src/engine/types";
import { SEARCH_CHOICE_THRESHOLD } from "../../../src/ui/editor/fields";
import { realLibrary } from "./helpers";

const T: ResolvedTemplate = assembleById(realLibrary(), "yleiskertomus");
const P = "anamneesi.tulosyy.syy";
const empty = (): RecordState => ({ answers: {}, blocks: {} });

/** Vastaukset tulosyylohkoon: avain on kentän tunniste. */
const answers = (a: Record<string, unknown>): RecordState => Object.entries(a).reduce((st, [k, v]) => setAnswer(T, st, `${P}.${k}`, v), empty());
const view = (a: Record<string, unknown>) => evaluate(T, answers(a));
const text = (a: Record<string, unknown>) => view(a).block(P)!.text;

describe("tulosyy: lause (ajankohta, tilanne ja syyt tekstiin)", () => {
  it("Tulee <ajankohta> alkaneen <syy> vuoksi", () => {
    expect(text({ valinta: ["rintakipu"], alkoi: "eilen_illalla" })).toBe("Tulee eilen illalla alkaneen rintakivun vuoksi.");
    expect(text({ valinta: ["yska"], alkoi: "kaksi_paivaa" })).toBe("Tulee kaksi päivää sitten alkaneen yskän vuoksi.");
    expect(text({ valinta: ["selkakipu"], alkoi: "kuukausi" })).toBe("Tulee kuukausi sitten alkaneen selkäkivun vuoksi.");
    expect(text({ valinta: ["vasymys"], alkoi: "vuosia" })).toBe("Tulee vuosia sitten alkaneen väsymyksen vuoksi.");
  });

  it("useampi syy luetellaan: ja", () => {
    expect(text({ valinta: ["rintakipu", "hengenahdistus"], alkoi: "tanaan" })).toBe("Tulee tänään alkaneen rintakivun ja hengenahdistuksen vuoksi.");
    expect(text({ valinta: ["vatsaoire", "pahoinvointi", "ripuli"] })).toBe("Tulee vatsakivun, pahoinvoinnin ja ripulin vuoksi.");
  });

  it("ilman aikamäärettä: Tulee <syy> vuoksi", () => {
    expect(text({ valinta: ["huimaus"] })).toBe("Tulee huimauksen vuoksi.");
  });

  it("tarkenne ja lähettävä taho tulevat perään", () => {
    expect(text({ valinta: ["rintakipu"], alkoi: "eilen", lisatieto: "Kipu on puristavaa ja säteilee vasempaan käsivarteen.", lahete: "ensihoito" })).toBe(
      "Tulee eilen alkaneen rintakivun vuoksi. Kipu on puristavaa ja säteilee vasempaan käsivarteen. Tuotu ensihoidon kuljettamana.",
    );
    expect(text({ lisatieto: "Vointi huonontunut kotona.", lahete: "itse" })).toBe("Vointi huonontunut kotona. Hakeutunut itse hoitoon.");
  });

  it("käsin kirjoitettu muu syy tulee lauseeseen sellaisenaan, myös listan syiden kanssa", () => {
    expect(text({ valinta: ["nielemisvaikeuden"], alkoi: "viikko" })).toBe("Tulee viikko sitten alkaneen nielemisvaikeuden vuoksi.");
    expect(text({ valinta: ["rintakipu", "nielemisvaikeuden"] })).toBe("Tulee rintakivun ja nielemisvaikeuden vuoksi.");
  });

  it("ei tuota tekstiä ennen kuin johonkin on vastattu, eikä pelkkä aikamääre tuota virhelausetta", () => {
    expect(text({})).toBe("");
    expect(text({ alkoi: "eilen" })).not.toContain("vuoksi");
  });

  it("tilanne muuttaa lauseen: kontrolli, suunniteltu ja jatkohoito", () => {
    expect(text({ tilanne: "kontrolli" })).toBe("Tulee kontrollikäynnille.");
    expect(text({ tilanne: "kontrolli", valinta: ["korkea_verenpaine"] })).toBe("Tulee kontrollikäynnille kohonneen verenpaineen vuoksi.");
    expect(text({ tilanne: "suunniteltu", lahete: "ajanvaraus" })).toBe("Tulee suunniteltuun tutkimukseen tai toimenpiteeseen. Tullut ajanvarauksella.");
    expect(text({ tilanne: "jatkohoito", valinta: ["vamma"], lahete: "toinen_sairaala" })).toBe("Tulee jatkohoitoon vamman vuoksi. Siirtynyt toisesta sairaalasta.");
    expect(text({ tilanne: "oire", valinta: ["rintakipu"] })).toBe("Tulee rintakivun vuoksi.");
  });
});

describe("tulosyy: kysely", () => {
  it("Alkoi kysytään vain oireen yhteydessä, ei kontrollissa tai suunnitellussa tulossa", () => {
    expect(view({}).block(P)!.hiddenFields).toEqual([]);
    expect(view({ tilanne: "oire" }).block(P)!.hiddenFields).toEqual([]);
    expect(view({ tilanne: "kontrolli" }).block(P)!.hiddenFields).toEqual(["alkoi"]);
    expect(view({ tilanne: "jatkohoito" }).block(P)!.hiddenFields).toEqual(["alkoi"]);
  });

  it("piilotettu aikamääre ei tule tekstiin, vaikka vastaus on tallessa", () => {
    expect(text({ valinta: ["yska"], alkoi: "eilen", tilanne: "kontrolli" })).toBe("Tulee kontrollikäynnille yskän vuoksi.");
  });

  const field = (id: string) => T.sections[0]!.sections!.find((s) => s.as === "tulosyy")!.blocks![0]!.query!.find((f) => f.id === id) as Field;
  const options = (id: string) => (field(id).options ?? []).map((o) => (typeof o === "string" ? { value: o, label: o, text: o } : o));

  it("tulosyitä on enemmän kuin kymmenen, ja jokaisella on sivulauseeseen sopiva muoto", () => {
    const o = options("valinta");
    expect(o.length).toBeGreaterThan(SEARCH_CHOICE_THRESHOLD); // pitkä lista näytetään hakuna
    expect(o.length).toBeGreaterThanOrEqual(30);
    expect(new Set(o.map((x) => x.value)).size).toBe(o.length);
    expect(new Set(o.map((x) => x.label)).size).toBe(o.length);
    for (const x of o) {
      expect(x.text, x.value).toBeTruthy();
      expect(x.text, x.value).toBe(x.text!.toLowerCase()); // sivulause alkaa pienellä
      expect(x.text, x.value).not.toMatch(/[.,;:]$/);
    }
    for (const v of ["rintakipu", "hengenahdistus", "pyortyminen", "vatsaoire", "neurologinen", "yleistila"]) expect(o.map((x) => x.value)).toContain(v);
    expect(field("valinta").allowOther).toBe(true); // muu syy kirjoitetaan käsin
  });

  it("aikamääreillä on lauseeseen sopiva muoto, eikä niissä ole päivämääriä (TS-04)", () => {
    const o = options("alkoi");
    expect(o.length).toBeLessThanOrEqual(SEARCH_CHOICE_THRESHOLD); // painikkeet
    expect(view({}).block(P)!.block.query!.map((q) => q.id)).not.toContain("kesti"); // kestoa ei kysytä erikseen
    for (const x of o) expect(x.text, x.value).not.toMatch(/\d{1,2}\.\d{1,2}\.|\d{4}/);
    expect(o.map((x) => x.value)).toEqual(expect.arrayContaining(["eilen_illalla", "viikko", "kuukausi", "vuosia"]));
  });
});

describe("tulosyy: säännöt", () => {
  const eff = (valinta: string[]) => evaluate(T, answers({ valinta }));

  it("jokainen sääntöjen viittaama tulosyy on olemassa (kirjoitusvirheiden esto)", () => {
    const values = new Set((T.sections.find((s) => s.as === "anamneesi")!.sections!.find((s) => s.as === "tulosyy")!.blocks![0]!.query!.find((f) => f.id === "valinta")!.options as { value: string }[]).map((o) => o.value));
    const refs: string[] = [];
    const walk = (c: unknown) => {
      if (!c || typeof c !== "object") return;
      const x = c as { includes?: string; any?: unknown[]; all?: unknown[]; not?: unknown };
      if (typeof x.includes === "string") refs.push(x.includes);
      x.any?.forEach(walk);
      x.all?.forEach(walk);
      walk(x.not);
    };
    for (const r of T.rules ?? []) walk(r.when);
    expect(refs.length).toBeGreaterThan(10);
    for (const v of refs) expect(values.has(v), v).toBe(true);
  });

  it("tulosyyt korostavat niihin liittyvät statusosiot", () => {
    expect(eff(["yska"]).highlights).toEqual(["nykytila.respiratorius"]);
    expect(eff(["vatsaoire"]).highlights).toEqual(["nykytila.digestorius"]);
    expect(eff(["virtsatie"]).highlights).toEqual(["nykytila.urogenitalis"]);
    expect(eff(["selkakipu"]).highlights).toEqual(["nykytila.locomotorius"]);
    expect(eff(["halvaus"]).highlights).toEqual(["nykytila.nervosum"]);
    expect(eff(["huimaus"]).highlights.sort()).toEqual(["nykytila.circulatorius", "nykytila.nervosum"]); // huimaus kuuluu sekä sydän- että neurologiaan
    expect(eff(["pyortyminen"]).highlights.sort()).toEqual(["nykytila.circulatorius", "nykytila.nervosum"]);
    expect(eff(["ihottuma"]).highlights).toEqual([]);
  });

  it("rintakipu laajentaa sydänstatuksen, muut syyt eivät", () => {
    expect(eff(["rintakipu"]).section("nykytila.circulatorius")).toMatchObject({ variant: "laaja", variantByRule: true });
    expect(eff(["hengenahdistus"]).section("nykytila.circulatorius")!.variant).toBe("suppea");
  });
});
