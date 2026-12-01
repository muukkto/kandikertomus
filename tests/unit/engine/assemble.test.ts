import { describe, expect, it } from "vitest";
import { assemble, assembleById, AssemblyError, createLibrary, type AssemblyIssue } from "../../../src/engine/assemble";
import { locate } from "../../../src/engine/paths";
import type { Block, Calculator, Component, Field, ResolvedSection, Template } from "../../../src/engine/types";
import * as validators from "../../../src/generated/validators.js";
import { comp, exampleRecord, memLibrary, readJson, realLibrary, tpl } from "./helpers";

const text = (id: string, extra: Partial<Block> = {}): Block => ({ id, label: id.toUpperCase(), ...extra });

function issuesOf(fn: () => unknown): AssemblyIssue[] {
  try {
    fn();
  } catch (e) {
    if (e instanceof AssemblyError) return e.issues;
    throw e;
  }
  throw new Error("kokoaminen onnistui, vaikka sen piti epäonnistua");
}
const checksOf = (fn: () => unknown) => issuesOf(fn).map((i) => i.check);
const section = (r: { sections: ResolvedSection[] }, path: string) => {
  const l = locate(r.sections, path);
  if (l?.kind !== "section") throw new Error(`osiota ${path} ei ole`);
  return l.section;
};
const blockAt = (r: { sections: ResolvedSection[] }, path: string): Block => {
  const l = locate(r.sections, path);
  if (l?.kind !== "block") throw new Error(`lohkoa ${path} ei ole`);
  return l.block;
};
const fieldAt = (r: { sections: ResolvedSection[] }, path: string): Field => {
  const l = locate(r.sections, path);
  if (l?.kind !== "field") throw new Error(`kenttää ${path} ei ole`);
  return l.field;
};

describe("Yleiskertomus (oikeat tiedostot)", () => {
  const resolved = assembleById(realLibrary(), "yleiskertomus");

  it("kootun pohjan rakenne vastaa esimerkkipotilaan tallennettua kopiota", () => {
    expect(resolved).toEqual(exampleRecord().resolvedTemplate);
  });

  it("koottu pohja kelpaa kertomuksen skeemalle", () => {
    const rec = { ...readJson<{ records: object[] }>("tests", "fixtures", "export.esimerkki-rintakipu.json").records[0], resolvedTemplate: resolved };
    expect(validators.validateRecord(rec), JSON.stringify(validators.validateRecord.errors?.slice(0, 3))).toBe(true);
  });

  it("polut muodostuvat käyttökertojen nimistä (POH-07)", () => {
    expect(locate(resolved.sections, "nykytila.nervosum.refleksit")?.kind).toBe("block");
    expect(locate(resolved.sections, "anamneesi.esitiedot.laakitys.taulukko")?.kind).toBe("field");
    expect(locate(resolved.sections, "nykytila.nervosum.refleksit.taulukko.biceps.oikea")?.kind).toBe("cell");
    expect(locate(resolved.sections, "nykytila.nervosum.olematon")).toBeUndefined();
  });

  it("statusosio tunnistetaan layout-ominaisuudesta (POH-20) ja skipLabel periytyy", () => {
    expect(section(resolved, "nykytila.nervosum").layout).toBe("status");
    expect(section(resolved, "anamneesi.tulosyy").skipLabel).toBe("Ei kysytty");
    expect(section(resolved, "nykytila.universalis").skipLabel).toBe("Ei tutkittu");
  });

  it("käyttökerran title korvaa komponentin otsikon", () => {
    const lib = memLibrary({ components: [comp("kok", { title: "Komponentin otsikko", blocks: [text("a")] })] });
    expect(assemble(tpl({ sections: [{ use: "kok@1", as: "x" }] }), lib).sections[0]!.title).toBe("Komponentin otsikko");
    expect(assemble(tpl({ sections: [{ use: "kok@1", as: "x", title: "Oma otsikko" }] }), lib).sections[0]!.title).toBe("Oma otsikko");
  });

  it("Nykytila on yksi osio, jonka osana on tutkimusajankohta; origin tulee mukaan", () => {
    expect(resolved.sections.find((s) => s.as === "header")).toBeUndefined();
    expect(section(resolved, "nykytila").title).toBe("Nykytila");
    expect(locate(resolved.sections, "nykytila.ajankohta")?.kind).toBe("block");
    expect(section(resolved, "nykytila.nervosum").origin).toEqual({ id: "status.app-nervosum", version: "1.0.0" });
  });

  it("kokoaminen on nopeaa (EIT-05: alle 0,5 s)", () => {
    const lib = realLibrary();
    const t0 = performance.now();
    assembleById(lib, "yleiskertomus");
    expect(performance.now() - t0).toBeLessThan(500);
  });
});

