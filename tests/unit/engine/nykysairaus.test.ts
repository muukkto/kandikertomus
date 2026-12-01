import { describe, expect, it } from "vitest";
import { assembleById } from "../../../src/engine/assemble";
import { setAnswer } from "../../../src/engine/actions";
import { evalCondition } from "../../../src/engine/conditions";
import { evaluate } from "../../../src/engine/evaluate";
import { itemCondEnv } from "../../../src/engine/text";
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

  it("kipu: kuvaus muodostuu virkkeinä, joissa jokaisella attribuutilla on oma kohtansa (N7)", () => {
    expect(
      text(
        P,
        oire({
          nimi: "rintakipu",
          alku: "äkillisesti levossa",
          sijainti: "rintalastan takana, säteilee vasempaan käsivarteen",
          laatu: ["puristava", "painava"],
          voimakkuus: 7,
          kulku: "jatkuva",
          tekijat: "Pahenee rasituksessa",
          hoito: "helpottui nitroglyseriinistä",
          aiempi: "ei aiempaa vastaavaa",
        }),
      ),
    ).toBe(
      "Rintakipu alkoi äkillisesti levossa. Sijainti: rintalastan takana, säteilee vasempaan käsivarteen. Laatu: puristava ja painava. Voimakkuus 7/10. Pahenee rasituksessa. Kesto ja kehitys: jatkuva. Itsehoito ja vaste: helpottui nitroglyseriinistä. Aiempi vastaava: ei aiempaa vastaavaa.",
    );
  });

  it("puuttuva kenttä ei jätä irrallisia välimerkkejä, ja oma oire kirjoitetaan sellaisenaan", () => {
    expect(text(P, oire({ nimi: "rintakipu" }))).toBe("Rintakipu.");
    expect(text(P, oire({ nimi: "rintakipu", voimakkuus: 5, kulku: "pahenemassa" }))).toBe("Rintakipu. Voimakkuus 5/10. Kesto ja kehitys: pahenemassa.");
    expect(text(P, oire({ nimi: "Silmän punoitus", kuvaus: "oikea silmä, kirvelevä" }))).toBe("Silmän punoitus. Oikea silmä, kirvelevä.");
    expect(text(P, oire({ nimi: "yska", alku: "vähitellen" }, { nimi: "hengenahdistus" }))).toBe("Yskä alkoi vähitellen. Hengenahdistus.");
  });

  const sub = (id: string) => (fld(P, "oire").fields ?? []).find((f) => f.id === id)!;

  it("perusosa kuuluu kaikille, ja roolit ovat selvät: alku ei sisällä ajankohtaa, itsehoito ja vaste on oma kenttänsä", () => {
    expect(sub("alku").label).toBe("Alkamistapa ja tilanne");
    expect(sub("alku").hint).toMatch(/Ajankohta tulee tulosyystä/);
    expect(sub("kulku").label).toBe("Kesto ja kehitys");
    expect(sub("hoito").label).toBe("Itsehoito ja vaste");
    for (const id of ["alku", "sijainti", "laatu", "voimakkuus", "kulku", "tekijat", "hoito", "aiempi", "rasitus", "lampo", "kertoja", "luonne", "ennakko", "kuvaus"]) expect(sub(id).hint ?? "x", id).toBeTruthy();
    for (const id of ["alku", "kulku", "hoito", "aiempi"]) expect(sub(id).snippets, id).toBeTruthy();
    expect(sub("voimakkuus").range).toEqual([1, 10]);
    expect(sub("tekijat").snippets!.join(" ")).not.toMatch(/nitroglyseriini|100 metrin/); // hoito ja rasitus ovat omissa kentissään
    expect(sub("hoito").snippets).toContain("helpottui nitroglyseriinistä");
    expect(sub("laatu").multiple).toBe(true);
    expect((sub("laatu").options as { value: string }[]).map((o) => o.value)).toEqual(expect.arrayContaining(["puristava", "painava", "terävä", "repivä", "kouristava"]));
  });

  it("liitännäisoireet kysytään oirekyselyssä, eikä pääoireella ole niille omaa kenttää", () => {
    expect((fld(P, "oire").fields ?? []).map((f) => f.id)).not.toContain("liitannaiset");
    expect(hint(P)).toMatch(/Liitännäisoireet ja muut oireet kysytään oirekyselyssä/);
  });

  it("taudinkulku on kertomus: miksi hakeutui hoitoon nyt ja aiemmat käynnit (T3)", () => {
    expect(hint(N + "kulku")).toMatch(/juuri nyt/);
    expect(hint(N + "kulku")).toMatch(/pääoireeseen/);
    expect(view({}).block(N + "kulku")!.block.snippets).toContain("Hakeutui hoitoon, koska oire ei helpottanut itsehoidolla.");
  });
});

