import { describe, expect, it } from "vitest";
import { buildPostalAddress } from "./structured-data";

describe("buildPostalAddress", () => {
  it("splits a rural address; region doubles as locality when there is none", () => {
    expect(buildPostalAddress("Aizstrauti, Dobeles novads, LV-3721", "Dobeles novads", "LV")).toEqual({
      "@type": "PostalAddress",
      streetAddress: "Aizstrauti",
      addressLocality: "Dobeles novads",
      addressRegion: "Dobeles novads",
      postalCode: "LV-3721",
      addressCountry: "LV",
    });
  });
  it("keeps a pagasts as the locality and drops the country name", () => {
    expect(buildPostalAddress("Aizstrauti, Vītiņu pagasts, Dobeles novads, LV-3721, Latvija", "Dobeles novads", "LV")).toEqual({
      "@type": "PostalAddress",
      streetAddress: "Aizstrauti",
      addressLocality: "Vītiņu pagasts",
      addressRegion: "Dobeles novads",
      postalCode: "LV-3721",
      addressCountry: "LV",
    });
  });
  it("handles a city address", () => {
    expect(buildPostalAddress("Augļu iela 2, Rīga, LV-1002, Latvija", "Rīga", "LV")).toMatchObject({
      streetAddress: "Augļu iela 2",
      addressLocality: "Rīga",
      postalCode: "LV-1002",
    });
  });
  it("works without a region and returns null for no address", () => {
    expect(buildPostalAddress("Lauku iela 5, Tukums", null, null)).toEqual({
      "@type": "PostalAddress",
      streetAddress: "Lauku iela 5",
      addressLocality: "Tukums",
      addressCountry: "LV",
    });
    expect(buildPostalAddress(null, "Rīga", "LV")).toBeNull();
    expect(buildPostalAddress("  ", null, null)).toBeNull();
  });
});
