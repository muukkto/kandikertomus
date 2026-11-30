// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { formatModified, Home } from "../../../src/ui/Home";
import { harness, library, type Harness } from "./harness";

const setWidth = (w: number) => {
  Object.defineProperty(window, "innerWidth", { value: w, configurable: true, writable: true });
  window.dispatchEvent(new Event("resize"));
};

let h: Harness;
beforeEach(async () => {
  setWidth(1280);
  location.hash = "";
  h = await harness({ create: false });
});
afterEach(() => cleanup());

const show = async () => {
  const user = userEvent.setup();
  render(h.wrap(<Home />));
  return user;
};

describe("kotinäkymä (KOT-01–07)", () => {
  it("tyhjä lista kehottaa aloittamaan", async () => {
    await show();
    expect(await screen.findByText(/Ei vielä kertomuksia/)).toBeTruthy();
    expect(screen.getByText(/0 kertomusta laitteella/)).toBeTruthy();
  });

  it("listaa kertomukset: nimi, tunniste, tyyppi, tila ja muokkausaika, uusin ensin", async () => {
    const a = await h.repo.create(library, "yleiskertomus", { tag: "osasto 4, potilas B" });
    await new Promise((r) => setTimeout(r, 5));
    const b = await h.repo.create(library, "yleiskertomus", { tag: "päivystys, potilas C" });
    await h.repo.put({ ...a, status: "done" });
    await show();
    const rows = await screen.findAllByRole("button", { name: /^\d{4}-\d{2}-\d{2}_\d{4}_Yleiskertomus/ });
    expect(rows).toHaveLength(2);
    expect(rows[0]!.textContent).toContain(a.name); // a muokattu viimeksi
    expect(rows[0]!.textContent).toContain("osasto 4, potilas B");
    expect(rows[1]!.textContent).toContain(b.name);
    expect(screen.getAllByText("Yleiskertomus").length).toBeGreaterThan(0);
    expect(screen.getByText("Keskeneräinen")).toBeTruthy();
  });

  it("suodattaa tilan mukaan ja näyttää lukumäärät (KOT-02)", async () => {
    const a = await h.repo.create(library, "yleiskertomus", { tag: "A" });
    await h.repo.create(library, "yleiskertomus", { tag: "B" });
    await h.repo.put({ ...a, status: "done" });
    const user = await show();
    await screen.findAllByRole("button", { name: /Yleiskertomus/ });
    expect(screen.getByLabelText(/Keskeneräiset/).parentElement!.textContent).toMatch(/1/);
    await user.click(screen.getByLabelText(/Valmiit/));
    expect(screen.getAllByRole("button", { name: /Yleiskertomus/ }).filter((b) => b.className.includes("list-main"))).toHaveLength(1);
    await user.click(screen.getByLabelText(/Keskeneräiset/));
    expect(screen.getAllByRole("button", { name: /Yleiskertomus/ }).filter((b) => b.className.includes("list-main"))).toHaveLength(1);
    await user.click(screen.getByLabelText(/Kaikki/));
    expect(screen.getAllByRole("button", { name: /Yleiskertomus/ }).filter((b) => b.className.includes("list-main"))).toHaveLength(2);
  });

  it("kertomuksen avaaminen siirtää editoriin hash-osoitteella", async () => {
    const a = await h.repo.create(library, "yleiskertomus");
    const user = await show();
    await user.click(await screen.findByRole("button", { name: new RegExp("^" + a.name) }));
    expect(location.hash).toBe(`#/kertomus/${a.id}`);
  });
});

describe("uusi kertomus (KOT-03, KOT-04, KOT-07)", () => {
  it("dialogi listaa kertomustyypit kuvauksineen, ohjeistaa tunnisteesta ja esikatselee nimen", async () => {
    const user = await show();
    await user.click(screen.getByRole("button", { name: /Uusi kertomus/ }));
    const dlg = await screen.findByRole("dialog", { name: "Uusi kertomus" });
    expect(within(dlg).getByRole("radio", { name: /Yleiskertomus/ })).toBeTruthy();
    expect(within(dlg).getByText(/Anamneesi, seitsemän statusosiota/)).toBeTruthy();
    expect(within(dlg).getByText(/Älä kirjoita nimeä, henkilötunnusta, syntymäaikaa, osoitetta tai kotipaikkakuntaa/)).toBeTruthy();
    expect(within(dlg).getByText(/^\d{4}-\d{2}-\d{2}_\d{4}_Yleiskertomus$/)).toBeTruthy();
  });

  it("luo kertomuksen tunnisteineen ja avaa editorin", async () => {
    const user = await show();
    await user.click(screen.getByRole("button", { name: /Uusi kertomus/ }));
    const dlg = await screen.findByRole("dialog");
    await user.type(within(dlg).getByLabelText(/Tunniste/), "osasto 4, potilas B");
    await user.type(within(dlg).getByLabelText(/^Ryhmä/), "K5, ryhmä 3");
    await user.type(within(dlg).getByLabelText(/^Sairaala/), "HUS");
    await user.type(within(dlg).getByLabelText(/^Yksikkö/), "Osasto 4");
    await user.click(within(dlg).getByRole("button", { name: "Aloita täyttö" }));
    await waitFor(() => expect(location.hash).toMatch(/^#\/kertomus\//));
    const list = await h.repo.list();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ tag: "osasto 4, potilas B", status: "draft", type: "Yleiskertomus" });
    expect(await h.repo.get(list[0]!.id)).toMatchObject({ group: "K5, ryhmä 3", organisation: "HUS", unit: "Osasto 4" });
    expect(h.bumps.n).toBeGreaterThan(0);
  });

  it("varoittaa henkilötunnuksesta tunnisteessa (TS-05)", async () => {
    const user = await show();
    await user.click(screen.getByRole("button", { name: /Uusi kertomus/ }));
    const dlg = await screen.findByRole("dialog");
    await user.type(within(dlg).getByLabelText(/Tunniste/), "010203A123B");
    expect(within(dlg).getByRole("alert").textContent).toMatch(/henkilötunnukselta/);
  });

  it("Peru ja Esc sulkevat dialogin luomatta mitään", async () => {
    const user = await show();
    await user.click(screen.getByRole("button", { name: /Uusi kertomus/ }));
    await screen.findByRole("dialog");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await h.repo.list()).toEqual([]);
  });
});

