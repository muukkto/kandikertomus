import { describe, expect, it } from "vitest";
import { assemble } from "../../../src/engine/assemble";
import { appendSnippet, applyCopyBindings, bulkMark, commitText, hideBlock, hideSection, initialState, keepOwnText, localIso, restoreBlock, restoreGenerated, restoreSection, rowFromSuggestion, setAnswer, setSkipReason, setSubfinding, settle, skipBlock, skipSection, toggleNormal, unskipBlock, unskipSection } from "../../../src/engine/actions";
import { combineText, evaluate, ruleEffects } from "../../../src/engine/evaluate";
import type { Block, Calculator, RecordState, ResolvedTemplate, Template } from "../../../src/engine/types";
import * as validators from "../../../src/generated/validators.js";
import { comp, emptyState, exampleRecord, memLibrary, readJson, tpl } from "./helpers";

// ---- Esimerkkipotilas ----

describe("esimerkkipotilas: tuotetut tekstit", () => {
  const r = exampleRecord();
  const ev = evaluate(r.resolvedTemplate, { answers: r.answers, blocks: r.blocks, sections: r.sections, ruleOverrides: r.ruleOverrides });
  const text = (p: string) => ev.block(p)!.text;

  it("tulosyy, esitiedot ja nykysairaus muodostuvat vastauksista", () => {
    expect(text("anamneesi.tulosyy.syy")).toBe("Tulee 14 tuntia sitten alkaneen rintakivun vuoksi. Tullut päivystyksen kautta.");
    expect(text("anamneesi.esitiedot.perustiedot")).toBe("64-vuotias mies.");
    expect(text("anamneesi.esitiedot.sosiaalinen")).toBe("Asuu puolison kanssa kerrostalossa ilman hissiä. Eläkkeellä, aiemmin sähköasentaja.");
    expect(text("anamneesi.esitiedot.sairaudet")).toBe("Verenpainetauti, todettu 10 vuotta sitten, lääkehoidossa. Tyypin 2 diabetes, todettu 5 vuotta sitten.");
    expect(text("anamneesi.esitiedot.yliherkkyydet")).toBe("Penisilliini: nokkosihottuma.");
    expect(text("anamneesi.nykysairaus.yleisoireet")).toBe("Väsymystä ja ruokahalun heikkenemistä. Ei kuumetta eikä vilunväristyksiä.");
    expect(text("anamneesi.nykysairaus.sydan")).toBe("Ei turvotuksia."); // rintakipu on pääoire eikä näy kyselyssä
    expect(text("anamneesi.nykysairaus.keuhkot")).toBe("Hengenahdistusta. Ei yskää.");
    expect(text("anamneesi.nykysairaus.vatsa")).toBe("Ei vatsakipua.");
    expect(text("anamneesi.nykysairaus.virtsa")).toBe("Ei seksuaalitoimintojen häiriöitä.");
  });

  it("mittaukset ja laskennalliset tekstit", () => {
    expect(text("nykytila.universalis.mittaukset")).toBe("Pituus 178 cm, paino 92,5 kg, BMI 29,2 kg/m² (ylipaino). Lämpö 36,9 °C.");
    expect(text("nykytila.circulatorius.verenpaine")).toBe("RR oikealta 142/88 mmHg, vasemmalta 138/86 mmHg istuen.");
    expect(text("nykytila.circulatorius.pulssi")).toBe("Syke 84/min, säännöllinen.");
    expect(text("nykytila.ajankohta")).toBe("5.11.2026 klo 9.30");
  });

  it("löydökset: normaali, poikkeava alalöydöksin ja poikkeava omalla tekstillä", () => {
    expect(ev.block("nykytila.circulatorius.sydan_auskultaatio")).toMatchObject({ state: "normal", text: "Rytmi säännöllinen, sydänäänet normaalit, ei lisä- eikä sivuääniä." });
    expect(ev.block("nykytila.universalis.iho")).toMatchObject({
      state: "abnormal",
      text: "Iho kalpea. Iho lämmin, kostea ja kimmoisa. Ei ihottumia eikä pigmenttimuutoksia. Vanha leikkausarpi oikeassa alavatsassa. Ei verenpurkaumia.",
    });
    expect(ev.block("nykytila.respiratorius.auskultaatio")).toMatchObject({ state: "abnormal", text: expect.stringContaining("Hienojakoisia rahinoita basaalisesti molemmin puolin.") });
    expect(ev.block("nykytila.universalis.yleistila")).toMatchObject({ state: "abnormal", text: "Kivulias ja kalpea, kylmänhikinen." });
  });

  it("ohitetut lohkot tulostuvat tekstillään, syyn kanssa (KEN-11)", () => {
    expect(ev.block("nykytila.digestorius.per_rectum")).toMatchObject({ state: "skipped", text: "Per rectum ei tutkittu, ei kliinistä aihetta.", printable: true });
    expect(ev.block("nykytila.universalis.rintarauhaset")).toMatchObject({ state: "skipped", text: "Rintarauhasia ei tutkittu." });
  });

  it("taulukkolohkot esitetään taulukkona", () => {
    expect(ev.block("nykytila.nervosum.refleksit")!.table!.rows).toContainEqual(["Akilles", "heikko", "heikko"]);
    expect(ev.block("anamneesi.tutkimustulokset.laboratorio")!.table!.rows).toEqual([
      ["P-TnT", "245", "ng/l", "< 15", "tulovaiheessa"],
      ["B-Hb", "142", "g/l", "134–167", "tulovaiheessa"],
    ]);
  });

  it("konteksti, näkyvyys ja korostus", () => {
    expect(ev.context).toEqual({ "potilas.sukupuoli": "mies", "potilas.ika": 64, "potilas.tulosyyt": ["rintakipu"] });
    expect(ev.block("anamneesi.esitiedot.gynekologiset")!.hidden).toBe("condition"); // vain naisille
    expect(ev.block("nykytila.urogenitalis.prostata")!.hidden).toBeUndefined();
    expect(ev.activeRules).toEqual(["rintakipu", "kysely_sydan", "kysely_keuhkot"]); // pääoire rintakipu ja kyllä-vastaus hengenahdistukseen korostavat
    expect(ev.highlights.sort()).toEqual(["nykytila.circulatorius", "nykytila.respiratorius"]);
  });

  it("puuttuvat lohkot luetellaan, eikä ohitettuja tai piilotettuja ole joukossa (NOP-11)", () => {
    const paths = ev.missing.map((b) => b.path);
    expect(paths).toContain("nykytila.nervosum.tajunta");
    expect(paths).not.toContain("nykytila.digestorius.per_rectum");
    expect(paths).not.toContain("anamneesi.esitiedot.gynekologiset");
    expect(ev.missing.every((b) => b.state === "missing" && !b.hidden)).toBe(true);
  });

  it("puuttuva lohko ei tulostu eikä staattinen lohko lasketa puuttuvaksi", () => {
    expect(ev.block("nykytila.nervosum.tajunta")).toMatchObject({ state: "missing", printable: false });
    const t = assemble(tpl({ sections: [{ use: "c@1", as: "s" }] }), memLibrary({ components: [comp("c", { blocks: [{ id: "b", label: "B", query: [{ id: "tila", type: "static", content: "blank", height: 40 }] } as Block] })] }));
    const e = evaluate(t, emptyState());
    expect(e.block("s.b")).toMatchObject({ state: "static", printable: false });
    expect(e.missing.map((b) => b.path)).not.toContain("s.b");
  });

  it("osioiden laskurit kertovat puuttuvat ja piilotetut lohkot (NOP-10)", () => {
    const s = ev.section("anamneesi.esitiedot")!;
    expect(s.counts.missing).toBe(3);
    expect(s.counts.hiddenOther).toBeGreaterThan(0);
    expect(ev.section("anamneesi")!.totals.missing).toBeGreaterThan(s.counts.missing);
  });

  it("settle ei muuta esimerkkikertomusta merkityksellisesti: tekstit pysyvät samoina", () => {
    const rec = { answers: r.answers, blocks: r.blocks, sections: r.sections, ruleOverrides: r.ruleOverrides };
    const again = evaluate(r.resolvedTemplate, settle(r.resolvedTemplate, rec));
    for (const s of ev.flat) for (const b of s.blocks) expect(again.block(b.path)!.text, b.path).toBe(b.text);
  });

  it("kertomus kelpaa tallennusmuodon skeemalle myös toimintojen jälkeen (OFF-03, SIIR-01)", () => {
    const rec = { answers: r.answers, blocks: r.blocks, sections: r.sections, ruleOverrides: r.ruleOverrides };
    const after = toggleNormal(r.resolvedTemplate, rec, "nykytila.nervosum.tajunta");
    const full = { ...readJson<{ records: object[] }>("tests", "fixtures", "export.esimerkki-rintakipu.json").records[0], answers: after.answers, blocks: after.blocks };
    expect(validators.validateRecord(full), JSON.stringify(validators.validateRecord.errors?.slice(0, 3))).toBe(true);
  });
});

