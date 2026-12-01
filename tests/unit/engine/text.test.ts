import { describe, expect, it } from "vitest";
import { cleanText, joinList, parsePlaceholder, placeholderIssues, renderTemplate, rewriteTemplate, tableData, tableSummary, type TextEnv } from "../../../src/engine/text";
import { evalCondition, type CondEnv } from "../../../src/engine/conditions";
import type { Condition, Field } from "../../../src/engine/types";

const env = (fields: Field[], answers: Record<string, unknown>, extra: Partial<TextEnv> = {}): TextEnv => ({ fields, answers, ...extra });
const render = (tpl: string, fields: Field[], answers: Record<string, unknown>, extra?: Partial<TextEnv>) => renderTemplate(tpl, env(fields, answers, extra));

describe("lausepohjat: määrittelyn luvun 7 taulukko (hyväksymiskriteeri 11)", () => {
  it("{kenttä}: vastauksen teksti, numeroissa desimaalipilkku", () => {
    const fields: Field[] = [
      { id: "ika", type: "number" },
      { id: "sukupuoli", type: "choice", options: ["mies", "nainen"] },
      { id: "paino", type: "number", unit: "kg" },
    ];
    expect(render("{ika}-vuotias {sukupuoli}.", fields, { ika: 62, sukupuoli: "mies" })).toBe("62-vuotias mies.");
    expect(render("Paino {paino}.", fields, { paino: 72.5 })).toBe("Paino 72,5.");
    expect(render("Paino {paino}.", fields, { paino: "72,5" })).toBe("Paino 72,5.");
  });

  it("{kenttä|yksikkö}: arvo ja yksikkö", () => {
    const fields: Field[] = [{ id: "lampo", type: "number", unit: "°C", decimals: 1 }];
    expect(render("{lampo|yksikkö}", fields, { lampo: 37.2 })).toBe("37,2 °C");
    expect(render("{lampo|yksikkö}", fields, { lampo: 37 })).toBe("37,0 °C");
  });

  it("{kenttä|ja} ja {kenttä|eikä}: luettelo oikeilla sidesanoilla", () => {
    const fields: Field[] = [{ id: "sairaudet", type: "choice", multiple: true, options: ["verenpainetauti", "diabetes", "astma"] }];
    expect(render("{sairaudet|ja}", fields, { sairaudet: ["verenpainetauti", "diabetes", "astma"] })).toBe("Verenpainetauti, diabetes ja astma");
    expect(render("Ei {sairaudet|eikä}.", fields, { sairaudet: ["diabetes", "astma"] })).toBe("Ei diabetes eikä astma.");
    expect(render("Ei {sairaudet|eikä}.", fields, { sairaudet: ["astma"] })).toBe("Ei astma.");
  });

  it("{kenttä|part}: vaihtoehdon nimetty taivutusmuoto (GEN-03)", () => {
    const fields: Field[] = [
      { id: "oire", type: "choice", options: [{ value: "rintakipu", label: "Rintakipu", forms: { part: "rintakipua" } }, "yskä"] },
    ];
    expect(render("Ei {oire|part}.", fields, { oire: "rintakipu" })).toBe("Ei rintakipua.");
    // taivutusta ei arvata: muodoton vaihtoehto käyttää tekstiään
    expect(render("Ei {oire|part}.", fields, { oire: "yskä" })).toBe("Ei yskä.");
  });

  it("{kenttä|luku:yksikkö:monikko}: luvun mukainen muoto", () => {
    const fields: Field[] = [{ id: "askivuodet", type: "number" }];
    const t = "{askivuodet|luku:askivuosi:askivuotta}";
    expect(render(t, fields, { askivuodet: 1 })).toBe("1 askivuosi");
    expect(render(t, fields, { askivuodet: 20 })).toBe("20 askivuotta");
    expect(render(t, fields, { askivuodet: 0 })).toBe("0 askivuotta");
  });

  it("[ … ]: osa jää pois, jos jokin sen paikkamerkeistä on tyhjä", () => {
    const fields: Field[] = [{ id: "askivuodet", type: "number" }];
    expect(render("Tupakoi[, {askivuodet} askivuotta].", fields, { askivuodet: 20 })).toBe("Tupakoi, 20 askivuotta.");
    expect(render("Tupakoi[, {askivuodet} askivuotta].", fields, {})).toBe("Tupakoi.");
  });

  it("{kyllä}, {ei}: kyselyn kyllä/ei-kysymykset vastauksen mukaan", () => {
    const fields: Field[] = [
      { id: "rintakipu", type: "yes_no", label: "Rintakipu", forms: { part: "rintakipua" } },
      { id: "hengenahdistus", type: "yes_no", label: "Hengenahdistus", forms: { part: "hengenahdistusta" } },
      { id: "turvotukset", type: "yes_no", label: "Turvotukset", forms: { part: "turvotuksia" } },
    ];
    const t = "[{kyllä|part|ja}.] [Ei {ei|part|eikä}.]";
    expect(render(t, fields, { rintakipu: "no", hengenahdistus: "yes", turvotukset: "no" })).toBe("Hengenahdistusta. Ei rintakipua eikä turvotuksia.");
    expect(render(t, fields, { rintakipu: "no", hengenahdistus: "no", turvotukset: "no" })).toBe("Ei rintakipua, hengenahdistusta eikä turvotuksia.");
    expect(render(t, fields, { rintakipu: "yes", hengenahdistus: "yes", turvotukset: "yes" })).toBe("Rintakipua, hengenahdistusta ja turvotuksia.");
    expect(render(t, fields, {})).toBe("");
  });

  it("{ohitetut}: kysymättä jätetyt ovat omana luettelonaan eivätkä kuulu kyllä- tai ei-luetteloihin", () => {
    const fields: Field[] = [
      { id: "a", type: "yes_no", label: "Kuume", forms: { part: "kuumetta" } },
      { id: "b", type: "yes_no", label: "Yskä", forms: { part: "yskää" } },
    ];
    expect(render("[Ei {ei|part}.] [Ei kysytty: {ohitetut|part}.]", fields, { a: "no", b: "skipped" })).toBe("Ei kuumetta. Ei kysytty: yskää.");
  });

  it("{kyllä}: tarkenne (detail) tulee sulkuihin kyllä-vastauksen perään, vain näkyvänä ja täytettynä", () => {
    const fields: Field[] = [
      { id: "ripuli", type: "yes_no", label: "Ripuli", forms: { part: "ripulia" }, detail: "ripuli_t" },
      { id: "ripuli_t", type: "text", label: "Tarkenne" },
      { id: "yska", type: "yes_no", label: "Yskä", forms: { part: "yskää" }, detail: "yska_t" },
      { id: "yska_t", type: "text", label: "Tarkenne" },
      { id: "kuume", type: "yes_no", label: "Kuume", forms: { part: "kuumetta" } },
    ];
    const t = "[{kyllä|part|ja}.] [Ei {ei|part|eikä}.]";
    expect(render(t, fields, { ripuli: "yes", ripuli_t: "5 kertaa päivässä", yska: "yes", yska_t: " kuivaa ", kuume: "yes" })).toBe("Ripulia (5 kertaa päivässä), yskää (kuivaa) ja kuumetta.");
    expect(render(t, fields, { ripuli: "yes", ripuli_t: "", kuume: "no" })).toBe("Ripulia. Ei kuumetta.");
    expect(render(t, fields, { ripuli: "no", ripuli_t: "vanha tarkenne", kuume: "no" })).toBe("Ei ripulia eikä kuumetta."); // kielteinen vastaus ei käytä tarkennetta
    expect(render(t, fields, { ripuli: "yes", ripuli_t: "piilotettu" }, { isVisible: (f) => f.id !== "ripuli_t" })).toBe("Ripulia.");
  });

  it("{konteksti.arvo} ja muualta pohjasta haettu arvo", () => {
    const ika: Field = { id: "ika", type: "number" };
    const external = (name: string) => (name === "potilas.ika" ? { field: ika, value: 64 } : undefined);
    expect(render("{potilas.ika}-vuotias.", [], {}, { external })).toBe("64-vuotias.");
    expect(render("[{potilas.ika}-vuotias.]", [], {}, { external: () => undefined })).toBe("");
  });

  it("{params.nimi}: pohjan käyttökerran parametri", () => {
    expect(render("{params.yksikko}", [], {}, { params: { yksikko: "Osasto 4" } })).toBe("Osasto 4");
  });

  it("monivalinta ilman suodatinta yhdistetään sanalla ja", () => {
    const fields: Field[] = [{ id: "x", type: "choice", multiple: true, options: ["a", "b"] }];
    expect(render("{x}", fields, { x: ["a", "b"] })).toBe("A ja b");
  });
});

