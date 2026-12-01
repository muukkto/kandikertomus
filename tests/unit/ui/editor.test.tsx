// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Editor } from "../../../src/ui/editor/Editor";
import { harness, type Harness } from "./harness";

// Kynnysarvot: desktop 1280 px, mobiili 400 px
const setWidth = (w: number) => {
  Object.defineProperty(window, "innerWidth", { value: w, configurable: true, writable: true });
  window.dispatchEvent(new Event("resize"));
};

let h: Harness;
beforeEach(async () => {
  setWidth(1280);
  location.hash = "";
  h = await harness();
});
afterEach(() => cleanup());

const open = async (section?: string) => {
  const user = userEvent.setup();
  render(h.wrap(<Editor id={h.rec.id} />));
  await screen.findByRole("navigation", { name: "Sisällys" });
  if (section) await user.click(within(screen.getByRole("navigation", { name: "Sisällys" })).getByRole("button", { name: new RegExp(`^${section}`) }));
  return user;
};
const row = (label: string) => screen.getByRole("group", { name: label });
/** Valitsee tulosyyn kyselypaneelin hausta (pitkä lista on pudotusvalikko, jossa on haku). */
const pickReason = async (user: ReturnType<typeof userEvent.setup>, panel: HTMLElement, query: string, option: string) => {
  const box = within(panel).getByRole("combobox", { name: "Tulosyy: haku" });
  await user.click(box);
  await user.type(box, query);
  await user.click(await within(panel).findByRole("option", { name: option }));
};
const saved = async () => (await h.repo.get(h.rec.id))!;

describe("editori: avaus ja sisällys (NOP-10)", () => {
  it("avaa pohjan aloitusosion nykysairauden, ja sisällys on ryhmitelty", async () => {
    await open();
    expect(screen.getByRole("heading", { level: 2, name: "Nykysairaus" })).toBeTruthy();
    const toc = screen.getByRole("navigation", { name: "Sisällys" });
    for (const g of ["Anamneesi", "Nykytila", "Suunnitelma ja liitteet"]) expect(within(toc).getAllByText(g).length).toBeGreaterThan(0);
    expect(within(toc).getByRole("button", { name: /^Nykysairaus/ }).getAttribute("aria-current")).toBe("page");
  });

  it("ylätunnisteen osio ei näy editorissa (KOT-10)", async () => {
    await open();
    const toc = screen.getByRole("navigation", { name: "Sisällys" });
    expect(within(toc).queryByText("Yksikkö")).toBeNull();
  });

  it("sisällys näyttää puuttuvien lohkojen määrän ja edistymisen", async () => {
    await open();
    const toc = screen.getByRole("navigation", { name: "Sisällys" });
    expect(within(toc).getByRole("progressbar")).toBeTruthy();
    expect(within(toc).getByText(/Käsitelty \d+ \/ \d+ lohkoa/)).toBeTruthy();
  });

  it("osioiden välillä liikutaan sisällyksestä ja edellinen/seuraava-korteista", async () => {
    const user = await open("Tulosyy");
    expect(screen.getByRole("heading", { level: 2, name: "Tulosyy" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Seuraava/ }));
    expect(screen.getByRole("heading", { level: 2, name: "Esitiedot" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Edellinen/ }));
    expect(screen.getByRole("heading", { level: 2, name: "Tulosyy" })).toBeTruthy();
  });

  it("puuttuvaa kertomusta ei löydy", async () => {
    render(h.wrap(<Editor id="ei-ole" />));
    expect(await screen.findByText(/Kertomusta ei löydy/)).toBeTruthy();
  });
});

