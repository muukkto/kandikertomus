// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Home } from "../../../src/ui/Home";
import { harness, type Harness } from "./harness";

// POH-17: esikatselu paikallisesta pohja- tai komponenttitiedostosta.

const pohjat = join(import.meta.dirname, "..", "..", "..", "public", "pohjat");
const read = (f: string) => JSON.parse(readFileSync(join(pohjat, f), "utf8")) as Record<string, unknown>;
const json = (data: unknown, name: string) => new File([typeof data === "string" ? data : JSON.stringify(data)], name, { type: "application/json" });

let h: Harness;
beforeEach(async () => {
  Object.defineProperty(window, "innerWidth", { value: 1280, configurable: true, writable: true });
  location.hash = "";
  h = await harness({ create: false });
});
afterEach(() => cleanup());

const openDialog = async () => {
  const user = userEvent.setup();
  render(h.wrap(<Home />));
  await user.click(screen.getByRole("button", { name: "Asetukset" }));
  await user.click(within(await screen.findByRole("dialog", { name: "Asetukset" })).getByRole("button", { name: "Esikatsele tiedostoja…" }));
  const dlg = await screen.findByRole("dialog", { name: "Esikatsele paikallisia tiedostoja" });
  return { user, dlg, input: () => within(dlg).getByLabelText("Valitse esikatseltavat tiedostot") as HTMLInputElement };
};

describe("esikatselu paikallisesta tiedostosta (POH-17)", () => {
  it("asetuksista aukeaa ohjeistettu dialogi", async () => {
    const { dlg } = await openDialog();
    expect(dlg.textContent).toMatch(/Valitse yksi pohja tai komponentti/);
    expect(within(dlg).getByRole("button", { name: "Valitse tiedostot…" })).toBeTruthy();
  });

  it("paikallinen pohja luo esikatselukertomuksen ja avaa sen lomakkeena", async () => {
    const { user, input } = await openDialog();
    await user.upload(input(), json({ ...read("yleiskertomus-1.0.0.json"), title: "Oma pohja" }, "oma-pohja.json"));
    await waitFor(() => expect(location.hash).toMatch(/^#\/kertomus\//));
    const list = await h.repo.list();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ type: "Oma pohja", tag: "pohjan esikatselu", status: "draft" });
    expect(h.toasts.at(-1)?.msg).toMatch(/^Esikatselukertomus luotu: .*Oma pohja/);
    const rec = await h.repo.get(list[0]!.id);
    expect(rec!.resolvedTemplate.sections.length).toBeGreaterThan(3); // kertomus on täysi lomake
  });

  it("paikallinen komponentti esikatsellaan yksinään", async () => {
    const { user, input } = await openDialog();
    await user.upload(input(), json(read("status.app-nervosum-1.0.0.json"), "nervosum.json"));
    await waitFor(async () => expect(await h.repo.list()).toHaveLength(1));
    expect((await h.repo.list())[0]!.type).toBe("App. nervosum");
  });

  it("virheet näytetään tiedostoineen ja polkuineen, eikä mitään luoda", async () => {
    const { user, dlg, input } = await openDialog();
    const t = read("yleiskertomus-1.0.0.json") as { sections: { as: string; omit?: string[] }[] };
    t.sections.find((s) => s.as === "nykytila")!.omit = ["nervosum.olematon"];
    await user.upload(input(), json(t, "pohja.json"));
    const alert = await within(dlg).findByRole("alert");
    expect(alert.textContent).toMatch(/Esikatselua ei voitu luoda/);
    expect(alert.textContent).toMatch(/pohja\.json: nykytila\.omit: .*olematon.*\[tarkistus 4\]/);
    expect(await h.repo.list()).toEqual([]);
    expect(screen.getByRole("dialog", { name: "Esikatsele paikallisia tiedostoja" })).toBeTruthy(); // dialogi jää auki korjausta varten
  });

  it("rikkinäinen JSON ja tuntematon tiedosto raportoidaan molemmat", async () => {
    const { user, dlg, input } = await openDialog();
    await user.upload(input(), [json("{ei json", "rikki.json"), json({ foo: 1 }, "outo.json")]);
    const items = await within(await within(dlg).findByRole("alert")).findAllByRole("listitem");
    expect(items.map((i) => i.textContent)).toEqual([expect.stringMatching(/rikki\.json ei ole kelvollista JSON/), expect.stringMatching(/outo\.json tyyppiä ei tunnistettu/)]);
  });
});
