import { describe, expect, it } from "vitest";
import { assembleById } from "../../../src/engine/assemble";
import { setAnswer, setSubfinding, setVariant, toggleNormal } from "../../../src/engine/actions";
import { evaluate } from "../../../src/engine/evaluate";
import type { Field, RecordState, ResolvedTemplate } from "../../../src/engine/types";
import { realLibrary } from "./helpers";

// App. digestorius (arviointi-digestorius.md): vatsan tutkimus kyselylohkoina (valinnat, kyllä/ei, luvut), suu
// alalöydöksinä, uusi laaja lohko Akuutin vatsan merkit sekä anamneesin säännöt, jotka laajentavat osion.

const T: ResolvedTemplate = assembleById(realLibrary(), "yleiskertomus");
const D = "nykytila.digestorius.";
const SEC = "nykytila.digestorius";
const empty = (): RecordState => ({ answers: {}, blocks: {} });
const laaja = (): RecordState => setVariant(T, empty(), SEC, "laaja");
const set = (st: RecordState, answers: Record<string, unknown>) => Object.entries(answers).reduce((s, [k, v]) => setAnswer(T, s, D + k, v), st);
const text = (st: RecordState, block: string) => evaluate(T, st).block(D + block)!.text;
const normal = (...blocks: string[]) => blocks.reduce((s, b) => toggleNormal(T, s, D + b), laaja());
const view = (st: RecordState = laaja()) => evaluate(T, st);
const main = (...nimet: string[]) => evaluate(T, setAnswer(T, empty(), "anamneesi.nykysairaus.oireet.oire", nimet.map((n) => ({ nimi: n }))));
const yes = (path: string) => evaluate(T, setAnswer(T, empty(), "anamneesi.nykysairaus." + path, "yes"));
const variant = (e: ReturnType<typeof evaluate>) => e.section(SEC)!.variant;
const fields = (block: string) => (view().block(D + block)!.block.query ?? []) as Field[];

const ALL = ["suu", "inspektio", "suoliaanet", "perkussio", "palpaatio", "akuutti_vatsa", "maksa", "perna", "per_rectum"];

describe("rakenne", () => {
  it("lohkot ovat Batesin järjestyksessä, ja uusi lohko on laajan laajuuden", () => {
    expect(view().section(SEC)!.blocks.map((b) => b.path.slice(D.length))).toEqual(ALL);
    expect(view(empty()).block(D + "akuutti_vatsa")!.hidden).toBe("variant");
    expect(view().block(D + "akuutti_vatsa")!.hidden).toBeUndefined();
  });

  it("vatsan lohkot ovat kyselylohkoja, ja suu on alalöydöksiä", () => {
    for (const b of ALL.filter((x) => x !== "suu")) expect(fields(b).length, b).toBeGreaterThan(1);
    const suu = view().block(D + "suu")!;
    expect(suu.subfindings!.map((s) => s.id)).toEqual(["huulet", "kieli", "ikenet", "hampaat", "nielu", "nielurisat"]);
  });

  it("suoliäänillä on Duodecimin nimi", () => {
    expect(view().block(D + "suoliaanet")!.block.label).toBe("Suoliäänet");
  });

  it("jokaisen tarkenteen kyllä-kysymys viittaa olemassa olevaan tekstikenttään, joka näkyy vain kyllä-vastauksella", () => {
    for (const b of ALL.filter((x) => x !== "suu")) {
      const fs = fields(b);
      for (const f of fs.filter((x) => x.detail)) {
        const d = fs.find((x) => x.id === f.detail);
        expect(d?.type, `${b}.${f.id}`).toBe("text");
        expect(d?.showIf, `${b}.${f.id}`).toEqual({ field: f.id, equals: "yes" });
      }
    }
  });
});

