import { describe, expect, it } from "vitest";
import { assembleById } from "../../../src/engine/assemble";
import { setAnswer } from "../../../src/engine/actions";
import { evaluate } from "../../../src/engine/evaluate";
import type { Field, RecordState, ResolvedTemplate } from "../../../src/engine/types";
import { realLibrary } from "./helpers";

// Nykysairauden rakenne (arviointi-anamneesi.md, N1–N16 ja paketit 1 ja 2): tulosyy on otsikkolause, pääoireet
// kuvataan oireryhmässä, ja jokainen oire kysytään vain kerran elinjärjestelmittäin (tarkenteella).

const T: ResolvedTemplate = assembleById(realLibrary(), "yleiskertomus");
const N = "anamneesi.nykysairaus.";
const Ty = "anamneesi.tulosyy.syy.";
const empty = (): RecordState => ({ answers: {}, blocks: {} });
const view = (a: Record<string, unknown>) => evaluate(T, Object.entries(a).reduce((st, [k, v]) => setAnswer(T, st, k, v), empty()));
const text = (path: string, a: Record<string, unknown>) => view(a).block(path)!.text;
const hint = (path: string) => view({}).block(path)!.block.hint ?? "";
const queryIds = (path: string) => view({}).block(path)!.block.query!.map((q) => q.id);
const fld = (path: string, id: string) => view({}).block(path)!.block.query!.find((q) => q.id === id) as Field;
const SYSTEMS = ["sydan", "keuhkot", "vatsa", "virtsa", "tuki", "hermosto", "iho_aistit", "psyyke"];
const ROS = ["yleisoireet", ...SYSTEMS].map((b) => N + b);
const yesNo = (path: string) => view({}).block(path)!.block.query!.filter((q) => q.type === "yes_no");

describe("pääoireet (N1–N8)", () => {
  const P = N + "oireet";
  const oire = (...items: Record<string, unknown>[]) => ({ [P + ".oire"]: items });

  it("lohko on nimeltään Pääoireet", () => {
    expect(view({}).block(P)!.block.label).toBe("Pääoireet");
  });

  it("kuvaus muodostuu virkkeinä, joissa jokaisella attribuutilla on oma kohtansa (N7)", () => {
    expect(
      text(
        P,
        oire({
          nimi: "rintakipu",
          alku: "äkillisesti levossa",
          sijainti: "rintalastan takana, säteilee vasempaan käsivarteen",
          laatu: "puristava",
          voimakkuus: 7,
          kulku: "jatkuva",
          tekijat: "Pahenee rasituksessa",
          hoito: "helpottui nitroglyseriinistä",
          liitannaiset: "hikoilua ja pahoinvointia",
          aiempi: "ei aiempaa vastaavaa",
        }),
      ),
    ).toBe(
      "Rintakipu alkoi äkillisesti levossa. Sijainti: rintalastan takana, säteilee vasempaan käsivarteen. Laatu: puristava. Voimakkuus 7/10. Kesto ja kehitys: jatkuva. Pahenee rasituksessa. Itsehoito ja vaste: helpottui nitroglyseriinistä. Liitännäisoireina hikoilua ja pahoinvointia. Aiempi vastaava: ei aiempaa vastaavaa.",
    );
  });

  it("puuttuva kenttä ei jätä irrallisia välimerkkejä, ja oma oire kirjoitetaan sellaisenaan", () => {
    expect(text(P, oire({ nimi: "rintakipu" }))).toBe("Rintakipu.");
    expect(text(P, oire({ nimi: "rintakipu", voimakkuus: 5, kulku: "pahenemassa" }))).toBe("Rintakipu. Voimakkuus 5/10. Kesto ja kehitys: pahenemassa.");
    expect(text(P, oire({ nimi: "Silmän punoitus", laatu: "kirvelevä" }))).toBe("Silmän punoitus. Laatu: kirvelevä.");
    expect(text(P, oire({ nimi: "yska", alku: "vähitellen" }, { nimi: "hengenahdistus" }))).toBe("Yskä alkoi vähitellen. Hengenahdistus.");
  });

  const sub = (id: string) => (fld(P, "oire").fields ?? []).find((f) => f.id === id)!;

  it("roolit: alkamisajankohta tulee tulosyystä, itsehoito ja vaste on oma kenttänsä, kentillä on ohjeet (N2–N6, paketti 1)", () => {
    expect((fld(P, "oire").fields ?? []).map((f) => f.id)).toEqual(["nimi", "alku", "sijainti", "laatu", "voimakkuus", "kulku", "tekijat", "hoito", "liitannaiset", "aiempi"]);
    expect(sub("alku").label).toBe("Alkamistapa ja tilanne");
    expect(sub("alku").hint).toMatch(/Ajankohta tulee tulosyystä/);
    expect(sub("kulku").label).toBe("Kesto ja kehitys");
    expect(sub("hoito").label).toBe("Itsehoito ja vaste");
    expect(sub("tekijat").snippets!.join(" ")).not.toMatch(/nitroglyseriini/); // hoito on omassa kentässään
    expect(sub("voimakkuus").range).toEqual([1, 10]);
    expect(sub("voimakkuus").hint).toMatch(/jätä tyhjäksi/);
    for (const id of ["alku", "sijainti", "laatu", "voimakkuus", "kulku", "tekijat", "hoito", "liitannaiset", "aiempi"]) expect(sub(id).hint, id).toBeTruthy();
    expect(sub("laatu").snippets).toEqual(expect.arrayContaining(["puristava", "painava", "terävä", "repivä", "kouristava"]));
    expect(sub("kulku").snippets).toEqual(expect.arrayContaining(["jatkuva", "kohtauksittainen, kestää minuutteja", "kohtauksittainen, 2–3 kertaa viikossa"]));
    expect(sub("hoito").snippets).toContain("helpottui nitroglyseriinistä");
  });

  it("taudinkulku on kertomus: miksi hakeutui hoitoon nyt ja aiemmat käynnit (T3)", () => {
    expect(hint(N + "kulku")).toMatch(/juuri nyt/);
    expect(hint(N + "kulku")).toMatch(/pääoireeseen/);
    expect(view({}).block(N + "kulku")!.block.snippets).toContain("Hakeutui hoitoon, koska oire ei helpottanut itsehoidolla.");
  });
});

