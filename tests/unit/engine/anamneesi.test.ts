import { describe, expect, it } from "vitest";
import { assembleById } from "../../../src/engine/assemble";
import { setAnswer } from "../../../src/engine/actions";
import { evaluate } from "../../../src/engine/evaluate";
import type { Field, RecordState, ResolvedTemplate } from "../../../src/engine/types";
import { realLibrary } from "./helpers";

// Anamneesin esitiedot ja nykysairaus (arviointi-anamneesi.md, päätökset T2, T3, E1–E23)

const T: ResolvedTemplate = assembleById(realLibrary(), "yleiskertomus");
const E = "anamneesi.esitiedot.";
const N = "anamneesi.nykysairaus.";
const empty = (): RecordState => ({ answers: {}, blocks: {} });
const view = (a: Record<string, unknown>) => evaluate(T, Object.entries(a).reduce((st, [k, v]) => setAnswer(T, st, k, v), empty()));
const text = (path: string, a: Record<string, unknown>) => view(a).block(path)!.text;
const hint = (path: string) => view({}).block(path)!.block.hint ?? "";
const queryIds = (path: string) => view({}).block(path)!.block.query!.map((q) => q.id);
const fld = (path: string, id: string) => view({}).block(path)!.block.query!.find((q) => q.id === id) as Field;
const snippets = (path: string) => view({}).block(path)!.block.snippets ?? [];

describe("tietolähde (T2)", () => {
  const P = E + "tietolahde";
  it("on ikä ja sukupuoli -rivin jälkeen, ja tulostuu ilman otsikkoa", () => {
    const ids = T.sections[0]!.sections!.find((s) => s.as === "esitiedot")!.blocks!.map((b) => b.id);
    expect(ids.slice(0, 2)).toEqual(["perustiedot", "tietolahde"]);
    expect(view({}).block(P)!.block.pdfLabel).toBe("");
  });

  it("tiedot saatu: lähteet luetellaan, luotettavuus perään", () => {
    expect(text(P, { [P + ".lahde"]: ["potilas"] })).toBe("Tiedot saatu potilaalta.");
    expect(text(P, { [P + ".lahde"]: ["omainen", "asiakirjat"], [P + ".luotettavuus"]: "Potilas on sekava, tiedot ovat rajalliset" })).toBe(
      "Tiedot saatu omaiselta tai läheiseltä ja aiemmista asiakirjoista. Potilas on sekava, tiedot ovat rajalliset.",
    );
  });
});

describe("taudinkulku (T3)", () => {
  it("ohje ja pikalauseet kattavat miksi potilas hakeutui hoitoon juuri nyt", () => {
    expect(hint(N + "kulku")).toContain("juuri nyt");
    expect(snippets(N + "kulku")).toContain("Hakeutui hoitoon, koska oire ei helpottanut itsehoidolla.");
  });
});

describe("aiemmat sairaudet, leikkaukset, lääkitys, yliherkkyydet (E1–E5)", () => {
  it("ohjeet muistuttavat helposti unohtuvista asioista, eikä rokotuksia kysytä sairauksina (E1)", () => {
    expect(hint(E + "sairaudet")).toMatch(/kohonnut verenpaine/);
    expect(hint(E + "sairaudet")).toMatch(/mielenterveyden/);
    expect(hint(E + "sairaudet")).not.toMatch(/rokot/i);
  });

  it("leikkausten ohje mainitsee implantit ja verensiirrot (E2)", () => {
    expect(hint(E + "leikkaukset")).toMatch(/implantit/);
    expect(hint(E + "leikkaukset")).toMatch(/verensiirrot/);
  });

  it("lääkitystaulukossa on aloitusajankohta annostuksen jälkeen (E3)", () => {
    const cols = (fld(E + "laakitys", "taulukko").columns ?? []).map((c) => c.id);
    expect(cols).toEqual(["kauppanimi", "vaikuttava_aine", "vahvuus", "annostus", "aloitettu", "kayttoaihe"]);
    expect(hint(E + "laakitys")).toMatch(/inhalaattorit/);
    expect(hint(E + "laakitys")).toMatch(/toteutumista/);
  });

  it("yliherkkyyksissä on ohje ja pikalause kaikille allergioille (E4)", () => {
    expect(hint(E + "yliherkkyydet")).toMatch(/ruoka-, lateksi-, varjoaine-/);
    expect(snippets(E + "yliherkkyydet")).toEqual(["Ei tiedossa lääke-, ruoka- tai muita allergioita."]);
    const reaktio = (fld(E + "yliherkkyydet", "aine").fields ?? []).find((f) => f.id === "reaktio")!;
    expect(reaktio.snippets).toEqual(expect.arrayContaining(["hengitysvaikeus", "kasvojen turvotus", "ripuli"]));
  });

  it("sairauden hoito ja nykytila -kentällä on ohje (E5)", () => {
    const f = (fld(E + "sairaudet", "sairaus").fields ?? []).find((x) => x.id === "lisatiedot")!;
    expect(f.hint).toMatch(/viimeisin kontrolli/);
    expect(text(E + "sairaudet", { [E + "sairaudet.sairaus"]: [{ nimi: "Verenpainetauti", todettu: "10 vuotta sitten", lisatiedot: "lääkehoito" }] })).toBe("Verenpainetauti, todettu 10 vuotta sitten, lääkehoito.");
  });
});

