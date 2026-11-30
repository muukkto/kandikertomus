// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Home } from "../../../src/ui/Home";
import { harness, library, type Harness } from "./harness";

const mocks = vi.hoisted(() => ({
  downloads: [] as { blob: Blob; name: string }[],
  wipe: vi.fn(async (_deps: unknown) => ({ caches: [], registrations: 0 })),
}));
vi.mock("../../../src/lib/download", () => ({ downloadBlob: (blob: Blob, name: string) => mocks.downloads.push({ blob, name }) }));
vi.mock("../../../src/storage/wipe", () => ({ wipeAllData: mocks.wipe }));

const fixtureText = readFileSync(join(import.meta.dirname, "..", "..", "fixtures", "export.esimerkki-rintakipu.json"), "utf8");
const fixtureName = (JSON.parse(fixtureText) as { records: { name: string }[] }).records[0]!.name;
const fileOf = (text: string, name = "kertomus.json") => new File([text], name, { type: "application/json" });
const textOf = (blob: Blob) => blob.text();

let h: Harness;
beforeEach(async () => {
  mocks.downloads.length = 0;
  mocks.wipe.mockClear();
  Object.defineProperty(window, "innerWidth", { value: 1280, configurable: true, writable: true });
  location.hash = "";
  h = await harness({ create: false });
});
afterEach(() => cleanup());

const show = async () => {
  const user = userEvent.setup();
  render(h.wrap(<Home />));
  return user;
};
const upload = async (user: ReturnType<typeof userEvent.setup>, text: string) => user.upload(screen.getByLabelText("Valitse tuotava tiedosto"), fileOf(text));

describe("vienti (SIIR-01, SIIR-02)", () => {
  it("rivin valikosta Vie JSON-tiedostona lataa kertomuksen nimellä .json", async () => {
    const a = await h.repo.create(library, "yleiskertomus", { tag: "osasto 4" });
    await h.repo.create(library, "yleiskertomus");
    const user = await show();
    await user.click(await screen.findByRole("button", { name: `Toiminnot: ${a.name}` }));
    await user.click(screen.getByRole("menuitem", { name: "Vie JSON-tiedostona" }));
    await waitFor(() => expect(mocks.downloads).toHaveLength(1));
    expect(mocks.downloads[0]!.name).toBe(`${a.name}.json`);
    const file = JSON.parse(await textOf(mocks.downloads[0]!.blob));
    expect(file).toMatchObject({ exportFormatVersion: 1, appVersion: expect.stringMatching(/^\d+\.\d+\.\d+/) });
    expect(file.records).toHaveLength(1);
    expect(file.records[0]).toMatchObject({ id: a.id, tag: "osasto 4" });
    expect(file.records[0].resolvedTemplate.title).toBe("Yleiskertomus");
    expect(file.settings).toBeUndefined();
    expect(h.toasts.at(-1)?.msg).toBe(`Viety: ${a.name}.json`);
  });

  it("Asetukset: Vie kaikki kertomukset antaa yhden varmuuskopion asetuksineen", async () => {
    await h.repo.create(library, "yleiskertomus");
    await h.repo.create(library, "yleiskertomus");
    const user = await show();
    await user.click(screen.getByRole("button", { name: "Asetukset" }));
    await user.click(within(await screen.findByRole("dialog", { name: "Asetukset" })).getByRole("button", { name: "Vie kaikki kertomukset" }));
    await waitFor(() => expect(mocks.downloads).toHaveLength(1));
    expect(mocks.downloads[0]!.name).toMatch(/^kandikertomus-varmuuskopio_\d{4}-\d{2}-\d{2}\.json$/);
    const file = JSON.parse(await textOf(mocks.downloads[0]!.blob));
    expect(file.records).toHaveLength(2);
    expect(file.settings).toEqual({ name: "Testi Kandidaatti", autoDeleteDays: null });
  });
});