describe("käyttökerrat (POH-06, POH-07)", () => {
  it("samaa komponenttia voi käyttää useasti eri nimillä", () => {
    const lib = memLibrary({ components: [comp("c", { blocks: [text("a")] })] });
    const r = assemble(tpl({ sections: [{ use: "c@1", as: "yksi" }, { use: "c@1", as: "kaksi" }] }), lib);
    expect(r.sections.map((s) => s.as)).toEqual(["yksi", "kaksi"]);
    expect(locate(r.sections, "kaksi.a")?.kind).toBe("block");
  });

  it("komponentti voi koostua toisista komponenteista ja omista lohkoista", () => {
    const lib = memLibrary({
      components: [comp("ala", { blocks: [text("x")] }), comp("yla", { blocks: [text("oma")], sections: [{ use: "ala@1", as: "a" }, { as: "inline", title: "Oma osio", blocks: [text("y")] }] })],
    });
    const r = assemble(tpl({ sections: [{ use: "yla@1", as: "p" }] }), lib);
    expect(locate(r.sections, "p.oma")?.kind).toBe("block");
    expect(locate(r.sections, "p.a.x")?.kind).toBe("block");
    expect(locate(r.sections, "p.inline.y")?.kind).toBe("block");
  });

  it("pohjan oma osio kootaan sellaisenaan", () => {
    const r = assemble(tpl({ sections: [{ as: "oma", title: "Oma", blocks: [text("a")] }] }), memLibrary({}));
    expect(r.sections[0]).toEqual({ as: "oma", title: "Oma", blocks: [text("a")] });
  });

  it("käyttökerran title, hideable, showIf ja pdf yhdistyvät komponentin omiin", () => {
    const lib = memLibrary({ components: [comp("c", { title: "Komp", hideable: true, pdf: { pageBreakBefore: true, style: "twoColumn" }, showIf: { context: "k.a", equals: 1 }, blocks: [text("a")] })] });
    const r = assemble(
      tpl({
        context: { "k.a": "o.a.n" },
        sections: [
          { as: "o", title: "O", blocks: [{ id: "a", label: "A", query: [{ id: "n", type: "number" }] }] },
          { use: "c@1", as: "x", title: "Oma", hideable: false, pdf: { style: "table" }, showIf: { field: "o.a.n", gt: 1 } },
        ],
      }),
      lib,
    );
    const s = section(r, "x");
    expect(s).toMatchObject({ title: "Oma", hideable: false, pdf: { pageBreakBefore: true, style: "table" } });
    expect(s.showIf).toEqual({ all: [{ context: "k.a", equals: 1 }, { field: "o.a.n", gt: 1 }] });
  });

  it("käyttää uusinta saman pääversion tiedostoa (POH-14)", () => {
    const lib = memLibrary({ components: [comp("c", { blocks: [text("vanha")] }, "1.0.0"), comp("c", { blocks: [text("uusi")] }, "1.2.0"), comp("c", { blocks: [text("tuleva")] }, "2.0.0")] });
    const r = assemble(tpl({ sections: [{ use: "c@1", as: "x" }] }), lib);
    expect(r.sections[0]!.origin).toEqual({ id: "c", version: "1.2.0" });
    expect(locate(r.sections, "x.uusi")?.kind).toBe("block");
  });
});

describe("parametrit (POH-08, tarkistus 7)", () => {
  const c = comp("c", { params: { nimi: { type: "string", default: "oletus" }, maara: { type: "number" }, on: { type: "boolean", default: false } }, blocks: [text("a", { template: "{params.nimi}" })] });
  const lib = memLibrary({ components: [c] });

  it("oletukset ja käyttökerran arvot yhdistyvät", () => {
    const r = assemble(tpl({ sections: [{ use: "c@1", as: "x", params: { maara: 3 } }] }), lib);
    expect(section(r, "x").params).toEqual({ nimi: "oletus", on: false, maara: 3 });
  });

  it("hylkää tuntemattoman parametrin ja väärän tyypin", () => {
    expect(checksOf(() => assemble(tpl({ sections: [{ use: "c@1", as: "x", params: { outo: "a" } }] }), lib))).toEqual([7]);
    expect(checksOf(() => assemble(tpl({ sections: [{ use: "c@1", as: "x", params: { maara: "kolme" } }] }), lib))).toEqual([7]);
  });

  it("hylkää {params.x}-paikkamerkin, jota komponentti ei määrittele", () => {
    const bad = memLibrary({ components: [comp("c", { blocks: [text("a", { template: "{params.puuttuu}" })] })] });
    const issues = issuesOf(() => assemble(tpl({ sections: [{ use: "c@1", as: "x" }] }), bad));
    expect(issues[0]).toMatchObject({ check: 8, file: "c-1.0.0.json" });
  });
});

describe("omit (POH-08)", () => {
  const lib = memLibrary({
    components: [
      comp("ala", { blocks: [text("a"), text("b")] }),
      comp("c", {
        blocks: [
          {
            id: "taulu",
            label: "Taulu",
            query: [
              { id: "p", type: "text", label: "P" },
              { id: "q", type: "text", label: "Q" },
              { id: "t", type: "table", label: "T", columns: [{ id: "k1", label: "K1", answer: "text" }, { id: "k2", label: "K2", answer: "text" }], rows: [{ id: "r1", label: "R1" }, { id: "r2", label: "R2" }] },
            ],
          },
          text("muu"),
        ],
        sections: [{ use: "ala@1", as: "ala" }],
      }),
    ],
  });
  const build = (omit: string[]) => assemble(tpl({ sections: [{ use: "c@1", as: "x", omit }] }), lib);

  it("poistaa lohkon, kentän, rivin, sarakkeen ja alaosion", () => {
    const r = build(["muu", "taulu.q", "taulu.t.r2", "taulu.t.k2", "ala.a"]);
    expect(locate(r.sections, "x.muu")).toBeUndefined();
    expect(locate(r.sections, "x.taulu.q")).toBeUndefined();
    expect(locate(r.sections, "x.taulu.p")?.kind).toBe("field");
    expect(locate(r.sections, "x.taulu.t.r2")).toBeUndefined();
    expect(locate(r.sections, "x.taulu.t.k2")).toBeUndefined();
    expect(locate(r.sections, "x.ala.a")).toBeUndefined();
    expect(locate(r.sections, "x.ala.b")?.kind).toBe("block");
    expect(build(["ala"]).sections[0]!.sections).toBeUndefined();
  });

  it("virhe kertoo tiedoston ja polun, kun poistettavaa ei ole (hyväksymiskriteeri 12)", () => {
    const issues = issuesOf(() => build(["olematon"]));
    expect(issues[0]).toMatchObject({ check: 4, file: "t-1.0.0.json", path: "x.omit" });
    expect(issues[0]!.message).toContain("olematon");
  });

  it("osiota ei voi jättää tyhjäksi", () => {
    expect(checksOf(() => assemble(tpl({ sections: [{ use: "ala@1", as: "x", omit: ["a", "b"] }] }), lib))).toEqual([4]);
  });
});

