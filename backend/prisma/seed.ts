/**
 * Idempotent seed: permissions, system roles, a development Super Admin (credentials
 * come from the environment only), launch categories and a few places.
 * Run: npx prisma db seed
 */
import "reflect-metadata";
import { PrismaClient, RoleScope } from "@prisma/client";
import * as argon2 from "argon2";
import { PERMISSION_CATALOG, ROLE_DEFINITIONS } from "../src/common/constants/permissions";
import { DEFAULT_ALERT_RULES } from "../src/alerts/alerts.constants";
import { seedDemoData } from "./seed-demo";
import { loadReferencePlaces } from "../src/places/places-data";

const prisma = new PrismaClient();

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** Default business category tree (the single source for every screen). Parent slug = slugify(parent); child slug = slugify(`${parent}-${child}`). */
const CATEGORIES: Record<string, string[]> = {
  "Food & Dining": ["Restaurants", "Cafes & Bakeries", "Catering", "Fast Food", "Sweets & Mithai"],
  "Health & Wellness": ["Doctors & Clinics", "Dentists", "Pharmacies", "Gyms & Fitness", "Hospitals & Labs"],
  "Home Services": ["Plumbers", "Electricians", "Cleaning", "Painters", "AC & Appliance Repair", "Movers"],
  "Shopping": ["Clothing", "Electronics", "Grocery", "Furniture", "Pet Shops"],
  "Education": ["Schools", "Tutors & Coaching", "Training Centers", "Driving Schools"],
  "Automotive": ["Repair & Service", "Car Rental", "Dealers", "Car Wash"],
  "Beauty & Personal Care": ["Salons", "Spas", "Barbers", "Beauty Parlors"],
  "Professional Services": ["Legal", "Accounting", "Real Estate", "Consulting", "Web & IT Services"],
  "Events & Weddings": ["Event Planners", "Photographers", "Venues", "Caterers"],
  "Technology & Repair": ["Mobile Repair", "Computer Repair", "Web Design"],
  "Travel & Hospitality": ["Hotels", "Travel Agencies"],
};

const PLACES: { code: string; name: string; cities: { name: string; lat: number; lng: number; tz: string }[] }[] = [
  { code: "US", name: "United States", cities: [{ name: "New York", lat: 40.7128, lng: -74.006, tz: "America/New_York" }, { name: "Austin", lat: 30.2672, lng: -97.7431, tz: "America/Chicago" }] },
  { code: "PK", name: "Pakistan", cities: [{ name: "Karachi", lat: 24.8607, lng: 67.0011, tz: "Asia/Karachi" }, { name: "Lahore", lat: 31.5204, lng: 74.3587, tz: "Asia/Karachi" }] },
  { code: "GB", name: "United Kingdom", cities: [{ name: "London", lat: 51.5074, lng: -0.1278, tz: "Europe/London" }] },
];

async function seedAccess() {
  for (const p of PERMISSION_CATALOG) {
    await prisma.permission.upsert({ where: { key: p.key }, update: { group: p.group, description: p.description }, create: { key: p.key, group: p.group, description: p.description } });
  }
  const perms = await prisma.permission.findMany();
  const byKey = new Map(perms.map((p) => [p.key, p.id]));

  for (const r of ROLE_DEFINITIONS) {
    const role = await prisma.role.upsert({
      where: { key: r.key },
      update: { name: r.name, description: r.description, isSystem: true },
      create: { key: r.key, name: r.name, description: r.description, scope: r.scope as RoleScope, isSystem: true },
    });
    // System roles are re-synced to the code definition on every seed.
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({
      data: r.permissions.map((k) => ({ roleId: role.id, permissionId: byKey.get(k)! })),
      skipDuplicates: true,
    });
  }
}

async function seedSuperAdmin() {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) {
    console.log("SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD not set: skipping Super Admin.");
    return;
  }
  if (process.env.NODE_ENV === "production" && password.length < 16) {
    throw new Error("Refusing to seed a production Super Admin with a short password.");
  }
  const existing = await prisma.adminUser.findUnique({ where: { email } });
  if (existing) {
    console.log(`Super Admin ${email} already exists: left unchanged.`);
    return;
  }
  const role = await prisma.role.findUniqueOrThrow({ where: { key: "SUPER_ADMIN" } });
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  await prisma.adminUser.create({
    data: {
      email,
      name: process.env.SEED_ADMIN_NAME?.trim() || "Super Admin",
      passwordHash,
      status: "ACTIVE",
      mustResetPassword: true,
      roles: { create: [{ roleId: role.id }] },
    },
  });
  console.log(`Created Super Admin ${email} (password must be changed and 2FA set up at first sign-in).`);
}

async function seedCategories() {
  let order = 0;
  for (const [parent, children] of Object.entries(CATEGORIES)) {
    const parentRow = await prisma.businessCategory.upsert({
      where: { slug: slugify(parent) },
      update: {}, // create-only: admin renames / reordering survive re-seeding
      create: { name: parent, slug: slugify(parent), sortOrder: order },
    });
    order += 1;
    let childOrder = 0;
    for (const child of children) {
      await prisma.businessCategory.upsert({
        where: { slug: slugify(`${parent}-${child}`) },
        update: {},
        create: { name: child, slug: slugify(`${parent}-${child}`), parentId: parentRow.id, sortOrder: childOrder },
      });
      childOrder += 1;
    }
  }
}

async function seedPlaces() {
  // Full ISO country list and major world cities (Pakistan, India, USA, Canada, UK, UAE, Saudi Arabia...): create-only, safe to re-run.
  const added = await loadReferencePlaces(prisma);
  console.log(`Places: added ${added.countries} countries, ${added.cities} cities.`);
  for (const c of PLACES) {
    await prisma.country.upsert({ where: { code: c.code }, update: { name: c.name }, create: { code: c.code, name: c.name, slug: slugify(c.name) } });
    for (const city of c.cities) {
      await prisma.city.upsert({
        where: { countryCode_slug: { countryCode: c.code, slug: slugify(city.name) } },
        update: {},
        create: { countryCode: c.code, name: city.name, slug: slugify(city.name), latitude: city.lat, longitude: city.lng, radiusKm: 25, timeZone: city.tz },
      });
    }
  }
}

async function seedAlertRules() {
  for (const r of DEFAULT_ALERT_RULES) {
    // Thresholds stay as edited by staff: only create missing rules.
    await prisma.alertRule.upsert({
      where: { key: r.key },
      update: {},
      create: { key: r.key, name: r.name, severity: r.severity, threshold: r.threshold, enabled: r.enabled },
    });
  }
}

async function main() {
  await seedAccess();
  await seedAlertRules();
  await seedSuperAdmin();
  await seedCategories();
  await seedPlaces();
  if (process.env.SEED_DEMO_DATA === "true") await seedDemoData(prisma);
  console.log("Seed complete.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