describe("lohkon teksti ja kysely (NOP-01, hyväksymiskriteeri 2)", () => {
  it("tekstin napautus avaa aina tekstieditorin, myös tyhjässä lohkossa, eikä kyselyä", async () => {
    const user = await open("Tulosyy");
    await user.click(within(row("Tulosyy")).getByRole("button", { name: /Muokkaa tekstiä/ }));
    expect(within(row("Tulosyy")).getByRole("textbox", { name: /Teksti: Tulosyy/ })).toBeTruthy();
    expect(screen.queryByRole("complementary")).toBeNull(); // kyselypaneeli ei auennut
  });

  it("kysely avautuu vain Kysely-painikkeesta, ja paneelin yläosassa on teksti, joka päivittyy vastattaessa (NOP-02)", async () => {
    const user = await open("Tulosyy");
    expect(screen.queryByRole("complementary")).toBeNull();
    await user.click(within(row("Tulosyy")).getByRole("button", { name: /Kysely/ }));
    const panel = await screen.findByRole("complementary");
    await user.click(within(panel).getByRole("button", { name: "Päivystys" }));
    expect(within(panel).getByTestId("live-preview").textContent).toMatch(/päivystyksen kautta/i);
    await user.click(within(panel).getByRole("button", { name: "Valmis" }));
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(row("Tulosyy").textContent).toMatch(/päivystyksen kautta/i);
  });

  it("vastaukset ovat tallessa, kun kysely avataan uudelleen", async () => {
    const user = await open("Tulosyy");
    await user.click(within(row("Tulosyy")).getByRole("button", { name: /Kysely/ }));
    await user.click(within(await screen.findByRole("complementary")).getByRole("button", { name: "Päivystys" }));
    await user.click(screen.getByRole("button", { name: "Valmis" }));
    await user.click(within(row("Tulosyy")).getByRole("button", { name: /Kysely/ }));
    expect(within(await screen.findByRole("complementary")).getByRole("button", { name: "Päivystys" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("Ctrl+Enter tallentaa tekstin, Esc peruu muokkauksen", async () => {
    const user = await open();
    const r = row("Yleisoireet");
    await user.click(within(r).getByRole("button", { name: /Muokkaa tekstiä/ }));
    await user.type(within(r).getByRole("textbox"), "Väsymystä.{Control>}{Enter}{/Control}");
    expect(within(r).queryByRole("textbox")).toBeNull();
    expect(r.textContent).toContain("Väsymystä.");
    await user.click(within(r).getByRole("button", { name: /Muokkaa tekstiä/ }));
    await user.type(within(r).getByRole("textbox"), " Lisäys.{Escape}");
    expect(within(r).queryByRole("textbox")).toBeNull();
    expect(r.textContent).not.toContain("Lisäys.");
  });

  it("pikalause lisätään tekstiin, ja Alt+numero toimii (GEN-08, NOP-13)", async () => {
    const user = await open("App. nervosum");
    const r = row("Tajunta ja orientaatio");
    await user.click(within(r).getByRole("button", { name: /Muokkaa tekstiä/ }));
    await user.click(within(r).getByRole("button", { name: /\+ Desorientoitunut aikaan/ }));
    const ta = within(r).getByRole("textbox") as HTMLTextAreaElement;
    expect(ta.value).toBe("Desorientoitunut aikaan.");
    await user.keyboard("{Alt>}2{/Alt}");
    expect(ta.value).toBe("Desorientoitunut aikaan. Uninen mutta herätettävissä.");
  });

  it("henkilötunnuksen näköinen teksti varoittaa (TS-05)", async () => {
    const user = await open();
    const r = row("Yleisoireet");
    await user.click(within(r).getByRole("button", { name: /Muokkaa tekstiä/ }));
    await user.type(within(r).getByRole("textbox"), "010203-123A");
    expect(within(r).getByRole("alert").textContent).toMatch(/henkilötunnukselta/);
  });

  it("tallentuu laitteelle automaattisesti (TAL-01)", async () => {
    const user = await open();
    const r = row("Yleisoireet");
    await user.click(within(r).getByRole("button", { name: /Muokkaa tekstiä/ }));
    await user.type(within(r).getByRole("textbox"), "Oma teksti.");
    await user.click(within(r).getByRole("button", { name: "Valmis" }));
    expect(screen.getByRole("status", { name: "" }).textContent).toMatch(/Tallenne/);
    await waitFor(async () => expect((await saved()).blocks["anamneesi.nykysairaus.yleisoireet"]?.text?.prefix).toBe("Oma teksti."), { timeout: 3000 });
    await waitFor(() => expect(screen.getByText(/· Tallennettu/)).toBeTruthy());
  });
});

describe("tekstin tila: muokattu ja vanhentunut (GEN-06, hyväksymiskriteeri 3)", () => {
  const answerSex = async (user: ReturnType<typeof userEvent.setup>, label: string) => {
    await user.click(within(row("Sukupuoli ja ikä")).getByRole("button", { name: /Kysely/ }));
    await user.click(within(await screen.findByRole("complementary")).getByRole("button", { name: label }));
    await user.click(screen.getByRole("button", { name: "Valmis" }));
  };

  it("muodostettu osa päivittyy ja oma lisäys säilyy; sisältä muokattu teksti vanhenee", async () => {
    const user = await open("Esitiedot");
    await answerSex(user, "Mies");
    const r = row("Sukupuoli ja ikä");
    expect(r.textContent).toMatch(/mies/i);
    // lisäys perään säilyy synkronoituna
    await user.click(within(r).getByRole("button", { name: /Muokkaa tekstiä/ }));
    const ta = within(r).getByRole("textbox") as HTMLTextAreaElement;
    await user.type(ta, " Asuu yksin.");
    await user.click(within(r).getByRole("button", { name: "Valmis" }));
    expect(within(r).queryByText("Muokattu")).toBeNull();
    await answerSex(user, "Nainen");
    expect(r.textContent).toMatch(/nainen/i);
    expect(r.textContent).toContain("Asuu yksin.");
    // muodostettua osaa muuttamalla teksti muuttuu käsin muokatuksi
    await user.click(within(r).getByRole("button", { name: /Muokkaa tekstiä/ }));
    const ta2 = within(r).getByRole("textbox") as HTMLTextAreaElement;
    await user.clear(ta2);
    await user.type(ta2, "Oma kuvaus.");
    await user.click(within(r).getByRole("button", { name: "Valmis" }));
    expect(within(r).getByText("Muokattu")).toBeTruthy();
    expect(r.textContent).toContain("Oma kuvaus.");
    // vastauksen muutos tekee tekstistä vanhentuneen, mutta tekstiä ei ylikirjoiteta
    await answerSex(user, "Mies");
    expect(within(r).getAllByText("Vanhentunut").length).toBeGreaterThan(0);
    expect(within(r).getByRole("alert").textContent).toMatch(/muodostettu teksti on muuttunut/i);
    expect(r.textContent).toContain("Oma kuvaus.");
    await user.click(within(r).getByRole("button", { name: "Näytä erot" }));
    expect(within(r).getByText("Oma teksti")).toBeTruthy();
    expect(within(r).getByText("Uusi muodostettu")).toBeTruthy();
    await user.click(within(r).getByRole("button", { name: "Korvaa uudella" }));
    expect(r.textContent).toMatch(/mies/i);
    expect(r.textContent).not.toContain("Oma kuvaus.");
  });
});

describe("löydöslohkot ja statusosio (NOP-04, NOP-07, NOP-08, hyväksymiskriteeri 4)", () => {
  it("Normaali-painike asettaa löydöksen normaaliksi ja uusi napautus poistaa valinnan", async () => {
    const user = await open("App. nervosum");
    const r = row("Tajunta ja orientaatio");
    const btn = within(r).getByRole("button", { name: "Normaali" });
    expect(btn.getAttribute("aria-pressed")).toBe("false");
    await user.click(btn);
    expect(btn.getAttribute("aria-pressed")).toBe("true");
    expect(r.textContent).toMatch(/Tajunta normaali/);
    await user.click(btn);
    expect(btn.getAttribute("aria-pressed")).toBe("false");
    expect(r.textContent).toMatch(/Ei käsitelty/);
  });

  it("Poikkeava-painiketta ei ole", async () => {
    await open("App. nervosum");
    expect(screen.queryByRole("button", { name: "Poikkeava" })).toBeNull();
  });

  it("Merkitse muut normaaleiksi muuttaa vain puuttuvat löydöslohkot, ja Kumoa palauttaa tilanteen", async () => {
    const user = await open("App. nervosum");
    // poikkeava löydös ja ohitus pysyvät ennallaan
    await user.click(within(row("Tajunta ja orientaatio")).getByRole("button", { name: /Muokkaa tekstiä/ }));
    await user.type(within(row("Tajunta ja orientaatio")).getByRole("textbox"), "Uninen.");
    await user.click(within(row("Tajunta ja orientaatio")).getByRole("button", { name: "Valmis" }));
    await user.click(within(row("Puhe")).getByRole("button", { name: "Valikko: Puhe" }));
    await user.click(screen.getByRole("menuitem", { name: "Ei tutkittu" }));
    h.toasts.length = 0;
    await user.click(screen.getByRole("button", { name: "Merkitse muut normaaleiksi" }));
    expect(row("Muisti").textContent).toMatch(/Muisti ja ajatuksenjuoksu/);
    expect(row("Tajunta ja orientaatio").textContent).toContain("Uninen.");
    expect(within(row("Tajunta ja orientaatio")).getByText("Poikkeava")).toBeTruthy();
    expect(within(row("Puhe")).getAllByText("Ei tutkittu").length).toBeGreaterThan(0);
    const t = h.toasts.at(-1)!;
    expect(t.msg).toMatch(/lohkoa merkitty normaaleiksi/);
    expect(t.undo).toBeTypeOf("function");
    t.undo!();
    await waitFor(() => expect(row("Muisti").textContent).toMatch(/Ei käsitelty/));
    expect(row("Tajunta ja orientaatio").textContent).toContain("Uninen.");
  });

  it("Merkitse muut ei tutkituiksi käyttää komponentin nimeä", async () => {
    await open("App. nervosum");
    expect(screen.getByRole("button", { name: "Merkitse muut ei tutkituiksi" })).toBeTruthy();
  });

  it("anamneesin osiossa ei ole joukkomerkintöjä", async () => {
    await open("Tulosyy");
    expect(screen.queryByRole("button", { name: /Merkitse muut/ })).toBeNull();
  });

  it("Ohitus lohkon valikosta näkyy tunnisteena, ja sen voi perua", async () => {
    const user = await open("App. nervosum");
    await user.click(within(row("Puhe")).getByRole("button", { name: "Valikko: Puhe" }));
    await user.click(screen.getByRole("menuitem", { name: "Ei tutkittu" }));
    expect(within(row("Puhe")).getAllByText("Ei tutkittu").length).toBeGreaterThan(0);
    expect(row("Puhe").textContent).toMatch(/Puhe: ei tutkittu\./);
    await user.click(within(row("Puhe")).getByRole("button", { name: "Valikko: Puhe" }));
    await user.click(screen.getByRole("menuitem", { name: /Peru merkintä/ }));
    expect(row("Puhe").textContent).toMatch(/Ei käsitelty/);
  });
});

describe("piilotus (KEN-14, hyväksymiskriteeri 7)", () => {
  it("lohko piilotetaan valikosta, näkyy piilotettujen listassa ja palautuu vastauksineen", async () => {
    const user = await open("Esitiedot");
    await user.click(within(row("Herediteetti")).getByRole("button", { name: "Valikko: Herediteetti" }));
    await user.click(screen.getByRole("menuitem", { name: "Piilota tästä kertomuksesta" }));
    expect(screen.queryByRole("group", { name: "Herediteetti" })).toBeNull();
    const list = screen.getByText("Piilotettu tästä kertomuksesta").parentElement!;
    await user.click(within(list).getByRole("button", { name: "Palauta" }));
    expect(screen.getByRole("group", { name: "Herediteetti" })).toBeTruthy();
  });

  it("Tulosyy ei ole piilotettavissa (hideable: false)", async () => {
    const user = await open("Tulosyy");
    await user.click(within(row("Tulosyy")).getByRole("button", { name: "Valikko: Tulosyy" }));
    expect(screen.queryByRole("menuitem", { name: "Piilota tästä kertomuksesta" })).toBeNull();
  });

  it("koko osion voi piilottaa ja palauttaa", async () => {
    const user = await open("Sairaalassa");
    await user.click(screen.getByRole("button", { name: "Osion valikko" }));
    await user.click(screen.getByRole("menuitem", { name: "Piilota osio tästä kertomuksesta" }));
    expect(screen.getByText("Osio on piilotettu tästä kertomuksesta")).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Aloitetut hoidot ja hoitomuutokset" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Palauta osio" }));
    expect(screen.getByRole("group", { name: "Aloitetut hoidot ja hoitomuutokset" })).toBeTruthy();
  });
});

describe("säännöt (KEN-17, hyväksymiskriteeri 8)", () => {
  it("tulosyy rintakipu laajentaa sydänstatuksen, korostaa osiot ja näyttää lyhyen ilmoituksen (NOP-12)", async () => {
    const user = await open("Tulosyy");
    await user.click(within(row("Tulosyy")).getByRole("button", { name: /Kysely/ }));
    h.toasts.length = 0;
    await pickReason(user, await screen.findByRole("complementary"), "rintak", "Rintakipu");
    await waitFor(() => expect(h.toasts.some((t) => /Näkymä: App. circulatorius → Laaja/.test(t.msg))).toBe(true));
    await user.click(screen.getByRole("button", { name: "Valmis" }));
    const toc = screen.getByRole("navigation", { name: "Sisällys" });
    expect(within(toc).queryByRole("combobox")).toBeNull(); // valinta on vain osion otsikossa
    await user.click(within(toc).getByRole("button", { name: /^App. circulatorius/ }));
    expect((screen.getByRole("combobox", { name: "Laajuus: App. circulatorius" }) as HTMLSelectElement).value).toBe("laaja");
    expect(within(within(toc).getByRole("button", { name: /^Circulatorius|^App\. circulatorius/ })).getByLabelText("Korostettu")).toBeTruthy();
  });
});

describe("Merkitse valmiiksi (NOP-11, hyväksymiskriteeri 6)", () => {
  it("luettelee puuttuvat lohkot, joista pääsee lohkoon, eikä estä valmiiksi merkitsemistä", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: /Merkitse valmiiksi/ }));
    const dlg = await screen.findByRole("dialog", { name: "Merkitse valmiiksi" });
    expect(within(dlg).getByText(/lohkoa on vielä käsittelemättä/)).toBeTruthy();
    const items = within(dlg).getAllByRole("listitem");
    expect(items.length).toBeGreaterThan(10);
    expect(within(dlg).queryByText("Yksikkö")).toBeNull(); // ylätunnisteen lohko ei ole listalla
    await user.click(within(items[0]!).getByRole("button"));
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.click(screen.getByRole("button", { name: /Merkitse valmiiksi/ }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Merkitse valmiiksi" }));
    await waitFor(() => expect(screen.getByText("Valmis")).toBeTruthy());
    await waitFor(async () => expect((await saved()).status).toBe("done"));
  });

  it("Jatka täyttöä sulkee dialogin muuttamatta tilaa", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: /Merkitse valmiiksi/ }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Jatka täyttöä" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect((await saved()).status).toBe("draft");
  });

  it("Esc sulkee dialogin", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: /Merkitse valmiiksi/ }));
    await screen.findByRole("dialog");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("kertomuksen tiedot (KOT-04, KOT-10)", () => {
  it("tunniste, ryhmä, organisaatio ja yksikkö tallentuvat kertomukselle eikä vastauksiksi", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: /Muokkaa$/ }));
    const dlg = await screen.findByRole("dialog", { name: "Kertomuksen tiedot" });
    expect((within(dlg).getByLabelText(/Tunniste/) as HTMLInputElement).value).toBe("osasto 4, potilas B");
    expect(within(dlg).getByText(/Älä kirjoita nimeä, henkilötunnusta/)).toBeTruthy();
    await user.type(within(dlg).getByLabelText(/^Ryhmä/), "K5, ryhmä 3");
    await user.type(within(dlg).getByLabelText(/^Sairaala/), "HUS Helsingin yliopistollinen sairaala");
    await user.type(within(dlg).getByLabelText(/^Yksikkö/), "Osasto 9");
    await user.clear(within(dlg).getByLabelText(/Tunniste/));
    await user.type(within(dlg).getByLabelText(/Tunniste/), "potilas C");
    expect(within(dlg).getByText(rec_title())).toBeTruthy();
    await user.click(within(dlg).getByRole("button", { name: "Tallenna" }));
    await waitFor(async () => {
      const r = await saved();
      expect(r.tag).toBe("potilas C");
      expect(r.group).toBe("K5, ryhmä 3");
      expect(r.organisation).toBe("HUS Helsingin yliopistollinen sairaala");
      expect(r.unit).toBe("Osasto 9");
      expect(Object.keys(r.answers).some((k) => k.startsWith("header."))).toBe(false);
    });
    expect(screen.getByText(/Yleiskertomus · potilas C/)).toBeTruthy();
  });

  it("varoittaa henkilötunnuksesta tunnisteessa", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: /Muokkaa$/ }));
    const dlg = await screen.findByRole("dialog");
    await user.clear(within(dlg).getByLabelText(/Tunniste/));
    await user.type(within(dlg).getByLabelText(/Tunniste/), "010203-123A");
    expect(within(dlg).getByRole("alert").textContent).toMatch(/henkilötunnukselta/);
  });
});