describe("add (POH-08)", () => {
  const lib = memLibrary({
    components: [
      comp("c", {
        blocks: [{ id: "a", label: "A", query: [{ id: "f1", type: "text", label: "F1" }, { id: "f2", type: "text", label: "F2" }] }, text("b")],
        sections: [{ as: "s1", title: "S1", blocks: [text("z")] }],
      }),
      comp("uusi", { blocks: [text("n")] }),
    ],
  });
  const build = (add: object[]) => assemble(tpl({ sections: [{ use: "c@1", as: "x", add: add as never }] }), lib);

  it("lisää lohkon, kentän ja komponentin annettuun paikkaan", () => {
    const r = build([
      { after: "a", block: text("uusilohko") },
      { before: "a.f2", field: { id: "f15", type: "text", label: "F15" } },
      { after: "s1", use: "uusi@1", as: "lisatty" },
      { before: "s1", use: "uusi@1", as: "ennen" },
    ]);
    expect(section(r, "x").blocks!.map((b) => b.id)).toEqual(["a", "uusilohko", "b"]);
    expect(blockAt(r, "x.a").query!.map((f) => f.id)).toEqual(["f1", "f15", "f2"]);
    expect(section(r, "x").sections!.map((s) => s.as)).toEqual(["ennen", "s1", "lisatty"]);
    expect(locate(r.sections, "x.lisatty.n")?.kind).toBe("block");
  });

  it("hylkää paikan, jota ei ole, ja väärän tyyppisen paikan", () => {
    expect(checksOf(() => build([{ after: "olematon", block: text("q") }]))).toEqual([4]);
    expect(checksOf(() => build([{ after: "s1", block: text("q") }]))).toEqual([4]); // lohko osion viereen
    expect(checksOf(() => build([{ after: "a", use: "uusi@1", as: "u" }]))).toEqual([4]); // komponentti lohkon viereen
  });

  it("hylkää päällekkäisen tunnisteen (tarkistus 3)", () => {
    expect(checksOf(() => build([{ after: "a", block: text("b") }]))).toContain(3);
    expect(checksOf(() => build([{ after: "a.f1", field: { id: "f2", type: "text", label: "x" } }]))).toContain(3);
    expect(checksOf(() => build([{ after: "s1", use: "uusi@1", as: "s1" }]))).toContain(3);
  });
});

describe("fields / Patch (POH-08, POH-09, tarkistus 11)", () => {
  const lib = memLibrary({
    components: [
      comp("c", {
        blocks: [
          { id: "a", label: "Vanha", hint: "ohje", snippets: ["x", "y"], finding: { normalText: "N", subfindings: [{ id: "s1", label: "S1", normalText: "n1" }, { id: "s2", label: "S2", normalText: "n2" }] } },
          { id: "k", label: "K", query: [{ id: "v", type: "choice", options: ["a", "b", { value: "c", label: "C" }] }] },
        ],
      }),
    ],
  });
  const patch = (fields: Record<string, object>) => assemble(tpl({ sections: [{ use: "c@1", as: "x", fields: fields as never }] }), lib);

  it("yksittäinen arvo korvaa vanhan ja null poistaa ominaisuuden", () => {
    expect(blockAt(patch({ a: { label: "Uusi" } }), "x.a").label).toBe("Uusi");
    expect(blockAt(patch({ a: { hint: null } }), "x.a").hint).toBeUndefined();
  });

  it("finding yhdistyy syvästi: normalText vaihtuu, alalöydökset säilyvät", () => {
    const b = blockAt(patch({ a: { finding: { normalText: "Muu normaali." } } }), "x.a");
    expect(b.finding!.normalText).toBe("Muu normaali.");
    expect(b.finding!.subfindings).toHaveLength(2);
  });

  it("listaa muutetaan avaimilla replace, append ja remove (POH-09)", () => {
    expect(blockAt(patch({ a: { snippets: { replace: ["u"] } } }), "x.a").snippets).toEqual(["u"]);
    expect(blockAt(patch({ a: { snippets: { append: ["z"] } } }), "x.a").snippets).toEqual(["x", "y", "z"]);
    expect(blockAt(patch({ a: { snippets: { remove: ["x"] } } }), "x.a").snippets).toEqual(["y"]);
    expect(blockAt(patch({ a: { finding: { subfindings: { remove: ["s1"] } } } }), "x.a").finding!.subfindings!.map((s) => s.id)).toEqual(["s2"]);
    expect(fieldAt(patch({ "k.v": { options: { remove: ["a", "c"] } } }), "x.k.v").options).toEqual(["b"]);
    expect(fieldAt(patch({ "k.v": { options: { append: ["d"] } } }), "x.k.v").options).toEqual(["a", "b", { value: "c", label: "C" }, "d"]);
  });

  it("hylkää pelkän listan sekä listamuutoksen muuhun kuin listaan", () => {
    expect(checksOf(() => patch({ a: { snippets: ["u"] } }))).toEqual([11]);
    expect(checksOf(() => patch({ a: { label: { append: ["u"] } } }))).toEqual([11]);
    expect(checksOf(() => patch({ a: { hint: { remove: ["u"] } } }))).toEqual([11]);
  });

  it("remove hylkää tunnisteen, jota ei ole", () => {
    const issues = issuesOf(() => patch({ a: { snippets: { remove: ["ei ole"] } } }));
    expect(issues[0]).toMatchObject({ check: 11, path: "x.fields.a.snippets" });
  });

  it("tunnistetta ja tyyppiä ei voi muuttaa (POH-14)", () => {
    expect(checksOf(() => patch({ a: { id: "b" } }))).toEqual([11]);
    expect(checksOf(() => patch({ "k.v": { type: "text" } }))).toEqual([11]);
  });

  it("hylkää muutoksen olemattomaan kohteeseen (tarkistus 4)", () => {
    expect(issuesOf(() => patch({ "olematon.kentta": { label: "x" } }))[0]).toMatchObject({ check: 4, file: "t-1.0.0.json", path: "x.fields.olematon.kentta" });
  });

  it("muuttaa taulukon rivin ja solun asetuksia", () => {
    const lib2 = memLibrary({ components: [comp("c", { blocks: [{ id: "a", label: "A", query: [{ id: "t", type: "table", columns: [{ id: "o", label: "O", answer: "choice", options: ["+", "0"] }], rows: [{ id: "r", label: "R" }] }] }] })] });
    const r = assemble(tpl({ sections: [{ use: "c@1", as: "x", fields: { "a.t.r": { label: "Rivi" }, "a.t.r.o": { disabled: true } } }] }), lib2);
    const t = fieldAt(r, "x.a.t");
    expect(t.rows![0]).toEqual({ id: "r", label: "Rivi", cells: { o: { disabled: true } } });
  });

  it("muuttaa osion ominaisuuksia", () => {
    const lib2 = memLibrary({ components: [comp("c", { sections: [{ as: "s", title: "S", blocks: [text("z")] }] })] });
    const r = assemble(tpl({ sections: [{ use: "c@1", as: "x", fields: { s: { title: "Uusi otsikko", skipLabel: "Ei tehty" } } }] }), lib2);
    expect(section(r, "x.s")).toMatchObject({ title: "Uusi otsikko", skipLabel: "Ei tehty" });
  });
});

