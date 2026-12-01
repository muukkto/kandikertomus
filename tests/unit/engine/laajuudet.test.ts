import { describe, expect, it } from "vitest";
import { assembleById } from "../../../src/engine/assemble";
import { setAnswer, setVariant } from "../../../src/engine/actions";
import { evaluate } from "../../../src/engine/evaluate";
import type { RecordState, ResolvedTemplate } from "../../../src/engine/types";
import { realLibrary } from "./helpers";

// Statusosioiden laajuudet (KEN-19): suppea on oletus, laaja lisää harvemmin tarvittavat lohkot.
const T: ResolvedTemplate = assembleById(realLibrary(), "yleiskertomus");
const empty = (): RecordState => ({ answers: {}, blocks: {} });
const ev = (st: RecordState = empty()) => evaluate(T, st);
const syy = (...valinta: string[]) => setAnswer(T, empty(), "anamneesi.tulosyy.syy.valinta", valinta);

/** Laajan laajuuden lohkot osioittain; muut osion lohkot kuuluvat suppeaan. */
const LAAJA: Record<string, string[]> = {
  universalis: ["karvoitus", "kynnet", "silmat", "kilpirauhanen", "rintarauhaset"],
  nervosum: ["silmanpohjat", "vapina", "meningeaaliset"],
  digestorius: ["perkussio", "akuutti_vatsa", "maksa", "perna", "per_rectum"],
  respiratorius: ["rintakeha", "aani", "yska", "haju", "perkussio"],
  circulatorius: ["kaulavaltimopulssi", "kaulalaskimot", "sydan_palpaatio", "valtimot", "laskimot", "perifeerinen_kierto", "ereisturvotus"],
};
const SUPPEA: Record<string, string[]> = {
  universalis: ["yleistila", "mielentila", "rakenne", "mittaukset", "iho", "limakalvot", "imusolmukkeet", "turvotukset", "jalat"],
  nervosum: ["tajunta", "puhe", "muisti", "aivohermot", "motoriikka", "koordinaatio", "refleksit", "tunto", "kavely"],
  digestorius: ["suu", "inspektio", "suoliaanet", "palpaatio"],
  respiratorius: ["hengitys", "hengenahdistus", "auskultaatio"],
  circulatorius: ["pulssi", "verenpaine", "sydan_auskultaatio"],
};

const blocksOf = (e: ReturnType<typeof ev>, sec: string, hidden: boolean) =>
  e.flat
    .find((s) => s.path === `nykytila.${sec}`)!
    .blocks.filter((b) => (b.hidden === "variant") === hidden)
    .map((b) => b.path.split(".").pop()!)
    .sort();

describe("statusosioiden laajuudet: suppea ja laaja (KEN-19)", () => {
  for (const sec of Object.keys(LAAJA)) {
    it(`${sec}: suppea näyttää perusosan, laaja kaikki; jaossa ei ole puutteita`, () => {
      const path = `nykytila.${sec}`;
      const suppea = ev();
      expect(suppea.section(path)).toMatchObject({ variant: "suppea", variantByRule: false });
      expect(blocksOf(suppea, sec, false)).toEqual([...SUPPEA[sec]!].sort());
      expect(blocksOf(suppea, sec, true)).toEqual([...LAAJA[sec]!].sort());
      const laaja = ev(setVariant(T, empty(), path, "laaja"));
      expect(blocksOf(laaja, sec, true)).toEqual([]);
      expect(blocksOf(laaja, sec, false)).toEqual([...SUPPEA[sec]!, ...LAAJA[sec]!].sort());
      // jokainen osion lohko kuuluu täsmälleen toiseen joukkoon
      const total = T.sections.find((s) => s.as === "nykytila")!.sections!.find((s) => s.as === sec)!.blocks!.length;
      expect(SUPPEA[sec]!.length + LAAJA[sec]!.length).toBe(total);
    });
  }

  it("locomotorius ja urogenitalis eivät jakaudu laajuuksiin", () => {
    for (const sec of ["locomotorius", "urogenitalis"]) expect(ev().section(`nykytila.${sec}`)!.variant).toBeUndefined();
  });

  it("aivohermojen alalöydöksistä kuulo sekä nielu ja kieli kuuluvat laajaan", () => {
    const subs = (e: ReturnType<typeof ev>) => e.block("nykytila.nervosum.aivohermot")!.subfindings!.map((s) => s.id);
    expect(subs(ev())).toEqual(["pupillat", "silmanliikkeet", "kasvot"]);
    expect(subs(ev(setVariant(T, empty(), "nykytila.nervosum", "laaja")))).toEqual(["pupillat", "silmanliikkeet", "kasvot", "kuulo", "nielu_kieli"]);
  });

  it("refleksit, tunto ja muisti ovat suppeassa, jalat universaliksen suppeassa ja koputusääni digestoriuksen laajassa", () => {
    const e = ev();
    for (const p of ["nykytila.nervosum.refleksit", "nykytila.nervosum.tunto", "nykytila.nervosum.muisti", "nykytila.universalis.jalat"]) expect(e.block(p)!.hidden).toBeUndefined();
    expect(e.block("nykytila.digestorius.perkussio")!.hidden).toBe("variant");
    expect(e.block("nykytila.respiratorius.perkussio")!.hidden).toBe("variant");
  });

  it("laajan laajuuden lohkot eivät ole puuttuvia suppeassa", () => {
    const missing = ev().missing.map((b) => b.path);
    for (const [sec, ids] of Object.entries(LAAJA)) for (const id of ids) expect(missing).not.toContain(`nykytila.${sec}.${id}`);
  });
});

describe("tulosyy vaihtaa osion laajaksi (KEN-17)", () => {
  const variantOf = (st: RecordState, sec: string) => ev(st).section(`nykytila.${sec}`)!;

  it.each([
    ["neurologinen", "nervosum"],
    ["halvaus", "nervosum"],
    ["sekavuus", "nervosum"],
    ["vatsakipu", "digestorius"],
    ["ripuli", "digestorius"],
    ["hengenahdistus", "respiratorius"],
    ["yska", "respiratorius"],
    ["rintakipu", "circulatorius"],
  ])("tulosyy %s → %s laaja", (valinta, sec) => {
    expect(variantOf(syy(), sec).variant).toBe("suppea");
    expect(variantOf(syy(valinta), sec)).toMatchObject({ variant: "laaja", variantByRule: true });
  });

  it("muu tulosyy ei vaihda laajuutta, ja käyttäjän oma valinta voittaa säännön", () => {
    expect(variantOf(syy("selkakipu"), "nervosum").variant).toBe("suppea");
    expect(variantOf(syy("selkakipu"), "digestorius").variant).toBe("suppea");
    const kasin = setVariant(T, syy("neurologinen"), "nykytila.nervosum", "suppea");
    expect(variantOf(kasin, "nervosum")).toMatchObject({ variant: "suppea", variantByRule: false });
  });

  it("universalis ei vaihdu säännöllä", () => {
    expect(variantOf(syy("neurologinen", "vatsakipu", "rintakipu", "yska"), "universalis").variant).toBe("suppea");
  });
});