const rec_title = () => /Yleiskertomus \(yleiskertomus 1\.0\.3\)/;

describe("mobiili (<760 px)", () => {
  beforeEach(() => setWidth(400));

  it("sisällys avautuu osiovalitsimesta, ja kysely on alhaalta nouseva paneeli", async () => {
    const user = userEvent.setup();
    render(h.wrap(<Editor id={h.rec.id} />));
    const picker = await screen.findByRole("button", { name: "Valitse osio" });
    expect(screen.queryByRole("navigation", { name: "Sisällys" })).toBeNull();
    await user.click(picker);
    await user.click(within(screen.getByRole("navigation", { name: "Sisällys" })).getByRole("button", { name: /^Tulosyy/ }));
    expect(screen.getByRole("heading", { level: 2, name: "Tulosyy" })).toBeTruthy();
    await user.click(within(row("Tulosyy")).getByRole("button", { name: /Kysely/ }));
    const panel = await screen.findByRole("complementary");
    expect(panel.closest(".sheet")).not.toBeNull();
    // taustan napautus sulkee paneelin
    await user.click(panel.closest(".sheet-backdrop")!);
    expect(screen.queryByRole("complementary")).toBeNull();
  });
});

describe("pikanäppäimet (NOP-13)", () => {
  it("Esc sulkee kyselypaneelin, numeronäppäin valitsee vaihtoehdon ja K avaa kyselyn", async () => {
    const user = await open("Tulosyy");
    const r = row("Tulosyy");
    within(r).getByRole("button", { name: /Muokkaa tekstiä/ }).focus();
    await user.keyboard("k");
    const panel = await screen.findByRole("complementary");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("complementary")).toBeNull();
    void panel;
    await user.click(within(r).getByRole("button", { name: /Kysely/ }));
    const p2 = await screen.findByRole("complementary");
    const opts = within(within(p2).getAllByRole("group", { name: "Lähettävä taho" })[0]!).getAllByRole("button");
    (opts[0] as HTMLElement).focus();
    await user.keyboard("2");
    expect(opts[1]!.getAttribute("aria-pressed")).toBe("true");
  });

  it("Alt+nuoli vaihtaa osiota", async () => {
    const user = await open("Tulosyy");
    await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
    expect(screen.getByRole("heading", { level: 2, name: "Esitiedot" })).toBeTruthy();
    await user.keyboard("{Alt>}{ArrowUp}{/Alt}");
    expect(screen.getByRole("heading", { level: 2, name: "Tulosyy" })).toBeTruthy();
  });
});