describe("lausepohjat: kenttätyypit", () => {
  it("kyllä/ei-kenttä suoraan paikkamerkkinä: textYes ja textNo", () => {
    const f: Field[] = [{ id: "kipu", type: "yes_no", label: "Kipu", textYes: "Kipua esiintyy", textNo: "Ei kipua" }];
    expect(render("{kipu}.", f, { kipu: "yes" })).toBe("Kipua esiintyy.");
    expect(render("{kipu}.", f, { kipu: "no" })).toBe("Ei kipua.");
    expect(render("{kipu}.", f, { kipu: "skipped" })).toBe("");
  });

  it("numeropari muotoillaan muotoon 120/80", () => {
    const f: Field[] = [{ id: "rr", type: "number", pair: true, unit: "mmHg" }];
    expect(render("RR {rr|yksikkö}.", f, { rr: [120, 80] })).toBe("RR 120/80 mmHg.");
    expect(render("[RR {rr}.]", f, { rr: [120, ""] })).toBe("");
  });

  it("päivämäärä ja kellonaika muotoillaan suomalaisittain", () => {
    const f: Field[] = [{ id: "aika", type: "datetime" }];
    expect(render("{aika}", f, { aika: "2026-11-05T09:30" })).toBe("5.11.2026 klo 9.30");
    expect(render("{aika}", f, { aika: "2026-11-05" })).toBe("5.11.2026");
  });

  it("vaihtoehdon text korvaa labelin lauseessa", () => {
    const f: Field[] = [{ id: "luonne", type: "choice", options: [{ value: "puristava", label: "Puristava", text: "puristavaa" }] }];
    expect(render("Kipu on {luonne}.", f, { luonne: "puristava" })).toBe("Kipu on puristavaa.");
  });

  it("vaihtoehtolähteen valinta kirjoitetaan nimenä ja koodina", () => {
    const f: Field[] = [{ id: "dg", type: "choice", optionsSource: "icd10@1" }];
    expect(render("{dg}", f, { dg: { code: "I21.9", label: "Akuutti sydäninfarkti" } })).toBe("Akuutti sydäninfarkti (I21.9)");
  });

  it("piilotettu kenttä on tyhjä", () => {
    const f: Field[] = [{ id: "a", type: "text", showIf: { field: "b", equals: "x" } }];
    expect(render("[A: {a}.]", f, { a: "teksti" }, { isVisible: () => false })).toBe("");
    expect(render("A: {a}.", f, { a: "teksti" }, { isVisible: () => true })).toBe("A: teksti.");
  });

  it("toistuva ryhmä: itemTemplate tuottaa kohteiden virkkeet peräkkäin (GEN-01)", () => {
    const f: Field[] = [
      {
        id: "oire",
        type: "group",
        repeat: true,
        fields: [
          { id: "nimi", type: "text" },
          { id: "alku", type: "text" },
          { id: "kesto", type: "text" },
        ],
        itemTemplate: "{nimi} alkanut {alku}[, kestänyt {kesto}].",
      },
    ];
    const answers = { oire: [{ nimi: "Rintakipu", alku: "äkillisesti", kesto: "2 h" }, { nimi: "Pahoinvointi", alku: "vähitellen" }, {}] };
    expect(render("{oire}", f, answers)).toBe("Rintakipu alkanut äkillisesti, kestänyt 2 h. Pahoinvointi alkanut vähitellen.");
  });

  it("ryhmä ilman itemTemplatea luettelee alikenttien arvot", () => {
    const f: Field[] = [{ id: "r", type: "group", repeat: true, fields: [{ id: "a", type: "text" }, { id: "b", type: "text" }] }];
    expect(render("{r}", f, { r: [{ a: "x", b: "y" }, { a: "z" }] })).toBe("X, y. Z");
  });

  it("laskurikentän teksti tulee ympäristöltä, ja puuttuva tulos pudottaa valinnaisen osan", () => {
    const f: Field[] = [{ id: "bmi", type: "calculator", calculator: "bmi@1" }];
    const calc = (_f: Field, unit: boolean) => (unit ? "26,2 kg/m²" : "26,2");
    expect(render("Pituus 180[, BMI {bmi}].", f, {}, { calc })).toBe("Pituus 180, BMI 26,2.");
    expect(render("Pituus 180[, BMI {bmi}].", f, {}, { calc: () => "" })).toBe("Pituus 180.");
    expect(render("[BMI {bmi|yksikkö}.]", f, {}, { calc })).toBe("BMI 26,2 kg/m².");
  });

  it("taulukon solu paikkamerkkinä, soveltumaton solu on tyhjä", () => {
    const f: Field[] = [
      {
        id: "t",
        type: "table",
        columns: [{ id: "oikea", label: "Oikea", answer: "choice", options: ["+", "0"] }],
        rows: [{ id: "a", label: "A" }, { id: "b", label: "B", cells: { oikea: { disabled: true } } }],
      },
    ];
    expect(render("[A oikealla {t.a.oikea}.]", f, { t: { a: { oikea: "+" } } })).toBe("A oikealla +.");
    expect(render("[B {t.b.oikea}.]", f, { t: { b: { oikea: "+" } } })).toBe("");
  });
});

