/**
 * Optional sample data so a tester sees a living directory on a fresh database.
 * Runs only when SEED_DEMO_DATA=true and SEED_DEMO_PASSWORD is set (12+ characters). Idempotent: an owner that
 * already exists is left alone. Every account is a normal, verified user: nothing here is a backdoor, and the
 * password comes from the environment, never from the repository.
 */
import { PrismaClient } from "@prisma/client";
import * as argon2 from "argon2";

interface DemoBusiness {
  email: string;
  first: string;
  last: string;
  name: string;
  tagline: string;
  description: string;
  categorySlug: string;
  countryCode: string;
  citySlug: string;
  area: string;
  street: string;
  lat: number;
  lng: number;
  priceRange: string;
  products: string[];
  phone: string;
}

const DEMO: DemoBusiness[] = [
  {
    email: "owner.bakery@demo.naampata.example", first: "Amira", last: "Hassan", name: "Sunrise Bakery",
    tagline: "Fresh sourdough and pastries, baked every morning", description: "Family-run bakery. We bake sourdough, croissants and custom cakes daily.",
    categorySlug: "food-dining-cafes-bakeries", countryCode: "US", citySlug: "austin", area: "South Congress", street: "1200 S Congress Ave",
    lat: 30.2494, lng: -97.7501, priceRange: "$$", products: ["sourdough", "croissant", "birthday cake"], phone: "+15125550101",
  },
  {
    email: "owner.plumber@demo.naampata.example", first: "Daniel", last: "Cho", name: "Cho Plumbing & Heating",
    tagline: "Licensed plumbers, same-day repairs", description: "Emergency repairs, water heaters and bathroom remodels across the city.",
    categorySlug: "home-services-plumbers", countryCode: "US", citySlug: "new-york", area: "Brooklyn", street: "88 Court St",
    lat: 40.6908, lng: -73.9912, priceRange: "$$", products: ["leak repair", "water heater", "drain cleaning"], phone: "+12125550102",
  },
  {
    email: "owner.dental@demo.naampata.example", first: "Sara", last: "Khan", name: "Khan Family Dental",
    tagline: "Gentle dental care for the whole family", description: "Check-ups, cleanings, fillings and whitening. New patients welcome.",
    categorySlug: "health-wellness-dentists", countryCode: "PK", citySlug: "lahore", area: "Gulberg", street: "45 MM Alam Road",
    lat: 31.5123, lng: 74.3436, priceRange: "$$$", products: ["check-up", "whitening", "braces"], phone: "+924235550103",
  },
];

export async function seedDemoData(prisma: PrismaClient): Promise<void> {
  const password = process.env.SEED_DEMO_PASSWORD;
  if (!password || password.length < 12) {
    console.log("SEED_DEMO_DATA is on but SEED_DEMO_PASSWORD is missing or shorter than 12 characters: skipping demo data.");
    return;
  }
  const ownerRole = await prisma.role.findUnique({ where: { key: "BUSINESS_OWNER" } });
  if (!ownerRole) throw new Error("Run the access seed first: the BUSINESS_OWNER role is missing.");
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  let created = 0;

  for (const d of DEMO) {
    if (await prisma.user.findUnique({ where: { email: d.email } })) continue;
    const category = await prisma.businessCategory.findUnique({ where: { slug: d.categorySlug } });
    const city = await prisma.city.findFirst({ where: { countryCode: d.countryCode, slug: d.citySlug } });
    if (!category || !city) {
      console.log(`Skipping demo business ${d.name}: category or city is missing.`);
      continue;
    }
    const code = Math.random().toString(36).slice(2, 6).padEnd(4, "x");
    const slug = `${d.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}-${code}`;
    const now = new Date();

    await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: d.email, passwordHash, firstName: d.first, lastName: d.last, displayName: `${d.first} ${d.last.charAt(0)}.`,
          countryCode: d.countryCode, status: "ACTIVE", emailVerifiedAt: now,
          profile: { create: {} },
          roles: { create: [{ roleId: ownerRole.id }] },
        },
      });
      const business = await tx.business.create({
        data: {
          ownerId: user.id, slug, code, name: d.name, tagline: d.tagline, description: d.description, status: "LIVE",
          categoryId: category.id, contactEmail: d.email, contactPhone: d.phone, languages: ["English"], products: d.products,
          priceRange: d.priceRange, operatingModes: ["PHYSICAL"], approvedAt: now, publishedAt: now,
          location: {
            create: {
              countryCode: d.countryCode, cityId: city.id, cityName: city.name, area: d.area, street: d.street, showStreetPublicly: true,
              latitude: d.lat, longitude: d.lng,
            },
          },
          // Monday to Saturday 9:00 to 17:00, closed on Sunday.
          hours: {
            create: [
              { dayOfWeek: 0, closed: true, timeZone: city.timeZone },
              ...[1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({ dayOfWeek, opensAt: "09:00", closesAt: "17:00", timeZone: city.timeZone })),
            ],
          },
          members: { create: [{ userId: user.id, role: "OWNER" }] },
        },
      });
      void business;
    });
    created += 1;
  }
  console.log(created ? `Created ${created} demo business(es) with verified owner accounts.` : "Demo data already present.");
}