// ---- Synteettinen lomake ----

const bmi: Calculator = {
  schemaVersion: 1,
  id: "bmi",
  version: "1.0.0",
  title: "BMI",
  method: "formula",
  inputs: [{ id: "h", label: "h", type: "number" }, { id: "w", label: "w", type: "number" }],
  formula: "w / (h / 100)^2",
  decimals: 1,
  unit: "kg/m²",
  thresholds: [{ max: 25, text: "normaalipaino" }, { min: 25, text: "ylipaino" }],
  output: { mode: "valueWithInterpretation" },
};

const blk = (b: Block): Block => b;
const A = comp("anam", {
  skipLabel: "Ei kysytty",
  blocks: [
    blk({ id: "perus", label: "Perustiedot", query: [{ id: "sukupuoli", type: "choice", label: "Sukupuoli", options: ["mies", "nainen"] }, { id: "ika", type: "number", label: "Ikä" }], template: "{ika}-vuotias {sukupuoli}." }),
    blk({ id: "vapaa", label: "Vapaa", snippets: ["Ei erityistä."] }),
    blk({
      id: "oireet",
      label: "Oireet",
      query: [
        { id: "kipu", type: "yes_no", label: "Kipu", forms: { part: "kipua" } },
        { id: "yska", type: "yes_no", label: "Yskä", forms: { part: "yskää" } },
        { id: "kuvaus", type: "text", label: "Kuvaus", showIf: { field: "kipu", equals: "yes" } },
      ],
      template: "[{kyllä|part|ja}.] [Ei {ei|part|eikä}.] [{kuvaus}]",
    }),
    blk({ id: "gyn", label: "Gynekologiset", showIf: { context: "potilas.sukupuoli", equals: "nainen" }, snippets: ["Ei raskauksia."] }),
    blk({ id: "ajankohta", label: "Ajankohta", query: [{ id: "aika", type: "datetime", precision: "minute", defaultNow: true }], template: "{aika}" }),
    blk({ id: "syy", label: "Syy", query: [{ id: "valinta", type: "choice", multiple: true, label: "Syy", options: ["rintakipu", "yska"] }], template: "{valinta|ja}." }),
  ],
});
const S = comp("status", {
  skipLabel: "Ei tutkittu",
  layout: "status",
  blocks: [
    blk({ id: "yleis", label: "Yleistila", finding: { normalText: "Yleistila hyvä." } }),
    blk({
      id: "iho",
      label: "Iho",
      skipText: "Ihoa ei tutkittu.",
      finding: {
        normalText: "Iho normaali.",
        subfindings: [
          { id: "vari", label: "Väri", normalText: "Ihon väri normaali.", snippets: ["Iho kalpea."] },
          { id: "arvet", label: "Arvet", normalText: "Ei arpia." },
        ],
      },
    }),
    blk({
      id: "refl",
      label: "Refleksit",
      query: [
        {
          id: "taulukko",
          type: "table",
          columns: [{ id: "oikea", label: "Oikea", answer: "choice", options: ["++", "+", "0"] }, { id: "vasen", label: "Vasen", answer: "choice", options: ["++", "+", "0"] }],
          rows: [{ id: "biceps", label: "Biceps" }, { id: "patella", label: "Patella" }],
        },
      ],
      finding: { normalAnswers: { taulukko: { biceps: { oikea: "+", vasen: "+" }, patella: { oikea: "+", vasen: "+" } } } },
      output: { variants: [{ when: { columnsEqual: ["taulukko.oikea", "taulukko.vasen"] }, template: "Refleksit symmetriset." }, { style: "table" }] },
    }),
    blk({ id: "rektum", label: "Per rectum", skipText: "Per rectum ei tutkittu.", finding: { normalText: "Per rectum normaali." } }),
  ],
});
const MIT = comp("mit", {
  blocks: [
    blk({
      id: "mitat",
      label: "Mittaukset",
      query: [
        { id: "pituus", type: "number", label: "Pituus", unit: "cm" },
        { id: "paino", type: "number", label: "Paino", unit: "kg", decimals: 1 },
        { id: "bmi", type: "calculator", calculator: "bmi@1", inputs: { h: { live: "pituus" }, w: { live: "paino" } } },
      ],
      template: "Pituus {pituus|yksikkö}, paino {paino|yksikkö}[, BMI {bmi}].",
    }),
  ],
});
const EXTRA = comp("sydan", { blocks: [blk({ id: "ekg", label: "EKG", snippets: ["Sinusrytmi."] })] });

const template = (extra: Partial<Template> = {}): ResolvedTemplate =>
  assemble(
    tpl({
      context: { "potilas.sukupuoli": "anamneesi.perus.sukupuoli", "potilas.ika": "anamneesi.perus.ika" },
      sections: [{ use: "anam@1", as: "anamneesi" }, { use: "status@1", as: "status" }, { use: "mit@1", as: "mittaus" }],
      groups: [{ title: "Anamneesi", sections: ["anamneesi"] }, { title: "Status", sections: ["status", "mittaus"] }],
      rules: [{ id: "rintakipu", when: { field: "anamneesi.syy.valinta", includes: "rintakipu" }, then: [{ add: "sydan@1", as: "sydan", after: "status" }, { highlight: ["status"] }] }],
      ...extra,
    }),
    memLibrary({ components: [A, S, MIT, EXTRA], calculators: [bmi] }),
  );