describe("siivous (GEN-04)", () => {
  it("poistaa tuplavälilyönnit ja peräkkäiset välimerkit", () => {
    expect(cleanText("Kipu  alkoi ,, eilen ..")).toBe("Kipu alkoi, eilen.");
    expect(cleanText("Kipu , .")).toBe("Kipu.");
    expect(cleanText("a ; ; b")).toBe("A; b");
  });

  it("poistaa tyhjät sulut ja alun välimerkit", () => {
    expect(cleanText(", . Kipu ()")).toBe("Kipu");
  });

  it("virkkeet alkavat isolla kirjaimella", () => {
    expect(cleanText("kipu alkoi eilen. ei kuumetta. toinen virke")).toBe("Kipu alkoi eilen. Ei kuumetta. Toinen virke");
    expect(cleanText("Mitä? kyllä! ehkä")).toBe("Mitä? Kyllä! Ehkä");
  });

  it("lyhenteen ja järjestysluvun jälkeen ei isoa kirjainta", () => {
    expect(cleanText("kipu esim. rasituksessa. ei lepokipua")).toBe("Kipu esim. rasituksessa. Ei lepokipua");
    expect(cleanText("asuu 2. kerroksessa")).toBe("Asuu 2. kerroksessa");
  });

  it("säilyttää rivinvaihdot", () => {
    expect(cleanText("rivi 1\nrivi 2")).toBe("Rivi 1\nrivi 2");
  });

  it("ei muuta kokonaislukujen ja desimaalien pistettä eikä yksiköitä", () => {
    expect(cleanText("Syke 80/min, lämpö 37,2 °C.")).toBe("Syke 80/min, lämpö 37,2 °C.");
  });
});