describe("herediteetti kyselynä (E6, E7)", () => {
  const P = E + "herediteetti";
  const g = (items: unknown[]) => ({ [P + ".sukulaisen_sairaus"]: items });

  it("sukulaisen sairaus tulee lauseeseen adessiivissa", () => {
    expect(text(P, g([{ sukulainen: "isa", sairaus: "sepelvaltimotauti", ika: 52 }]))).toBe("Isällä sepelvaltimotauti, todettu 52-vuotiaana.");
    expect(text(P, g([{ sukulainen: "aiti", sairaus: "aivohalvaus", ika: 78, lisatiedot: "kuollut sairauteen" }, { sukulainen: "veli", sairaus: "paksusuolen syöpä" }]))).toBe(
      "Äidillä aivohalvaus, todettu 78-vuotiaana, kuollut sairauteen. Veljellä paksusuolen syöpä.",
    );
  });

  it("kyllä/ei-lista kertoo, mitä suvussa on ja mitä ei", () => {
    expect(text(P, { [P + ".sepelvaltimotauti"]: "yes", [P + ".diabetes"]: "yes", [P + ".aivohalvaus"]: "no", [P + ".syopa"]: "no" })).toBe(
      "Suvussa esiintyy sepelvaltimotautia tai sydäninfarktia ja diabetesta. Suvussa ei esiinny aivohalvausta eikä syöpää.",
    );
  });

  it("yksityiskohdat ja lista yhdessä", () => {
    expect(text(P, { ...g([{ sukulainen: "isa", sairaus: "sepelvaltimotauti", ika: 52 }]), [P + ".syopa"]: "no" })).toBe("Isällä sepelvaltimotauti, todettu 52-vuotiaana. Suvussa ei esiinny syöpää.");
  });

  it("ohje antaa varhaisen sairastumisen rajat (Lääkärin käsikirja: mies < 55 v, nainen < 60 v) ja pikalause säilyy", () => {
    expect(hint(P)).toMatch(/alle 55 v/);
    expect(hint(P)).toMatch(/alle 60 v/);
    expect(snippets(P)[0]).toMatch(/Suvussa ei tiedetä/);
  });
});

describe("päivittäiset toiminnot kyselynä (E10)", () => {
  const P = E + "toimintakyky";
  const a = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [P + "." + k, v]));

  it("tuottaa kuvauksen suoriutumisesta, liikkumisesta, kaatuilusta, avusta ja muistista", () => {
    expect(text(P, a({ suoriutuminen: "itsenainen", liikkuminen: "ei_apuvalinetta", kaatuilu: "ei", muisti: "ok" }))).toBe(
      "Omatoiminen päivittäisissä toimissa. Liikkuu ilman apuvälineitä. Ei kaatuiluja viime aikoina. Ei muistiongelmia.",
    );
    expect(text(P, a({ suoriutuminen: "asiointi", liikkuminen: "rollaattori", apu: "Kotihoito käy kerran päivässä", kaatuilu: "on" }))).toBe(
      "Tarvitsee apua kodinhoidossa ja asioinnissa. Liikkuu rollaattorin kanssa. On kaatunut viime aikoina. Kotihoito käy kerran päivässä.",
    );
  });
});

