import { describe, expect, it } from "vitest";
import * as validators from "../../src/generated/validators.js";
import { classify, buildLocalPreview, type LocalFile } from "../../src/storage/localTemplate";
import { locate } from "../../src/engine/paths";
import { readJson, realLibrary } from "./engine/helpers";

// POH-17: esikatselu paikallisesta pohja- tai komponenttitiedostosta ennen julkaisua.

const base = realLibrary();
const v = validators as unknown as Parameters<typeof buildLocalPreview>[2];
const file = (name: string, data: unknown): LocalFile => ({ name, text: typeof data === "string" ? data : JSON.stringify(data) });
const template = () => readJson<Record<string, unknown> & { title: string }>("public", "pohjat", "yleiskertomus-1.0.3.json");
const nervosum = () => readJson<{ blocks: Record<string, unknown>[] }>("public", "pohjat", "status.app-nervosum-1.0.0.json");
const preview = (files: LocalFile[]) => buildLocalPreview(files, base, v);
const errorsOf = (files: LocalFile[]) => {
  const r = preview(files);
  if (r.ok) throw new Error("esikatselu onnistui, vaikka sen piti epäonnistua");
  return r.errors;
};

describe("tiedoston tyyppi (POH-16)", () => {
  it("tunnistetaan $schema-kentästä, ja sen puuttuessa sisällöstä", () => {
    expect(classify(template())).toBe("template");
    expect(classify(nervosum())).toBe("component");
    expect(classify({ $schema: "../schema/calculator.schema.json" })).toBe("calculator");
    expect(classify({ $schema: "../schema/source.schema.json" })).toBe("source");
    expect(classify({ id: "x", version: "1.0.0", title: "X", startSection: "a.b", sections: [] })).toBe("template");
    expect(classify({ id: "x", version: "1.0.0", title: "X", blocks: [] })).toBe("component");
    expect(classify({ id: "x", version: "1.0.0", title: "X", items: [], origin: {} })).toBe("source");
    expect(classify([1, 2])).toBeUndefined();
    expect(classify({ foo: 1 })).toBeUndefined();
  });
});

describe("esikatselu paikallisesta pohjasta", () => {
  it("paikallinen pohja kootaan laitteella olevilla komponenteilla", () => {
    const r = preview([file("oma-pohja.json", { ...template(), title: "Oma pohja" })]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.resolved.title).toBe("Oma pohja");
    expect(r.root).toBe("oma-pohja.json");
    expect(locate(r.resolved.sections, "nykytila.nervosum")?.kind).toBe("section");
  });

  it("paikallinen komponentti korvaa saman tunnuksen ja pääversion tiedoston", () => {
    const c = nervosum();
    c.blocks.push({ id: "uusi_lohko", label: "Uusi lohko" });
    const r = preview([file("oma-pohja.json", template()), file("nervosum.json", c)]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(locate(r.resolved.sections, "nykytila.nervosum.uusi_lohko")?.kind).toBe("block");
    // laitteella oleva ei muutu: seuraava esikatselu ilman paikallista komponenttia ei sisällä lohkoa
    const again = preview([file("oma-pohja.json", template())]);
    expect(again.ok && locate(again.resolved.sections, "nykytila.nervosum.uusi_lohko")).toBeFalsy();
  });

  it("pelkkä komponentti esikatsellaan omana osionaan", () => {
    const r = preview([file("nervosum.json", nervosum())]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.resolved.title).toBe("App. nervosum");
    expect(r.resolved.sections).toHaveLength(1);
    expect(r.resolved.sections[0]!.blocks!.length).toBeGreaterThan(3);
  });

  it("juurikomponentti on se, jota muut valitut komponentit eivät käytä", () => {
    const inner = { $schema: "../schema/component.schema.json", schemaVersion: 1, id: "oma.sisa", version: "1.0.0", title: "Sisä", blocks: [{ id: "a", label: "A" }] };
    const outer = { $schema: "../schema/component.schema.json", schemaVersion: 1, id: "oma.ulko", version: "1.0.0", title: "Ulko", sections: [{ use: "oma.sisa@1", as: "sisa" }] };
    const r = preview([file("sisa.json", inner), file("ulko.json", outer)]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.root).toBe("ulko.json");
    expect(locate(r.resolved.sections, "oma_ulko.sisa.a")?.kind).toBe("block");
  });
});

describe("esikatselun virheet kertovat tiedoston ja polun (POH-10)", () => {
  it("ei JSON-tiedosto", () => {
    expect(errorsOf([file("rikki.json", "{ei json")])).toEqual(["Tiedosto rikki.json ei ole kelvollista JSON-tiedostoa."]);
  });

  it("tunnistamaton tyyppi", () => {
    expect(errorsOf([file("outo.json", { foo: 1 })])[0]).toMatch(/outo\.json tyyppiä ei tunnistettu/);
  });

  it("skeemavirhe: kertoo tiedoston ja kohdan", () => {
    const t = template();
    delete (t as Record<string, unknown>).title;
    const e = errorsOf([file("pohja.json", t)]);
    expect(e).toHaveLength(1);
    expect(e[0]).toContain("pohja.json");
    expect(e[0]).toMatch(/title|required/);
  });

  it("kaikki virheelliset tiedostot raportoidaan kerralla", () => {
    expect(errorsOf([file("a.json", "{"), file("b.json", { foo: 1 })])).toHaveLength(2);
  });

  it("kokoajan virhe: tiedosto, polku ja tarkistus (olematon lohko)", () => {
    const t = template() as unknown as { sections: { as: string; omit?: string[] }[] };
    t.sections.find((s) => s.as === "nykytila")!.omit = ["nervosum.olematon"];
    const e = errorsOf([file("pohja.json", t)]);
    expect(e[0]).toMatch(/^pohja\.json: nykytila\.omit: .*olematon.*\[tarkistus 4\]/);
  });

  it("viittaus komponenttiin, jota ei ole", () => {
    const t = template() as unknown as { sections: unknown[] };
    t.sections.push({ use: "ei.ole@1", as: "x" });
    expect(errorsOf([file("pohja.json", t)])[0]).toMatch(/ei\.ole@1.*\[tarkistus 1\]/);
  });

  it("useampi pohja tai ei pohjaa eikä komponenttia", () => {
    expect(errorsOf([file("a.json", template()), file("b.json", template())])[0]).toMatch(/Valitse vain yksi pohja \(a\.json, b\.json\)/);
    expect(errorsOf([file("laskuri.json", { $schema: "../schema/calculator.schema.json", ...readJson<object>("public", "pohjat", "index.json") })]).length).toBeGreaterThan(0);
  });

  it("komponentti, joka tarvitsee pohjan määrittelemää kontekstia, kertoo sen (tarkistus 6)", () => {
    const e = errorsOf([file("urogenitalis.json", readJson("public", "pohjat", "status.app-urogenitalis-1.0.0.json"))]);
    expect(e[0]).toContain("urogenitalis.json");
    expect(e[0]).toMatch(/kontekstin.*\[tarkistus 6\]/);
  });

  it("kaksi toisistaan riippumatonta komponenttia ilman pohjaa: juurta ei voi päätellä", () => {
    const a = { schemaVersion: 1, id: "oma.a", version: "1.0.0", title: "A", blocks: [{ id: "x", label: "X" }] };
    const b = { schemaVersion: 1, id: "oma.b", version: "1.0.0", title: "B", blocks: [{ id: "y", label: "Y" }] };
    expect(errorsOf([file("a.json", a), file("b.json", b)])[0]).toMatch(/ei voi päätellä/);
  });
});