describe("taulukkopaneeli", () => {
  it("refleksitaulukko: valinnat tallentuvat, soveltumattomat solut piilotetaan ja lohko muuttuu poikkeavaksi", async () => {
    const user = await open("App. nervosum");
    await user.click(within(row("Refleksit")).getByRole("button", { name: /Taulukko/ }));
    const panel = await screen.findByRole("complementary");
    expect(within(panel).getByText("Biceps")).toBeTruthy();
    const biceps = within(panel).getByText("Biceps").closest(".ft-row") as HTMLElement;
    await user.click(within(within(biceps).getAllByRole("group", { name: "Oikea" })[0]!).getByRole("button", { name: "+" }));
    await user.click(within(within(biceps).getAllByRole("group", { name: "Vasen" })[0]!).getByRole("button", { name: "0" }));
    await user.click(within(panel).getByRole("button", { name: "Valmis" }));
    expect(within(row("Refleksit")).getByText("Poikkeava")).toBeTruthy();
    const table = within(row("Refleksit")).getByRole("table");
    expect(within(table).getByText("Biceps")).toBeTruthy();
  });
});

describe("haku vaihtoehtolähteestä taulukon riviksi (KEN-10, NOP-14)", () => {
  const answerOf = async (suffix: string) => {
    const r = await saved();
    const k = Object.keys(r.answers).find((x) => x.endsWith(suffix));
    return k ? r.answers[k] : undefined;
  };

  it("työdiagnoosit: ICD-10-haku lisää rivin, jossa diagnoosi ja koodi; rivin voi muokata", async () => {
    const user = await open("Tutkimus- ja hoitosuunnitelma");
    await user.click(within(row("Työdiagnoosit")).getByRole("button", { name: /Taulukko/ }));
    const panel = await screen.findByRole("complementary");
    const search = within(panel).getByRole("searchbox", { name: "Hae diagnoosi ICD-10-koodilla tai nimellä" });
    await user.type(search, "I10");
    // täsmällinen koodi ensimmäisenä
    const hits = within(panel).getAllByRole("button").filter((b) => b.classList.contains("result"));
    expect(hits[0]!.textContent).toContain("Essentiaalinen (primaarinen) verenpainetauti");
    await user.click(hits[0]!);
    expect((search as HTMLInputElement).value).toBe(""); // haku tyhjenee
    const inputs = within(panel).getAllByRole("textbox") as HTMLInputElement[];
    expect(inputs.map((i) => i.value)).toEqual(expect.arrayContaining(["Essentiaalinen (primaarinen) verenpainetauti", "I10"]));
    await user.click(within(panel).getByRole("button", { name: "Valmis" }));
    await waitFor(async () => expect(await answerOf(".diagnoosit.taulukko")).toEqual([{ diagnoosi: "Essentiaalinen (primaarinen) verenpainetauti", koodi: "I10" }]));
  });

  it("haku toimii nimellä ja englanninkielisellä hakusanalla, ja tyhjä haku kertoo tuloksettomuudesta", async () => {
    const user = await open("Tutkimus- ja hoitosuunnitelma");
    await user.click(within(row("Työdiagnoosit")).getByRole("button", { name: /Taulukko/ }));
    const panel = await screen.findByRole("complementary");
    const search = within(panel).getByRole("searchbox");
    await user.type(search, "sydäninfarkti");
    expect(within(panel).getAllByRole("button").some((b) => b.classList.contains("result"))).toBe(true);
    await user.clear(search);
    await user.type(search, "essential hypertension");
    expect(within(panel).getAllByRole("button").some((b) => b.textContent?.includes("I10"))).toBe(true);
    await user.clear(search);
    await user.type(search, "xqzvv");
    expect(within(panel).getByText(/Ei hakutuloksia/)).toBeTruthy();
  });

  it("lääkelista: haku täyttää kauppanimen, vaikuttavan aineen ja vahvuuden", async () => {
    const user = await open("Lääkelista");
    await user.click(within(row("Per os -lääkkeet")).getByRole("button", { name: /Taulukko/ }));
    const panel = await screen.findByRole("complementary");
    await user.type(within(panel).getByRole("searchbox", { name: /Hae lääke/ }), "venlafaksiini");
    await user.click(await within(panel).findByRole("button", { name: /VENLAFAXIN ORION 75 mg depotkapseli, kova/ }));
    const values = (within(panel).getAllByRole("textbox") as HTMLInputElement[]).map((i) => i.value);
    expect(values).toEqual(expect.arrayContaining(["VENLAFAXIN ORION", "venlafaksiinihydrokloridi", "75 mg"]));
    await user.click(within(panel).getByRole("button", { name: "Valmis" }));
    await waitFor(async () => expect(await answerOf(".laakkeet.taulukko")).toEqual([{ kauppanimi: "VENLAFAXIN ORION", vaikuttava_aine: "venlafaksiinihydrokloridi", vahvuus: "75 mg" }]));
    const table = within(row("Per os -lääkkeet")).getByRole("table");
    expect(within(table).getByText("VENLAFAXIN ORION")).toBeTruthy();
  });
});

