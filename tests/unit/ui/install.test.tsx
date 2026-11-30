// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installKind, isSnoozed, snooze } from "../../../src/lib/install";
import { Home } from "../../../src/ui/Home";
import { harness } from "./harness";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1";
const DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36";
const base = { userAgent: DESKTOP, maxTouchPoints: 0, standalone: false, hasPrompt: false };

describe("asennuskehotus: milloin näytetään (TAL-03)", () => {
  it("iPhonella ja iPadilla ohje, koska Safari ei tarjoa asennuspainiketta", () => {
    expect(installKind({ ...base, userAgent: IPHONE })).toBe("ios");
    expect(installKind({ ...base, userAgent: DESKTOP, platform: "MacIntel", maxTouchPoints: 5 })).toBe("ios"); // iPadOS esiintyy Macina
    expect(installKind({ ...base, userAgent: DESKTOP, platform: "MacIntel", maxTouchPoints: 0 })).toBeNull(); // tavallinen Mac
  });

  it("selaimen asennuspyynnön saatuaan oma Asenna-painike", () => {
    expect(installKind({ ...base, hasPrompt: true })).toBe("prompt");
    expect(installKind({ ...base, userAgent: IPHONE, hasPrompt: true })).toBe("prompt");
  });

  it("ei kehotusta, kun sovellus on jo asennettu eikä muulla alustalla ole mahdollisuutta", () => {
    expect(installKind({ ...base, userAgent: IPHONE, standalone: true })).toBeNull();
    expect(installKind({ ...base, hasPrompt: true, standalone: true })).toBeNull();
    expect(installKind(base)).toBeNull();
  });

  it("ohitus muistetaan 30 päivää", () => {
    localStorage.clear();
    expect(isSnoozed()).toBe(false);
    snooze(1_000_000);
    expect(isSnoozed(1_000_000 + 29 * 86_400_000)).toBe(true);
    expect(isSnoozed(1_000_000 + 31 * 86_400_000)).toBe(false);
  });
});

describe("asennuskehotus kotinäkymässä", () => {
  const ua = vi.spyOn(window.navigator, "userAgent", "get");
  beforeEach(() => {
    localStorage.clear();
    location.hash = "";
  });
  afterEach(() => {
    cleanup();
    ua.mockReturnValue(DESKTOP);
  });

  const show = async () => {
    const h = await harness({ create: false });
    render(h.wrap(<Home />));
    await screen.findByText(/Ei vielä kertomuksia/);
  };

  it("iPhonella näkyy ohje, jota voi lykätä", async () => {
    ua.mockReturnValue(IPHONE);
    await show();
    expect(screen.getByRole("complementary", { name: "Asenna sovellus" }).textContent).toMatch(/Jaa-painiketta ja valitse Lisää Koti-valikkoon/);
    expect(screen.queryByRole("button", { name: "Asenna" })).toBeNull();
    await userEvent.setup().click(screen.getByRole("button", { name: "Ei nyt" }));
    expect(screen.queryByRole("complementary", { name: "Asenna sovellus" })).toBeNull();
    expect(isSnoozed()).toBe(true);
  });

  it("tietokoneella ei näy mitään, ennen kuin selain tarjoaa asennuksen", async () => {
    ua.mockReturnValue(DESKTOP);
    await show();
    expect(screen.queryByRole("complementary", { name: "Asenna sovellus" })).toBeNull();

    const prompt = vi.fn(async () => undefined);
    const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt, userChoice: Promise.resolve({ outcome: "accepted" as const }) });
    act(() => void window.dispatchEvent(event));
    expect(event.defaultPrevented).toBe(true); // selaimen oma kehote estetään, jotta käyttäjälle näytetään oma
    await userEvent.setup().click(await screen.findByRole("button", { name: "Asenna" }));
    expect(prompt).toHaveBeenCalledTimes(1);
    await screen.findByText(/Ei vielä kertomuksia/);
    expect(screen.queryByRole("complementary", { name: "Asenna sovellus" })).toBeNull(); // asennuksen jälkeen kehotus poistuu
  });
});