describe("taulukon teksti", () => {
  const refleksit: Field = {
    id: "taulukko",
    type: "table",
    columns: [
      { id: "oikea", label: "Oikea", answer: "choice", options: ["++", "+", "0"] },
      { id: "vasen", label: "Vasen", answer: "choice", options: ["++", "+", "0"] },
    ],
    rows: [
      { id: "biceps", label: "Biceps" },
      { id: "patella", label: "Patella" },
      { id: "babinski", label: "Babinski", options: [{ value: "neg", label: "negatiivinen" }, { value: "pos", label: "positiivinen" }] },
    ],
  };

  it("sisältää vain täytetyt rivit", () => {
    const d = tableData(refleksit, { biceps: { oikea: "+", vasen: "++" } });
    expect(d.head).toEqual(["", "Oikea", "Vasen"]);
    expect(d.rows).toEqual([["Biceps", "+", "++"]]);
  });

  it("rivi voi korvata sarakkeen vaihtoehdot (KEN-06)", () => {
    const d = tableData(refleksit, { babinski: { oikea: "neg", vasen: "pos" } });
    expect(d.rows).toEqual([["Babinski", "negatiivinen", "positiivinen"]]);
  });

  it("soveltumaton solu tulostuu viivana (—)", () => {
    const f: Field = { ...refleksit, rows: [{ id: "a", label: "A", cells: { vasen: { disabled: true } } }] };
    expect(tableData(f, { a: { oikea: "+" } }).rows).toEqual([["A", "+", "—"]]);
  });

  it("sarakeryhmä tulee sarakeotsikon eteen", () => {
    const f: Field = { ...refleksit, columnGroups: [{ label: "Palpaatio", columns: ["oikea", "vasen"] }] };
    expect(tableData(f, {}).head).toEqual(["", "Palpaatio oikea", "Palpaatio vasen"]);
  });

  it("toistuvan taulukon rivit ja yhteenveto", () => {
    const lab: Field = {
      id: "lab",
      type: "table",
      repeat: true,
      columns: [
        { id: "tutkimus", label: "Tutkimus", answer: "text" },
        { id: "tulos", label: "Tulos", answer: "number", unit: "ng/l" },
      ],
    };
    const d = tableData(lab, [{ tutkimus: "TnT", tulos: "245" }, {}, { tutkimus: "Hb" }]);
    expect(d.rows).toEqual([["TnT", "245 ng/l"], ["Hb", ""]]);
    expect(tableSummary(d)).toBe("TnT 245 ng/l; Hb");
  });

  it("laskurin solukohde korvaa solun tekstin", () => {
    const d = tableData(refleksit, {}, { "biceps.oikea": "++" });
    expect(d.rows).toEqual([["Biceps", "++", ""]]);
  });
});