describe("yksi sanasto: tulosyy, pääoire ja kysely (paketti 1)", () => {
  const nimiOptions = () => ((fld(N + "oireet", "oire").fields ?? []).find((f) => f.id === "nimi")!.options ?? []).map((o) => (typeof o === "string" ? o : o.value));
  const tulosyyOptions = () => ((fld("anamneesi.tulosyy.syy", "valinta").options ?? []) as { value: string }[]).map((o) => o.value);

  it("jokainen kyselyn oire ja jokainen tulosyy voidaan valita pääoireeksi", () => {
    const options = nimiOptions();
    const ids = ROS.flatMap((p) => yesNo(p).map((q) => q.id));
    expect(ids.length).toBeGreaterThanOrEqual(38);
    expect(new Set(ids).size).toBe(ids.length); // sama oire ei ole kahdessa lohkossa
    for (const id of ids) expect(options, id).toContain(id);
    for (const v of tulosyyOptions()) expect(options, v).toContain(v);
    expect(new Set(options).size).toBe(options.length);
  });

  it("tulosyyt, joilla on kyselyn vastine, käyttävät samaa tunnistetta", () => {
    const ids = new Set(ROS.flatMap((p) => yesNo(p).map((q) => q.id)));
    for (const v of ["rintakipu", "hengenahdistus", "sydamentykytys", "turvotukset", "vatsakipu", "virtsaamisvaivat", "nivelkivut", "nakohairiot", "kuume", "yska", "paansarky", "huimaus", "pyortyminen"]) {
      expect(tulosyyOptions(), v).toContain(v);
      expect(ids.has(v), v).toBe(true);
    }
    for (const vanha of ["rytmihairio", "turvotus", "vatsaoire", "virtsatie", "nivelkipu", "nakohairio"]) expect(tulosyyOptions()).not.toContain(vanha);
  });

  it("tulosyy piilottaa saman oireen kyselystä, ettei sama asia ole tekstissä kahdesti eikä ristiriitaisena", () => {
    const base = { [Ty + "valinta"]: ["yska"], [N + "keuhkot.yska"]: "no", [N + "keuhkot.hengenahdistus"]: "no" };
    expect(text(N + "keuhkot", base)).toBe("Ei hengenahdistusta.");
    expect(view(base).block(N + "keuhkot")!.hiddenFields).toEqual(expect.arrayContaining(["yska", "yska_tarkenne"]));
    expect(text(N + "yleisoireet", { [Ty + "valinta"]: ["kuume"], [N + "yleisoireet.kuume"]: "no" })).toBe("");
    // vastaus säilyy, ja kysymys palaa, kun tulosyy muuttuu
    expect(text(N + "keuhkot", { ...base, [Ty + "valinta"]: ["vatsakipu"] })).toBe("Ei hengenahdistusta eikä yskää.");
  });

  it("pääoireeksi merkitty oire ei näy kyselyssä eikä toistu tekstissä", () => {
    const base = { [N + "sydan.rintakipu"]: "yes", [N + "sydan.turvotukset"]: "no" };
    expect(text(N + "sydan", base)).toBe("Rintakipua. Ei turvotuksia.");
    const main = { ...base, [N + "oireet.oire"]: [{ nimi: "rintakipu" }] };
    expect(text(N + "sydan", main)).toBe("Ei turvotuksia.");
    expect(view(main).block(N + "sydan")!.hiddenFields).toEqual(expect.arrayContaining(["rintakipu", "rintakipu_tarkenne"]));
    expect(view(base).block(N + "sydan")!.hiddenFields).not.toContain("rintakipu");
    expect(view({ ...base, [N + "oireet.oire"]: [{ nimi: "yska" }] }).block(N + "sydan")!.text).toBe("Rintakipua. Ei turvotuksia."); // toinen pääoire ei piilota
    expect(text(N + "sydan", { ...base, [N + "oireet.oire"]: [{ nimi: "Nielemiskipu" }] })).toBe("Rintakipua. Ei turvotuksia."); // oma pääoire ei piilota mitään
  });

  it("jokainen kyselyn oire piiloutuu tarkenteineen, kun se on pääoireena tai tulosyynä", () => {
    for (const p of ROS) {
      for (const q of yesNo(p)) {
        for (const a of [{ [N + "oireet.oire"]: [{ nimi: q.id }] }, { [Ty + "valinta"]: [q.id] }]) {
          expect(view(a).block(p)!.hiddenFields, `${p}.${q.id}`).toEqual(expect.arrayContaining([q.id, q.detail!]));
        }
        expect(view({ [N + "oireet.oire"]: [{ nimi: "Oma oire" }] }).block(p)!.hiddenFields, `${p}.${q.id}`).not.toContain(q.id);
      }
    }
  });

  it("nimi- ja kyselyn tunnisteet ovat samat, ja jokaisella kyselyn kohdalla on tekstitarkenne", () => {
    for (const p of ROS) {
      for (const q of yesNo(p)) {
        const d = view({}).block(p)!.block.query!.find((x) => x.id === q.detail) as Field;
        expect(d, `${p}.${q.id}`).toMatchObject({ type: "text", label: "Tarkenne" });
      }
    }
  });

  it("haastattelussa pääoireet ovat omassa vaiheessaan ja oirekysely elinjärjestelmittäin sen jälkeen", () => {
    const steps = T.interview!.steps;
    expect(steps.find((s) => s.id === "paaoire")!.blocks).toContain(N + "oireet");
    expect(steps.find((s) => s.id === "oirekysely")!.blocks.filter((b) => b.startsWith(N) && b !== N + "toiminnot")).toEqual(ROS);
    expect(steps.flatMap((s) => s.blocks)).not.toContain(N + "oirekysely");
    expect(view({}).block(N + "oirekysely")).toBeUndefined();
  });
});