describe("tuonti (SIIR-03)", () => {
  it("tuo kertomuksen, kun nimiristiriitaa ei ole", async () => {
    const user = await show();
    await upload(user, fixtureText);
    await waitFor(async () => expect(await h.repo.names()).toEqual([fixtureName]));
    expect(h.toasts.at(-1)?.msg).toMatch(/Tuotu: 1 uutta/);
    expect(h.bumps.n).toBeGreaterThan(0);
  });

  it("nimiristiriita: dialogi tarjoaa Korvaa, Tuo kopiona ja Peru", async () => {
    const src = JSON.parse(fixtureText).records[0];
    await h.repo.put({ ...src, tag: "laitteella" }, { touch: false });
    const user = await show();
    await upload(user, fixtureText);
    const dlg = await screen.findByRole("dialog", { name: "Tuo kertomus" });
    expect(dlg.textContent).toContain(fixtureName);
    for (const b of ["Peru", "Tuo kopiona", "Korvaa"]) expect(within(dlg).getByRole("button", { name: b })).toBeTruthy();

    await user.click(within(dlg).getByRole("button", { name: "Peru" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect((await h.repo.get(src.id))?.tag).toBe("laitteella");
    expect(await h.repo.names()).toHaveLength(1);

    await upload(user, fixtureText);
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Tuo kopiona" }));
    await waitFor(async () => expect((await h.repo.names()).sort()).toEqual([fixtureName, `${fixtureName}_2`]));
    expect((await h.repo.get(src.id))?.tag).toBe("laitteella");

    await upload(user, fixtureText);
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Korvaa" }));
    await waitFor(async () => expect((await h.repo.get(src.id))?.tag).toBe(src.tag));
    expect(h.toasts.at(-1)?.msg).toMatch(/1 korvattu/);
  });

  it("hylkää virheellisen tiedoston ilmoituksella eikä tallenna mitään", async () => {
    const user = await show();
    await upload(user, "ei tämä ole json");
    await waitFor(() => expect(h.toasts.at(-1)?.msg).toMatch(/ei ole kelvollista JSON/));
    await upload(user, JSON.stringify({ ...JSON.parse(fixtureText), exportFormatVersion: 9 }));
    await waitFor(() => expect(h.toasts.at(-1)?.msg).toMatch(/uudemmassa vientimuodossa/));
    expect(await h.repo.names()).toEqual([]);
  });

  it("varmuuskopion asetukset palautetaan vain, jos laitteella ei ole omaa nimeä", async () => {
    const backup = JSON.stringify({ ...JSON.parse(fixtureText), settings: { name: "Toinen", autoDeleteDays: 30 } });
    const user = await show(); // laitteella on jo nimi
    await upload(user, backup);
    await waitFor(() => expect(h.toasts.at(-1)?.msg).toBe("Tuotu: 1 uutta"));
    expect(h.settingsUpdates).toEqual([]);
    cleanup();

    h = await harness({ create: false, settings: { name: "" } });
    const user2 = await show();
    await upload(user2, backup);
    await waitFor(() => expect(h.toasts.at(-1)?.msg).toBe("Tuotu: 1 uutta. Asetukset palautettiin"));
    expect(h.settingsUpdates).toEqual([{ name: "Toinen", autoDeleteDays: 30 }]);
  });
});

describe("Poista kaikki tiedot (TS-07)", () => {
  it("vaatii vahvistuksen, sulkee tietokannan ja rajaa poiston sovelluksen laajuuteen", async () => {
    const user = await show();
    await user.click(screen.getByRole("button", { name: "Asetukset" }));
    await user.click(within(await screen.findByRole("dialog", { name: "Asetukset" })).getByRole("button", { name: "Poista kaikki tiedot" }));
    const dlg = await screen.findByRole("dialog", { name: "Poista kaikki tiedot?" });
    expect(dlg.textContent).toMatch(/poistetaan pysyvästi.*Toimintoa ei voi perua/);
    expect(dlg.textContent).toMatch(/Saman verkko-osoitteen muiden sivujen tietoihin tämä ei koske/);
    expect(mocks.wipe).not.toHaveBeenCalled();

    await user.click(within(dlg).getByRole("button", { name: "Peru" }));
    expect(await screen.findByRole("dialog", { name: "Asetukset" })).toBeTruthy(); // takaisin asetuksiin
    expect(mocks.wipe).not.toHaveBeenCalled();

    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Poista kaikki tiedot" }));
    await user.click(within(await screen.findByRole("dialog", { name: "Poista kaikki tiedot?" })).getByRole("button", { name: "Poista kaikki" }));
    await waitFor(() => expect(mocks.wipe).toHaveBeenCalledTimes(1));
    const deps = mocks.wipe.mock.calls[0]![0] as { scope: string; closeDb(): void };
    expect(deps.scope).toBe(new URL(import.meta.env.BASE_URL, location.origin).href);
    expect(typeof deps.closeDb).toBe("function");
  });
});