describe("paikkamerkkien staattinen tarkistus (kokoajan tarkistus 8)", () => {
  const fields: Field[] = [
    { id: "ika", type: "number", unit: "v" },
    { id: "luku", type: "number" },
    { id: "lista", type: "choice", multiple: true, options: [{ value: "a", label: "A", forms: { part: "aa" } }] },
    { id: "yksi", type: "choice", options: ["x"] },
    { id: "teksti", type: "text" },
    { id: "yn", type: "yes_no", label: "Yn", forms: { part: "yn" } },
  ];
  const ctx = { fields, contextNames: new Set(["potilas.ika"]) };
  const issues = (s: string) => placeholderIssues(parsePlaceholder(s.slice(1, -1)), ctx);

  it("hyväksyy kelvolliset paikkamerkit", () => {
    for (const ok of ["{ika}", "{ika|yksikkö}", "{ika|luku:vuosi:vuotta}", "{lista|ja}", "{lista|part|ja}", "{yksi|part}", "{teksti}", "{potilas.ika}", "{kyllä|part|ja}", "{ei|part|eikä}", "{params.x}", "{label}", "{skipLabel}"]) {
      expect(issues(ok), ok).toEqual([]);
    }
  });

  it("hylkää paikkamerkin, joka ei ratkea", () => {
    expect(issues("{olematon}")[0]).toMatch(/ei ratkea/);
    expect(issues("{potilas.paino}")[0]).toMatch(/ei ratkea/);
  });

  it("hylkää kenttätyyppiin sopimattoman suodattimen", () => {
    expect(issues("{yksi|ja}")[0]).toMatch(/ei sovi/); // |ja vain monivalintaan tai ryhmään
    expect(issues("{teksti|yksikkö}")[0]).toMatch(/ei sovi/);
    expect(issues("{lista|luku:a:b}")[0]).toMatch(/ei sovi/);
    expect(issues("{ika|part}")[0]).toMatch(/ei sovi/);
    expect(issues("{lista|tuntematon}")[0]).toMatch(/ei sovi/);
  });

  it("hylkää yksikön, jota kentällä ei ole, ja alalöydöspaikkamerkin ilman alalöydöksiä", () => {
    expect(issues("{luku|yksikkö}")[0]).toMatch(/ei ole yksikköä/);
    expect(issues("{poikkeavat}")[0]).toMatch(/alalöydöksiä/);
    expect(placeholderIssues(parsePlaceholder("normaalit"), { ...ctx, hasSubfindings: true })).toEqual([]);
  });

  it("hylkää {kyllä}-luettelon, jos kyselyssä ei ole kyllä/ei-kysymyksiä", () => {
    expect(placeholderIssues(parsePlaceholder("kyllä"), { fields: [], contextNames: new Set() })[0]).toMatch(/kyllä\/ei/);
  });

  it("rewriteTemplate muuttaa vain nimet", () => {
    expect(rewriteTemplate("{a|yksikkö} ja [{b}]", (n) => "x." + n)).toBe("{x.a|yksikkö} ja [{x.b}]");
  });
});

