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
  it("Tulee <määrä> <yksikkö> sitten alkaneen <syy> vuoksi", () => {
    expect(text({ valinta: ["rintakipu"], alkoi: 14, alkoi_yksikko: "tunti" })).toBe("Tulee 14 tuntia sitten alkaneen rintakivun vuoksi.");
    expect(text({ valinta: ["rintakipu"], alkoi: 20, alkoi_yksikko: "minuutti" })).toBe("Tulee 20 minuuttia sitten alkaneen rintakivun vuoksi.");
    expect(text({ valinta: ["yska"], alkoi: 2, alkoi_yksikko: "paiva" })).toBe("Tulee 2 päivää sitten alkaneen yskän vuoksi.");
    expect(text({ valinta: ["selkakipu"], alkoi: 3, alkoi_yksikko: "viikko" })).toBe("Tulee 3 viikkoa sitten alkaneen selkäkivun vuoksi.");
    expect(text({ valinta: ["vasymys"], alkoi: 3, alkoi_yksikko: "kuukausi" })).toBe("Tulee 3 kuukautta sitten alkaneen väsymyksen vuoksi.");
    expect(text({ valinta: ["vasymys"], alkoi: 5, alkoi_yksikko: "vuosi" })).toBe("Tulee 5 vuotta sitten alkaneen väsymyksen vuoksi.");
  });

  it("yksikön perusmuoto, kun määrä on yksi", () => {
    expect(text({ valinta: ["yska"], alkoi: 1, alkoi_yksikko: "paiva" })).toBe("Tulee 1 päivä sitten alkaneen yskän vuoksi.");
    expect(text({ valinta: ["yska"], alkoi: 1, alkoi_yksikko: "viikko" })).toBe("Tulee 1 viikko sitten alkaneen yskän vuoksi.");
    expect(text({ valinta: ["yska"], alkoi: 1, alkoi_yksikko: "kuukausi" })).toBe("Tulee 1 kuukausi sitten alkaneen yskän vuoksi.");
    expect(text({ valinta: ["yska"], alkoi: 1, alkoi_yksikko: "vuosi" })).toBe("Tulee 1 vuosi sitten alkaneen yskän vuoksi.");
    expect(text({ valinta: ["yska"], alkoi: 1, alkoi_yksikko: "tunti" })).toBe("Tulee 1 tunti sitten alkaneen yskän vuoksi.");
  });

  it("pelkkä määrä tai pelkkä yksikkö ei muodosta aikamäärettä", () => {
    expect(text({ valinta: ["yska"], alkoi: 3 })).toBe("Tulee yskän vuoksi.");
    expect(text({ valinta: ["yska"], alkoi_yksikko: "paiva" })).toBe("Tulee yskän vuoksi.");
  });

  it("useampi syy luetellaan: ja", () => {
    expect(text({ valinta: ["rintakipu", "hengenahdistus"], alkoi: 4, alkoi_yksikko: "tunti" })).toBe("Tulee 4 tuntia sitten alkaneen rintakivun ja hengenahdistuksen vuoksi.");
    expect(text({ valinta: ["vatsakipu", "pahoinvointi", "ripuli"] })).toBe("Tulee vatsakivun, pahoinvoinnin ja ripulin vuoksi.");
  });

  it("ilman aikamäärettä: Tulee <syy> vuoksi", () => {
    expect(text({ valinta: ["huimaus"] })).toBe("Tulee huimauksen vuoksi.");
  });

  it("lähettävä taho tulee perään, ja pelkkä lähettäjä riittää", () => {
    expect(text({ valinta: ["rintakipu"], alkoi: 1, alkoi_yksikko: "paiva", lahete: "ensihoito" })).toBe("Tulee 1 päivä sitten alkaneen rintakivun vuoksi. Tuotu ensihoidon kuljettamana.");
    expect(text({ lahete: "itse" })).toBe("Hakeutunut itse hoitoon.");
  });

  it("lisätietoa ei ole: oireen yksityiskohdat kirjataan pääoireisiin, jotta samaa asiaa ei kirjata kahdesti", () => {
    expect(view({}).block(P)!.block.query!.map((q) => q.id)).toEqual(["tilanne", "valinta", "alkoi", "alkoi_yksikko", "lahete"]);
  });

  it("käsin kirjoitettu muu syy tulee lauseeseen sellaisenaan, myös listan syiden kanssa", () => {
    expect(text({ valinta: ["nielemisvaikeuden"], alkoi: 1, alkoi_yksikko: "viikko" })).toBe("Tulee 1 viikko sitten alkaneen nielemisvaikeuden vuoksi.");
    expect(text({ valinta: ["rintakipu", "nielemisvaikeuden"] })).toBe("Tulee rintakivun ja nielemisvaikeuden vuoksi.");
  });

  it("ei tuota tekstiä ennen kuin johonkin on vastattu, eikä pelkkä aikamääre tuota virhelausetta", () => {
    expect(text({})).toBe("");
    expect(text({ alkoi: 2, alkoi_yksikko: "paiva" })).not.toContain("vuoksi");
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
    expect(view({ tilanne: "kontrolli" }).block(P)!.hiddenFields).toEqual(["alkoi", "alkoi_yksikko"]);
    expect(view({ tilanne: "jatkohoito" }).block(P)!.hiddenFields).toEqual(["alkoi", "alkoi_yksikko"]);
  });

  it("piilotettu aikamääre ei tule tekstiin, vaikka vastaus on tallessa", () => {
    expect(text({ valinta: ["yska"], alkoi: 2, alkoi_yksikko: "paiva", tilanne: "kontrolli" })).toBe("Tulee kontrollikäynnille yskän vuoksi.");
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
    for (const v of ["rintakipu", "hengenahdistus", "pyortyminen", "vatsakipu", "neurologinen", "yleistila"]) expect(o.map((x) => x.value)).toContain(v);
    expect(field("valinta").allowOther).toBe(true); // muu syy kirjoitetaan käsin
  });

  it("alkamisajankohta on määrä ja yksikkö, eikä siinä ole päivämääriä (TS-04)", () => {
    expect(field("alkoi").type).toBe("number");
    expect(field("alkoi").range).toEqual([1, 999]); // 0 ei ole aikamäärä
    const o = options("alkoi_yksikko") as { value: string; text: string; forms?: { yks: string } }[];
    expect(o.length).toBeLessThanOrEqual(SEARCH_CHOICE_THRESHOLD); // painikkeet
    expect(o.map((x) => x.value)).toEqual(["minuutti", "tunti", "paiva", "viikko", "kuukausi", "vuosi"]);
    for (const x of o) {
      expect(x.forms?.yks, x.value).toBeTruthy(); // perusmuoto, kun määrä on 1
      expect(x.text, x.value).not.toBe(x.forms!.yks); // monikon partitiivi
      expect(x.text, x.value).not.toMatch(/\d/);
    }
    expect(view({}).block(P)!.block.query!.map((q) => q.id)).not.toContain("kesti"); // kestoa ei kysytä erikseen
  });

  it("lähettävä taho: terveysasema, erikoissairaanhoito ja hoivayksikkö", () => {
    expect(text({ lahete: "terveysasema" })).toBe("Lähete terveysasemalta.");
    expect(text({ lahete: "erikoissairaanhoito" })).toBe("Lähete erikoissairaanhoidon poliklinikalta.");
    expect(text({ lahete: "hoivayksikko" })).toBe("Lähete hoivayksiköstä.");
    expect(options("lahete").map((x) => x.value)).not.toContain("terveyskeskus");
  });

  it("kuume ja mielialaoireet tulevat lauseeseen oikein", () => {
    expect(text({ valinta: ["kuume"] })).toBe("Tulee kuumeen vuoksi.");
    expect(text({ valinta: ["mieliala"] })).toBe("Tulee mielialaoireiden tai ahdistuksen vuoksi.");
  });

  it("uudet tulosyyt tulevat lauseeseen", () => {
    expect(text({ valinta: ["nielemisvaikeus", "keltaisuus"] })).toBe("Tulee nielemisvaikeuden ja ihon tai silmien keltaisuuden vuoksi.");
    expect(text({ valinta: ["veriyska"] })).toBe("Tulee veriyskän vuoksi.");
    expect(text({ valinta: ["nakohairiot"] })).toBe("Tulee näköhäiriön vuoksi.");
    expect(text({ valinta: ["kuukautis_raskaus"] })).toBe("Tulee kuukautis- tai raskausoireen vuoksi.");
    expect(text({ valinta: ["itsetuhoisuus"] })).toBe("Tulee itsetuhoisuuden vuoksi.");
    expect(text({ valinta: ["poikkeava_loydos"] })).toBe("Tulee poikkeavan tutkimuslöydöksen vuoksi.");
  });
});

