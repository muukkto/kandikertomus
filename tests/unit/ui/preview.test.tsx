// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setAnswer } from "../../../src/engine/actions";
import { Preview } from "../../../src/ui/Preview";
import { harness, library, type Harness } from "./harness";

const render_ = vi.hoisted(() => ({
  loadFonts: vi.fn(async () => ({})),
  createPdf: vi.fn(async () => new Blob(["%PDF-"], { type: "application/pdf" })),
  deliverPdf: vi.fn(async () => "downloaded" as const),
}));
vi.mock("../../../src/pdf/render", () => render_);
const downloads = vi.hoisted(() => [] as { blob: Blob; name: string }[]);
vi.mock("../../../src/lib/download", () => ({ downloadBlob: (blob: Blob, name: string) => downloads.push({ blob, name }) }));

const setWidth = (w: number) => {
  Object.defineProperty(window, "innerWidth", { value: w, configurable: true, writable: true });
  window.dispatchEvent(new Event("resize"));
};

let h: Harness;
beforeEach(async () => {
  setWidth(1280);
  vi.clearAllMocks();
  downloads.length = 0;
  h = await harness();
  const rec = await h.repo.get(h.rec.id);
  const t = rec!.resolvedTemplate;
  let st = { answers: rec!.answers, blocks: rec!.blocks };
  st = setAnswer(t, st, "anamneesi.esitiedot.perustiedot.ika", 64) as typeof st;
  await h.repo.put({ ...rec!, ...st, group: "K5, ryhmä 3", organisation: "HUS", unit: "Osasto 4" });
});
afterEach(() => cleanup());

describe("esikatselu (PDF-02, PDF-03, PDF-04)", () => {
  it("piirtää arkin ylätunnisteineen ja tulostettavine lohkoineen", async () => {
    render(h.wrap(<Preview id={h.rec.id} />));
    const sheet = (await screen.findAllByRole("article"))[0]!;
    expect(within(sheet).getByText("HUS, Osasto 4")).toBeTruthy();
    expect(within(sheet).getByText("Testi Kandidaatti, K5, ryhmä 3")).toBeTruthy();
    expect(within(sheet).getByText(/Yleiskertomus – osasto 4, potilas B/)).toBeTruthy();
    expect(within(sheet).getByText("ANAMNEESI")).toBeTruthy();
    expect(within(sheet).getByText(/64-vuotias/)).toBeTruthy();
    expect(screen.getByText(/Sivunvaihdot määräytyvät PDF:ää luotaessa/)).toBeTruthy();
    expect(screen.getByText(`${h.rec.name}.pdf`)).toBeTruthy();
  });

  it("Tallenna PDF luo tiedoston ja antaa sen latauksena tiedostonimellä", async () => {
    const user = userEvent.setup();
    render(h.wrap(<Preview id={h.rec.id} />));
    await screen.findAllByRole("article");
    await user.click(screen.getByRole("button", { name: /Tallenna PDF/ }));
    await waitFor(() => expect(render_.deliverPdf).toHaveBeenCalled());
    expect(render_.deliverPdf).toHaveBeenCalledWith(expect.any(Blob), `${h.rec.name}.pdf`, false);
    expect(h.toasts.at(-1)?.msg).toBe(`Ladattu: ${h.rec.name}.pdf`);
  });

  it("JSON-painike vie kertomuksen vientitiedostona (SIIR-01)", async () => {
    const user = userEvent.setup();
    render(h.wrap(<Preview id={h.rec.id} />));
    await screen.findAllByRole("article");
    await user.click(screen.getByRole("button", { name: /Vie JSON-tiedostona/ }));
    await waitFor(() => expect(downloads).toHaveLength(1));
    expect(downloads[0]!.name).toBe(`${h.rec.name}.json`);
    expect(JSON.parse(await downloads[0]!.blob.text()).records[0].id).toBe(h.rec.id);
  });

  it("mobiilissa painike on Jaa PDF ja käyttää jakovalikkoa", async () => {
    setWidth(400);
    const user = userEvent.setup();
    render(h.wrap(<Preview id={h.rec.id} />));
    await screen.findAllByRole("article");
    await user.click(screen.getByRole("button", { name: /Jaa PDF/ }));
    await waitFor(() => expect(render_.deliverPdf).toHaveBeenCalledWith(expect.any(Blob), `${h.rec.name}.pdf`, true));
  });

  it("virhe PDF:n luonnissa näytetään ilmoituksena", async () => {
    render_.createPdf.mockRejectedValueOnce(new Error("fontti puuttuu"));
    const user = userEvent.setup();
    render(h.wrap(<Preview id={h.rec.id} />));
    await screen.findAllByRole("article");
    await user.click(screen.getByRole("button", { name: /Tallenna PDF/ }));
    await waitFor(() => expect(h.toasts.at(-1)?.msg).toMatch(/PDF:n luonti epäonnistui: fontti puuttuu/));
  });

  it("puuttuva kertomus ja tyhjä kertomus kertovat tilanteen", async () => {
    render(h.wrap(<Preview id="ei-ole" />));
    expect(await screen.findByText("Kertomusta ei löytynyt.")).toBeTruthy();
    cleanup();
    const empty = await h.repo.create(library, "yleiskertomus");
    render(h.wrap(<Preview id={empty.id} />));
    await waitFor(() => expect(screen.queryByText("Ladataan…")).toBeNull());
    expect(screen.getByText(/ei ole vielä tulostettavaa sisältöä|Nykytila/i)).toBeTruthy();
  });
});

describe("esikatselu: yhtenäinen teksti, kaksi saraketta ja kuvat (PDF-06, PDF-15)", () => {
  it("esitiedot tulostuvat yhtenä tekstinä eikä erillisinä riveinä, ja ikä on ilman otsikkoa", async () => {
    render(h.wrap(<Preview id={h.rec.id} />));
    const sheet = (await screen.findAllByRole("article"))[0]!;
    const prose = sheet.querySelector(".pv-proseblock");
    expect(prose).toBeTruthy();
    expect(prose!.textContent).toMatch(/64-vuotias/);
    expect(within(sheet as HTMLElement).queryByText("Sukupuoli ja ikä")).toBeNull();
  });

  it("piirretty kuva näkyy esikatselussa tekstin jälkeen oikeassa palstassa (pdf.column)", async () => {
    const rec = (await h.repo.get(h.rec.id))!;
    const st = setAnswer(rec.resolvedTemplate, { answers: rec.answers, blocks: rec.blocks }, "nykytila.circulatorius.sydan_auskultaatio.kuva", [[10, 20, 30, 40], [50, 50]]);
    await h.repo.put({ ...rec, ...st });
    render(h.wrap(<Preview id={h.rec.id} />));
    await screen.findAllByRole("article");
    const fig = await waitFor(() => {
      const f = document.querySelector("svg.pv-figure");
      if (!f) throw new Error("kuvaa ei vielä näy");
      return f;
    });
    expect(fig.querySelectorAll(".figure-marks polyline")).toHaveLength(1);
    expect(fig.querySelectorAll(".figure-marks circle")).toHaveLength(1);
    const lanes = fig.closest(".pv-two")!.querySelectorAll(":scope > .pv-lane");
    expect(lanes).toHaveLength(2);
    expect(lanes[1]!.contains(fig)).toBe(true); // sydämen auskultaatio on oikealla palstalla
  });
});