describe("normaaliteksti kuvaa tutkitut asiat ja on sama kuin kyselyn tuottama teksti", () => {
  const NORMAL: Record<string, string> = {
    suu: "Huulet ja suun limakalvot vaaleanpunaiset ja kosteat, ei haavaumia eikä valkoisia katteita. Kieli kostea ja punertava, ei katteita eikä haavaumia, sivut ja alapinta siistit. Ikenet vaaleanpunaiset, eivät turvonneet eivätkä vuoda verta. Hampaat ehjät ja hoidetut. Nielun limakalvo vaaleanpunainen, ei punoitusta eikä katteita. Nielurisat pienet ja symmetriset, ei punoitusta eikä katteita.",
    inspektio: "Vatsa tasainen. Ei arpia, strioja, tyriä, laajentuneita laskimoita, näkyvää peristaltiikkaa eikä ihomuutoksia.",
    suoliaanet: "Suoliäänet normaalit. Ei metallinsointisia ääniä eikä sivuääniä.",
    perkussio: "Koputusääni tympaaninen. Ei vaimentumaa kyljissä, siirtyvää vaimentumaa eikä nesteaaltoa.",
    palpaatio: "Vatsa pehmeä. Ei painoarkuutta. Ei resistenssejä.",
    akuutti_vatsa: "Ei défencea, takaisinponnahdusarkuutta, kipua yskiessä eikä arkuutta McBurneyn pisteessä. Rovsingin merkki negatiivinen. Psoas-merkki negatiivinen.",
    maksa: "Maksa ei palpoidu kylkikaaren alla. Ei palpoituvaa sappirakkoa eikä kylkikaaren koputusarkuutta. Murphyn merkki negatiivinen.",
    perna: "Perna ei palpoidu.",
    per_rectum: "Sulkijalihaksen tonus normaali. Ei ulkoisia peräpukamia, fissuuraa, fisteliaukkoa, ihomuutoksia, arkuutta eikä resistenssejä. Sormikkaassa ruskeaa ulostetta, ei verta.",
  };

  for (const b of ALL) {
    it(`${b}: Normaali-painike tuottaa tekstin, ja kyselyn normaalivastaukset samansuuruisen`, () => {
      expect(text(normal(b), b)).toBe(NORMAL[b]);
      expect(view(normal(b)).block(D + b)!.finding).toBe("normal");
      const fb = view().block(D + b)!.block.finding!;
      if (fb.normalAnswers) {
        // sama teksti, kun normaalivastaukset annetaan käsin käsittelemättömään lohkoon
        const st = Object.entries(fb.normalAnswers).reduce((s, [k, v]) => setAnswer(T, s, `${D}${b}.${k}`, v), laaja());
        expect(text(st, b), b).toBe(NORMAL[b]);
      }
    });
  }

  it("suun Normaali-painike ja kuuden normaalin alalöydöksen teksti ovat sama", () => {
    const e = view(normal("suu")).block(D + "suu")!;
    expect(e.normalText).toBe(NORMAL.suu);
    // poikkeava alalöydös korvaa vain oman virkkeensä
    const st = setSubfinding(T, normal("suu"), D + "suu", "kieli", "abnormal", "Kieli kuiva, kattava.");
    expect(text(st, "suu")).toBe(NORMAL.suu!.replace("Kieli kostea ja punertava, ei katteita eikä haavaumia, sivut ja alapinta siistit.", "Kieli kuiva, kattava."));
  });

  it("normaalitekstit eivät ole pelkkiä 'normaali'-sanoja", () => {
    for (const b of ALL) expect(NORMAL[b]!.split(" ").length, b).toBeGreaterThanOrEqual(3);
    // jokaisessa kyselylohkossa (paitsi pernassa) kerrotaan, mitä ei ollut
    for (const b of ALL.filter((x) => !["suu", "perna"].includes(x))) expect(NORMAL[b], b).toMatch(/\bEi\b|\bei\b/);
  });
});