const T = template();
const ans = (a: Record<string, unknown> = {}, blocks: RecordState["blocks"] = {}): RecordState => ({ answers: a, blocks });
const ev = (rec: RecordState, t = T) => evaluate(t, rec);

describe("lohkon tila (KEN-11)", () => {
  it("uusi lohko on puuttuva ja haalea, eikä tulostu", () => {
    const e = ev(emptyState());
    expect(e.block("anamneesi.vapaa")).toMatchObject({ state: "missing", printable: false, text: "" });
  });

  it("täytetty lohko tulostuu", () => {
    const e = ev(ans({ "anamneesi.perus.ika": 62, "anamneesi.perus.sukupuoli": "mies" }));
    expect(e.block("anamneesi.perus")).toMatchObject({ state: "filled", text: "62-vuotias mies.", printable: true });
  });

  it("ohitettu lohko tulostuu ohitustekstillään", () => {
    const e = ev(skipBlock(T, emptyState(), "status.iho"));
    expect(e.block("status.iho")).toMatchObject({ state: "skipped", text: "Ihoa ei tutkittu.", printable: true });
    const e2 = ev(skipBlock(T, emptyState(), "status.yleis"));
    expect(e2.block("status.yleis")!.text).toBe("Yleistila: ei tutkittu."); // oletus: {label}: {skipLabel}.
    expect(ev(skipBlock(T, emptyState(), "anamneesi.vapaa")).block("anamneesi.vapaa")!.text).toBe("Vapaa: ei kysytty.");
  });

  it("ohitukseen voi lisätä syyn, ja käsin muokattu ohitusteksti korvaa oletuksen", () => {
    let rec = skipBlock(T, emptyState(), "status.rektum", "Potilas kieltäytyi");
    expect(ev(rec).block("status.rektum")!.text).toBe("Per rectum ei tutkittu, potilas kieltäytyi.");
    rec = setSkipReason(T, rec, "status.rektum", "");
    expect(ev(rec).block("status.rektum")!.text).toBe("Per rectum ei tutkittu.");
    rec = commitText(T, rec, "status.rektum", "Tutkimus jäi tekemättä.");
    expect(ev(rec).block("status.rektum")!.text).toBe("Tutkimus jäi tekemättä.");
    expect(rec.blocks["status.rektum"]!.skipText).toBe("Tutkimus jäi tekemättä.");
  });

  it("ohituksen peruminen palauttaa aiemman tilan ja vastaukset (KEN-12)", () => {
    let rec = ans({ "anamneesi.perus.ika": 62 });
    rec = toggleNormal(T, rec, "status.yleis");
    rec = skipBlock(T, rec, "status.yleis");
    expect(ev(rec).block("status.yleis")!.state).toBe("skipped");
    expect(rec.blocks["status.yleis"]).toMatchObject({ state: "skipped", prevState: "normal" });
    rec = unskipBlock(T, rec, "status.yleis");
    expect(ev(rec).block("status.yleis")).toMatchObject({ state: "normal", text: "Yleistila hyvä." });
    expect(rec.blocks["status.yleis"]).toEqual({ state: "filled", finding: "normal" });
    // vastaukset säilyvät ohituksen ajan
    rec = skipBlock(T, ans({ "anamneesi.perus.ika": 62, "anamneesi.perus.sukupuoli": "mies" }), "anamneesi.perus");
    expect(rec.answers["anamneesi.perus.ika"]).toBe(62);
    expect(ev(unskipBlock(T, rec, "anamneesi.perus")).block("anamneesi.perus")!.text).toBe("62-vuotias mies.");
  });

  it("osion ohitus piilottaa lohkot: niitä ei lasketa puuttuviksi eikä tulosteta (KEN-12, hyväksymiskriteeri 5)", () => {
    const rec = skipSection(T, ans({ "anamneesi.perus.ika": 62 }), "anamneesi", "potilas ei jaksanut");
    const e = ev(rec);
    expect(e.section("anamneesi")).toMatchObject({ skipped: true, skipText: "anam: ei kysytty, potilas ei jaksanut." });
    expect(e.block("anamneesi.perus")).toMatchObject({ skippedBySection: true, printable: false });
    expect(e.missing.filter((b) => b.path.startsWith("anamneesi."))).toEqual([]);
    expect(e.section("anamneesi")!.counts.missing).toBe(0);
    const back = ev(unskipSection(T, rec, "anamneesi"));
    expect(back.section("anamneesi")!.skipped).toBe(false);
    expect(back.block("anamneesi.perus")!.text).toBe("62-vuotias.");
  });

  it("kyselyn yksittäinen kyllä/ei-kysymys voi olla ohitettu (KEN-9)", () => {
    const e = ev(ans({ "anamneesi.oireet.kipu": "no", "anamneesi.oireet.yska": "skipped" }));
    expect(e.block("anamneesi.oireet")!.text).toBe("Ei kipua.");
  });
});

describe("piilotus (KEN-14, hyväksymiskriteeri 7)", () => {
  it("käsin piilotettu lohko ei näy, ei tulostu eikä ole puuttuva; palautus säilyttää vastaukset", () => {
    const base = ans({ "anamneesi.perus.ika": 62, "anamneesi.perus.sukupuoli": "mies" });
    const hidden = hideBlock(T, base, "anamneesi.perus");
    const e = ev(hidden);
    expect(e.block("anamneesi.perus")).toMatchObject({ hidden: "manual", printable: false });
    expect(e.missing.map((b) => b.path)).not.toContain("anamneesi.perus");
    expect(hidden.answers).toEqual(base.answers);
    const restored = ev(restoreBlock(T, hidden, "anamneesi.perus"));
    expect(restored.block("anamneesi.perus")).toMatchObject({ hidden: undefined, text: "62-vuotias mies.", printable: true });
  });

  it("käsin piilotettua lohkoa ei lasketa osion lukumääriin, mutta se näkyy piilotettujen laskurissa", () => {
    const e = ev(hideBlock(T, emptyState(), "anamneesi.vapaa"));
    expect(e.section("anamneesi")!.counts.hiddenManual).toBe(1);
    expect(e.section("anamneesi")!.counts.hiddenOther).toBe(1); // gyn: piilossa ehdon vuoksi
    expect(e.section("anamneesi")!.counts.total).toBe(4); // perus, oireet, ajankohta ja syy; vapaa ja gyn eivät lasketa
  });

  it("koko osion voi piilottaa ja palauttaa", () => {
    const rec = hideSection(T, ans({ "anamneesi.perus.ika": 62 }), "anamneesi");
    const e = ev(rec);
    expect(e.section("anamneesi")!.hidden).toBe("manual");
    expect(e.block("anamneesi.perus")).toMatchObject({ hidden: "section", printable: false });
    expect(e.missing.filter((b) => b.path.startsWith("anamneesi."))).toEqual([]);
    expect(ev(restoreSection(T, rec, "anamneesi")).block("anamneesi.perus")!.hidden).toBeUndefined();
  });

  it("ehdon piilottama lohko voidaan palauttaa käsin, ja merkintä näkyy (ruleOverrides)", () => {
    const rec = ans({ "anamneesi.perus.sukupuoli": "mies" });
    expect(ev(rec).block("anamneesi.gyn")!.hidden).toBe("condition");
    const shown = restoreBlock(T, rec, "anamneesi.gyn");
    expect(shown.ruleOverrides).toEqual({ "anamneesi.gyn": "show" });
    const e = ev(shown);
    expect(e.block("anamneesi.gyn")).toMatchObject({ hidden: undefined });
    // ehto ei piilota lohkoa enää, mutta käsin piilotus on aina vahvin
    expect(ev(hideBlock(T, shown, "anamneesi.gyn")).block("anamneesi.gyn")!.hidden).toBe("manual");
    expect(hideBlock(T, shown, "anamneesi.gyn").ruleOverrides).toBeUndefined();
  });
});