describe("osion laajuus: variantit (suppea, laaja)", () => {
  const select = (name: string) => screen.getAllByRole("combobox", { name: `Laajuus: ${name}` })[0] as HTMLSelectElement;

  it("oletuksena suppea: laajan statuksen lohkot eivät näy eikä niitä lasketa puuttuviksi", async () => {
    const user = await open("App. circulatorius");
    expect(select("App. circulatorius").value).toBe("suppea");
    expect(screen.getByRole("group", { name: "Pulssi" })).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Kaulalaskimot" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Ääreisturvotus" })).toBeNull();
    const suppeaMissing = Number(within(screen.getByRole("navigation", { name: "Sisällys" })).getByRole("button", { name: /^App. circulatorius/ }).querySelector(".toc-missing")?.textContent);
    await user.selectOptions(select("App. circulatorius"), "laaja");
    expect(await screen.findByRole("group", { name: "Kaulalaskimot" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Ääreisturvotus" })).toBeTruthy();
    const laajaMissing = Number(within(screen.getByRole("navigation", { name: "Sisällys" })).getByRole("button", { name: /^App. circulatorius/ }).querySelector(".toc-missing")?.textContent);
    expect(laajaMissing).toBeGreaterThan(suppeaMissing);
    await waitFor(async () => expect((await saved()).sections?.["nykytila.circulatorius"]?.variant).toBe("laaja"));
  });

  it("variantin vaihto säilyttää vastaukset ja vaikuttaa kyselyn kenttiin", async () => {
    const user = await open("App. circulatorius");
    await user.selectOptions(select("App. circulatorius"), "laaja");
    await user.click(within(await screen.findByRole("group", { name: "Pulssi" })).getByRole("button", { name: /Kysely/ }));
    let panel = await screen.findByRole("complementary");
    expect(within(panel).getByLabelText(/Pulssivajaus/)).toBeTruthy();
    await user.type(within(panel).getByLabelText(/Pulssivajaus/), "12");
    await user.click(within(panel).getByRole("button", { name: "Valmis" }));
    await user.selectOptions(select("App. circulatorius"), "suppea");
    await user.click(within(screen.getByRole("group", { name: "Pulssi" })).getByRole("button", { name: /Kysely/ }));
    panel = await screen.findByRole("complementary");
    expect(within(panel).queryByLabelText(/Pulssivajaus/)).toBeNull(); // kenttä kuuluu vain laajaan
    await user.click(within(panel).getByRole("button", { name: "Valmis" }));
    await user.selectOptions(select("App. circulatorius"), "laaja");
    await user.click(within(screen.getByRole("group", { name: "Pulssi" })).getByRole("button", { name: /Kysely/ }));
    expect((within(await screen.findByRole("complementary")).getByLabelText(/Pulssivajaus/) as HTMLInputElement).value).toBe("12");
  });

  it("käyttäjän valinta voittaa säännön: rintakipu ei vaihda jo käsin valittua suppeaa", async () => {
    const user = await open("App. circulatorius");
    await user.selectOptions(select("App. circulatorius"), "laaja");
    await user.selectOptions(select("App. circulatorius"), "suppea"); // käsin valittu suppea tallentuu valintana
    await user.click(within(screen.getByRole("navigation", { name: "Sisällys" })).getByRole("button", { name: /^Tulosyy/ }));
    await user.click(within(row("Tulosyy")).getByRole("button", { name: /Kysely/ }));
    await pickReason(user, await screen.findByRole("complementary"), "rintak", "Rintakipu");
    await user.click(screen.getByRole("button", { name: "Valmis" }));
    await user.click(within(screen.getByRole("navigation", { name: "Sisällys" })).getByRole("button", { name: /^App. circulatorius/ }));
    expect(select("App. circulatorius").value).toBe("suppea");
  });
});

