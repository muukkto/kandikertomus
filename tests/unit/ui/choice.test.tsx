// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import type { Field } from "../../../src/engine/types";
import { FieldEditor } from "../../../src/ui/editor/fields";

afterEach(() => cleanup());

const many = Array.from({ length: 20 }, (_, i) => ({ value: "v" + i, label: "Vaihtoehto " + String.fromCharCode(65 + i), text: "teksti " + i }));
const few = [{ value: "a", label: "Alfa" }, { value: "b", label: "Beeta" }];

/** Tilallinen kääre, joka näyttää kentän arvon JSON:na. */
function Harness({ field, initial }: { field: Field; initial?: unknown }) {
  const [v, setV] = useState<unknown>(initial);
  return (
    <>
      <FieldEditor field={field} value={v} onChange={setV} ctx={{} as never} />
      <output aria-label="arvo">{JSON.stringify(v ?? null)}</output>
    </>
  );
}
const value = () => JSON.parse(screen.getByLabelText("arvo").textContent!);
const field = (over: Partial<Field>): Field => ({ id: "x", type: "choice", label: "Syy", options: many, ...over }) as Field;

describe("vaihtoehtojen haku (yli 12 vaihtoehtoa)", () => {
  it("pitkä lista on pudotusvalikko, jossa on haku, eikä kymmeniä painikkeita", async () => {
    const user = userEvent.setup();
    render(<Harness field={field({})} />);
    expect(screen.queryByRole("button", { name: "Vaihtoehto A" })).toBeNull();
    const box = screen.getByRole("combobox", { name: "Syy: haku" });
    expect(box.getAttribute("aria-expanded")).toBe("false");
    await user.click(box);
    expect(box.getAttribute("aria-expanded")).toBe("true");
    expect(within(screen.getByRole("listbox")).getAllByRole("option")).toHaveLength(20);
    await user.type(box, "vaihtoehto c");
    expect(within(screen.getByRole("listbox")).getAllByRole("option").map((o) => o.textContent)).toEqual(["Vaihtoehto C"]);
  });

  it("yksivalinta: valinta korvaa edellisen ja sulkee listan; merkistä × poistaa", async () => {
    const user = userEvent.setup();
    render(<Harness field={field({})} />);
    const box = screen.getByRole("combobox");
    await user.click(box);
    await user.click(screen.getByRole("option", { name: "Vaihtoehto B" }));
    expect(value()).toBe("v1");
    expect(screen.queryByRole("listbox")).toBeNull();
    await user.click(box);
    await user.click(screen.getByRole("option", { name: "Vaihtoehto D" }));
    expect(value()).toBe("v3");
    await user.click(screen.getByRole("button", { name: "Poista Vaihtoehto D" }));
    expect(value()).toBeNull();
  });

  it("monivalinta: lista pysyy auki, valitut poistuvat listasta ja ovat poistettavia merkkejä", async () => {
    const user = userEvent.setup();
    render(<Harness field={field({ multiple: true })} />);
    const box = screen.getByRole("combobox");
    await user.click(box);
    await user.click(screen.getByRole("option", { name: "Vaihtoehto A" }));
    expect(screen.getByRole("listbox")).toBeTruthy();
    await user.click(screen.getByRole("option", { name: "Vaihtoehto C" }));
    expect(value()).toEqual(["v0", "v2"]);
    expect(screen.queryByRole("option", { name: "Vaihtoehto A" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Poista Vaihtoehto A" }));
    expect(value()).toEqual(["v2"]);
    await user.click(screen.getByRole("button", { name: "Poista Vaihtoehto C" }));
    expect(value()).toBeNull();
  });

  it("näppäimistö: nuolet ja Enter valitsevat, Esc sulkee vain listan", async () => {
    const user = userEvent.setup();
    render(<Harness field={field({ multiple: true })} />);
    const box = screen.getByRole("combobox");
    await user.click(box);
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(value()).toEqual(["v2"]);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("ei hakutuloksia kertoo tilanteen", async () => {
    const user = userEvent.setup();
    render(<Harness field={field({})} />);
    await user.type(screen.getByRole("combobox"), "xqzvv");
    expect(screen.getByText("Ei vaihtoehtoja.")).toBeTruthy();
  });
});

describe("käsin kirjoitettu vaihtoehto (allowOther)", () => {
  it("haussa: kirjoitettu teksti tarjotaan Lisää-vaihtoehtona ja tallentuu sellaisenaan", async () => {
    const user = userEvent.setup();
    render(<Harness field={field({ multiple: true, allowOther: true })} />);
    const box = screen.getByRole("combobox");
    await user.type(box, "oma syy");
    await user.click(screen.getByRole("option", { name: "Lisää “oma syy”" }));
    expect(value()).toEqual(["oma syy"]);
    expect(screen.getByRole("button", { name: "Poista oma syy" })).toBeTruthy();
    await user.click(box);
    await user.type(box, "Vaihtoehto B");
    expect(screen.queryByRole("option", { name: /Lisää/ })).toBeNull(); // nimeä vastaava ei tarjoa omaa
    await user.click(screen.getByRole("option", { name: "Vaihtoehto B" }));
    expect(value()).toEqual(["oma syy", "v1"]);
  });

  it("ilman allowOther ei tarjota omaa vaihtoehtoa", async () => {
    const user = userEvent.setup();
    render(<Harness field={field({})} />);
    await user.type(screen.getByRole("combobox"), "oma syy");
    expect(screen.queryByRole("option", { name: /Lisää/ })).toBeNull();
  });

  it("lyhyessä listassa Muu… avaa kentän, ja teksti lisätään valintapainikkeeksi", async () => {
    const user = userEvent.setup();
    render(<Harness field={field({ options: few, multiple: true, allowOther: true })} />);
    expect(screen.queryByRole("combobox")).toBeNull(); // painikkeet
    await user.click(screen.getByRole("button", { name: "Muu…" }));
    await user.type(screen.getByRole("textbox", { name: "Syy: muu, kirjoita" }), "Gamma");
    await user.click(screen.getByRole("button", { name: "Lisää" }));
    expect(value()).toEqual(["Gamma"]);
    const chip = screen.getByRole("button", { name: "Gamma" });
    expect(chip.getAttribute("aria-pressed")).toBe("true");
    await user.click(screen.getByRole("button", { name: "Alfa" }));
    expect(value()).toEqual(["Gamma", "a"]);
    await user.click(chip); // toinen napautus poistaa
    expect(value()).toEqual(["a"]);
  });

  it("yksivalinnassa käsin kirjoitettu korvaa valitun, ja Enter lisää", async () => {
    const user = userEvent.setup();
    render(<Harness field={field({ options: few, allowOther: true })} initial="a" />);
    await user.click(screen.getByRole("button", { name: "Muu…" }));
    await user.type(screen.getByRole("textbox", { name: /muu, kirjoita/ }), "Delta{Enter}");
    expect(value()).toBe("Delta");
    expect(screen.queryByRole("textbox", { name: /muu, kirjoita/ })).toBeNull(); // kenttä sulkeutuu
  });

  it("varoittaa henkilötunnuksesta käsin kirjoitetussa vaihtoehdossa (TS-05)", async () => {
    const user = userEvent.setup();
    render(<Harness field={field({ options: few, allowOther: true })} />);
    await user.click(screen.getByRole("button", { name: "Muu…" }));
    await user.type(screen.getByRole("textbox", { name: /muu, kirjoita/ }), "010203A123B");
    expect(screen.getByRole("alert").textContent).toMatch(/henkilötunnukselta/);
  });
});

describe("pienet listat ja natiivi select", () => {
  it("enintään 12 vaihtoehtoa on edelleen painikkeita", async () => {
    const user = userEvent.setup();
    render(<Harness field={field({ options: few })} />);
    await user.click(screen.getByRole("button", { name: "Beeta" }));
    expect(value()).toBe("b");
    await user.click(screen.getByRole("button", { name: "Beeta" }));
    expect(value()).toBeNull();
  });

  it("ui.widget select säilyy natiivina valikkona", async () => {
    const user = userEvent.setup();
    render(<Harness field={field({ options: few, ui: { widget: "select" } })} />);
    await user.selectOptions(screen.getByRole("combobox"), "b");
    expect(value()).toBe("b");
  });
});
