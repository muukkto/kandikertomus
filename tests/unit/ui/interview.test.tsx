// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Editor } from "../../../src/ui/editor/Editor";
import { harness, type Harness } from "./harness";

// Haastattelunäkymä (NOP-16): sama sisältö kuin tekstinäkymässä, pohjan järjestyksessä.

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

const open = async () => {
  const user = userEvent.setup();
  render(h.wrap(<Editor id={h.rec.id} />));
  await screen.findByRole("navigation", { name: "Sisällys" });
  return user;
};
const toInterview = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole("button", { name: "Haastattelu" }));
  await screen.findByRole("navigation", { name: "Haastattelun vaiheet" });
};
const row = (label: string) => screen.getByRole("group", { name: label });
const saved = async () => (await h.repo.get(h.rec.id))!;

describe("haastattelunäkymä (NOP-16)", () => {
  it("kytkin vaihtaa näkymää: haastattelussa ei sisällysluetteloa eikä paneelia, takaisin tekstiin palaa sisällys", async () => {
    const user = await open();
    expect(screen.getByRole("button", { name: "Teksti" }).getAttribute("aria-pressed")).toBe("true");
    await toInterview(user);
    expect(screen.getByRole("button", { name: "Haastattelu" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByRole("navigation", { name: "Sisällys" })).toBeNull();
    expect(screen.queryByRole("complementary")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Teksti" }));
    expect(await screen.findByRole("navigation", { name: "Sisällys" })).toBeTruthy();
  });

  it("vaiheet ovat pohjan järjestyksessä, ja listaamattomat lohkot (suunnitelma, lääkelista) puuttuvat", async () => {
    const user = await open();
    await toInterview(user);
    const nav = screen.getByRole("navigation", { name: "Haastattelun vaiheet" });
    expect(within(nav).getAllByRole("button").map((b) => b.textContent?.replace(/\d+$/, ""))).toEqual([
      "Perustiedot ja pääoire",
      "Oirekysely",
      "Esitiedot",
      "Tutkimustulokset ja hoito",
      "Alkutarkastelu ja mittaukset",
      "Tajunta ja aivohermot",
      "Kaula ja yläraajat",
      "Rintakehä ja sydän",
      "Vatsa",
      "Raajat: verenkierto, hermosto ja tuki",
      "Lopuksi: ylös nousten tai käännettynä",
    ]);
    expect(screen.getByRole("region", { name: "Vatsa" })).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Työdiagnoosit" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Per os -lääkkeet" })).toBeNull();
    // lohko näkyy vaiheessaan, ei osionsa mukaan: sydämen auskultaatio on "Rintakehä ja sydän" -vaiheessa
    expect(within(screen.getByRole("region", { name: "Rintakehä ja sydän" })).getByRole("group", { name: "Sydämen auskultaatio" })).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Perustiedot ja pääoire" })).queryByRole("group", { name: "Sydämen auskultaatio" })).toBeNull();
  });

  it("kysely on kortissa auki ja vastaus tallentuu samaan paikkaan kuin paneelissa; Normaali toimii kortista", async () => {
    const user = await open();
    await toInterview(user);
    // kysely suoraan kortissa ilman Kysely-painiketta
    const card = row("Tulosyy");
    expect(within(card).queryByRole("button", { name: /Kysely/ })).toBeNull();
    const box = within(card).getByRole("combobox", { name: "Tulosyy: haku" });
    await user.click(box);
    await user.type(box, "rintak");
    await user.click(await within(card).findByRole("option", { name: "Rintakipu" }));
    await waitFor(async () => expect(Object.values((await saved()).answers)).toContainEqual(["rintakipu"]));
    // Normaali-painike kortissa
    const normal = within(row("Sydämen auskultaatio")).getAllByRole("button", { name: "Normaali" })[0]!; // lohkon Normaali; alalöydöksillä on omansa
    await user.click(normal);
    expect(normal.getAttribute("aria-pressed")).toBe("true");
    await waitFor(async () => expect((await saved()).blocks["nykytila.circulatorius.sydan_auskultaatio"]?.finding).toBe("normal"));
  });

  it("sääntö laajentaa sydänstatuksen haastattelussakin, ja laajuuden voi vaihtaa hammasratas-painikkeen popupista", async () => {
    const user = await open();
    await toInterview(user);
    const heart = () => screen.getByRole("region", { name: "Rintakehä ja sydän" });
    expect(within(heart()).queryByRole("group", { name: "Sydämen palpaatio" })).toBeNull(); // suppea
    const card = row("Tulosyy");
    const box = within(card).getByRole("combobox", { name: "Tulosyy: haku" });
    await user.click(box);
    await user.type(box, "rintak");
    await user.click(await within(card).findByRole("option", { name: "Rintakipu" }));
    await waitFor(() => expect(within(heart()).getByRole("group", { name: "Sydämen palpaatio" })).toBeTruthy()); // sääntö valitsi laajan
    // vaiheissa ei ole omia laajuusvalintoja; kaikki valinnat ovat yhdessä popupissa
    expect(screen.queryByRole("combobox", { name: /^Laajuus:/ })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Laajuudet" }));
    const dlg = screen.getByRole("dialog", { name: "Laajuudet" });
    const names = within(dlg).getAllByRole("combobox").map((c) => c.getAttribute("aria-label"));
    expect(new Set(names).size).toBe(names.length); // jokainen osio vain kerran
    expect(names).toEqual(expect.arrayContaining(["Laajuus: App. circulatorius", "Laajuus: App. nervosum", "Laajuus: Status universalis", "Laajuus: App. digestorius", "Laajuus: App. respiratorius"]));
    expect(within(dlg).getByText("Valittu tulosyyn perusteella")).toBeTruthy(); // sydän valittiin säännöllä
    const sel = within(dlg).getByRole("combobox", { name: "Laajuus: App. circulatorius" }) as HTMLSelectElement;
    expect(sel.value).toBe("laaja");
    await user.selectOptions(sel, "suppea");
    await user.click(within(dlg).getByRole("button", { name: "Sulje" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(within(heart()).queryByRole("group", { name: "Sydämen palpaatio" })).toBeNull());
    await waitFor(async () => expect((await saved()).sections?.["nykytila.circulatorius"]?.variant).toBe("suppea"));
  });

  it("vaiheen puuttuvien määrä päivittyy ja vastaa tekstinäkymän laskuria", async () => {
    const user = await open();
    await toInterview(user);
    const nav = screen.getByRole("navigation", { name: "Haastattelun vaiheet" });
    const chip = () => within(nav).getByRole("button", { name: /^Vatsa/ });
    const before = Number(chip().textContent!.replace(/\D/g, ""));
    expect(before).toBeGreaterThan(0);
    await user.click(within(row("Vatsan inspektio")).getByRole("button", { name: "Normaali" }));
    expect(Number(chip().textContent!.replace(/\D/g, ""))).toBe(before - 1);
  });

  it("kortissa näkyy lohkon osio, ja saman osion lohkot ovat eri vaiheissa tutkimuksen mukaan", async () => {
    const user = await open();
    await toInterview(user);
    const aus = row("Sydämen auskultaatio");
    expect(aus.querySelector(".block-section")?.textContent).toBeTruthy();
    expect(screen.getByRole("region", { name: "Alkutarkastelu ja mittaukset" }).contains(row("Pulssi"))).toBe(true);
    expect(screen.getByRole("region", { name: "Tajunta ja aivohermot" }).contains(row("Aivohermot"))).toBe(true);
    expect(screen.getByRole("region", { name: "Rintakehä ja sydän" }).contains(aus)).toBe(true);
  });

  it("pikahaku hakee vain haastattelun lohkoista", async () => {
    const user = await open();
    await toInterview(user);
    const search = screen.getByRole("searchbox", { name: "Hae kysymystä" });
    await user.type(search, "yhteenveto");
    expect(screen.getByText("Ei hakutuloksia")).toBeTruthy(); // suunnitelma ei ole haastattelussa
    await user.clear(search);
    await user.type(search, "suolistoäänet");
    await user.click(within(screen.getByRole("listbox", { name: "Hakutulokset" })).getByRole("option", { name: /Suolistoäänet/ }));
    expect((search as HTMLInputElement).value).toBe("");
    expect(screen.queryByRole("complementary")).toBeNull(); // paneeli ei avaudu
  });

  it("näkymän valinta muistetaan istunnossa", async () => {
    const user = await open();
    await toInterview(user);
    await waitFor(async () => expect((await h.db.get("meta", "istunto")) as { view?: string }).toMatchObject({ view: "haastattelu" }));
    cleanup();
    await open();
    expect(await screen.findByRole("navigation", { name: "Haastattelun vaiheet" })).toBeTruthy();
  });
});

describe("tallentamaton teksti ja näkymän vaihto", () => {
  it("tekstiluonnos säilyy, kun näkymää vaihdetaan kesken muokkauksen, ja Valmis tallentaa sen", async () => {
    const user = await open();
    await user.click(within(row("Taudinkulku")).getByRole("button", { name: /Muokkaa tekstiä/ }));
    await user.type(within(row("Taudinkulku")).getByRole("textbox"), "Oireet alkoivat eilen.");
    await toInterview(user); // vaihto kesken muokkauksen
    const box = within(row("Taudinkulku")).getByRole("textbox") as HTMLTextAreaElement;
    expect(box.value).toBe("Oireet alkoivat eilen.");
    await user.click(screen.getByRole("button", { name: "Teksti" })); // ja takaisin
    expect((within(row("Taudinkulku")).getByRole("textbox") as HTMLTextAreaElement).value).toBe("Oireet alkoivat eilen.");
    await user.click(screen.getByRole("button", { name: "Haastattelu" }));
    await user.click(within(row("Taudinkulku")).getByRole("button", { name: "Valmis" }));
    await waitFor(async () => expect(JSON.stringify((await saved()).blocks["anamneesi.nykysairaus.kulku"])).toContain("Oireet alkoivat eilen."));
  });

  it("Peru hylkää luonnoksen eikä se palaa näkymän vaihdossa", async () => {
    const user = await open();
    await user.click(within(row("Taudinkulku")).getByRole("button", { name: /Muokkaa tekstiä/ }));
    await user.type(within(row("Taudinkulku")).getByRole("textbox"), "Hylättävä.");
    await user.click(within(row("Taudinkulku")).getByRole("button", { name: "Peru" }));
    await toInterview(user);
    expect(within(row("Taudinkulku")).queryByRole("textbox")).toBeNull();
    expect(row("Taudinkulku").textContent).not.toContain("Hylättävä.");
  });

  it("tekstiä muokattaessa kortin kysely on piilossa, jottei vastaus ja luonnos mene ristiin", async () => {
    const user = await open();
    await toInterview(user);
    expect(within(row("Yleisoireet")).getByText("Kuume")).toBeTruthy();
    await user.click(within(row("Yleisoireet")).getByRole("button", { name: /Muokkaa tekstiä/ }));
    expect(within(row("Yleisoireet")).queryByText("Kuume")).toBeNull();
    await user.click(within(row("Yleisoireet")).getByRole("button", { name: "Peru" }));
    expect(within(row("Yleisoireet")).getByText("Kuume")).toBeTruthy();
  });

  it("merkinnät ja vastaukset säilyvät vaihdettaessa näkymää edestakaisin", async () => {
    const user = await open();
    await toInterview(user);
    await user.click(within(row("Vatsan inspektio")).getAllByRole("button", { name: "Normaali" })[0]!);
    await user.click(within(row("Yleisoireet")).getAllByRole("button", { name: "Kyllä" })[0]!); // Kuume: kyllä
    for (let i = 0; i < 3; i++) {
      await user.click(screen.getByRole("button", { name: "Teksti" }));
      await user.click(screen.getByRole("button", { name: "Haastattelu" }));
    }
    expect(within(row("Vatsan inspektio")).getAllByRole("button", { name: "Normaali" })[0]!.getAttribute("aria-pressed")).toBe("true");
    expect(within(row("Yleisoireet")).getAllByRole("button", { name: "Kyllä" })[0]!.getAttribute("aria-pressed")).toBe("true");
    await waitFor(async () => {
      const r = await saved();
      expect(r.blocks["nykytila.digestorius.inspektio"]?.finding).toBe("normal");
      expect(r.answers["anamneesi.nykysairaus.yleisoireet.kuume"]).toBe("yes");
    });
  });
});

describe("pohja ilman haastattelua", () => {
  it("kytkintä ei näytetä", async () => {
    const rec = { ...h.rec, resolvedTemplate: { ...h.rec.resolvedTemplate, interview: undefined } };
    await h.repo.put(rec);
    await open();
    expect(screen.queryByRole("button", { name: "Haastattelu" })).toBeNull();
  });
});

describe("piirrettävä kuva (KEN-20)", () => {
  const key = "nykytila.circulatorius.sydan_auskultaatio.kuva";
  const draw = async (user: ReturnType<typeof userEvent.setup>, pad: Element, from: [number, number], to: [number, number]) => {
    await user.pointer([
      { keys: "[MouseLeft>]", target: pad, coords: { clientX: from[0], clientY: from[1] } },
      { target: pad, coords: { clientX: to[0], clientY: to[1] } },
      { keys: "[/MouseLeft]", target: pad, coords: { clientX: to[0], clientY: to[1] } },
    ]);
  };

  it("kortissa on piirtoalue; piirto tallentuu vastaukseksi, kumoa ja tyhjennä poistavat viivoja", async () => {
    const user = await open();
    await toInterview(user);
    const card = row("Sydämen auskultaatio");
    const pad = within(card).getByRole("img", { name: "Kuva: piirtoalue" });
    await draw(user, pad, [30, 40], [40, 50]);
    await user.pointer([{ keys: "[MouseLeft]", target: pad, coords: { clientX: 70, clientY: 20 } }]); // yksi napautus = piste
    await waitFor(async () => expect((await saved()).answers[key]).toEqual([[30, 40, 40, 50], [70, 20]]));
    expect(pad.querySelectorAll(".figure-marks polyline")).toHaveLength(1);
    expect(pad.querySelectorAll(".figure-marks circle")).toHaveLength(1);

    await user.click(within(card).getByRole("button", { name: /Kumoa viimeisin viiva/ }));
    await waitFor(async () => expect((await saved()).answers[key]).toEqual([[30, 40, 40, 50]]));
    await user.click(within(card).getByRole("button", { name: /Tyhjennä kuva/ }));
    await waitFor(async () => expect((await saved()).answers[key]).toBeUndefined());
    expect((within(card).getByRole("button", { name: /Tyhjennä kuva/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("kuva täyttää lohkon, ja viivat säilyvät, kun näkymä vaihdetaan", async () => {
    const user = await open();
    await toInterview(user);
    const pad = within(row("Sydämen auskultaatio")).getByRole("img", { name: "Kuva: piirtoalue" });
    await draw(user, pad, [10, 10], [20, 30]);
    await waitFor(async () => expect((await saved()).answers[key]).toEqual([[10, 10, 20, 30]]));
    await user.click(screen.getByRole("button", { name: "Teksti" }));
    await screen.findByRole("navigation", { name: "Sisällys" });
    await toInterview(user);
    const again = within(row("Sydämen auskultaatio")).getByRole("img", { name: "Kuva: piirtoalue" });
    expect(again.querySelectorAll(".figure-marks polyline")).toHaveLength(1);
  });
});