describe("sosiaalinen tilanne (E8, E9, E11, E12)", () => {
  const P = E + "sosiaalinen";
  const a = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [P + "." + k, v]));

  it("lapset ja tukiverkosto tulevat lauseeseen, ja nolla lasta on Ei lapsia (E8)", () => {
    expect(text(P, a({ asuminen: "puoliso", lapset: 2, tuki: ["omaiset", "kotihoito"] }))).toBe("Asuu puolison kanssa. Lapsia 2. Tukiverkosto: omaiset auttavat säännöllisesti ja kotihoito käy.");
    expect(text(P, a({ asuminen: "yksin", lapset: 0, tuki: ["ei_laheisia"] }))).toBe("Asuu yksin. Ei lapsia. Tukiverkosto: ei läheisiä lähellä.");
    expect(text(P, a({ tuki: ["hoivaa"] }))).toBe("Tukiverkosto: huolehtii itse läheisestään.");
  });

  it("harrastukset saavat otsikon (E9)", () => {
    expect(text(P, a({ tyo: "Opiskelija", harrastukset: "kävely" }))).toBe("Opiskelija. Harrastukset ja liikunta: kävely.");
  });

  it("työn ohje ja pikalauseet kattavat altisteet, vuorotyön ja sairauslomat (E11)", () => {
    const tyo = fld(P, "tyo");
    expect(tyo.hint).toMatch(/vuorotyö, altisteet ja sairauspoissaolot/);
    expect(tyo.snippets).toEqual(expect.arrayContaining(["Vuorotyö", "Altistuu pölylle työssään", "Pitkällä sairauslomalla"]));
  });

  it("ohje ei toista itsestäänselvyyttä työnantajasta (E12)", () => {
    expect(hint(P)).toBe("Asuminen, perhe, työ ja harrastukset.");
  });
});

describe("elintavat (E13–E17)", () => {
  const P = E + "elintavat";
  const a = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [P + "." + k, v]));

  it("alkoholin arvo 0 on Ei käytä alkoholia (E13)", () => {
    expect(text(P, a({ tupakointi: "ei", alkoholi: 0 }))).toBe("Ei ole koskaan tupakoinut. Ei käytä alkoholia.");
    expect(text(P, a({ alkoholi: 8 }))).toBe("Alkoholia 8 annosta/vko.");
  });

  it("muut nikotiinituotteet ovat omana kenttänään, ja tupakoimaton on koskaan tupakoimaton (E14, E15)", () => {
    expect(text(P, a({ tupakointi: "ei", nikotiini: ["nuuska", "sahkosavuke"] }))).toBe("Ei ole koskaan tupakoinut. Käyttää nuuskaa ja sähkösavukkeita.");
    expect(text(P, a({ tupakointi: "tupakoi", tuote: "savukkeita 10/vrk", askivuodet: 15, nikotiini: ["nuuska"] }))).toBe("Tupakoi (savukkeita 10/vrk), 15 askivuotta. Käyttää nuuskaa.");
    expect((fld(P, "tuote").snippets ?? []).join(" ")).not.toMatch(/nuuska|sähkö/);
  });

  it("kertajuominen kysytään alkoholin käyttäjältä (E16)", () => {
    expect(text(P, a({ alkoholi: 8, humala: "kuukausittain" }))).toBe("Alkoholia 8 annosta/vko. Kuusi annosta tai enemmän kerralla: kerran kuukaudessa.");
    expect(text(P, a({ alkoholi: 0, humala: "viikoittain" }))).toBe("Ei käytä alkoholia.");
    expect(view(a({ alkoholi: 0 })).block(P)!.hiddenFields).toContain("humala");
    expect(view(a({ alkoholi: 4 })).block(P)!.hiddenFields).not.toContain("humala");
    expect(view({}).block(P)!.hiddenFields).not.toContain("humala"); // kysytään, vaikka viikkomäärä ei ole vielä tiedossa
  });

  it("päihteiden pikalause kattaa huumeet ja lääkkeiden väärinkäytön (E17)", () => {
    expect(fld(P, "paihteet").snippets).toEqual(["Ei huumeiden käyttöä eikä lääkkeiden väärinkäyttöä"]);
    expect(text(P, a({ paihteet: "Ei huumeiden käyttöä eikä lääkkeiden väärinkäyttöä" }))).toBe("Ei huumeiden käyttöä eikä lääkkeiden väärinkäyttöä.");
  });
});