describe("ehdot ja kontekstit (KEN-15)", () => {
  it("lohko näkyy vain, kun kontekstin ehto täyttyy", () => {
    expect(ev(ans({ "anamneesi.perus.sukupuoli": "nainen" })).block("anamneesi.gyn")!.hidden).toBeUndefined();
    expect(ev(ans({ "anamneesi.perus.sukupuoli": "mies" })).block("anamneesi.gyn")!.hidden).toBe("condition");
    expect(ev(emptyState()).block("anamneesi.gyn")!.hidden).toBe("condition");
  });

  it("kyselyn kenttä piiloutuu ehdon mukaan ja pudottaa osansa tekstistä", () => {
    const a = ev(ans({ "anamneesi.oireet.kipu": "yes", "anamneesi.oireet.kuvaus": "Puristava." }));
    expect(a.block("anamneesi.oireet")!.text).toBe("Kipua. Puristava.");
    expect(a.block("anamneesi.oireet")!.hiddenFields).toEqual([]);
    const b = ev(ans({ "anamneesi.oireet.kipu": "no", "anamneesi.oireet.kuvaus": "Puristava." }));
    expect(b.block("anamneesi.oireet")!.hiddenFields).toEqual(["kuvaus"]);
    expect(b.block("anamneesi.oireet")!.text).toBe("Ei kipua.");
  });

  it("ehto voi viitata toisen lohkon tilaan", () => {
    const t = template({
      sections: [
        { use: "anam@1", as: "anamneesi" },
        { use: "status@1", as: "status", fields: { rektum: { showIf: { block: "status.yleis", state: "normal" } } } },
        { use: "mit@1", as: "mittaus" },
      ],
    });
    expect(ev(emptyState(), t).block("status.rektum")!.hidden).toBe("condition");
    expect(ev(toggleNormal(t, emptyState(), "status.yleis"), t).block("status.rektum")!.hidden).toBeUndefined();
  });
});

describe("säännöt (KEN-17, hyväksymiskriteeri 8)", () => {
  const withReason = ans({ "anamneesi.syy.valinta": ["rintakipu"] });

  it("rintakipu lisää sydänstatuksen statuksen jälkeen ja korostaa osion", () => {
    const e = ev(withReason);
    expect(e.activeRules).toEqual(["rintakipu"]);
    expect(e.section("sydan")).toMatchObject({ hidden: undefined, addedByRule: "rintakipu" });
    expect(e.flat.map((s) => s.path).filter((p) => ["status", "sydan", "mittaus"].includes(p))).toEqual(["status", "sydan", "mittaus"]);
    expect(e.highlights).toEqual(["status"]);
    expect(e.section("status")!.highlighted).toBe(true);
  });

  it("kun valinta poistetaan, osio katoaa, mutta vastaukset säilyvät eikä sitä tulosteta", () => {
    let rec = setAnswer(T, withReason, "sydan.ekg.nimi", "x");
    rec = commitText(T, rec, "sydan.ekg", "Sinusrytmi.");
    expect(ev(rec).block("sydan.ekg")).toMatchObject({ text: "Sinusrytmi.", printable: true });
    rec = setAnswer(T, rec, "anamneesi.syy.valinta", []);
    const e = ev(rec);
    expect(e.activeRules).toEqual([]);
    expect(e.section("sydan")!.hidden).toBe("rule");
    expect(e.block("sydan.ekg")).toMatchObject({ hidden: "section", printable: false });
    expect(e.missing.map((b) => b.path)).not.toContain("sydan.ekg");
    expect(rec.blocks["sydan.ekg"]!.text!.prefix).toBe("Sinusrytmi."); // vastaukset säilyvät
    // sääntö palauttaa osion, kun ehto taas täyttyy
    expect(ev(setAnswer(T, rec, "anamneesi.syy.valinta", ["rintakipu"])).block("sydan.ekg")!.text).toBe("Sinusrytmi.");
  });

  it("ilmoitus: sääntö lisäsi osion ja korosti toisen (NOP-12)", () => {
    const before = ev(emptyState());
    const after = ev(withReason);
    expect(ruleEffects(before, after)).toEqual({ shown: ["sydan"], hidden: [], highlighted: ["status"], variants: [] });
    expect(ruleEffects(after, before)).toEqual({ shown: [], hidden: ["sydan"], highlighted: [], variants: [] });
    expect(ruleEffects(before, before)).toEqual({ shown: [], hidden: [], highlighted: [], variants: [] });
  });

  it("käsin tehty valinta ohittaa säännön (ruleOverrides) ja se merkitään", () => {
    const rec = { ...withReason, ruleOverrides: { sydan: "hide" as const } };
    const e = ev(rec);
    expect(e.section("sydan")).toMatchObject({ hidden: "manual", overridesRule: true });
    const rec2 = { ...emptyState(), ruleOverrides: { sydan: "show" as const } };
    expect(ev(rec2).section("sydan")).toMatchObject({ hidden: undefined, overridesRule: true });
  });

  it("show ja hide muuttavat näkyvyyttä; myöhempi sääntö voittaa", () => {
    const t = template({
      rules: [
        { id: "a", when: { block: "status.yleis", state: "normal" }, then: [{ hide: ["anamneesi.vapaa"] }, { show: ["anamneesi.gyn"] }] },
        { id: "b", when: { block: "status.yleis", state: "normal" }, then: [{ show: ["anamneesi.vapaa"] }] },
      ],
    });
    const e = ev(toggleNormal(t, emptyState(), "status.yleis"), t);
    expect(e.block("anamneesi.vapaa")!.hidden).toBeUndefined();
    expect(e.block("anamneesi.gyn")!.hidden).toBeUndefined(); // show ohittaa showIf-ehdon
    const e0 = ev(emptyState(), t);
    expect(e0.block("anamneesi.gyn")!.hidden).toBe("condition");
    const t2 = template({ rules: [{ id: "a", when: { block: "status.yleis", state: "normal" }, then: [{ hide: ["anamneesi.vapaa"] }] }] });
    expect(ev(toggleNormal(t2, emptyState(), "status.yleis"), t2).block("anamneesi.vapaa")!.hidden).toBe("rule");
  });

  it("addBlock lisää lohkon vain, kun ehto täyttyy", () => {
    const t = template({ rules: [{ id: "r", when: { field: "anamneesi.syy.valinta", includes: "yska" }, then: [{ addBlock: { id: "yskalisa", label: "Yskän lisätiedot", snippets: ["Kuiva."] }, after: "anamneesi.syy" }] }] });
    expect(ev(emptyState(), t).block("anamneesi.yskalisa")).toMatchObject({ hidden: "rule", addedByRule: "r" });
    expect(ev(ans({ "anamneesi.syy.valinta": ["yska"] }), t).block("anamneesi.yskalisa")).toMatchObject({ hidden: undefined, state: "missing" });
  });

  it("sääntö voi viitata lohkon tilaan, eikä sääntöjen ja näkyvyyden välinen kehä kaada arviointia", () => {
    const t = template({ rules: [{ id: "r", when: { block: "anamneesi.vapaa", state: "filled" }, then: [{ hide: ["anamneesi.vapaa"] }] }] });
    const rec = commitText(t, emptyState(), "anamneesi.vapaa", "Teksti.");
    expect(() => ev(rec, t)).not.toThrow();
    expect(ev(rec, t).block("anamneesi.vapaa")!.hidden).toBe("rule");
  });
});