describe("pääoireen lisäkysymykset mukautuvat oireen tyyppiin (tags)", () => {
  const P = N + "oireet";
  const oire = (item: Record<string, unknown>) => ({ [P + ".oire"]: [item] });
  const fields = () => (fld(P, "oire").fields ?? []) as Field[];
  const nimi = () => fields().find((f) => f.id === "nimi")!;
  const tagOf = (value: string) => ((nimi().options ?? []) as { value: string; tags?: string[] }[]).find((o) => o.value === value)?.tags ?? [];
  const TYPE_FIELDS: Record<string, string[]> = {
    kipu: ["sijainti", "laatu", "voimakkuus", "tekijat"],
    hengenahdistus: ["rasitus", "makuulla", "vinkuna"],
    yska: ["yskan_laatu", "ysko_vari", "yolla"],
    kuume: ["lampo", "kayra"],
    ruoansulatus: ["kertoja", "sisalto", "ruoka"],
    huimaus: ["luonne", "asento"],
    pyortyminen: ["asento", "ennakko"],
  };
  const COMMON = ["nimi", "alku", "hoito", "aiempi"];

  /** Kentät, jotka lomake näyttää kohteelle (sama ehtoympäristö kuin lomakkeella ja tekstissä). */
  const shown = (item: Record<string, unknown>) => {
    const env = itemCondEnv(undefined, fields(), item);
    return fields().filter((f) => evalCondition(f.showIf, env)).map((f) => f.id);
  };

  it("oiretyyppi määritellään kerran, vaihtoehdon tags-ominaisuudessa", () => {
    expect(tagOf("rintakipu")).toEqual(["kipu"]);
    expect(tagOf("vatsakipu")).toEqual(["kipu"]);
    expect(tagOf("paansarky")).toEqual(["kipu"]);
    expect(tagOf("kipu_muu")).toEqual(["kipu"]);
    expect(tagOf("hengenahdistus")).toEqual(["hengenahdistus"]);
    expect(tagOf("yollinen_hengenahdistus")).toEqual(["hengenahdistus"]);
    expect(tagOf("yska")).toEqual(["yska"]);
    expect(tagOf("kuume")).toEqual(["kuume"]);
    for (const v of ["pahoinvointi", "oksentelu", "ripuli"]) expect(tagOf(v)).toEqual(["ruoansulatus"]);
    expect(tagOf("huimaus")).toEqual(["huimaus"]);
    expect(tagOf("pyortyminen")).toEqual(["pyortyminen"]);
    expect(tagOf("vasymys")).toEqual([]); // muut oireet: vain perusosa ja kuvaus
  });

  it.each(Object.entries(TYPE_FIELDS))("%s: näytetään perusosa ja oman tyypin kysymykset, ei muiden tyyppien kysymyksiä", (type, own) => {
    const value = Object.entries({ kipu: "rintakipu", hengenahdistus: "hengenahdistus", yska: "yska", kuume: "kuume", ruoansulatus: "ripuli", huimaus: "huimaus", pyortyminen: "pyortyminen" }).find(([t]) => t === type)![1];
    const ids = shown({ nimi: value });
    for (const id of [...COMMON, ...own.filter((x) => x !== "ysko_vari")]) expect(ids, `${value}: ${id}`).toContain(id);
    const foreign = Object.entries(TYPE_FIELDS).filter(([t]) => t !== type).flatMap(([, f]) => f).filter((f) => !own.includes(f));
    for (const id of foreign) expect(ids, `${value}: ${id}`).not.toContain(id);
    expect(ids).not.toContain("kuvaus");
  });

  it("jokainen oiretyyppi vähentää kenttien määrää: kortissa on korkeintaan 9 kenttää eikä koskaan kaikkia", () => {
    const all = fields().length;
    for (const v of ["rintakipu", "hengenahdistus", "yska", "kuume", "ripuli", "huimaus", "pyortyminen", "vasymys"]) {
      expect(shown({ nimi: v }).length, v).toBeLessThanOrEqual(9);
      expect(shown({ nimi: v }).length, v).toBeLessThan(all);
    }
  });

  it("muu tai oma oire saa perusosan ja kuvauksen, ei tyyppikysymyksiä", () => {
    for (const v of ["vasymys", "Silmän punoitus", undefined]) {
      const ids = shown(v ? { nimi: v } : {});
      expect(ids, String(v)).toEqual(expect.arrayContaining(["kuvaus", "kulku", "hoito", "aiempi"]));
      for (const id of Object.values(TYPE_FIELDS).flat()) expect(ids, `${v}: ${id}`).not.toContain(id);
    }
  });

  it("kuumeella kuumeen kulku korvaa yleisen kesto ja kehitys -kentän, eikä kulkua kysytä kahdesti", () => {
    expect(shown({ nimi: "kuume" })).toContain("kayra");
    expect(shown({ nimi: "kuume" })).not.toContain("kulku");
    expect(shown({ nimi: "yska" })).toContain("kulku");
  });

  it("ysköksen väri kysytään vain limaiselta yskältä", () => {
    expect(shown({ nimi: "yska", yskan_laatu: "kuiva" })).not.toContain("ysko_vari");
    expect(shown({ nimi: "yska" })).not.toContain("ysko_vari");
    expect(shown({ nimi: "yska", yskan_laatu: "limainen" })).toContain("ysko_vari");
  });

  it("tekstiin tulevat vain näkyvät kentät: oireen vaihtaminen ei tuo vanhoja vastauksia tekstiin", () => {
    const stale = { sijainti: "rinnassa", laatu: ["puristava"], voimakkuus: 6, rasitus: "tasamaalla", lampo: 38.5 };
    expect(text(P, oire({ nimi: "rintakipu", ...stale }))).toBe("Rintakipu. Sijainti: rinnassa. Laatu: puristava. Voimakkuus 6/10.");
    expect(text(P, oire({ nimi: "hengenahdistus", ...stale }))).toBe("Hengenahdistus. Ilmaantuu kävellessä tasamaalla.");
    expect(text(P, oire({ nimi: "kuume", ...stale }))).toBe("Kuume. Mitattu lämpö 38,5 °C.");
    expect(text(P, oire({ nimi: "vasymys", ...stale }))).toBe("Väsymys.");
  });

  it("jokaisen tyypin kuvaus muodostuu luontevaksi suomeksi", () => {
    expect(text(P, oire({ nimi: "hengenahdistus", alku: "vähitellen", rasitus: "portaissa", makuulla: "yes", vinkuna: "no", kulku: "pahenemassa" }))).toBe(
      "Hengenahdistus alkoi vähitellen. Ilmaantuu portaissa tai ylämäessä. Pahenee makuulla. Ei vinkuvaa hengitystä. Kesto ja kehitys: pahenemassa.",
    );
    expect(text(P, oire({ nimi: "yska", yskan_laatu: "limainen", ysko_vari: "keltainen", yolla: "yes", kulku: "jatkuva" }))).toBe("Yskä. Yskä on limaista. Ysköksen väri: keltainen. Pahenee yöllä. Kesto ja kehitys: jatkuva.");
    expect(text(P, oire({ nimi: "kuume", lampo: 39, kayra: "iltaisin", hoito: "parasetamoli auttoi hetkeksi" }))).toBe("Kuume. Mitattu lämpö 39,0 °C. Kuumeen kulku: ajoittainen, nousee iltaisin. Itsehoito ja vaste: parasetamoli auttoi hetkeksi.");
    expect(text(P, oire({ nimi: "ripuli", kertoja: 5, sisalto: ["vetista", "limaista"], ruoka: "jalkeen" }))).toBe("Ripuli. Kertoja vuorokaudessa: 5. Oksennuksen tai ulosteen laatu: vetistä ja limaista. Yhteys ruokaan: ruokailun jälkeen.");
    expect(text(P, oire({ nimi: "huimaus", luonne: "kierto", asento: "yes" }))).toBe("Huimaus. Huimauksen luonne: kiertohuimausta. Pahenee asentoa vaihtaessa tai seisomaan noustessa.");
    expect(text(P, oire({ nimi: "pyortyminen", ennakko: "näkö tummuu", asento: "no" }))).toBe("Pyörtyminen. Ei asentoriippuvuutta. Ennakko-oireet: näkö tummuu.");
  });
});

