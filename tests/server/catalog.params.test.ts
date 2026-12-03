import { describe, expect, it } from "vitest";
import {
  catalogQueryString,
  parseCatalogParams,
} from "@/server/events/schemas";

const sp = (s: string) => new URLSearchParams(s);

describe("parseCatalogParams", () => {
  it("reads repeated categories, free and sort", () => {
    expect(parseCatalogParams(sp("?cat=a&cat=b&free=1&sort=cheapest"))).toEqual(
      { categoryIds: ["a", "b"], freeOnly: true, sort: "cheapest" },
    );
  });

  it("reads every filter", () => {
    expect(
      parseCatalogParams(
        sp(
          "when=weekend&city=Київ&format=online&min=50&max=300&seats=1&q=йога",
        ),
      ),
    ).toEqual({
      when: "weekend",
      city: "Київ",
      format: "ONLINE",
      priceMin: 50,
      priceMax: 300,
      hasSeats: true,
      q: "йога",
    });
  });

  it("drops garbage without throwing", () => {
    expect(
      parseCatalogParams(
        sp(
          "when=tomorrow&format=moon&min=abc&max=-5&sort=random&free=yes&cat=&city=%20",
        ),
      ),
    ).toEqual({});
  });

  it("round-trips through catalogQueryString", () => {
    const f = parseCatalogParams(
      sp("cat=a&cat=b&when=week&free=1&sort=cheapest"),
    );
    expect(parseCatalogParams(sp(catalogQueryString(f)))).toEqual(f);
  });
});