describe("polkujen muunto komponentin juuresta pohjan juureen", () => {
  const c = comp("c", {
    blocks: [
      { id: "mitta", label: "M", query: [{ id: "pituus", type: "number", label: "P" }, { id: "paino", type: "number", label: "W", showIf: { field: "pituus", gt: 0 } }] },
      { id: "teksti", label: "T", showIf: { block: "mitta", state: "filled" }, template: "{mitta.pituus}" },
      { id: "tulos", label: "R", query: [{ id: "kopio", type: "number", from: { live: "mitta.pituus" } }] },
    ],
    sections: [{ as: "ali", title: "Ali", showIf: { field: "mitta.pituus", gt: 100 }, blocks: [text("z")] }],
  });
  const lib = memLibrary({ components: [c] });

  it("paikalliset viittaukset säilyvät ja muut saavat käyttökerran polun", () => {
    const r = assemble(tpl({ sections: [{ use: "c@1", as: "x" }] }), lib);
    expect(fieldAt(r, "x.mitta.paino").showIf).toEqual({ field: "pituus", gt: 0 });
    expect(blockAt(r, "x.teksti").showIf).toEqual({ block: "x.mitta", state: "filled" });
    expect(blockAt(r, "x.teksti").template).toBe("{x.mitta.pituus}");
    expect(fieldAt(r, "x.tulos.kopio").from).toEqual({ live: "x.mitta.pituus" });
    expect(section(r, "x.ali").showIf).toEqual({ field: "x.mitta.pituus", gt: 100 });
  });

  it("käyttökerran muutosten viittaukset ovat pohjan juuresta", () => {
    const r = assemble(
      tpl({
        sections: [
          { as: "o", title: "O", blocks: [{ id: "b", label: "B", query: [{ id: "n", type: "number" }] }] },
          { use: "c@1", as: "x", fields: { "tulos.kopio": { from: { live: "o.b.n" } } } },
        ],
      }),
      lib,
    );
    expect(fieldAt(r, "x.tulos.kopio").from).toEqual({ live: "o.b.n" });
  });

  it("sisäkkäisessä komponentissa polku alkaa sen komponentin juuresta", () => {
    const lib2 = memLibrary({
      components: [
        comp("ala", { blocks: [text("a"), text("b", { showIf: { block: "a", state: "normal" } })] }),
        comp("yla", { blocks: [text("y", { showIf: { block: "ala.a", state: "filled" } })], sections: [{ use: "ala@1", as: "ala" }] }),
      ],
    });
    const r = assemble(tpl({ sections: [{ use: "yla@1", as: "p" }] }), lib2);
    expect(blockAt(r, "p.y").showIf).toEqual({ block: "p.ala.a", state: "filled" });
    expect(blockAt(r, "p.ala.b").showIf).toEqual({ block: "p.ala.a", state: "normal" });
  });

  it("konteksti- ja params-paikkamerkit eivät saa polkua", () => {
    const lib2 = memLibrary({ components: [comp("c", { params: { a: { type: "string", default: "x" } }, requires: ["k.a"], blocks: [text("t", { template: "{k.a} {params.a}" })] })] });
    const r = assemble(tpl({ context: { "k.a": "o.b.n" }, sections: [{ as: "o", title: "O", blocks: [{ id: "b", label: "B", query: [{ id: "n", type: "number" }] }] }, { use: "c@1", as: "x" }] }), lib2);
    expect(blockAt(r, "x.t").template).toBe("{k.a} {params.a}");
  });
});