describe("löydöslohkot (KEN-13, NOP-04)", () => {
  it("Normaali-painike asettaa normaalitekstin ja uusi napautus poistaa valinnan", () => {
    let rec = toggleNormal(T, emptyState(), "status.yleis");
    expect(ev(rec).block("status.yleis")).toMatchObject({ state: "normal", finding: "normal", text: "Yleistila hyvä.", printable: true });
    expect(rec.blocks["status.yleis"]).toEqual({ state: "filled", finding: "normal" });
    rec = toggleNormal(T, rec, "status.yleis");
    expect(ev(rec).block("status.yleis")).toMatchObject({ state: "missing", text: "" });
    expect(rec.blocks["status.yleis"]).toBeUndefined();
  });

  it("kirjoitettu normaaliteksti on normaali, muu teksti poikkeava ja tyhjä käsittelemätön", () => {
    let rec = commitText(T, emptyState(), "status.yleis", "Yleistila hyvä.");
    expect(ev(rec).block("status.yleis")!.state).toBe("normal");
    rec = commitText(T, rec, "status.yleis", "Kivulias ja kalpea.");
    expect(ev(rec).block("status.yleis")).toMatchObject({ state: "abnormal", text: "Kivulias ja kalpea." });
    expect(rec.blocks["status.yleis"]).toEqual({ state: "filled", finding: "abnormal", text: { generated: "", prefix: "Kivulias ja kalpea.", textState: "synced" } });
    rec = commitText(T, rec, "status.yleis", "  ");
    expect(ev(rec).block("status.yleis")!.state).toBe("missing");
    expect(rec.blocks["status.yleis"]).toBeUndefined();
  });

  it("alalöydökset: kaikki normaaleina tuottavat normaalitekstin, poikkeava alalöydös korvaa oman normaalitekstinsä", () => {
    let rec = toggleNormal(T, emptyState(), "status.iho");
    expect(ev(rec).block("status.iho")!.text).toBe("Iho normaali.");
    rec = setSubfinding(T, rec, "status.iho", "arvet", "abnormal", "Vanha leikkausarpi oikeassa alavatsassa.");
    expect(ev(rec).block("status.iho")).toMatchObject({ state: "abnormal", text: "Ihon väri normaali. Vanha leikkausarpi oikeassa alavatsassa." });
    rec = setSubfinding(T, rec, "status.iho", "vari", "abnormal", "Iho kalpea.");
    expect(ev(rec).block("status.iho")!.text).toBe("Iho kalpea. Vanha leikkausarpi oikeassa alavatsassa.");
    expect(rec.blocks["status.iho"]!.subfindings).toEqual({ vari: { state: "abnormal", text: "Iho kalpea." }, arvet: { state: "abnormal", text: "Vanha leikkausarpi oikeassa alavatsassa." } });
    rec = setSubfinding(T, rec, "status.iho", "arvet", "normal");
    rec = setSubfinding(T, rec, "status.iho", "vari", "normal");
    expect(ev(rec).block("status.iho")).toMatchObject({ state: "normal", text: "Iho normaali." });
    expect(rec.blocks["status.iho"]!.subfindings).toBeUndefined();
  });

  it("alalöydöksen ensimmäinen valinta käsittelee lohkon, ja vastaus normaaliksi pitää sen normaalina", () => {
    const rec = setSubfinding(T, emptyState(), "status.iho", "vari", "normal");
    expect(ev(rec).block("status.iho")).toMatchObject({ state: "normal", text: "Iho normaali." });
  });

  it("normalAnswers täyttää taulukon, ja täysin symmetrinen taulukko tuottaa lauseen (GEN-02)", () => {
    const rec = toggleNormal(T, emptyState(), "status.refl");
    expect(rec.answers["status.refl.taulukko"]).toEqual({ biceps: { oikea: "+", vasen: "+" }, patella: { oikea: "+", vasen: "+" } });
    expect(ev(rec).block("status.refl")).toMatchObject({ state: "normal", text: "Refleksit symmetriset.", table: undefined });
  });

  it("epäsymmetrinen taulukko esitetään taulukkona, ja normaalivastauksen muutos tekee löydöksestä poikkeavan", () => {
    let rec = toggleNormal(T, emptyState(), "status.refl");
    rec = setAnswer(T, rec, "status.refl.taulukko", { biceps: { oikea: "+", vasen: "0" }, patella: { oikea: "+", vasen: "+" } });
    const b = ev(rec).block("status.refl")!;
    expect(b).toMatchObject({ state: "abnormal", outputStyle: "table", text: "" });
    expect(b.table!.rows).toEqual([["Biceps", "+", "0"], ["Patella", "+", "+"]]);
    expect(b.printable).toBe(true);
  });

  it("Normaali-painikkeen poisto tyhjentää normaalivastaukset", () => {
    const normal = toggleNormal(T, emptyState(), "status.refl");
    expect(toggleNormal(T, normal, "status.refl").answers["status.refl.taulukko"]).toBeUndefined();
  });

  it("täyttämällä taulukon käsittelemätön löydöslohko muuttuu poikkeavaksi", () => {
    let rec = setAnswer(T, emptyState(), "status.refl.taulukko", { biceps: { oikea: "+", vasen: "0" } });
    expect(ev(rec).block("status.refl")).toMatchObject({ state: "abnormal", finding: "abnormal" });
    rec = setAnswer(T, rec, "status.refl.taulukko", undefined);
    expect(ev(rec).block("status.refl")!.state).toBe("missing");
    expect(rec.blocks["status.refl"]).toBeUndefined();
  });

  it("taulukon oma teksti tallentuu suffixiksi (taulukon alle)", () => {
    let rec = setAnswer(T, emptyState(), "status.refl.taulukko", { biceps: { oikea: "+", vasen: "0" } });
    rec = commitText(T, rec, "status.refl", "Oikea puoli eloisampi.");
    expect(rec.blocks["status.refl"]!.text).toEqual({ generated: "", suffix: "Oikea puoli eloisampi.", textState: "synced" });
    const b = ev(rec).block("status.refl")!;
    expect(b.text).toBe("Oikea puoli eloisampi.");
    expect(b.table!.rows).toHaveLength(1);
  });

  it("Normaali ei muuta toiseen tilaan ohitettua lohkoa ennen perumista", () => {
    const rec = skipBlock(T, emptyState(), "status.yleis");
    expect(ev(toggleNormal(T, rec, "status.yleis")).block("status.yleis")!.state).toBe("normal");
  });
});