describe("rivin valikko: kopiointi ja poisto (KOT-06)", () => {
  it("Kopioi luo keskeneräisen kopion nimellä _2", async () => {
    const a = await h.repo.create(library, "yleiskertomus");
    const user = await show();
    await user.click(await screen.findByRole("button", { name: `Toiminnot: ${a.name}` }));
    await user.click(screen.getByRole("menuitem", { name: "Kopioi" }));
    await waitFor(async () => expect((await h.repo.names()).sort()).toEqual([a.name, `${a.name}_2`].sort()));
    expect(h.toasts.at(-1)?.msg).toBe("Kopio luotu");
  });

  it("poisto vaatii vahvistuksen ja on sen jälkeen välitön ja pysyvä", async () => {
    const a = await h.repo.create(library, "yleiskertomus");
    const user = await show();
    await user.click(await screen.findByRole("button", { name: `Toiminnot: ${a.name}` }));
    await user.click(screen.getByRole("menuitem", { name: "Poista" }));
    const dlg = await screen.findByRole("dialog", { name: "Poista kertomus?" });
    expect(dlg.textContent).toMatch(/poistetaan pysyvästi tältä laitteelta. Toimintoa ei voi perua/);
    await user.click(within(dlg).getByRole("button", { name: "Peru" }));
    expect(await h.repo.get(a.id)).toBeDefined();
    await user.click(screen.getByRole("button", { name: `Toiminnot: ${a.name}` }));
    await user.click(screen.getByRole("menuitem", { name: "Poista" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Poista" }));
    await waitFor(async () => expect(await h.repo.get(a.id)).toBeUndefined());
    expect(h.toasts.at(-1)?.msg).toBe("Kertomus poistettu");
  });

  it("valikko sulkeutuu Escillä", async () => {
    const a = await h.repo.create(library, "yleiskertomus");
    const user = await show();
    await user.click(await screen.findByRole("button", { name: `Toiminnot: ${a.name}` }));
    expect(screen.getByRole("menu")).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

describe("asetukset (KOT-09, TS-06)", () => {
  it("dialogi näyttää nimen, automaattipoiston ja tallennustilan", async () => {
    const user = await show();
    await user.click(screen.getByRole("button", { name: "Asetukset" }));
    const dlg = await screen.findByRole("dialog", { name: "Asetukset" });
    expect((within(dlg).getByLabelText(/^Nimi/) as HTMLInputElement).value).toBe("Testi Kandidaatti");
    expect(within(dlg).queryByLabelText(/Kurssi/)).toBeNull();
    for (const l of ["Ei koskaan", "30 pv", "90 pv", "180 pv"]) expect(within(dlg).getByLabelText(l)).toBeTruthy();
    expect(within(dlg).getByText(/Pysyvä tallennustila käytössä/)).toBeTruthy();
    await user.click(within(dlg).getByLabelText("90 pv"));
    await user.click(within(dlg).getByRole("button", { name: "Tallenna" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(h.toasts.at(-1)?.msg).toBe("Asetukset tallennettu");
  });
});

describe("mobiili", () => {
  it("rivillä on tunniste, tila ja muokkausaika alarivillä", async () => {
    setWidth(400);
    const a = await h.repo.create(library, "yleiskertomus", { tag: "osasto 8" });
    await show();
    const row = await screen.findByRole("button", { name: new RegExp("^" + a.name) });
    expect(row.textContent).toMatch(/osasto 8 · Keskeneräinen · Tänään/);
  });
});

describe("muokkausajan muotoilu", () => {
  const now = new Date(2026, 10, 5, 12, 0);
  it("tänään, eilen ja päivämäärä", () => {
    expect(formatModified(new Date(2026, 10, 5, 9, 41).toISOString(), now)).toBe("Tänään 9.41");
    expect(formatModified(new Date(2026, 10, 4, 15, 20).toISOString(), now)).toBe("Eilen 15.20");
    expect(formatModified(new Date(2026, 9, 30, 8, 0).toISOString(), now)).toBe("30.10.2026");
  });
});
