/**
 * Reference data for the place picker: ISO 3166-1 countries and major cities with a centre point.
 * Loaded idempotently by `PlacesBootstrapService` (on API start) and by `prisma/seed.ts`; rows that already exist
 * are never overwritten, so names and radii edited in the admin panel survive. Nothing here is geocoded (no Google).
 */

const COUNTRY_LIST = `AF:Afghanistan|AL:Albania|DZ:Algeria|AD:Andorra|AO:Angola|AG:Antigua and Barbuda|AR:Argentina|AM:Armenia|AU:Australia|AT:Austria|AZ:Azerbaijan|BS:Bahamas|BH:Bahrain|BD:Bangladesh|BB:Barbados|BY:Belarus|BE:Belgium|BZ:Belize|BJ:Benin|BT:Bhutan|BO:Bolivia|BA:Bosnia and Herzegovina|BW:Botswana|BR:Brazil|BN:Brunei|BG:Bulgaria|BF:Burkina Faso|BI:Burundi|KH:Cambodia|CM:Cameroon|CA:Canada|CV:Cape Verde|CF:Central African Republic|TD:Chad|CL:Chile|CN:China|CO:Colombia|KM:Comoros|CG:Congo|CD:Democratic Republic of the Congo|CR:Costa Rica|CI:Cote d Ivoire|HR:Croatia|CU:Cuba|CY:Cyprus|CZ:Czechia|DK:Denmark|DJ:Djibouti|DM:Dominica|DO:Dominican Republic|EC:Ecuador|EG:Egypt|SV:El Salvador|GQ:Equatorial Guinea|ER:Eritrea|EE:Estonia|SZ:Eswatini|ET:Ethiopia|FJ:Fiji|FI:Finland|FR:France|GA:Gabon|GM:Gambia|GE:Georgia|DE:Germany|GH:Ghana|GR:Greece|GD:Grenada|GT:Guatemala|GN:Guinea|GW:Guinea-Bissau|GY:Guyana|HT:Haiti|HN:Honduras|HK:Hong Kong|HU:Hungary|IS:Iceland|IN:India|ID:Indonesia|IR:Iran|IQ:Iraq|IE:Ireland|IL:Israel|IT:Italy|JM:Jamaica|JP:Japan|JO:Jordan|KZ:Kazakhstan|KE:Kenya|KI:Kiribati|XK:Kosovo|KW:Kuwait|KG:Kyrgyzstan|LA:Laos|LV:Latvia|LB:Lebanon|LS:Lesotho|LR:Liberia|LY:Libya|LI:Liechtenstein|LT:Lithuania|LU:Luxembourg|MO:Macau|MG:Madagascar|MW:Malawi|MY:Malaysia|MV:Maldives|ML:Mali|MT:Malta|MH:Marshall Islands|MR:Mauritania|MU:Mauritius|MX:Mexico|FM:Micronesia|MD:Moldova|MC:Monaco|MN:Mongolia|ME:Montenegro|MA:Morocco|MZ:Mozambique|MM:Myanmar|NA:Namibia|NR:Nauru|NP:Nepal|NL:Netherlands|NZ:New Zealand|NI:Nicaragua|NE:Niger|NG:Nigeria|KP:North Korea|MK:North Macedonia|NO:Norway|OM:Oman|PK:Pakistan|PW:Palau|PS:Palestine|PA:Panama|PG:Papua New Guinea|PY:Paraguay|PE:Peru|PH:Philippines|PL:Poland|PT:Portugal|PR:Puerto Rico|QA:Qatar|RO:Romania|RU:Russia|RW:Rwanda|KN:Saint Kitts and Nevis|LC:Saint Lucia|VC:Saint Vincent and the Grenadines|WS:Samoa|SM:San Marino|ST:Sao Tome and Principe|SA:Saudi Arabia|SN:Senegal|RS:Serbia|SC:Seychelles|SL:Sierra Leone|SG:Singapore|SK:Slovakia|SI:Slovenia|SB:Solomon Islands|SO:Somalia|ZA:South Africa|KR:South Korea|SS:South Sudan|ES:Spain|LK:Sri Lanka|SD:Sudan|SR:Suriname|SE:Sweden|CH:Switzerland|SY:Syria|TW:Taiwan|TJ:Tajikistan|TZ:Tanzania|TH:Thailand|TL:Timor-Leste|TG:Togo|TO:Tonga|TT:Trinidad and Tobago|TN:Tunisia|TR:Turkey|TM:Turkmenistan|TV:Tuvalu|UG:Uganda|UA:Ukraine|AE:United Arab Emirates|GB:United Kingdom|US:United States|UY:Uruguay|UZ:Uzbekistan|VU:Vanuatu|VA:Vatican City|VE:Venezuela|VN:Vietnam|YE:Yemen|ZM:Zambia|ZW:Zimbabwe`;