describe("tekstin tila (luku 7, GEN-06, hyväksymiskriteeri 3)", () => {
  const base = ans({ "anamneesi.perus.ika": 62, "anamneesi.perus.sukupuoli": "mies" });

  it("kirjoitus muodostetun osan perään on lisäys: lohko pysyy synkronoituna ja lisäys säilyy vastauksen muuttuessa", () => {
    let rec = commitText(T, base, "anamneesi.perus", "62-vuotias mies. Asuu yksin.");
    expect(rec.blocks["anamneesi.perus"]!.text).toEqual({ generated: "62-vuotias mies.", suffix: " Asuu yksin.", textState: "synced" });
    expect(ev(rec).block("anamneesi.perus")).toMatchObject({ textState: "synced", text: "62-vuotias mies. Asuu yksin." });
    rec = setAnswer(T, rec, "anamneesi.perus.ika", 63);
    expect(ev(rec).block("anamneesi.perus")).toMatchObject({ textState: "synced", text: "63-vuotias mies. Asuu yksin." });
    expect(rec.blocks["anamneesi.perus"]!.text!.generated).toBe("63-vuotias mies.");
  });

  it("kirjoitus eteen on lisäys", () => {
    const rec = commitText(T, base, "anamneesi.perus", "Potilas on 62-vuotias mies.".replace("Potilas on ", "Potilas: ").replace("Potilas: 62", "Potilas: 62"));
    // muodostettu osa "62-vuotias mies." löytyy tekstistä muuttumattomana
    expect(rec.blocks["anamneesi.perus"]!.text).toMatchObject({ prefix: "Potilas: ", textState: "synced" });
    expect(ev(setAnswer(T, rec, "anamneesi.perus.ika", 70)).block("anamneesi.perus")!.text).toBe("Potilas: 70-vuotias mies.");
  });

  it("muodostetun osan välilyönnit ja rivinvaihdot reunoilla eivät vaikuta tunnistukseen", () => {
    const rec = commitText(T, base, "anamneesi.perus", "\n  62-vuotias mies.  \n");
    expect(ev(rec).block("anamneesi.perus")!.textState).toBe("synced");
  });

  it("muutos muodostetun osan sisältä tekee lohkosta muokatun; vastauksen muutos tekee sen vanhentuneeksi ja teksti säilyy", () => {
    let rec = commitText(T, base, "anamneesi.perus", "62-vuotias mies, sepelvaltimotautinen.");
    expect(rec.blocks["anamneesi.perus"]!.text).toEqual({ generated: "62-vuotias mies.", edited: "62-vuotias mies, sepelvaltimotautinen.", textState: "edited" });
    expect(ev(rec).block("anamneesi.perus")).toMatchObject({ textState: "edited", text: "62-vuotias mies, sepelvaltimotautinen." });
    rec = setAnswer(T, rec, "anamneesi.perus.ika", 63);
    const b = ev(rec).block("anamneesi.perus")!;
    expect(b).toMatchObject({ textState: "stale", text: "62-vuotias mies, sepelvaltimotautinen.", generated: "63-vuotias mies." });
    expect(rec.blocks["anamneesi.perus"]!.text!.textState).toBe("stale");
  });

  it("vanhentunut: säilytä oma teksti, korvaa uudella", () => {
    let rec = commitText(T, base, "anamneesi.perus", "Oma teksti.");
    rec = setAnswer(T, rec, "anamneesi.perus.ika", 63);
    expect(ev(rec).block("anamneesi.perus")!.textState).toBe("stale");
    const kept = keepOwnText(T, rec, "anamneesi.perus");
    expect(ev(kept).block("anamneesi.perus")).toMatchObject({ textState: "edited", text: "Oma teksti." });
    expect(ev(setAnswer(T, kept, "anamneesi.perus.ika", 64)).block("anamneesi.perus")!.textState).toBe("stale");
    const replaced = restoreGenerated(T, rec, "anamneesi.perus");
    expect(ev(replaced).block("anamneesi.perus")).toMatchObject({ textState: "synced", text: "63-vuotias mies." });
    expect(replaced.blocks["anamneesi.perus"]!.text).toBeUndefined();
  });

  it("jos vanhentuneen tekstin vastaus palautetaan, teksti on taas muokattu", () => {
    let rec = commitText(T, base, "anamneesi.perus", "Oma teksti.");
    rec = setAnswer(T, rec, "anamneesi.perus.ika", 63);
    rec = setAnswer(T, rec, "anamneesi.perus.ika", 62);
    expect(ev(rec).block("anamneesi.perus")!.textState).toBe("edited");
  });

  it("kirjoitus lohkoon, jolla ei ole muodostettua tekstiä, tallentuu omaksi alaksi, ja muodostettu osa tulee sen jälkeen", () => {
    let rec = commitText(T, emptyState(), "anamneesi.perus", "Muistiinpano:");
    expect(ev(rec).block("anamneesi.perus")).toMatchObject({ state: "filled", text: "Muistiinpano:" });
    rec = setAnswer(T, rec, "anamneesi.perus.ika", 62);
    expect(ev(rec).block("anamneesi.perus")!.text).toBe("Muistiinpano: 62-vuotias.");
  });

  it("vapaan tekstin lohko: oma teksti tallentuu prefixiin eikä muutu muokatuksi", () => {
    const rec = commitText(T, emptyState(), "anamneesi.vapaa", "Ei erityistä.");
    expect(rec.blocks["anamneesi.vapaa"]).toEqual({ state: "filled", text: { generated: "", prefix: "Ei erityistä.", textState: "synced" } });
    expect(ev(rec).block("anamneesi.vapaa")).toMatchObject({ state: "filled", textState: "synced" });
    expect(ev(commitText(T, rec, "anamneesi.vapaa", "")).block("anamneesi.vapaa")!.state).toBe("missing");
  });

  it("sovellus ei koskaan ylikirjoita muokattua tekstiä kysymättä", () => {
    let rec = commitText(T, base, "anamneesi.perus", "Täysin oma teksti.");
    for (const age of [63, 64, 65]) rec = setAnswer(T, rec, "anamneesi.perus.ika", age);
    expect(ev(rec).block("anamneesi.perus")!.text).toBe("Täysin oma teksti.");
  });

  it("combineText lisää välilyönnin vain tarvittaessa", () => {
    expect(combineText("", "a.", "")).toBe("a.");
    expect(combineText("x", "a.", "y")).toBe("x a. y");
    expect(combineText("x ", "a.", " y")).toBe("x a. y");
    expect(combineText("", "", "vain")).toBe("vain");
    expect(combineText("a", "", "b")).toBe("a b");
  });

  it("pikalause lisätään kursorin kohtaan välilyönnillä tai pisteellä (GEN-08)", () => {
    expect(appendSnippet("", "Ei erityistä.")).toEqual({ text: "Ei erityistä.", caret: 13 });
    expect(appendSnippet("Kipu alkoi eilen.", "Ei kuumetta.").text).toBe("Kipu alkoi eilen. Ei kuumetta.");
    expect(appendSnippet("Kipu alkoi eilen", "Ei kuumetta.").text).toBe("Kipu alkoi eilen. Ei kuumetta.");
    expect(appendSnippet("Alku. Loppu.", "Keski.", 5).text).toBe("Alku. Keski. Loppu.");
    expect(appendSnippet("Rivi\n", "Uusi.").text).toBe("Rivi\nUusi.");
  });
});