describe("kyllä-vastauksen tarkenne (paketti 2)", () => {
  it("tarkenne tulee sulkuihin kyllä-vastauksen perään, ja kielteinen vastaus ei käytä sitä", () => {
    expect(text(N + "vatsa", { [N + "vatsa.ripuli"]: "yes", [N + "vatsa.ripuli_tarkenne"]: "5 kertaa päivässä, vetistä", [N + "vatsa.oksentelu"]: "yes", [N + "vatsa.nielemisvaikeus"]: "no", [N + "vatsa.nielemisvaikeus_tarkenne"]: "ei näy" })).toBe(
      "Oksentelua ja ripulia (5 kertaa päivässä, vetistä). Ei nielemisvaikeutta.",
    );
    expect(text(N + "vatsa", { [N + "vatsa.ripuli"]: "yes", [N + "vatsa.veriuloste"]: "yes", [N + "vatsa.veriuloste_tarkenne"]: "tervamaista" })).toBe("Ripulia ja veristä tai mustaa ulostetta (tervamaista).");
  });

  it("tarkenne näkyy vain kyllä-vastauksella, eikä vanhene vastauksen vaihtuessa", () => {
    const a = { [N + "vatsa.ripuli_tarkenne"]: "5 kertaa päivässä" };
    expect(view(a).block(N + "vatsa")!.hiddenFields).toContain("ripuli_tarkenne");
    expect(view({ ...a, [N + "vatsa.ripuli"]: "no" }).block(N + "vatsa")!.hiddenFields).toContain("ripuli_tarkenne");
    expect(view({ ...a, [N + "vatsa.ripuli"]: "yes" }).block(N + "vatsa")!.hiddenFields).not.toContain("ripuli_tarkenne");
    expect(text(N + "vatsa", { ...a, [N + "vatsa.ripuli"]: "no" })).toBe("Ei ripulia.");
    expect(text(N + "vatsa", { [N + "vatsa.ripuli"]: "yes" })).toBe("Ripulia.");
  });

  it("paino ja ruokahalu kysytään kerran yleisoireissa, painon muutos tarkenteena (N12)", () => {
    const Y = N + "yleisoireet";
    expect(queryIds(Y).filter((id) => !id.endsWith("_tarkenne"))).toEqual(["kuume", "vilunvaristykset", "yohikoilu", "vasymys", "ruokahalu", "laihtuminen", "lihominen"]);
    expect(queryIds(Y)).not.toContain("paino");
    expect(text(Y, { [Y + ".laihtuminen"]: "yes", [Y + ".laihtuminen_tarkenne"]: "laskenut 5 kg kolmessa kuukaudessa", [Y + ".kuume"]: "no", [Y + ".vasymys"]: "yes", [Y + ".ruokahalu"]: "yes" })).toBe(
      "Väsymystä, ruokahalun heikkenemistä ja tahatonta laihtumista (laskenut 5 kg kolmessa kuukaudessa). Ei kuumetta.",
    );
    expect(hint(Y)).toMatch(/B-oireet/);
    expect(hint(Y)).toMatch(/tarkenteeseen/);
  });

  it("seksuaalitoimintojen häiriöt ovat kyselyssä kaikille, tarkenteella (N13)", () => {
    const V = N + "virtsa";
    expect(queryIds(V)).toEqual(["virtsaamisvaivat", "virtsaamisvaivat_tarkenne", "verivirtsaisuus", "verivirtsaisuus_tarkenne", "seksuaalitoiminnot", "seksuaalitoiminnot_tarkenne"]);
    for (const sukupuoli of ["mies", "nainen", "muu", undefined]) {
      const a = { ...(sukupuoli ? { "anamneesi.esitiedot.perustiedot.sukupuoli": sukupuoli } : {}), [V + ".seksuaalitoiminnot"]: "yes", [V + ".seksuaalitoiminnot_tarkenne"]: "halu heikentynyt" };
      expect(text(V, a), String(sukupuoli)).toBe("Seksuaalitoimintojen häiriöitä (halu heikentynyt).");
    }
    expect(fld(V, "seksuaalitoiminnot_tarkenne").snippets).toEqual(expect.arrayContaining(["erektiohäiriö", "yhdyntäkipua"]));
    expect(text(V, { [V + ".seksuaalitoiminnot"]: "no", [V + ".virtsaamisvaivat"]: "no" })).toBe("Ei virtsaamisvaivoja eikä seksuaalitoimintojen häiriöitä.");
  });

  it("elinjärjestelmien tekstit: kyllä-oireet ensin, sitten kielteiset", () => {
    expect(text(N + "vatsa", { [N + "vatsa.ripuli"]: "yes", [N + "vatsa.oksentelu"]: "yes", [N + "vatsa.nielemisvaikeus"]: "no", [N + "vatsa.ummetus"]: "no", [N + "vatsa.veriuloste"]: "no" })).toBe(
      "Oksentelua ja ripulia. Ei nielemisvaikeutta, ummetusta eikä veristä tai mustaa ulostetta.",
    );
    expect(text(N + "psyyke", { [N + "psyyke.mieliala"]: "no", [N + "psyyke.ahdistuneisuus"]: "no", [N + "psyyke.unihairiot"]: "yes" })).toBe("Unihäiriöitä. Ei masentuneisuutta eikä ahdistuneisuutta.");
    expect(text(N + "iho_aistit", { [N + "iho_aistit.nakohairiot"]: "no", [N + "iho_aistit.kuulo"]: "no" })).toBe("Ei näköhäiriöitä eikä kuulon heikkenemistä.");
  });
});