describe("ehdot (KEN-16)", () => {
  const answers: Record<string, unknown> = { syke: 118, tupakointi: "tupakoi", valinta: ["rintakipu", "yskä"], tyhja: "", nimi: "x" };
  const env: CondEnv = {
    field: (p) => answers[p],
    context: (n) => ({ "potilas.sukupuoli": "mies" })[n],
    blockState: (p) => ({ "a.iho": "normal", "a.puhe": "abnormal", "a.muisti": "skipped", "a.x": "missing", "a.y": "filled" })[p] as never,
    columnsEqual: (a, b) => a === "t.oikea" && b === "t.vasen",
  };
  const ok = (c: Condition) => evalCondition(c, env);

  it("equals, includes, gt, lt, empty", () => {
    expect(ok({ field: "tupakointi", equals: "tupakoi" })).toBe(true);
    expect(ok({ field: "tupakointi", equals: "ei" })).toBe(false);
    expect(ok({ field: "valinta", includes: "rintakipu" })).toBe(true);
    expect(ok({ field: "valinta", includes: "kuume" })).toBe(false);
    expect(ok({ field: "tupakointi", includes: "tupakoi" })).toBe(false); // includes koskee vain monivalintaa
    expect(ok({ field: "syke", gt: 100 })).toBe(true);
    expect(ok({ field: "syke", lt: 100 })).toBe(false);
    expect(ok({ field: "puuttuu", gt: 0 })).toBe(false);
    expect(ok({ field: "puuttuu", lt: 0 })).toBe(false);
    expect(ok({ field: "tyhja", empty: true })).toBe(true);
    expect(ok({ field: "puuttuu", empty: true })).toBe(true);
    expect(ok({ field: "nimi", empty: false })).toBe(true);
    expect(ok({ field: "nimi", empty: true })).toBe(false);
  });

  it("luku verrataan lukuna, vaikka vastaus olisi merkkijono", () => {
    expect(evalCondition({ field: "k", equals: 5 }, { ...env, field: () => "5" })).toBe(true);
    expect(evalCondition({ field: "k", gt: 5 }, { ...env, field: () => "5,5" })).toBe(true);
  });

  it("konteksti", () => {
    expect(ok({ context: "potilas.sukupuoli", equals: "mies" })).toBe(true);
    expect(ok({ context: "potilas.sukupuoli", equals: "nainen" })).toBe(false);
    expect(ok({ context: "potilas.ika", empty: true })).toBe(true);
  });

  it("lohkon tila: filled kattaa normaalin ja poikkeavan", () => {
    expect(ok({ block: "a.iho", state: "normal" })).toBe(true);
    expect(ok({ block: "a.iho", state: "filled" })).toBe(true);
    expect(ok({ block: "a.puhe", state: "filled" })).toBe(true);
    expect(ok({ block: "a.puhe", state: "normal" })).toBe(false);
    expect(ok({ block: "a.muisti", state: "filled" })).toBe(false);
    expect(ok({ block: "a.muisti", state: "skipped" })).toBe(true);
    expect(ok({ block: "a.x", state: "missing" })).toBe(true);
    expect(ok({ block: "a.y", state: "filled" })).toBe(true);
    expect(ok({ block: "a.ei", state: "missing" })).toBe(false);
  });

  it("columnsEqual", () => {
    expect(ok({ columnsEqual: ["t.oikea", "t.vasen"] })).toBe(true);
    expect(ok({ columnsEqual: ["t.vasen", "t.oikea"] })).toBe(false);
  });

  it("all, any ja not", () => {
    expect(ok({ all: [{ field: "syke", gt: 100 }, { field: "tupakointi", equals: "tupakoi" }] })).toBe(true);
    expect(ok({ all: [{ field: "syke", gt: 100 }, { field: "tupakointi", equals: "ei" }] })).toBe(false);
    expect(ok({ any: [{ field: "syke", lt: 100 }, { field: "tupakointi", equals: "tupakoi" }] })).toBe(true);
    expect(ok({ any: [{ field: "syke", lt: 100 }, { field: "tupakointi", equals: "ei" }] })).toBe(false);
    expect(ok({ not: { field: "syke", gt: 100 } })).toBe(false);
    expect(ok({ not: { any: [{ field: "syke", lt: 100 }] } })).toBe(true);
  });

  it("puuttuva ehto on tosi", () => {
    expect(evalCondition(undefined, env)).toBe(true);
  });
});

describe("joinList", () => {
  it("yhdistää luettelon", () => {
    expect(joinList([])).toBe("");
    expect(joinList(["a"])).toBe("a");
    expect(joinList(["a", "b"])).toBe("a ja b");
    expect(joinList(["a", "b", "c"], "eikä")).toBe("a, b eikä c");
  });
});