describe("joukkomerkinnät (NOP-08, hyväksymiskriteeri 4)", () => {
  it("Merkitse muut normaaleiksi muuttaa vain osion puuttuvat löydöslohkot", () => {
    let rec = emptyState();
    rec = setSubfinding(T, rec, "status.iho", "arvet", "abnormal", "Arpi."); // poikkeava
    rec = skipBlock(T, rec, "status.rektum"); // ohitettu
    rec = commitText(T, rec, "status.refl", "Oma löydös."); // poikkeava teksti
    const before = JSON.stringify(rec);
    const { record, count } = bulkMark(T, rec, "status", "normal");
    expect(count).toBe(1); // vain yleistila oli puuttuva löydöslohko
    const e = ev(record);
    expect(e.block("status.yleis")!.state).toBe("normal");
    expect(e.block("status.iho")!.state).toBe("abnormal");
    expect(e.block("status.rektum")!.state).toBe("skipped");
    expect(e.block("status.refl")).toMatchObject({ state: "abnormal", text: "Oma löydös." });
    expect(JSON.stringify(rec)).toBe(before); // yksi kumoaminen: alkuperäinen tila ei muutu
    expect(ev(rec).block("status.yleis")!.state).toBe("missing");
  });

  it("ei muuta käsin muokattua tekstiä eikä piilotettua lohkoa", () => {
    let rec = hideBlock(T, emptyState(), "status.yleis");
    rec = commitText(T, rec, "status.iho", "Käsin kirjoitettu iho.");
    const { record } = bulkMark(T, rec, "status", "normal");
    expect(ev(record).block("status.yleis")!.hidden).toBe("manual");
    expect(record.blocks["status.yleis"]!.finding).toBeUndefined();
    expect(ev(record).block("status.iho")!.text).toBe("Käsin kirjoitettu iho.");
  });

  it("Merkitse muut ohitetuiksi ohittaa puuttuvat lohkot komponentin nimellä", () => {
    const { record, count } = bulkMark(T, toggleNormal(T, emptyState(), "status.yleis"), "status", "skip");
    expect(count).toBe(3);
    const e = ev(record);
    expect(e.block("status.yleis")!.state).toBe("normal");
    expect(e.block("status.iho")).toMatchObject({ state: "skipped", text: "Ihoa ei tutkittu." });
    expect(e.block("status.refl")!.text).toBe("Refleksit: ei tutkittu.");
  });

  it("palauttaa nollan, kun puuttuvia ei ole", () => {
    expect(bulkMark(T, emptyState(), "mittaus", "normal").count).toBe(0);
  });
});

describe("laskurit lohkossa (LAS-07, LAS-08)", () => {
  it("BMI käyttää kyselyn pituutta ja painoa live-viittauksella ja tulee lausepohjaan", () => {
    const e = ev(ans({ "mittaus.mitat.pituus": 180, "mittaus.mitat.paino": 85 }));
    expect(e.block("mittaus.mitat")!.text).toBe("Pituus 180 cm, paino 85,0 kg, BMI 26,2 (ylipaino).");
    expect(e.block("mittaus.mitat")!.calculators.bmi!.result).toMatchObject({ status: "ok", value: 26.2 });
  });

  it("tulos näytetään vasta, kun pakolliset syötteet on annettu (LAS-06)", () => {
    const e = ev(ans({ "mittaus.mitat.pituus": 180 }));
    expect(e.block("mittaus.mitat")!.text).toBe("Pituus 180 cm, paino."); // BMI-osa putoaa pois
    expect(e.block("mittaus.mitat")!.calculators.bmi!.result).toEqual({ status: "missing", missing: ["w"] });
  });

  it("tulos päivittyy, kun syöte muuttuu", () => {
    let rec = ans({ "mittaus.mitat.pituus": 180, "mittaus.mitat.paino": 70 });
    expect(ev(rec).block("mittaus.mitat")!.text).toContain("BMI 21,6 (normaalipaino)");
    rec = setAnswer(T, rec, "mittaus.mitat.paino", 90);
    expect(ev(rec).block("mittaus.mitat")!.text).toContain("BMI 27,8 (ylipaino)");
  });

  const targetTemplate = (mode: "prepend" | "append" | "cell") =>
    assemble(
      tpl({
        sections: [{ use: "mit@1", as: "m" }],
      }),
      memLibrary({
        components: [
          comp("mit", {
            blocks: [
              { id: "k", label: "K", query: [{ id: "t", type: "table", label: "T", columns: [{ id: "arvo", label: "Arvo", answer: "text" }], rows: [{ id: "bmi", label: "BMI" }] }, { id: "n", type: "text", label: "N" }], template: "{n}" },
              {
                id: "mitat",
                label: "Mitat",
                query: [
                  { id: "pituus", type: "number", label: "P" },
                  { id: "paino", type: "number", label: "W" },
                  { id: "bmi", type: "calculator", calculator: "bmi@1", inputs: { h: { live: "pituus" }, w: { live: "paino" } }, target: mode === "cell" ? { block: "k", mode: "cell", cell: { row: "bmi", column: "arvo" } } : { block: "k", mode } },
                ],
              },
            ],
          }),
        ],
        calculators: [bmi],
      }),
    );

  it("tulos voi tulla toisen lohkon tekstin alkuun tai loppuun", () => {
    const rec = ans({ "m.mitat.pituus": 180, "m.mitat.paino": 85, "m.k.n": "Oma." });
    expect(ev(rec, targetTemplate("prepend")).block("m.k")!.text).toBe("26,2 (ylipaino) Oma.");
    expect(ev(rec, targetTemplate("append")).block("m.k")!.text).toBe("Oma. 26,2 (ylipaino)");
    expect(ev(ans({ "m.k.n": "Oma." }), targetTemplate("append")).block("m.k")!.text).toBe("Oma.");
  });

  it("tulos voi tulla taulukon soluun", () => {
    const rec = ans({ "m.mitat.pituus": 180, "m.mitat.paino": 85 });
    expect(ev(rec, targetTemplate("cell")).block("m.k")).toMatchObject({ state: "missing" }); // taulukko ei ole esitystapa, solu näkyy vasta taulukossa
  });
});