describe("vatsan inspektio", () => {
  it("arvet, tyrä ja muoto tulevat tekstiin tarkenteineen, ja lopuksi luetellaan se, mitä ei ollut", () => {
    const st = set(normal("inspektio"), { "inspektio.muoto": "pullistunut_kyljet", "inspektio.arvet": "yes", "inspektio.arvet_tarkenne": "laparoskopia-arvet", "inspektio.tyra": "yes", "inspektio.tyra_tarkenne": "napatyrä" });
    expect(text(st, "inspektio")).toBe("Vatsa pullistunut ja kyljet pullistuneet. Arpia (laparoskopia-arvet) ja tyriä (napatyrä). Ei strioja, laajentuneita laskimoita, näkyvää peristaltiikkaa eikä ihomuutoksia.");
    expect(view(st).block(D + "inspektio")!.finding).toBe("abnormal");
  });

  it("normaaliksi merkittyyn lohkoon piirretty viiva tekee löydöksestä poikkeavan (arpi ei voi olla 'ei arpia')", () => {
    const st = set(normal("inspektio"), { "inspektio.kuva": [[50, 60, 52, 62]] });
    const b = view(st).block(D + "inspektio")!;
    expect(b.finding).toBe("abnormal");
    expect(b.figures).toHaveLength(1);
    // piirroksen tyhjentäminen ei vaihda tilaa takaisin itsestään, mutta tyhjä piirros ei myöskään tee normaalista poikkeavaa
    expect(view(set(normal("inspektio"), { "inspektio.kuva": [] })).block(D + "inspektio")!.finding).toBe("normal");
  });

  it("tarkenne näkyy vain kyllä-vastauksella", () => {
    const e = view(set(laaja(), { "inspektio.arvet": "no" }));
    expect(e.block(D + "inspektio")!.hiddenFields).toContain("arvet_tarkenne");
    expect(view(set(laaja(), { "inspektio.arvet": "yes" })).block(D + "inspektio")!.hiddenFields).not.toContain("arvet_tarkenne");
  });
});

describe("suoliäänet ja perkussio", () => {
  it("suolitukoksen äänet", () => {
    expect(text(set(normal("suoliaanet"), { "suoliaanet.aanet": "harvat", "suoliaanet.metalli": "yes" }), "suoliaanet")).toBe("Suoliäänet harvat. Metallinsointisia ääniä. Ei sivuääniä.");
  });

  it("sivuäänen sijainti tulee tarkenteena", () => {
    expect(text(set(normal("suoliaanet"), { "suoliaanet.sivuaani": "yes", "suoliaanet.sivuaani_tarkenne": "navan yläpuolella" }), "suoliaanet")).toBe("Suoliäänet normaalit. Sivuääniä (navan yläpuolella). Ei metallinsointisia ääniä.");
  });

  it("askiteksen merkit: kylkien vaimentuma, siirtyvä vaimentuma ja nesteaalto", () => {
    expect(text(set(normal("perkussio"), { "perkussio.kyljet": "yes", "perkussio.siirtyva": "yes", "perkussio.aaltoilu": "yes" }), "perkussio")).toBe("Koputusääni tympaaninen. Vaimentumaa kyljissä, siirtyvää vaimentumaa ja nesteaaltoa.");
    expect(text(set(normal("perkussio"), { "perkussio.kyljet": "yes" }), "perkussio")).toBe("Koputusääni tympaaninen. Vaimentumaa kyljissä. Ei siirtyvää vaimentumaa eikä nesteaaltoa.");
  });
});