export const COUNTRIES: { code: string; name: string }[] = COUNTRY_LIST.split("|").map((s) => {
  const i = s.indexOf(":");
  return { code: s.slice(0, i), name: s.slice(i + 1) };
});

type C = [name: string, lat: number, lng: number, tz: string];
const K = "Asia/Karachi";

/** Major cities per country: [name, latitude, longitude, IANA time zone]. */
export const CITIES: Record<string, C[]> = {
  PK: [
    ["Karachi", 24.8607, 67.0011, K], ["Lahore", 31.5204, 74.3587, K], ["Islamabad", 33.6844, 73.0479, K],
    ["Rawalpindi", 33.5651, 73.0169, K], ["Faisalabad", 31.4504, 73.135, K], ["Multan", 30.1575, 71.5249, K],
    ["Peshawar", 34.0151, 71.5249, K], ["Quetta", 30.1798, 66.975, K], ["Hyderabad", 25.396, 68.3578, K],
    ["Gujranwala", 32.1877, 74.1945, K], ["Sialkot", 32.4945, 74.5229, K], ["Sargodha", 32.0836, 72.6711, K],
    ["Bahawalpur", 29.3956, 71.6836, K], ["Sukkur", 27.7052, 68.8574, K], ["Larkana", 27.5589, 68.2264, K],
    ["Abbottabad", 34.1688, 73.2215, K], ["Mardan", 34.1986, 72.0404, K], ["Gujrat", 32.5742, 74.0754, K],
    ["Sahiwal", 30.6682, 73.1114, K], ["Jhelum", 32.9425, 73.7257, K], ["Mirpur", 33.1478, 73.7519, K],
    ["Muzaffarabad", 34.37, 73.4711, K], ["Gilgit", 35.9208, 74.3144, K], ["Okara", 30.8138, 73.4534, K],
  ],
  IN: [
    ["Mumbai", 19.076, 72.8777, "Asia/Kolkata"], ["Delhi", 28.7041, 77.1025, "Asia/Kolkata"], ["Bengaluru", 12.9716, 77.5946, "Asia/Kolkata"],
    ["Hyderabad", 17.385, 78.4867, "Asia/Kolkata"], ["Chennai", 13.0827, 80.2707, "Asia/Kolkata"], ["Kolkata", 22.5726, 88.3639, "Asia/Kolkata"],
    ["Pune", 18.5204, 73.8567, "Asia/Kolkata"], ["Ahmedabad", 23.0225, 72.5714, "Asia/Kolkata"], ["Jaipur", 26.9124, 75.7873, "Asia/Kolkata"],
    ["Lucknow", 26.8467, 80.9462, "Asia/Kolkata"], ["Surat", 21.1702, 72.8311, "Asia/Kolkata"], ["Kanpur", 26.4499, 80.3319, "Asia/Kolkata"],
    ["Nagpur", 21.1458, 79.0882, "Asia/Kolkata"], ["Bhopal", 23.2599, 77.4126, "Asia/Kolkata"], ["Chandigarh", 30.7333, 76.7794, "Asia/Kolkata"],
  ],
  US: [
    ["New York", 40.7128, -74.006, "America/New_York"], ["Los Angeles", 34.0522, -118.2437, "America/Los_Angeles"], ["Chicago", 41.8781, -87.6298, "America/Chicago"],
    ["Houston", 29.7604, -95.3698, "America/Chicago"], ["Phoenix", 33.4484, -112.074, "America/Phoenix"], ["Philadelphia", 39.9526, -75.1652, "America/New_York"],
    ["San Antonio", 29.4241, -98.4936, "America/Chicago"], ["San Diego", 32.7157, -117.1611, "America/Los_Angeles"], ["Dallas", 32.7767, -96.797, "America/Chicago"],
    ["San Jose", 37.3382, -121.8863, "America/Los_Angeles"], ["Austin", 30.2672, -97.7431, "America/Chicago"], ["San Francisco", 37.7749, -122.4194, "America/Los_Angeles"],
    ["Seattle", 47.6062, -122.3321, "America/Los_Angeles"], ["Washington", 38.9072, -77.0369, "America/New_York"], ["Boston", 42.3601, -71.0589, "America/New_York"],
    ["Atlanta", 33.749, -84.388, "America/New_York"], ["Miami", 25.7617, -80.1918, "America/New_York"], ["Denver", 39.7392, -104.9903, "America/Denver"],
    ["Detroit", 42.3314, -83.0458, "America/Detroit"], ["Las Vegas", 36.1699, -115.1398, "America/Los_Angeles"],
  ],
  CA: [
    ["Toronto", 43.6532, -79.3832, "America/Toronto"], ["Montreal", 45.5017, -73.5673, "America/Toronto"], ["Vancouver", 49.2827, -123.1207, "America/Vancouver"],
    ["Calgary", 51.0447, -114.0719, "America/Edmonton"], ["Edmonton", 53.5461, -113.4938, "America/Edmonton"], ["Ottawa", 45.4215, -75.6972, "America/Toronto"],
    ["Winnipeg", 49.8951, -97.1384, "America/Winnipeg"], ["Mississauga", 43.589, -79.6441, "America/Toronto"], ["Brampton", 43.7315, -79.7624, "America/Toronto"],
    ["Halifax", 44.6488, -63.5752, "America/Halifax"],
  ],
  GB: [
    ["London", 51.5074, -0.1278, "Europe/London"], ["Birmingham", 52.4862, -1.8904, "Europe/London"], ["Manchester", 53.4808, -2.2426, "Europe/London"],
    ["Glasgow", 55.8642, -4.2518, "Europe/London"], ["Liverpool", 53.4084, -2.9916, "Europe/London"], ["Leeds", 53.8008, -1.5491, "Europe/London"],
    ["Bradford", 53.795, -1.7594, "Europe/London"], ["Edinburgh", 55.9533, -3.1883, "Europe/London"], ["Bristol", 51.4545, -2.5879, "Europe/London"],
    ["Sheffield", 53.3811, -1.4701, "Europe/London"], ["Cardiff", 51.4816, -3.1791, "Europe/London"], ["Belfast", 54.5973, -5.9301, "Europe/London"],
  ],
  AE: [
    ["Dubai", 25.2048, 55.2708, "Asia/Dubai"], ["Abu Dhabi", 24.4539, 54.3773, "Asia/Dubai"], ["Sharjah", 25.3463, 55.4209, "Asia/Dubai"],
    ["Ajman", 25.4052, 55.5136, "Asia/Dubai"], ["Al Ain", 24.2075, 55.7447, "Asia/Dubai"], ["Ras Al Khaimah", 25.7895, 55.9432, "Asia/Dubai"],
  ],
  SA: [
    ["Riyadh", 24.7136, 46.6753, "Asia/Riyadh"], ["Jeddah", 21.4858, 39.1925, "Asia/Riyadh"], ["Mecca", 21.3891, 39.8579, "Asia/Riyadh"],
    ["Medina", 24.5247, 39.5692, "Asia/Riyadh"], ["Dammam", 26.4207, 50.0888, "Asia/Riyadh"], ["Khobar", 26.2172, 50.1971, "Asia/Riyadh"],
    ["Taif", 21.2703, 40.4158, "Asia/Riyadh"], ["Tabuk", 28.3838, 36.555, "Asia/Riyadh"],
  ],
  QA: [["Doha", 25.2854, 51.531, "Asia/Qatar"], ["Al Rayyan", 25.2919, 51.4244, "Asia/Qatar"]],
  KW: [["Kuwait City", 29.3759, 47.9774, "Asia/Kuwait"]],
  BH: [["Manama", 26.2285, 50.586, "Asia/Bahrain"]],
  OM: [["Muscat", 23.588, 58.3829, "Asia/Muscat"], ["Salalah", 17.0151, 54.0924, "Asia/Muscat"]],
  BD: [["Dhaka", 23.8103, 90.4125, "Asia/Dhaka"], ["Chittagong", 22.3569, 91.7832, "Asia/Dhaka"], ["Sylhet", 24.8949, 91.8687, "Asia/Dhaka"], ["Khulna", 22.8456, 89.5403, "Asia/Dhaka"]],
  LK: [["Colombo", 6.9271, 79.8612, "Asia/Colombo"], ["Kandy", 7.2906, 80.6337, "Asia/Colombo"]],
  NP: [["Kathmandu", 27.7172, 85.324, "Asia/Kathmandu"], ["Pokhara", 28.2096, 83.9856, "Asia/Kathmandu"]],
  AF: [["Kabul", 34.5553, 69.2075, "Asia/Kabul"], ["Kandahar", 31.628, 65.7372, "Asia/Kabul"]],
  TR: [["Istanbul", 41.0082, 28.9784, "Europe/Istanbul"], ["Ankara", 39.9334, 32.8597, "Europe/Istanbul"], ["Izmir", 38.4237, 27.1428, "Europe/Istanbul"]],
  EG: [["Cairo", 30.0444, 31.2357, "Africa/Cairo"], ["Alexandria", 31.2001, 29.9187, "Africa/Cairo"]],
  NG: [["Lagos", 6.5244, 3.3792, "Africa/Lagos"], ["Abuja", 9.0765, 7.3986, "Africa/Lagos"], ["Kano", 12.0022, 8.592, "Africa/Lagos"]],
  KE: [["Nairobi", -1.2921, 36.8219, "Africa/Nairobi"], ["Mombasa", -4.0435, 39.6682, "Africa/Nairobi"]],
  ZA: [["Johannesburg", -26.2041, 28.0473, "Africa/Johannesburg"], ["Cape Town", -33.9249, 18.4241, "Africa/Johannesburg"], ["Durban", -29.8587, 31.0218, "Africa/Johannesburg"]],
  GH: [["Accra", 5.6037, -0.187, "Africa/Accra"]],
  MA: [["Casablanca", 33.5731, -7.5898, "Africa/Casablanca"]],
  MY: [["Kuala Lumpur", 3.139, 101.6869, "Asia/Kuala_Lumpur"], ["George Town", 5.4141, 100.3288, "Asia/Kuala_Lumpur"]],
  SG: [["Singapore", 1.3521, 103.8198, "Asia/Singapore"]],
  ID: [["Jakarta", -6.2088, 106.8456, "Asia/Jakarta"], ["Surabaya", -7.2575, 112.7521, "Asia/Jakarta"]],
  PH: [["Manila", 14.5995, 120.9842, "Asia/Manila"], ["Cebu City", 10.3157, 123.8854, "Asia/Manila"]],
  TH: [["Bangkok", 13.7563, 100.5018, "Asia/Bangkok"]],
  CN: [["Shanghai", 31.2304, 121.4737, "Asia/Shanghai"], ["Beijing", 39.9042, 116.4074, "Asia/Shanghai"], ["Shenzhen", 22.5431, 114.0579, "Asia/Shanghai"]],
  HK: [["Hong Kong", 22.3193, 114.1694, "Asia/Hong_Kong"]],
  JP: [["Tokyo", 35.6762, 139.6503, "Asia/Tokyo"], ["Osaka", 34.6937, 135.5023, "Asia/Tokyo"]],
  KR: [["Seoul", 37.5665, 126.978, "Asia/Seoul"]],
  AU: [["Sydney", -33.8688, 151.2093, "Australia/Sydney"], ["Melbourne", -37.8136, 144.9631, "Australia/Melbourne"], ["Brisbane", -27.4698, 153.0251, "Australia/Brisbane"], ["Perth", -31.9505, 115.8605, "Australia/Perth"]],
  NZ: [["Auckland", -36.8509, 174.7645, "Pacific/Auckland"], ["Wellington", -41.2866, 174.7756, "Pacific/Auckland"]],
  DE: [["Berlin", 52.52, 13.405, "Europe/Berlin"], ["Munich", 48.1351, 11.582, "Europe/Berlin"], ["Frankfurt", 50.1109, 8.6821, "Europe/Berlin"], ["Hamburg", 53.5511, 9.9937, "Europe/Berlin"]],
  FR: [["Paris", 48.8566, 2.3522, "Europe/Paris"], ["Marseille", 43.2965, 5.3698, "Europe/Paris"], ["Lyon", 45.764, 4.8357, "Europe/Paris"]],
  ES: [["Madrid", 40.4168, -3.7038, "Europe/Madrid"], ["Barcelona", 41.3874, 2.1686, "Europe/Madrid"]],
  IT: [["Rome", 41.9028, 12.4964, "Europe/Rome"], ["Milan", 45.4642, 9.19, "Europe/Rome"]],
  NL: [["Amsterdam", 52.3676, 4.9041, "Europe/Amsterdam"]],
  IE: [["Dublin", 53.3498, -6.2603, "Europe/Dublin"]],
  SE: [["Stockholm", 59.3293, 18.0686, "Europe/Stockholm"]],
  NO: [["Oslo", 59.9139, 10.7522, "Europe/Oslo"]],
  RU: [["Moscow", 55.7558, 37.6173, "Europe/Moscow"]],
  BR: [["Sao Paulo", -23.5505, -46.6333, "America/Sao_Paulo"], ["Rio de Janeiro", -22.9068, -43.1729, "America/Sao_Paulo"]],
  MX: [["Mexico City", 19.4326, -99.1332, "America/Mexico_City"]],
  AR: [["Buenos Aires", -34.6037, -58.3816, "America/Argentina/Buenos_Aires"]],
  IR: [["Tehran", 35.6892, 51.389, "Asia/Tehran"]],
  IQ: [["Baghdad", 33.3152, 44.3661, "Asia/Baghdad"]],
  JO: [["Amman", 31.9454, 35.9284, "Asia/Amman"]],
};

const slugOf = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** Minimal client surface so the same loader serves the seed script and the running API. */
interface PlacesDb {
  country: { createMany(args: { data: { code: string; name: string; slug: string }[]; skipDuplicates: boolean }): Promise<{ count: number }> };
  city: { createMany(args: { data: { countryCode: string; name: string; slug: string; latitude: number; longitude: number; radiusKm: number; timeZone: string }[]; skipDuplicates: boolean }): Promise<{ count: number }> };
}

/** Adds missing countries and cities; never updates or deletes, so it is safe on every start. */
export async function loadReferencePlaces(db: PlacesDb): Promise<{ countries: number; cities: number }> {
  const countries = await db.country.createMany({ data: COUNTRIES.map((c) => ({ code: c.code, name: c.name, slug: slugOf(c.name) })), skipDuplicates: true });
  const rows = Object.entries(CITIES).flatMap(([countryCode, list]) =>
    list.map(([name, latitude, longitude, timeZone]) => ({ countryCode, name, slug: slugOf(name), latitude, longitude, radiusKm: 25, timeZone })),
  );
  const cities = await db.city.createMany({ data: rows, skipDuplicates: true });
  return { countries: countries.count, cities: cities.count };
}