describe("kentän live- ja copy-viittaukset (KEN-18)", () => {
  const t = assemble(
    tpl({
      sections: [
        {
          as: "a",
          title: "A",
          blocks: [
            { id: "lahde", label: "L", query: [{ id: "lääke", type: "text", label: "x" }, { id: "luku", type: "number", label: "Luku" }], template: "{luku}" },
            { id: "kopio", label: "K", query: [{ id: "luku", type: "number", from: { live: "a.lahde.luku" } }], template: "Sama {luku}." },
            { id: "kertaalleen", label: "C", query: [{ id: "luku", type: "number", from: { copy: "a.lahde.luku" } }], template: "Kopio {luku}." },
          ],
        },
      ],
    }),
    memLibrary({}),
  );

  it("live seuraa lähdettä koko ajan", () => {
    const rec = ans({ "a.lahde.luku": 5 });
    expect(ev(rec, t).block("a.kopio")!.text).toBe("Sama 5.");
    expect(ev(setAnswer(t, rec, "a.lahde.luku", 7), t).block("a.kopio")!.text).toBe("Sama 7.");
  });

  it("copy kopioi arvon kerran, minkä jälkeen kenttä on itsenäinen", () => {
    let rec = ans({ "a.lahde.luku": 5 });
    rec = applyCopyBindings(t, rec, "a.kertaalleen");
    expect(rec.answers["a.kertaalleen.luku"]).toBe(5);
    rec = setAnswer(t, rec, "a.lahde.luku", 9);
    expect(ev(rec, t).block("a.kertaalleen")!.text).toBe("Kopio 5.");
    expect(applyCopyBindings(t, rec, "a.kertaalleen").answers["a.kertaalleen.luku"]).toBe(5);
  });
});

describe("oletusarvot ja esitäyttö", () => {
  it("defaultNow-kenttä saa nykyhetken uudessa kertomuksessa", () => {
    const s = initialState(T, new Date(2026, 10, 5, 9, 7));
    expect(s.answers["anamneesi.ajankohta.aika"]).toBe("2026-11-05T09:07");
    expect(ev(s).block("anamneesi.ajankohta")!.text).toBe("5.11.2026 klo 9.07");
    expect(localIso(new Date(2026, 0, 2, 3, 4), "date")).toBe("2026-01-02");
  });

  it("pelkillä oletusarvoilla täytetty rivi ei tee lohkosta täytettyä", () => {
    const lab = assemble(
      tpl({
        sections: [
          {
            as: "a",
            title: "A",
            blocks: [
              {
                id: "lab",
                label: "Lab",
                output: { style: "table" },
                query: [
                  {
                    id: "t",
                    type: "table",
                    repeat: true,
                    columns: [{ id: "tutkimus", label: "Tutkimus", answer: "text" }, { id: "tulos", label: "Tulos", answer: "number" }, { id: "yksikko", label: "Yksikkö", answer: "text" }],
                    suggestions: [{ id: "tnt", label: "P-TnT", cells: { tutkimus: { default: "P-TnT" }, yksikko: { default: "ng/l" } } }],
                  },
                ],
              },
            ],
          },
        ],
      }),
      memLibrary({}),
    );
    const f = (lab.sections[0]!.blocks![0]!.query![0])!;
    const row = rowFromSuggestion(f.suggestions![0]!);
    expect(row).toEqual({ tutkimus: "P-TnT", yksikko: "ng/l" });
    expect(ev(setAnswer(lab, emptyState(), "a.lab.t", [row]), lab).block("a.lab")).toMatchObject({ state: "missing", printable: false });
    const filled = ev(setAnswer(lab, emptyState(), "a.lab.t", [{ ...row, tulos: 245 }]), lab).block("a.lab")!;
    expect(filled.state).toBe("filled");
    expect(filled.table!.rows).toEqual([["P-TnT", "245", "ng/l"]]);
  });

  it("soveltuvan solun vastaus poistetaan, kun solu on poissa käytöstä", () => {
    const t = assemble(
      tpl({ sections: [{ as: "a", title: "A", blocks: [{ id: "b", label: "B", output: { style: "table" }, query: [{ id: "t", type: "table", columns: [{ id: "o", label: "O", answer: "text" }, { id: "v", label: "V", answer: "text" }], rows: [{ id: "r", label: "R", cells: { o: { disabled: true } } }] }] }] }] }),
      memLibrary({}),
    );
    const rec = setAnswer(t, emptyState(), "a.b.t", { r: { o: "x", v: "y" } });
    expect(rec.answers["a.b.t"]).toEqual({ r: { v: "y" } });
    expect(ev(rec, t).block("a.b")!.table!.rows).toEqual([["R", "—", "y"]]);
  });
});

describe("monivalinta ja ryhmät tekstissä", () => {
  it("monivalinta yhdistetään sanalla ja", () => {
    expect(ev(ans({ "anamneesi.syy.valinta": ["rintakipu", "yska"] })).block("anamneesi.syy")!.text).toBe("Rintakipu ja yska.");
  });
});

describe("arvioinnin ominaisuudet", () => {
  it("ei muuta syötettä", () => {
    const rec = ans({ "anamneesi.perus.ika": 62 }, { "status.yleis": { state: "filled", finding: "normal" } });
    const before = JSON.stringify(rec);
    ev(rec);
    settle(T, rec);
    expect(JSON.stringify(rec)).toBe(before);
  });

  it("esimerkkipotilaan arviointi on nopeaa (EIT-05: valinnan vaikutus tekstiin alle 100 ms)", () => {
    const r = exampleRecord();
    const rec = { answers: r.answers, blocks: r.blocks, sections: r.sections, ruleOverrides: r.ruleOverrides };
    evaluate(r.resolvedTemplate, rec); // lämmitys
    const t0 = performance.now();
    setAnswer(r.resolvedTemplate, rec, "anamneesi.esitiedot.perustiedot.ika", 65);
    expect(performance.now() - t0).toBeLessThan(100);
  });

  it("ryhmitys: osion ryhmän otsikko", () => {
    expect(ev(emptyState()).groupOf("mittaus")).toBe("Status");
    expect(ev(emptyState()).groupOf("anamneesi")).toBe("Anamneesi");
  });
});
