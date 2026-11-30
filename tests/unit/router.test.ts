import { describe, expect, it } from "vitest";
import { href, parseHash } from "../../src/lib/router";

describe("hash-navigointi", () => {
  it("tunnistaa näkymät", () => {
    expect(parseHash("")).toEqual({ view: "koti" });
    expect(parseHash("#/kertomus/abc")).toEqual({ view: "kertomus", id: "abc" });
    expect(parseHash("#/esikatselu/a%20b")).toEqual({ view: "esikatselu", id: "a b" });
    expect(parseHash("#/tuntematon")).toEqual({ view: "koti" });
  });
  it("muodostaa osoitteet", () => {
    expect(href({ view: "kertomus", id: "a b" })).toBe("#/kertomus/a%20b");
  });
});