describe("käsitellyn lohkon merkki: tarkistettavaksi ja takaisin", () => {
  it("merkin napautus merkitsee tarkistettavaksi, ja uusi napautus tarkistetuksi", async () => {
    const user = await open("App. nervosum");
    const block = row("Tajunta ja orientaatio");
    expect(within(block).queryByRole("button", { name: /Merkitse tarkist/ })).toBeNull(); // käsittelemättömällä ei ole painiketta
    const missingBefore = Number(within(screen.getByRole("navigation", { name: "Sisällys" })).getByRole("button", { name: /^App\. nervosum/ }).querySelector(".toc-missing")?.textContent);

    await user.click(within(block).getByRole("button", { name: "Normaali" }));
    const mark = within(block).getByRole("button", { name: "Merkitse tarkistettavaksi" });
    expect(mark.getAttribute("aria-pressed")).toBe("false");
    await user.click(mark);

    const flagged = within(row("Tajunta ja orientaatio")).getByRole("button", { name: "Merkitse tarkistetuksi" });
    expect(flagged.getAttribute("aria-pressed")).toBe("true");
    expect(within(row("Tajunta ja orientaatio")).queryByText("Tarkistettava")).toBeNull(); // ei erillistä tekstimerkintää
    // sisältö (normaaliteksti) ja Normaali-valinta näkyvät edelleen
    expect(within(row("Tajunta ja orientaatio")).getByText(/Tajunta normaali/)).toBeTruthy();
    expect(within(row("Tajunta ja orientaatio")).getByRole("button", { name: "Normaali" }).getAttribute("aria-pressed")).toBe("true");
    await waitFor(async () => expect((await saved()).blocks["nykytila.nervosum.tajunta"]).toMatchObject({ finding: "normal", review: true }));
    const toc = within(screen.getByRole("navigation", { name: "Sisällys" })).getByRole("button", { name: /^App\. nervosum/ });
    expect(Number(toc.querySelector(".toc-missing")?.textContent)).toBe(missingBefore); // käsitelty ja merkitty -> sama kuin ennen käsittelyä

    await user.click(screen.getByRole("button", { name: /Merkitse valmiiksi/ }));
    const dlg = await screen.findByRole("dialog", { name: "Merkitse valmiiksi" });
    expect(within(dlg).getByRole("button", { name: /Tajunta ja orientaatio/ })).toBeTruthy(); // tarkistettava lohko on puuttuvien luettelossa
    await user.click(within(dlg).getByRole("button", { name: "Jatka täyttöä" }));

    await user.click(within(row("Tajunta ja orientaatio")).getByRole("button", { name: "Merkitse tarkistetuksi" }));
    expect(within(row("Tajunta ja orientaatio")).getByText(/Tajunta normaali/)).toBeTruthy();
    const done = within(row("Tajunta ja orientaatio")).getByRole("button", { name: "Merkitse tarkistettavaksi" });
    expect(done.getAttribute("aria-pressed")).toBe("false");
    expect(within(row("Tajunta ja orientaatio")).queryByText("Tarkistettava")).toBeNull();
    await waitFor(async () => expect((await saved()).blocks["nykytila.nervosum.tajunta"]?.review).toBeUndefined());
  });
});

