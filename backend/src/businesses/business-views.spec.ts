import { toPublicView, toOwnerView } from "./business-views";

const base = (modes: string[]): any => ({
  id: "b", slug: "syam-cafe-ab12", plan: "FREE", category: null, hours: [], media: [], languages: [], products: [], serviceArea: null,
  operatingModes: modes, contactPhone: null, whatsapp: null,
  location: { countryCode: "PK", cityId: "c1", cityName: "Lahore", area: "Gulberg", street: "12 Secret Lane", landmark: "Near the blue gate", showStreetPublicly: true, latitude: 31.5204, longitude: 74.3587, plusCode: "8J2M2FXX+XX" },
});
const near = () => ({ lat: 31.5215, lng: 74.3601 }); // the shown point, not the pin

describe("toPublicView: home-based address (BL 4.4.6, 4.4.7)", () => {
  it("never returns street, landmark, plus code or the exact pin for a home-based listing, even when it also ticked Physical", () => {
    for (const modes of [["HOME_BASED"], ["HOME_BASED", "PHYSICAL"]]) {
      const v: any = toPublicView(base(modes), near);
      expect(v.location.street).toBeNull();
      expect(v.location.landmark).toBeNull();
      expect(v.location.plusCode).toBeNull();
      expect(v.location.area).toBe("Gulberg");
      expect(v.location.cityName).toBe("Lahore");
      expect([v.location.latitude, v.location.longitude]).toEqual([31.5215, 74.3601]);
      expect(JSON.stringify(v)).not.toContain("Secret Lane");
      expect(JSON.stringify(v)).not.toContain("31.5204");
    }
  });
  it("returns no pin at all for a home-based listing when no shown point exists", () => {
    const v: any = toPublicView(base(["HOME_BASED"]), () => null);
    expect(v.location.latitude).toBeNull();
    expect(v.location.longitude).toBeNull();
  });
  it("still shows the street of a physical listing that switched it on", () => {
    const v: any = toPublicView(base(["PHYSICAL"]), () => ({ lat: 31.5204, lng: 74.3587 }));
    expect(v.location.street).toBe("12 Secret Lane");
    expect(v.location.plusCode).toBe("8J2M2FXX+XX");
  });
  it("owner view keeps the full address", () => {
    const o: any = toOwnerView(base(["HOME_BASED"]), "OWNER");
    expect(o.location.street).toBe("12 Secret Lane");
  });
});
