import { byPopulationDesc, districtKey, normalizeName, parseAdmin1, parseAdmin2, parseCities, parseCountryInfo, searchNames } from "./geonames-parse";

const T = "\t";

describe("GeoNames parsers", () => {
  it("reads countryInfo.txt, skipping comments", () => {
    const text = ["# header", ["PK", "PAK", "586", "PK", "Pakistan", "Islamabad", "803940", "212742631", "AS", ".pk", "PKR", "Rupee", "92", "", "", "ur,en-PK", "1168579"].join(T)].join("\n");
    expect(parseCountryInfo(text)).toEqual([{ code: "PK", name: "Pakistan", geonameId: 1168579, population: 212742631 }]);
  });

  it("reads admin1CodesASCII.txt (region per admin1 code)", () => {
    const text = `PK.04${T}Punjab${T}Punjab${T}1168700\nPK.05${T}Sindh${T}Sindh${T}1164551\nbad line`;
    expect(parseAdmin1(text)).toEqual([
      { countryCode: "PK", admin1Code: "04", name: "Punjab", asciiName: "Punjab", geonameId: 1168700 },
      { countryCode: "PK", admin1Code: "05", name: "Sindh", asciiName: "Sindh", geonameId: 1164551 },
    ]);
  });

  it("reads admin2Codes.txt district names", () => {
    const rows = parseAdmin2(`PK.04.7289${T}Gujranwala District${T}Gujranwala District${T}1176615`);
    expect(rows[0]).toMatchObject({ countryCode: "PK", admin1Code: "04", admin2Code: "7289", name: "Gujranwala District" });
    expect(districtKey("PK", "04", "7289")).toBe("PK.04.7289");
  });

  it("reads cities1000.txt with region code, population and alternate names", () => {
    const line = ["1177007", "Gujranwala", "Gujranwala", "Gujranwala,Gujrānwāla,گوجرانوالہ", "32.15567", "74.18705", "P", "PPLA2", "PK", "", "04", "7289", "", "", "2027001", "", "226", "Asia/Karachi", "2020-01-01"].join(T);
    const [c] = parseCities(line);
    expect(c).toMatchObject({ geonameId: 1177007, name: "Gujranwala", countryCode: "PK", admin1Code: "04", admin2Code: "7289", population: 2027001, timeZone: "Asia/Karachi" });
    expect(c.latitude).toBeCloseTo(32.15567);
    expect(c.alternateNames).toHaveLength(3);
  });

  it("drops rows without coordinates or id", () => {
    expect(parseCities(["", "X", "X", "", "", "", "P", "", "PK"].join(T))).toEqual([]);
  });

  it("normalises names for matching and trims search names", () => {
    expect(normalizeName("  Gujrānwāla ")).toBe("gujranwala");
    expect(searchNames({ name: "Karachi", asciiName: "Karachi", alternateNames: ["Karachi", "Karāchi", "KHI"] })).toBe("Karāchi,KHI");
  });

  it("orders the most populous city first", () => {
    const rows = [{ name: "B", population: 5 }, { name: "A", population: 90 }, { name: "C", population: 5 }];
    expect(rows.sort(byPopulationDesc).map((r) => r.name)).toEqual(["A", "B", "C"]);
  });
});
