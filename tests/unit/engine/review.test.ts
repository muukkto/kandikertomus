import { describe, expect, it } from "vitest";
import { bulkMark, setAnswer, toggleNormal, toggleReview } from "../../../src/engine/actions";
import { evaluate } from "../../../src/engine/evaluate";
import type { RecordState, ResolvedTemplate } from "../../../src/engine/types";
import * as validators from "../../../src/generated/validators.js";
import { exampleRecord } from "./helpers";

// Käsitelty lohko voidaan merkitä tarkistettavaksi: se näyttää ja lasketaan puuttuvaksi, mutta sisältö säilyy.

const r = exampleRecord();
const T: ResolvedTemplate = r.resolvedTemplate;
const start = (): RecordState => ({ answers: { ...r.answers }, blocks: { ...r.blocks }, sections: r.sections, ruleOverrides: r.ruleOverrides });
const ev = (st: RecordState) => evaluate(T, st);

const NORMAL = "nykytila.circulatorius.sydan_auskultaatio"; // löydöslohko, tilassa normaali
const TEXT = "anamneesi.esitiedot.sosiaalinen"; // täytetty tekstilohko

describe("tarkistettavaksi merkitseminen", () => {
  it("käsitelty löydöslohko: tila säilyy, mutta lohko lasketaan puuttuvaksi eikä tulostu", () => {
    const before = ev(start());
    expect(before.block(NORMAL)).toMatchObject({ state: "normal", review: false, printable: true });
    const st = toggleReview(T, start(), NORMAL);
    const after = ev(st);
    expect(after.block(NORMAL)).toMatchObject({ state: "normal", review: true, printable: false });
    expect(after.block(NORMAL)!.text).toBe(before.block(NORMAL)!.text); // sisältö säilyy näkyvillä
    expect(after.missing.map((b) => b.path)).toContain(NORMAL);
    expect(after.section("nykytila.circulatorius")!.counts.missing).toBe(before.section("nykytila.circulatorius")!.counts.missing + 1);
    expect(after.section("nykytila.circulatorius")!.counts.total).toBe(before.section("nykytila.circulatorius")!.counts.total); // kokonaismäärä ei muutu
  });

  it("toinen merkintä palauttaa lohkon tarkistetuksi, ja merkintä voi toistua", () => {
    let st = start();
    for (let i = 0; i < 3; i++) {
      st = toggleReview(T, st, TEXT);
      expect(ev(st).block(TEXT)).toMatchObject({ review: true, printable: false });
      expect(ev(st).missing.map((b) => b.path)).toContain(TEXT);
      st = toggleReview(T, st, TEXT);
      expect(ev(st).block(TEXT)).toMatchObject({ review: false, printable: true });
      expect(ev(st).missing.map((b) => b.path)).not.toContain(TEXT);
    }
    expect(st.blocks[TEXT]?.review).toBeUndefined(); // ei jää turhaa merkintää tallennettuun tilaan
  });

  it("käsittelemättömään tai staattiseen lohkoon merkinnällä ei ole vaikutusta", () => {
    const st = start();
    expect(toggleReview(T, st, "nykytila.nervosum.tajunta")).toBe(st);
    expect(toggleReview(T, st, "ei.ole.lohkoa")).toBe(st);
  });

  it("vastausten muuttaminen ei poista merkintää, mutta lohkon tyhjentäminen poistaa", () => {
    let st = toggleReview(T, start(), NORMAL);
    st = setAnswer(T, st, "anamneesi.esitiedot.perustiedot.ika", 70); // toinen lohko muuttuu
    expect(ev(st).block(NORMAL)!.review).toBe(true);
    st = toggleNormal(T, st, NORMAL); // normaali pois: lohko on taas käsittelemätön
    expect(ev(st).block(NORMAL)).toMatchObject({ state: "missing", review: false });
    st = toggleNormal(T, st, NORMAL); // normaali takaisin: ei vanhaa merkintää
    expect(ev(st).block(NORMAL)).toMatchObject({ state: "normal", review: false });
  });

  it("joukkomerkintä ei koske tarkistettavaksi merkittyä lohkoa (NOP-08)", () => {
    const st = toggleReview(T, start(), NORMAL);
    const { record } = bulkMark(T, st, "nykytila.circulatorius", "normal");
    expect(ev(record).block(NORMAL)).toMatchObject({ state: "normal", review: true }); // pysyy merkittynä
    expect(record.blocks[NORMAL]!.review).toBe(true);
  });

  it("tallennusmuoto kelpaa skeemalle", () => {
    const st = toggleReview(T, start(), TEXT);
    const rec = { ...JSON.parse(JSON.stringify(readRecord())), answers: st.answers, blocks: st.blocks };
    expect(validators.validateRecord(rec), JSON.stringify(validators.validateRecord.errors?.slice(0, 2))).toBe(true);
    expect(rec.blocks[TEXT].review).toBe(true);
  });
});

function readRecord() {
  return r as unknown as Record<string, unknown>;
}