describe("tulosyy: säännöt", () => {
  const eff = (valinta: string[]) => evaluate(T, answers({ valinta }));

  it("jokainen sääntöjen viittaama tulosyy on olemassa (kirjoitusvirheiden esto)", () => {
    const values = new Set((T.sections.find((s) => s.as === "anamneesi")!.sections!.find((s) => s.as === "tulosyy")!.blocks![0]!.query!.find((f) => f.id === "valinta")!.options as { value: string }[]).map((o) => o.value));
    const nimiField = T.sections.find((s) => s.as === "anamneesi")!.sections!.find((s) => s.as === "nykysairaus")!.blocks![0]!.query![0]!.fields!.find((f) => f.id === "nimi")!;
    const nimi = new Set((nimiField.options as { value: string }[]).map((o) => o.value));
    const refs: { field?: string; includes: string }[] = [];
    const walk = (c: unknown) => {
      if (!c || typeof c !== "object") return;
      const x = c as { field?: string; includes?: string; any?: unknown[]; all?: unknown[]; not?: unknown };
      if (typeof x.includes === "string") refs.push({ field: x.field, includes: x.includes });
      x.any?.forEach(walk);
      x.all?.forEach(walk);
      walk(x.not);
    };
    for (const r of T.rules ?? []) walk(r.when);
    expect(refs.length).toBeGreaterThan(10);
    for (const r of refs) {
      if (r.field === "anamneesi.tulosyy.syy.valinta") expect(values.has(r.includes), r.includes).toBe(true); // tulosyy on olemassa
      else if (r.field === "anamneesi.nykysairaus.oireet.oire[].nimi") expect(nimi.has(r.includes), r.includes).toBe(true); // pääoire on pääoireiden luettelossa
    }
  });

  it("sama oire pääoireena vaikuttaa kuten tulosyynä", () => {
    const main = (nimi: string[]) => evaluate(T, setAnswer(T, empty(), "anamneesi.nykysairaus.oireet.oire", nimi.map((n) => ({ nimi: n }))));
    expect(main(["rintakipu"]).section("nykytila.circulatorius")).toMatchObject({ variant: "laaja", variantByRule: true });
    expect(main(["rintakipu"]).highlights.sort()).toEqual(["nykytila.circulatorius", "nykytila.respiratorius"]);
    expect(main(["vatsakipu"]).highlights).toContain("nykytila.digestorius");
    expect(main(["Oma oire"]).highlights).toEqual([]);
  });

  it("kyselyn kyllä-vastaus korostaa elinjärjestelmän statusosion, mutta ei laajenna sitä", () => {
    const yes = (path: string) => evaluate(T, setAnswer(T, empty(), "anamneesi.nykysairaus." + path, "yes"));
    expect(yes("vatsa.narastys").highlights).toEqual(["nykytila.digestorius"]);
    expect(yes("vatsa.narastys").section("nykytila.digestorius")!.variant).toBe("suppea"); // närästys vain korostaa, muut vatsaoireet laajentavat (digestorius.test.ts)
    expect(yes("sydan.yollinen_hengenahdistus").highlights).toEqual(["nykytila.circulatorius"]);
    expect(yes("hermosto.raajojen_heikkous").highlights).toEqual(["nykytila.nervosum"]);
    expect(yes("tuki.lihaskivut").highlights).toEqual(["nykytila.locomotorius"]);
    expect(yes("virtsa.seksuaalitoiminnot").highlights).toEqual(["nykytila.urogenitalis"]);
    expect(yes("psyyke.ahdistuneisuus").highlights).toEqual(["nykytila.universalis"]);
    // kielteinen vastaus ei korosta
    expect(evaluate(T, setAnswer(T, empty(), "anamneesi.nykysairaus.vatsa.narastys", "no")).highlights).toEqual([]);
  });

  it("tulosyyt korostavat niihin liittyvät statusosiot", () => {
    expect(eff(["yska"]).highlights).toEqual(["nykytila.respiratorius"]);
    expect(eff(["vatsakipu"]).highlights).toEqual(["nykytila.digestorius"]);
    expect(eff(["virtsaamisvaivat"]).highlights).toEqual(["nykytila.urogenitalis"]);
    expect(eff(["selkakipu"]).highlights).toEqual(["nykytila.locomotorius"]);
    expect(eff(["halvaus"]).highlights).toEqual(["nykytila.nervosum"]);
    expect(eff(["huimaus"]).highlights.sort()).toEqual(["nykytila.circulatorius", "nykytila.nervosum"]); // huimaus kuuluu sekä sydän- että neurologiaan
    expect(eff(["pyortyminen"]).highlights.sort()).toEqual(["nykytila.circulatorius", "nykytila.nervosum"]);
    expect(eff(["ihottuma"]).highlights).toEqual([]);
  });

  it("uudet tulosyyt korostavat statusosiot", () => {
    expect(eff(["nielemisvaikeus"]).highlights).toEqual(["nykytila.digestorius"]);
    expect(eff(["keltaisuus"]).highlights).toEqual(["nykytila.digestorius"]);
    expect(eff(["veriyska"]).highlights).toEqual(["nykytila.respiratorius"]);
    expect(eff(["kuukautis_raskaus"]).highlights).toEqual(["nykytila.urogenitalis"]);
    expect(eff(["nakohairiot"]).highlights.sort()).toEqual(["nykytila.nervosum", "nykytila.universalis"]);
    expect(eff(["nakohairiot"]).section("nykytila.nervosum")).toMatchObject({ variant: "laaja", variantByRule: true }); // silmänpohjat mukaan
    expect(eff(["itsetuhoisuus"]).highlights).toEqual([]);
    expect(eff(["poikkeava_loydos"]).highlights).toEqual([]);
  });

  it("rintakipu laajentaa sydänstatuksen, muut syyt eivät", () => {
    expect(eff(["rintakipu"]).section("nykytila.circulatorius")).toMatchObject({ variant: "laaja", variantByRule: true });
    expect(eff(["hengenahdistus"]).section("nykytila.circulatorius")!.variant).toBe("suppea");
  });
});