describe("vaikutus toimintoihin (N14, N16)", () => {
  const Tn = N + "toiminnot";
  const a = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [Tn + "." + k, v]));

  it("vaikutus arkeen ja potilaan huolet ovat erillisiä kenttiä, eikä sukupuolesta riippuvia kenttiä ole", () => {
    expect(queryIds(Tn)).toEqual(["vaikutus", "huolet"]);
    expect(text(Tn, a({ vaikutus: "toimintakyky heikentynyt, ei jaksa työskennellä", huolet: "Pelkää vakavaa sairautta" }))).toBe(
      "Vaikutus arkeen: toimintakyky heikentynyt, ei jaksa työskennellä. Huolet ja odotukset: Pelkää vakavaa sairautta.",
    );
  });

  it("normaali pikalause kuvaa normaalin, ja huolten ohje kysyy sekä huolista että odotuksista", () => {
    expect(fld(Tn, "vaikutus").snippets).toContain("ennallaan, selviytyy arjesta ja työstä itsenäisesti");
    expect(fld(Tn, "vaikutus").hint).toMatch(/Miten vaiva on vaikuttanut arkeenne/);
    expect(fld(Tn, "huolet").hint).toMatch(/Mikä teitä huolestuttaa/);
    expect(fld(Tn, "huolet").hint).toMatch(/Mitä toivoisitte/);
  });
});