describe("palpaatio ja akuutin vatsan merkit", () => {
  it("painoarkuus ja sen sijainti muodostavat yhden virkkeen, eikä pehmeys katoa", () => {
    const st = set(normal("palpaatio"), { "palpaatio.arkuus": "selva", "palpaatio.sijainti": ["oikea_alavatsa"] });
    expect(text(st, "palpaatio")).toBe("Vatsa pehmeä. Painoarkuutta oikealla alavatsalla. Ei resistenssejä.");
    expect(text(set(normal("palpaatio"), { "palpaatio.arkuus": "voimakas", "palpaatio.sijainti": ["epigastrium", "oikea_ylavatsa"] }), "palpaatio")).toBe("Vatsa pehmeä. Voimakasta painoarkuutta epigastriumissa ja oikealla ylävatsalla. Ei resistenssejä.");
  });

  it("sijaintikysymys näkyy vain, kun arkuutta on", () => {
    expect(view(set(laaja(), { "palpaatio.arkuus": "ei" })).block(D + "palpaatio")!.hiddenFields).toContain("sijainti");
    expect(view(set(laaja(), { "palpaatio.arkuus": "lieva" })).block(D + "palpaatio")!.hiddenFields).not.toContain("sijainti");
  });

  it("resistenssi kuvataan tarkenteella", () => {
    expect(text(set(normal("palpaatio"), { "palpaatio.resistenssi": "yes", "palpaatio.resistenssi_tarkenne": "vasemmalla alavatsalla, 6 cm, kiinteä, aristamaton" }), "palpaatio")).toBe(
      "Vatsa pehmeä. Ei painoarkuutta. Resistenssejä (vasemmalla alavatsalla, 6 cm, kiinteä, aristamaton).",
    );
  });

  it("umpilisäkkeen merkit", () => {
    const st = set(normal("akuutti_vatsa"), { "akuutti_vatsa.defence": "yes", "akuutti_vatsa.takaisinponnahdus": "yes", "akuutti_vatsa.mcburney": "yes", "akuutti_vatsa.rovsing": "positiivinen" });
    expect(text(st, "akuutti_vatsa")).toBe("Défencea, takaisinponnahdusarkuutta ja arkuutta McBurneyn pisteessä. Ei kipua yskiessä. Rovsingin merkki positiivinen. Psoas-merkki negatiivinen.");
  });

  it("jos kirjaaja täyttää vain yhden kentän, teksti ei väitä mitään tutkimatta jääneestä", () => {
    expect(text(set(laaja(), { "maksa.murphy": "positiivinen" }), "maksa")).toBe("Murphyn merkki positiivinen.");
    expect(text(set(laaja(), { "palpaatio.arkuus": "selva" }), "palpaatio")).toBe("Painoarkuutta.");
  });
});

describe("maksa ja perna", () => {
  it("palpoituva kova ja epätasainen maksa mittoineen", () => {
    const st = set(normal("maksa"), { "maksa.palp": "palpoituu", "maksa.cm": 4, "maksa.reuna": "epätasainen", "maksa.kiinteys": "kova", "maksa.span": 14 });
    expect(text(st, "maksa")).toBe(
      "Maksan reuna palpoituu 4 cm kylkikaaren alla keskisolisviivassa. Reuna epätasainen. Maksa kova. Perkussiolla maksan pystyhalkaisija 14 cm. Ei palpoituvaa sappirakkoa eikä kylkikaaren koputusarkuutta. Murphyn merkki negatiivinen.",
    );
  });

  it("reunan ominaisuudet piilotetaan, kun maksa ei palpoidu", () => {
    const hidden = view(normal("maksa")).block(D + "maksa")!.hiddenFields;
    for (const id of ["cm", "reuna", "kiinteys", "arkuus", "pulsaatio"]) expect(hidden, id).toContain(id);
    expect(view(set(laaja(), { "maksa.palp": "palpoituu" })).block(D + "maksa")!.hiddenFields).not.toContain("cm");
  });

  it("Courvoisier'n tilanne: palpoituva sappirakko, aristamaton maksa", () => {
    const st = set(normal("maksa"), { "maksa.sappirakko": "yes" });
    expect(text(st, "maksa")).toBe("Maksa ei palpoidu kylkikaaren alla. Palpoituvaa sappirakkoa. Ei kylkikaaren koputusarkuutta. Murphyn merkki negatiivinen.");
  });

  it("suurentunut perna", () => {
    expect(text(set(normal("perna"), { "perna.palp": "palpoituu", "perna.cm": 3, "perna.arkuus": "no" }), "perna")).toBe("Perna palpoituu 3 cm kylkikaaren alla. Ei aristusta.");
  });
});

describe("per rectum", () => {
  it("meleena ja peräsuolen resistenssi", () => {
    const st = set(normal("per_rectum"), { "per_rectum.perapukamat": "yes", "per_rectum.resistenssi": "yes", "per_rectum.resistenssi_tarkenne": "kiinteä kyhmy, alareuna noin 5 cm peräaukosta", "per_rectum.uloste": "musta" });
    expect(text(st, "per_rectum")).toBe(
      "Sulkijalihaksen tonus normaali. Ulkoisia peräpukamia ja resistenssejä (kiinteä kyhmy, alareuna noin 5 cm peräaukosta). Ei fissuuraa, fisteliaukkoa, ihomuutoksia eikä arkuutta. Sormikkaassa mustaa tervamaista ulostetta.",
    );
  });

  it("ohitus säilyttää tekstin 'Per rectum ei tutkittu.'", () => {
    const st = { ...laaja(), blocks: { [D + "per_rectum"]: { state: "skipped" as const } } };
    expect(view(st).block(D + "per_rectum")!.text).toBe("Per rectum ei tutkittu.");
  });
});