describe("sukupuolielämä, kuukautiset ja raskaudet (E18–E22)", () => {
  const P = E + "gynekologiset";
  const nainen = { [E + "perustiedot.sukupuoli"]: "nainen" };
  const a = (o: Record<string, unknown>) => ({ ...nainen, ...Object.fromEntries(Object.entries(o).map(([k, v]) => [P + "." + k, v])) });

  it("sukupuolielämä korvaa vanhentuneen otsikon ja saa pikalauseet (E21)", () => {
    const b = view({}).block(E + "sukupuolielama")!.block;
    expect(b.label).toBe("Sukupuolielämä");
    expect(b.snippets).toContain("Ei suojaamattomia kontakteja.");
  });

  it("raskauden mahdollisuus, keskenmenot ja keskeytykset (E18, E19)", () => {
    expect(text(P, a({ kuukautiset: "saannolliset", viimeiset: "kaksi viikkoa sitten", kuukautisoireet: "vuoto normaali, ei kipuja", raskaudet: 2, synnytykset: 2, keskenmenot: 0, keskeytykset: 0, ehkaisy: "hormonikierukka", raskaus: "ei" }))).toBe(
      "Kuukautiset säännölliset. Viimeiset kuukautiset kaksi viikkoa sitten. Kuukautisvuoto ja kivut: vuoto normaali, ei kipuja. Raskauksia 2. Synnytyksiä 2. Keskenmenoja 0. Raskaudenkeskeytyksiä 0. Ehkäisy tai hormonihoito: hormonikierukka. Raskaus ei ole mahdollinen.",
    );
  });

  it("vaihdevuosien jälkeen kysytään vaihdevuosien ikä, ei viimeisiä kuukautisia eikä raskauden mahdollisuutta (E19)", () => {
    const hidden = view(a({ kuukautiset: "menopaussi" })).block(P)!.hiddenFields;
    expect(hidden).toEqual(expect.arrayContaining(["viimeiset", "kuukautisoireet", "raskaus"]));
    expect(hidden).not.toContain("vaihdevuosi_ika");
    expect(view(a({ kuukautiset: "saannolliset" })).block(P)!.hiddenFields).toContain("vaihdevuosi_ika");
    expect(text(P, a({ kuukautiset: "menopaussi", vaihdevuosi_ika: 51, raskaudet: 3, synnytykset: 3 }))).toBe("Vaihdevuodet ohitettu. Vaihdevuodet 51-vuotiaana. Raskauksia 3. Synnytyksiä 3.");
  });

  it("ei raskauksia ja irrallinen ehkäisy saa selityksen (E20)", () => {
    expect(text(P, a({ kuukautiset: "epasaannolliset", raskaudet: 0, ehkaisy: "e-pilleri" }))).toBe("Kuukautiset epäsäännölliset. Ei raskauksia. Ehkäisy tai hormonihoito: e-pilleri.");
    expect(view(a({ raskaudet: 0 })).block(P)!.hiddenFields).toEqual(expect.arrayContaining(["synnytykset", "keskenmenot", "keskeytykset"]));
  });

  it("ohje kertoo, milloin lohko näkyy ja miten sen saa muille (E22)", () => {
    expect(hint(P)).toMatch(/Näkyy, kun sukupuoleksi on valittu nainen/);
    expect(view({ [E + "perustiedot.sukupuoli"]: "mies" }).block(P)!.hidden).toBe("condition");
    expect(view({ [E + "perustiedot.sukupuoli"]: "muu" }).block(P)!.hidden).toBe("condition");
    expect(view(nainen).block(P)!.hidden).toBeUndefined();
  });
});

describe("ulkomaanmatkat (E23)", () => {
  it("pikalause kattaa viimeisen vuoden ja ohje ulkomailla saadun hoidon", () => {
    expect(snippets(E + "matkat")).toEqual(["Ei ulkomaanmatkoja viimeisen vuoden aikana."]);
    expect(hint(E + "matkat")).toMatch(/ulkomailla saatu sairaanhoito/);
  });
});

describe("haastattelumääritys", () => {
  it("tietolähde on ikä ja sukupuoli -lohkon jälkeen anamneesi-askeleessa", () => {
    const blocks = T.interview!.steps.flatMap((s) => s.blocks);
    const i = blocks.indexOf("anamneesi.esitiedot.perustiedot");
    expect(blocks[i + 1]).toBe("anamneesi.esitiedot.tietolahde");
  });
});