describe("kumoa ja tee uudelleen tekstikentissä (GEN-10)", () => {
  const undoBtn = () => screen.queryByRole("button", { name: "Kumoa kirjoitus" });
  const redoBtn = () => screen.queryByRole("button", { name: "Tee uudelleen" });

  it("painikkeet ovat tekstikentän alla ja näkyvät vain tekstieditorin ollessa auki; pikanäppäimet kerrotaan vihjeessä", async () => {
    const user = await open();
    expect(undoBtn()).toBeNull();
    const r = row("Yleisoireet");
    await user.click(within(r).getByRole("button", { name: /Muokkaa tekstiä/ }));
    expect(within(r).getByRole("textbox")).toBe(document.activeElement);
    expect(within(r).getByRole("button", { name: "Kumoa kirjoitus" }).getAttribute("title")).toBe("Kumoa (Ctrl+Z)");
    expect(within(r).getByRole("button", { name: "Tee uudelleen" }).getAttribute("title")).toBe("Tee uudelleen (Ctrl+Y)");
    expect(within(r).getByRole("button", { name: "Valmis" }).getAttribute("title")).toBe("Tallenna teksti (Ctrl+Enter)");
    expect(within(r).getByRole("button", { name: "Peru" }).getAttribute("title")).toBe("Peru muokkaus (Esc)");
    expect(within(r).queryByText(/Ctrl+Enter tallentaa/)).toBeNull(); // ohjetekstiä ei näytetä
    await user.click(within(r).getByRole("button", { name: "Peru" }));
    expect(undoBtn()).toBeNull();
  });

  it("luonnoksen kumoa ja tee uudelleen: painike ja Ctrl+Z / Ctrl+Y, kenttä pysyy aktiivisena", async () => {
    const user = await open();
    const r = row("Yleisoireet");
    await user.click(within(r).getByRole("button", { name: /Muokkaa tekstiä/ }));
    const ta = within(r).getByRole("textbox") as HTMLTextAreaElement;
    expect((undoBtn() as HTMLButtonElement).disabled).toBe(true);
    await user.type(ta, "Väsymystä.");
    expect((undoBtn() as HTMLButtonElement).disabled).toBe(false);
    await user.click(undoBtn()!); // nopea kirjoitus on yksi askel
    expect(ta.value).toBe("");
    expect(ta).toBe(document.activeElement);
    await user.click(redoBtn()!);
    expect(ta.value).toBe("Väsymystä.");
    await user.keyboard("{Control>}z{/Control}");
    expect(ta.value).toBe("");
    await user.keyboard("{Control>}y{/Control}");
    expect(ta.value).toBe("Väsymystä.");
  });

  it("luonnoksen uusi muutos kumoamisen jälkeen tyhjentää tee uudelleen -historian", async () => {
    const user = await open();
    const r = row("Yleisoireet");
    await user.click(within(r).getByRole("button", { name: /Muokkaa tekstiä/ }));
    const ta = within(r).getByRole("textbox") as HTMLTextAreaElement;
    await user.type(ta, "a");
    await user.click(undoBtn()!);
    expect(ta.value).toBe("");
    expect((redoBtn() as HTMLButtonElement).disabled).toBe(false);
    await user.type(ta, "b");
    expect((redoBtn() as HTMLButtonElement).disabled).toBe(true);
  });

  it("kertomuksen muutokset: kumoa palauttaa lohkon tilan, historia on enintään 20 askelta", async () => {
    const user = await open("App. nervosum");
    const normal = () => within(row("Tajunta ja orientaatio")).getByRole("button", { name: "Normaali" });
    for (let i = 0; i < 25; i++) await user.click(normal()); // 25 muutosta: normaali päällä, kun luku on pariton
    expect(normal().getAttribute("aria-pressed")).toBe("true");
    const toc = screen.getByRole("navigation", { name: "Sisällys" });
    await user.click(within(toc).getByRole("button", { name: /^Tulosyy/ }));
    await user.click(within(row("Tulosyy")).getByRole("button", { name: /Kysely/ }));
    const box = within(await screen.findByRole("complementary")).getByRole("combobox", { name: "Tulosyy: haku" });
    await user.click(box); // tekstikenttä aktiivinen → Ctrl+Z kumoaa kertomuksen muutoksia
    for (let i = 0; i < 30; i++) await user.keyboard("{Control>}z{/Control}"); // yli 20: ylimääräiset eivät tee mitään
    await user.click(within(toc).getByRole("button", { name: /^App. nervosum/ }));
    // 25 muutoksen jälkeen 20 kumottu: jäljellä viisi, joten tila on pariton → normaali päällä
    expect(normal().getAttribute("aria-pressed")).toBe("true");
  });
});