describe("yhteys anamneesiin: säännöt (arviointi-digestorius.md, Y1 ja Y2)", () => {
  it("kyselyn kyllä-vastaus laajentaa osion kuten tulosyykin", () => {
    for (const f of ["vatsakipu", "pahoinvointi", "oksentelu", "ripuli", "ummetus", "nielemisvaikeus", "veriuloste"]) {
      const e = yes(`vatsa.${f}`);
      expect(variant(e), f).toBe("laaja");
      expect(e.highlights, f).toEqual([SEC]);
    }
    expect(variant(evaluate(T, setAnswer(T, empty(), "anamneesi.nykysairaus.vatsa.ripuli", "no")))).toBe("suppea");
  });

  it("pääoire oksentelu ja veriuloste laajentavat, närästys vain korostaa", () => {
    expect(variant(main("oksentelu"))).toBe("laaja");
    expect(variant(main("veriuloste"))).toBe("laaja");
    expect(variant(main("narastys"))).toBe("suppea");
    expect(main("narastys").highlights).toEqual([SEC]);
    expect(variant(yes("vatsa.narastys"))).toBe("suppea");
  });

  it("laihtuminen ja ruokahaluttomuus korostavat ruoansulatuksen mutta eivät laajenna sitä", () => {
    const tulosyy = (v: string) => evaluate(T, setAnswer(T, empty(), "anamneesi.tulosyy.syy.valinta", [v]));
    for (const v of ["laihtuminen", "ruokahalu"]) {
      expect(tulosyy(v).highlights, v).toContain(SEC);
      expect(variant(tulosyy(v)), v).toBe("suppea");
      expect(main(v).highlights, v).toContain(SEC);
    }
    expect(yes("yleisoireet.laihtuminen").highlights).toEqual([SEC]);
    // yleisoireen ruokahalu on epäspesifinen (esim. sydäninfarktissa), joten se ei korosta
    expect(yes("yleisoireet.ruokahalu").highlights).toEqual([]);
  });
});

describe("haastattelun vaiheet", () => {
  const steps = T.interview!.steps;
  const step = (id: string) => steps.find((s) => s.id === id)!.blocks;

  it("vatsa: tutkimusjärjestys Batesin mukaan, ja Akuutin vatsan merkit seuraavat palpaatiota", () => {
    expect(step("vatsa")).toEqual([D + "inspektio", D + "suoliaanet", D + "perkussio", D + "palpaatio", D + "akuutti_vatsa", D + "maksa", D + "perna", "nykytila.urogenitalis.munuaiset", "nykytila.urogenitalis.virtsarakko", "nykytila.urogenitalis.tyraportit"]);
    expect(steps.find((s) => s.id === "vatsa")!.hint).toMatch(/osoittamaan kipualue/);
  });

  it("lopuksi: peräsuolen tutkimus on yksi tutkimus, jossa peräaukko ja tonus tulevat ennen prostataa", () => {
    const l = step("lopuksi");
    expect(l.indexOf(D + "per_rectum")).toBeGreaterThan(l.indexOf("nykytila.urogenitalis.penis"));
    expect(l.indexOf("nykytila.urogenitalis.prostata")).toBe(l.indexOf(D + "per_rectum") + 1);
  });

  it("suu on alkutarkastelussa, ja jokainen digestoriuksen lohko on haastattelussa tasan kerran", () => {
    expect(step("alkutarkastelu")).toContain(D + "suu");
    const all = steps.flatMap((s) => s.blocks).filter((p) => p.startsWith(D));
    expect([...all].sort()).toEqual(ALL.map((b) => D + b).sort());
  });
});