describe("säännöt: lisättävät osiot ja lohkot (KEN-17)", () => {
  const lib = memLibrary({ components: [comp("c", { blocks: [text("a")] }), comp("lisa", { blocks: [text("n")] })] });
  const base = (rules: object[], extra: Partial<Template> = {}): Template => tpl({ sections: [{ use: "c@1", as: "x" }, { use: "c@1", as: "y" }], rules: rules as never, ...extra });

  it("add lisää komponentin ja merkitsee sen addedByRule-tunnuksella", () => {
    const r = assemble(base([{ id: "r1", when: { block: "x.a", state: "filled" }, then: [{ add: "lisa@1", as: "laaja", after: "x" }] }]), lib);
    expect(r.sections.map((s) => s.as)).toEqual(["x", "laaja", "y"]);
    expect(section(r, "laaja").addedByRule).toBe("r1");
    expect(r.rules![0]!.id).toBe("r1");
  });

  it("addBlock lisää lohkon paikkaan", () => {
    const r = assemble(base([{ id: "r1", when: { block: "x.a", state: "filled" }, then: [{ addBlock: text("extra"), before: "x.a" }] }]), lib);
    expect(section(r, "x").blocks!.map((b) => b.id)).toEqual(["extra", "a"]);
  });

  it("säännöllä ilman tunnusta saa tunnuksen järjestysnumerosta", () => {
    const r = assemble(base([{ when: { block: "x.a", state: "missing" }, then: [{ add: "lisa@1", as: "laaja", after: "y" }] }]), lib);
    expect(section(r, "laaja").addedByRule).toBe("rule_1");
    expect(r.rules![0]!.id).toBe("rule_1");
  });

  it("koottu pohja, jossa on sääntöjen lisäämiä osioita ja lohkoja, kelpaa kertomuksen skeemalle", () => {
    const r = assemble(
      base([
        { when: { block: "x.a", state: "filled" }, then: [{ add: "lisa@1", as: "laaja", after: "x" }, { addBlock: text("extra"), before: "x.a" }] },
        { id: "oma", when: { block: "x.a", state: "missing" }, then: [{ highlight: ["y"] }] },
      ]),
      lib,
    );
    const rec = { ...readJson<{ records: object[] }>("tests", "fixtures", "export.esimerkki-rintakipu.json").records[0], resolvedTemplate: r, answers: {}, blocks: {} };
    expect(validators.validateRecord(rec), JSON.stringify(validators.validateRecord.errors?.slice(0, 3))).toBe(true);
    expect(r.rules!.map((x) => x.id)).toEqual(["rule_1", "oma"]);
  });

  it("hylkää olemattoman paikan, väärän paikkatyypin ja päällekkäisen nimen", () => {
    const rule = (action: object) => base([{ id: "r", when: { block: "x.a", state: "missing" }, then: [action] }]);
    expect(checksOf(() => assemble(rule({ add: "lisa@1", as: "u", after: "olematon" }), lib))).toEqual([4]);
    expect(checksOf(() => assemble(rule({ add: "lisa@1", as: "u", after: "x.a" }), lib))).toEqual([4]);
    expect(checksOf(() => assemble(rule({ add: "lisa@1", as: "y", after: "x" }), lib))).toEqual([3]);
    expect(checksOf(() => assemble(rule({ addBlock: text("a"), after: "x.a" }), lib))).toEqual([3]);
    expect(checksOf(() => assemble(rule({ add: "puuttuu@1", as: "u", after: "x" }), lib))).toEqual([1]);
  });
});

// ---- Kokoajan 14 tarkistusta ----