describe("pikahaku (NOP-17)", () => {
  const search = () => screen.getByRole("searchbox", { name: "Hae kysymystä" });

  it("haku löytää lohkon otsikolla ja vie osioon; kyselyllinen lohko avaa kyselyn", async () => {
    const user = await open();
    await user.type(search(), "tajunta");
    const list = screen.getByRole("listbox", { name: "Hakutulokset" });
    const opt = within(list).getByRole("option", { name: /Tajunta ja orientaatio/ });
    expect(opt.textContent).toContain("App. nervosum");
    await user.click(opt);
    expect(row("Tajunta ja orientaatio")).toBeTruthy(); // osio vaihtui
    expect((search() as HTMLInputElement).value).toBe(""); // haku tyhjenee
    expect(within(screen.getByRole("navigation", { name: "Sisällys" })).queryByRole("listbox")).toBeNull();
  });

  it("haku löytää myös kysymyksen tai vaihtoehdon nimellä ja näyttää osuman", async () => {
    const user = await open();
    await user.type(search(), "rintakipu");
    const list = screen.getByRole("listbox", { name: "Hakutulokset" });
    const opt = within(list).getAllByRole("option")[0]!;
    expect(opt.textContent).toContain("Tulosyy");
    await user.click(opt);
    expect(await screen.findByRole("complementary")).toBeTruthy(); // kyselypaneeli avautui
  });

  it("ei tuloksia, Enter valitsee, Esc tyhjentää, Ctrl+K kohdistaa haun", async () => {
    const user = await open();
    await user.type(search(), "xyzxyz");
    expect(screen.getByText("Ei hakutuloksia")).toBeTruthy();
    await user.keyboard("{Escape}");
    expect((search() as HTMLInputElement).value).toBe("");
    (document.activeElement as HTMLElement).blur();
    await user.keyboard("{Control>}k{/Control}");
    expect(search()).toBe(document.activeElement);
    await user.type(search(), "tajunta{Enter}");
    expect(row("Tajunta ja orientaatio")).toBeTruthy();
  });

  it("useampi hakusana rajaa tuloksia (kaikkien on löydyttävä)", async () => {
    const user = await open();
    await user.type(search(), "tajunta orientaatio");
    expect(within(screen.getByRole("listbox", { name: "Hakutulokset" })).getAllByRole("option").length).toBeGreaterThan(0);
    await user.clear(search());
    await user.type(search(), "tajunta zzz");
    expect(screen.getByText("Ei hakutuloksia")).toBeTruthy();
  });
});

describe("pitkä ohje (lisätiedot)", () => {
  it("katkeava ohje avautuu napautuksella popupiin, jossa on koko teksti", async () => {
    const user = await open("Tulosyy");
    const r = row("Tulosyy");
    const more = within(r).getByRole("button", { name: "Näytä koko ohje: Tulosyy" });
    await user.click(more);
    const dlg = screen.getByRole("dialog", { name: "Tulosyy" });
    expect(within(dlg).getByText(/ei päivämääriä/)).toBeTruthy();
    expect(screen.getByText(/Miksi ja mistä potilas tulee/, { selector: ".hint-full" })).toBeTruthy();
    await user.click(within(dlg).getByRole("button", { name: "Sulje" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("vain pitkä ohje on painike; lyhyt ohje pysyy tavallisena tekstinä", async () => {
    await open("Tulosyy");
    const buttons = screen.getAllByRole("button", { name: /^Näytä koko ohje/ });
    expect(buttons.every((b) => (b.textContent ?? "").length > 160)).toBe(true);
    const plain = Array.from(document.querySelectorAll("div.hint.clamp3:not(.hint-more)"));
    expect(plain.every((d) => (d.textContent ?? "").length <= 160)).toBe(true);
  });
});

describe("pitkä ohje: toimii, vaikka mittaus on vanhentunut", () => {
  it("napautus avaa popupin ja Enter-näppäin avaa sen näppäimistöllä", async () => {
    const user = await open("Tulosyy");
    const hint = within(row("Tulosyy")).getByRole("button", { name: "Näytä koko ohje: Tulosyy" });
    hint.focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("dialog", { name: "Tulosyy" })).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
