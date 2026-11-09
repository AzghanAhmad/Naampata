/**
 * Open Location Code encoder (open-source algorithm, Apache 2.0), written locally so no Google service is
 * called to make a plus code (ML 6.5.3). Ten digits mark a square about 14 m wide (ML 3.1.3).
 */
const ALPHABET = "23456789CFGHJMPQRVWX";
// Cell sizes of the five digit pairs in 1/8000 degree: 20°, 1°, 0.05°, 0.0025°, 0.000125°.
const STEPS = [160000, 8000, 400, 20, 1];

export function encodePlusCode(lat: number, lng: number): string {
  let latUnits = Math.floor((Math.min(90 - 1e-7, Math.max(-90, lat)) + 90) * 8000 + 1e-6);
  let lngUnits = Math.floor((((lng + 180) % 360) + 360) % 360 * 8000 + 1e-6);
  let code = "";
  for (const s of STEPS) {
    const a = Math.floor(latUnits / s);
    const b = Math.floor(lngUnits / s);
    latUnits -= a * s;
    lngUnits -= b * s;
    code += ALPHABET[a] + ALPHABET[b];
  }
  return `${code.slice(0, 8)}+${code.slice(8)}`;
}