describe("kokoajan tarkistukset (tietomalli, luku Kokoajan tarkistukset)", () => {
  const num = (id: string, extra: Partial<Field> = {}): Field => ({ id, type: "number", label: id, ...extra });
  const one = (c: Component, extra: Partial<Template> = {}) => () => assemble(tpl({ sections: [{ use: "c@1", as: "x" }], ...extra }), memLibrary({ components: [c] }));
  const bmi: Calculator = { schemaVersion: 1, id: "bmi", version: "1.0.0", title: "BMI", method: "formula", inputs: [{ id: "h", label: "h", type: "number" }, { id: "w", label: "w", type: "number" }], formula: "w / (h / 100)^2" };

  it("1. Ref ratkeaa luettelon tiedostoon, jolla on sama pääversio", () => {
    expect(checksOf(() => assemble(tpl({ sections: [{ use: "puuttuu@1", as: "x" }] }), memLibrary({})))).toEqual([1]);
    expect(checksOf(() => assemble(tpl({ sections: [{ use: "c@2", as: "x" }] }), memLibrary({ components: [comp("c", {}, "1.0.0")] })))).toEqual([1]);
    expect(checksOf(one(comp("c", { blocks: [{ id: "a", label: "A", query: [{ id: "k", type: "calculator", calculator: "ei@1" }] }] })))).toEqual([1]);
    expect(issuesOf(() => assemble(tpl({ sections: [{ use: "puuttuu@1", as: "x" }] }), memLibrary({})))[0]).toMatchObject({ file: "t-1.0.0.json", path: "x" });
  });

  it("2. viittaukset eivät muodosta kehää", () => {
    const lib = memLibrary({ components: [comp("a", { sections: [{ use: "b@1", as: "b" }] }), comp("b", { sections: [{ use: "a@1", as: "a" }] })] });
    const issues = issuesOf(() => assemble(tpl({ sections: [{ use: "a@1", as: "x" }] }), lib));
    expect(issues[0]).toMatchObject({ check: 2 });
    expect(issues[0]!.message).toContain("a → b → a");
    const self = memLibrary({ components: [comp("a", { blocks: [text("t")], sections: [{ use: "a@1", as: "a" }] })] });
    expect(checksOf(() => assemble(tpl({ sections: [{ use: "a@1", as: "x" }] }), self))).toEqual([2]);
  });

  it("3. as, lohkojen ja kenttien id sekä vaihtoehtojen value ovat yksikäsitteisiä", () => {
    const lib = memLibrary({ components: [comp("c", { blocks: [text("a")] })] });
    expect(checksOf(() => assemble(tpl({ sections: [{ use: "c@1", as: "x" }, { use: "c@1", as: "x" }] }), lib))).toEqual([3]);
    expect(checksOf(one(comp("c", { blocks: [text("a"), text("a")] })))).toEqual([3]);
    expect(checksOf(one(comp("c", { blocks: [{ id: "a", label: "A", query: [num("f"), num("f")] }] })))).toContain(3);
    expect(checksOf(one(comp("c", { blocks: [{ id: "a", label: "A", query: [{ id: "f", type: "choice", options: ["a", { value: "a", label: "A" }] }] }] })))).toEqual([3]);
    expect(checksOf(one(comp("c", { blocks: [text("s")], sections: [{ as: "s", title: "S", blocks: [text("z")] }] })))).toEqual([3]);
  });

  it("4. jokainen Path osoittaa olemassa olevaan kohteeseen", () => {
    const block = (extra: Partial<Block>) => one(comp("c", { blocks: [{ id: "a", label: "A", query: [num("n")] }, { id: "b", label: "B", ...extra }] }));
    expect(checksOf(block({ showIf: { field: "olematon", gt: 1 } }))).toEqual([4]);
    expect(checksOf(block({ showIf: { block: "x.olematon", state: "filled" } }))).toEqual([4]);
    expect(checksOf(one(comp("c", { blocks: [text("a")] }), { startSection: "olematon" }))).toEqual([4]);
    expect(checksOf(one(comp("c", { blocks: [text("a")] }), { groups: [{ title: "G", sections: ["olematon"] }] }))).toEqual([4]);
    expect(checksOf(one(comp("c", { blocks: [text("a")] }), { context: { "k.a": "x.a.olematon" } }))).toEqual([4]);
    expect(checksOf(one(comp("c", { blocks: [text("a")] }), { rules: [{ when: { block: "x.a", state: "missing" }, then: [{ highlight: ["x.olematon"] }] }] }))).toEqual([4]);
    expect(checksOf(one(comp("c", { blocks: [text("a")] }), { rules: [{ when: { field: "x.olematon", empty: true }, then: [{ hide: ["x.a"] }] }] }))).toEqual([4]);
    expect(checksOf(block({ pdf: { joinWith: "x.olematon" } }))).toEqual([4]);
    expect(checksOf(block({ query: [{ id: "k", type: "number", from: { live: "x.olematon" } }] }))).toEqual([4]);
  });

  it("5. poistettuun lohkoon tai kenttään ei viitata muualta", () => {
    const lib = memLibrary({ components: [comp("c", { blocks: [{ id: "a", label: "A", query: [num("n")] }, { id: "b", label: "B", showIf: { field: "a.n", gt: 1 } }, text("c", { template: "{a.n}" })] })] });
    const issues = issuesOf(() => assemble(tpl({ sections: [{ use: "c@1", as: "x", omit: ["a"] }] }), lib));
    expect(issues.map((i) => i.check)).toEqual([5, 5]);
    expect(issues[0]!.message).toMatch(/poistettuun/);
    const lib2 = memLibrary({ components: [comp("c", { blocks: [{ id: "a", label: "A", query: [num("n"), num("m", { showIf: { field: "n", gt: 1 } })] }] })] });
    expect(checksOf(() => assemble(tpl({ sections: [{ use: "c@1", as: "x", omit: ["a.n"] }] }), lib2))).toEqual([5]);
    const lib3 = memLibrary({ components: [comp("c", { blocks: [text("a"), text("b", { showIf: { block: "a", state: "normal" } })] })] });
    expect(checksOf(() => assemble(tpl({ sections: [{ use: "c@1", as: "x", omit: ["a"] }] }), lib3))).toEqual([5]);
    const lib4 = memLibrary({
      components: [comp("c", { blocks: [{ id: "a", label: "A", query: [num("h"), num("w"), { id: "bmi", type: "calculator", calculator: "bmi@1", inputs: { h: { live: "h" }, w: { live: "w" } } }] }] })],
      calculators: [bmi],
    });
    expect(checksOf(() => assemble(tpl({ sections: [{ use: "c@1", as: "x", omit: ["a.w"] }] }), lib4))).toEqual([5]);
  });

  it("4. kyllä/ei-kentän tarkenne (detail) on saman lohkon tekstikenttä", () => {
    const yn = (extra: object) => ({ id: "y", type: "yes_no", label: "Y", ...extra }) as Field;
    const t = { id: "t", type: "text", label: "T" } as Field;
    expect(() => assemble(tpl({ sections: [{ use: "c@1", as: "x" }] }), memLibrary({ components: [comp("c", { blocks: [{ id: "b", label: "B", query: [yn({ detail: "t" }), t] }] })] }))).not.toThrow();
    const wrong: Field[][] = [[yn({ detail: "puuttuu" }), t], [yn({ detail: "n" }), { id: "n", type: "number", label: "N" } as Field], [{ id: "k", type: "number", label: "K", detail: "t" } as Field, t]];
    for (const query of wrong) {
      expect(checksOf(() => assemble(tpl({ sections: [{ use: "c@1", as: "x" }] }), memLibrary({ components: [comp("c", { blocks: [{ id: "b", label: "B", query }] })] })))).toEqual([4]);
    }
  });

  it("6. komponentin requires-arvot löytyvät pohjan contextista", () => {
    const c = comp("c", { requires: ["potilas.sukupuoli"], blocks: [text("a")] });
    expect(issuesOf(one(c))[0]).toMatchObject({ check: 6, file: "c-1.0.0.json", path: "x" });
    const withCtx = tpl({
      context: { "potilas.sukupuoli": "o.s.f" },
      sections: [{ as: "o", title: "O", blocks: [{ id: "s", label: "S", query: [{ id: "f", type: "text" }] }] }, { use: "c@1", as: "x" }],
    });
    expect(() => assemble(withCtx, memLibrary({ components: [c] }))).not.toThrow();
    expect(checksOf(one(comp("c", { blocks: [text("a", { showIf: { context: "tuntematon.arvo", equals: 1 } })] })))).toEqual([6]);
  });

  it("7. params-arvot vastaavat ParamDef-tyyppejä", () => {
    const c = comp("c", { params: { n: { type: "number" } }, blocks: [text("a")] });
    expect(checksOf(() => assemble(tpl({ sections: [{ use: "c@1", as: "x", params: { n: "x" } }] }), memLibrary({ components: [c] })))).toEqual([7]);
  });

  it("8. lausepohjien paikkamerkit ratkeavat ja suodattimet sopivat kentän tyyppiin", () => {
    const bl = (template: string) => one(comp("c", { blocks: [{ id: "a", label: "A", query: [num("n", { unit: "kg" }), { id: "v", type: "choice", label: "v", options: ["x"] }], template }] }));
    expect(() => bl("{n|yksikkö} {v}")()).not.toThrow();
    expect(checksOf(bl("{olematon}"))).toEqual([8]);
    expect(checksOf(bl("{v|ja}"))).toEqual([8]); // |ja vain monivalintaan tai ryhmään
    expect(checksOf(bl("{n|part}"))).toEqual([8]);
    const f = (extra: Partial<Block>) => one(comp("c", { blocks: [{ id: "a", label: "A", query: [num("n")], ...extra }] }));
    expect(checksOf(f({ skipText: "{olematon}." }))).toEqual([8]);
    expect(checksOf(f({ finding: { normalText: "{olematon}" } }))).toEqual([8]);
    expect(checksOf(f({ output: { variants: [{ template: "{olematon}" }] } }))).toEqual([8]);
    expect(checksOf(f({ finding: { normalText: "x", subfindings: [{ id: "s", label: "S", normalText: "{olematon}" }] } }))).toEqual([8]);
    expect(checksOf(f({ template: "{kyllä}" }))).toEqual([8]); // ei kyllä/ei-kysymyksiä
    expect(checksOf(f({ template: "{poikkeavat}" }))).toEqual([8]); // ei alalöydöksiä
  });

  it("9. laskurin kaava jäsentyy, käyttää vain määriteltyjä syötteitä, ja päätösrajat ovat järjestyksessä", () => {
    const withCalc = (calc: Calculator) => () =>
      assemble(
        tpl({ sections: [{ use: "c@1", as: "x" }] }),
        memLibrary({ components: [comp("c", { blocks: [{ id: "a", label: "A", query: [{ id: "bmi", type: "calculator", calculator: "bmi@1" }] }] })], calculators: [calc] }),
      );
    expect(checksOf(withCalc({ ...bmi, formula: "w /" }))).toEqual([9]);
    expect(checksOf(withCalc({ ...bmi, formula: "w / foo" }))).toEqual([9]);
    expect(checksOf(withCalc({ ...bmi, thresholds: [{ max: 20, text: "a" }, { min: 10, text: "b" }] }))).toEqual([9]);
    expect(issuesOf(withCalc({ ...bmi, formula: "w /" }))[0]!.file).toBe("bmi-1.0.0.json");
    expect(withCalc(bmi)).not.toThrow();
    const bad = () =>
      assemble(
        tpl({ sections: [{ use: "c@1", as: "x" }] }),
        memLibrary({ components: [comp("c", { blocks: [{ id: "a", label: "A", query: [num("p"), { id: "bmi", type: "calculator", calculator: "bmi@1", inputs: { puuttuu: { live: "p" } } }] }] })], calculators: [bmi] }),
      );
    expect(checksOf(bad)).toEqual([9]);
  });

  it("9b. koottuun pohjaan kopioituu käytetty laskuri avaimella id@version", () => {
    const r = assemble(
      tpl({ sections: [{ use: "c@1", as: "x" }] }),
      memLibrary({ components: [comp("c", { blocks: [{ id: "a", label: "A", query: [{ id: "bmi", type: "calculator", calculator: "bmi@1" }] }] })], calculators: [bmi] }),
    );
    expect(Object.keys(r.calculators!)).toEqual(["bmi@1.0.0"]);
  });

  it("10. Binding-lähteen tyyppi sopii kohteeseen", () => {
    const withTarget = (target: Field) =>
      memLibrary({ components: [comp("c", { blocks: [{ id: "a", label: "A", query: [{ id: "lahde", type: "text", label: "l" }, target] }] })] });
    const run = (target: Field) => () => assemble(tpl({ sections: [{ use: "c@1", as: "x" }] }), withTarget(target));
    expect(checksOf(run({ id: "k", type: "number", label: "k", from: { copy: "lahde" } }))).toEqual([10]);
    expect(run({ id: "k", type: "text", label: "k", from: { copy: "lahde" } })).not.toThrow();
    const calc = (src: Field) => () =>
      assemble(
        tpl({ sections: [{ use: "c@1", as: "x" }] }),
        memLibrary({ components: [comp("c", { blocks: [{ id: "a", label: "A", query: [src, num("w"), { id: "bmi", type: "calculator", calculator: "bmi@1", inputs: { h: { live: "h" }, w: { live: "w" } } }] }] })], calculators: [bmi] }),
      );
    expect(checksOf(calc({ id: "h", type: "text", label: "h" }))).toEqual([10]);
    expect(checksOf(calc({ id: "h", type: "number", label: "h", pair: true }))).toEqual([10]);
    expect(calc({ id: "h", type: "number", label: "h" })).not.toThrow();
  });

  it("11. Patch-listamuutokset kohdistuvat listaominaisuuksiin ja remove viittaa olemassa oleviin tunnisteisiin", () => {
    const lib = memLibrary({ components: [comp("c", { blocks: [text("a", { snippets: ["s"] })] })] });
    expect(checksOf(() => assemble(tpl({ sections: [{ use: "c@1", as: "x", fields: { a: { label: { append: ["x"] } } } }] }), lib))).toEqual([11]);
    expect(checksOf(() => assemble(tpl({ sections: [{ use: "c@1", as: "x", fields: { a: { snippets: { remove: ["ei"] } } } }] }), lib))).toEqual([11]);
  });

  it("12. useamman kentän kyselyssä jokaisella kentällä on label (paitsi static ja calculator)", () => {
    const q = (...fields: Field[]) => one(comp("c", { blocks: [{ id: "a", label: "A", query: fields }] }));
    expect(checksOf(q({ id: "a", type: "text" }, { id: "b", type: "text", label: "B" }))).toEqual([12]);
    expect(q({ id: "a", type: "text" })).not.toThrow(); // yksi kenttä: label oletuksena lohkon otsikko
    expect(q({ id: "a", type: "text", label: "A" }, { id: "s", type: "static", content: "blank" })).not.toThrow();
  });

  it("13. solun default sopii sarakkeen tyyppiin ja vaihtoehtoihin; cells-avaimet ovat olemassa", () => {
    const table = (cells: Record<string, object>) =>
      one(
        comp("c", {
          blocks: [
            {
              id: "a",
              label: "A",
              query: [
                {
                  id: "t",
                  type: "table",
                  repeat: true,
                  columns: [{ id: "u", label: "U", answer: "choice", options: ["g/l", "mmol/l"] }, { id: "n", label: "N", answer: "number" }],
                  suggestions: [{ id: "r", label: "R", cells: cells as never }],
                },
              ],
            },
          ],
        }),
      );
    expect(table({ u: { default: "g/l" }, n: { default: 5 } })).not.toThrow();
    expect(checksOf(table({ u: { default: "kg" } }))).toEqual([13]);
    expect(checksOf(table({ n: { default: "viisi" } }))).toEqual([13]);
    expect(checksOf(table({ olematon: { default: "x" } }))).toEqual([13]);
    expect(table({ u: { default: "mmol/l", options: ["mmol/l"] } })).not.toThrow(); // solun omat vaihtoehdot huomioidaan
  });

  it("14. soveltumaton (disabled) solu: ei normaalivastauksissa, ehdoissa eikä lausepohjissa", () => {
    const t = (extra: Partial<Block>): Component =>
      comp("c", {
        blocks: [
          {
            id: "a",
            label: "A",
            query: [
              {
                id: "t",
                type: "table",
                columns: [{ id: "o", label: "O", answer: "choice", options: ["+", "0"] }, { id: "v", label: "V", answer: "choice", options: ["+", "0"] }],
                rows: [{ id: "r1", label: "R1" }, { id: "r2", label: "R2", cells: { o: { disabled: true } } }],
              },
            ],
            ...extra,
          },
        ],
      });
    expect(checksOf(one(t({ finding: { normalAnswers: { t: { r2: { o: "+" } } } } })))).toEqual([14]);
    expect(one(t({ finding: { normalAnswers: { t: { r2: { v: "+" } } } } }))).not.toThrow();
    expect(checksOf(one(t({ showIf: { field: "t.r2.o", equals: "+" } })))).toEqual([14]);
    expect(checksOf(one(t({ template: "{t.r2.o}" })))).toEqual([14]);
    expect(one(t({ showIf: { field: "t.r1.o", equals: "+" }, template: "{t.r1.o}" }))).not.toThrow();
    expect(one(t({ output: { variants: [{ when: { columnsEqual: ["t.o", "t.v"] }, template: "sym" }, { style: "table" }] } }))).not.toThrow();
  });

  it("virheet kerätään yhteen ja jokaisella on tiedosto ja polku", () => {
    const issues = issuesOf(one(comp("c", { blocks: [text("a", { showIf: { field: "ei1", gt: 1 } }), text("b", { showIf: { field: "ei2", gt: 1 } })] })));
    expect(issues).toHaveLength(2);
    for (const i of issues) expect(i).toMatchObject({ file: "c-1.0.0.json", path: expect.stringMatching(/^x\.[ab]\.showIf$/) });
  });
});