describe("ei päällekkäisyyttä pääoireen lisäkysymysten ja oirekyselyn välillä", () => {
  const P = N + "oireet";
  const fields = () => (fld(P, "oire").fields ?? []) as Field[];
  const rosFields = () => ROS.flatMap((p) => view({}).block(p)!.block.query!);
  const norm = (s: string) => s.toLowerCase().replace(/[^a-zåäö0-9]+/g, " ").trim();

  it("lisäkysymys ei kysy oireen esiintymistä: yksikään lisäkysymys ei ole nimeltään kuin oirekyselyn oire", () => {
    const rosLabels = new Set(rosFields().filter((f) => f.type === "yes_no").map((f) => norm(f.label ?? "")));
    const rosIds = new Set(rosFields().filter((f) => f.type === "yes_no").map((f) => f.id));
    for (const f of fields().filter((x) => x.id !== "nimi")) {
      expect(rosLabels.has(norm(f.label ?? "")), `${f.id}: ${f.label}`).toBe(false);
      expect(rosIds.has(f.id), f.id).toBe(false);
    }
  });

  it("lisäkysymysten vaihtoehdoissa ei kysytä verta, pyörtymistä, vilunväristyksiä eikä kuuloa, koska ne ovat oirekyselyn omia kohtia", () => {
    const words = /veri|verta|veris|vilunvär|pyörty|tajunna|kuulo|korvien/i;
    for (const f of fields()) {
      if (f.id === "nimi") continue;
      const opts = ((f.options ?? []) as { label: string; text?: string }[]).flatMap((o) => [o.label, o.text ?? ""]);
      for (const s of [...opts, ...(f.snippets ?? []), f.label ?? "", f.textYes ?? "", f.textNo ?? ""]) expect(s, `${f.id}: ${s}`).not.toMatch(words);
    }
  });

  it("verioksennus ja veriuloste ovat kyselyn omia kohtia, ja oksentelun tarkenne ei toista niitä", () => {
    const ids = view({}).block(N + "vatsa")!.block.query!.map((q) => q.id);
    expect(ids).toEqual(expect.arrayContaining(["verioksennus", "veriuloste"]));
    const oks = view({}).block(N + "vatsa")!.block.query!.find((q) => q.id === "oksentelu_tarkenne")!;
    expect((oks.snippets ?? []).join(" ")).not.toMatch(/verta/);
    expect(fld(N + "vatsa", "verioksennus").forms).toEqual({ part: "verioksennusta" });
  });

  it("pääoireen liitännäisoire kysytään oirekyselyssä kerran: oirekyselyn kohdat ovat näkyvissä pääoireen rinnalla", () => {
    const a = { [P + ".oire"]: [{ nimi: "hengenahdistus" }] };
    const sydan = view(a).block(N + "sydan")!;
    expect(sydan.hiddenFields).not.toContain("rintakipu"); // liitännäisoire rintakipu kysytään kyselyssä
    expect(sydan.hiddenFields).not.toContain("yollinen_hengenahdistus");
    expect(view(a).block(N + "keuhkot")!.hiddenFields).toEqual(expect.arrayContaining(["hengenahdistus", "hengenahdistus_tarkenne"])); // pääoire itse piiloutuu
    expect(view(a).block(N + "keuhkot")!.hiddenFields).not.toContain("yska");
  });

  it("kyselyn kohdalla ja pääoireessa on yhteinen oiretyyppi: jokaisella tyypillä on vähintään yksi kyselyn kohta", () => {
    const rosIds = new Set(rosFields().filter((f) => f.type === "yes_no").map((f) => f.id));
    const options = (nimi: Field) => ((nimi.options ?? []) as { value: string; tags?: string[] }[]);
    const nimiF = fields().find((f) => f.id === "nimi")!;
    for (const o of options(nimiF).filter((x) => x.tags)) {
      if (o.value !== "kipu_muu") expect(rosIds.has(o.value), o.value).toBe(true); // oiretyypillä varustettu oire on myös kyselyssä
    }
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