describe("rakenne", () => {
  it("ei muuta syötettä ja palauttaa joka kerta uuden rakenteen", () => {
    const t = tpl({ sections: [{ use: "c@1", as: "x", fields: { a: { label: "Muutettu" } } }] });
    const before = JSON.stringify(t);
    const lib = memLibrary({ components: [comp("c", { blocks: [text("a")] })] });
    const r1 = assemble(t, lib);
    const r2 = assemble(t, lib);
    expect(JSON.stringify(t)).toBe(before);
    expect(r1).toEqual(r2);
    expect(r1.sections[0]).not.toBe(r2.sections[0]);
  });
});

describe("table.lookup: haku vaihtoehtolähteestä (tarkistukset 4 ja 13)", () => {
  const source = { schemaVersion: 1, id: "lahde", version: "1.0.0", title: "L", origin: { name: "x", retrieved: "2026-11-06" }, items: [{ code: "a", label: "A", data: { nimi: "n" } }] };
  const table = (lookup: object, extra: object = {}): Component =>
    comp("c", {
      blocks: [
        { id: "b", label: "B", query: [{ id: "t", type: "table", repeat: true, columns: [{ id: "nimi", label: "Nimi", answer: "text" }, { id: "luku", label: "Luku", answer: "number" }], lookup, ...extra } as Field] },
      ],
    });
  const build = (c: Component) => assemble(tpl({ sections: [{ use: "c@1", as: "x" }] }), createLibrary([...sourceEntries(), { entry: { kind: "component", id: "c", version: "1.0.0", path: "c-1.0.0.json", sha256: "x" }, data: c }]));
  const sourceEntries = () => [{ entry: { kind: "source" as const, id: "lahde", version: "1.0.0", path: "lahde-1.0.0.json", sha256: "x" }, data: source }];

  it("kelvollinen lookup kootaan sellaisenaan", () => {
    const r = build(table({ source: "lahde@1", fill: { nimi: "label" } }));
    expect(fieldAt(r, "x.b.t").lookup).toEqual({ source: "lahde@1", fill: { nimi: "label" } });
  });
  it("tarkistus 4: lähdettä ei ole", () => {
    const issues = issuesOf(() => build(table({ source: "puuttuu@1", fill: { nimi: "label" } })));
    expect(issues[0]).toMatchObject({ check: 4, file: "c-1.0.0.json" });
    expect(issues[0]!.path).toContain("lookup.source");
  });
  it("tarkistus 13: fill viittaa olemattomaan sarakkeeseen, ei-tekstisarakkeeseen tai tuntemattomaan data-tietoon", () => {
    expect(issuesOf(() => build(table({ source: "lahde@1", fill: { puuttuu: "label" } }))).map((i) => i.check)).toEqual([13]);
    expect(issuesOf(() => build(table({ source: "lahde@1", fill: { luku: "code" } })))[0]!.message).toContain("text");
    expect(issuesOf(() => build(table({ source: "lahde@1", fill: { nimi: "data.puuttuu" } })))[0]!.message).toContain("puuttuu");
    expect(build(table({ source: "lahde@1", fill: { nimi: "data.nimi" } }))).toBeTruthy();
  });
  it("tarkistus 13: lookup vain toistuvassa taulukossa (skeema hylkää kiinteän)", () => {
    const fixed = { id: "t", type: "table", columns: [{ id: "nimi", label: "N", answer: "text" }], rows: [{ id: "r", label: "R" }], lookup: { source: "lahde@1", fill: { nimi: "label" } } };
    expect(validators.validateComponent(comp("c", { blocks: [{ id: "b", label: "B", query: [fixed as Field] }] }))).toBe(false);
  });
  it("skeema hylkää virheellisen fill-arvon", () => {
    const c = table({ source: "lahde@1", fill: { nimi: "hinta" } });
    expect(validators.validateComponent(c)).toBe(false);
    expect(validators.validateComponent(table({ source: "lahde@1", fill: { nimi: "data.nimi" } }))).toBe(true);
  });
});
