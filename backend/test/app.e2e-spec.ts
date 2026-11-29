/**
 * End-to-end smoke test against a real PostgreSQL database (migrated and seeded).
 * Needs: DATABASE_URL, JWT_*_SECRET, SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD in the environment.
 */
import "reflect-metadata";
// The suite covers the two-step sign-in, which is off by default.
process.env.ADMIN_2FA_REQUIRED = "true";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import * as argon2 from "argon2";
import { authenticator } from "otplib";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";

describe("NAAMPATA API (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const stamp = Date.now();
  const email = `e2e+${stamp}@example.test`;
  const password = "Correct-Horse-9";
  let userToken: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1", { exclude: ["health"] });
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await prisma?.user.deleteMany({ where: { email } });
    await prisma?.adminUser.deleteMany({ where: { email: { startsWith: "e2e-admin+" } } });
    await app?.close();
  });

  it("GET /health reports the database as up", async () => {
    const res = await request(app.getHttpServer()).get("/health").expect(200);
    expect((res.body.data ?? res.body).status).toBe("ok");
  });

  it("serves seeded public data in the standard envelope", async () => {
    const cats = await request(app.getHttpServer()).get("/api/v1/categories").expect(200);
    expect(cats.body.success).toBe(true);
    expect(cats.body.data.length).toBeGreaterThan(0);
    const countries = await request(app.getHttpServer()).get("/api/v1/places/countries").expect(200);
    expect(countries.body.data.length).toBeGreaterThan(0);
  });

  it("runs the public listing, search and business queries on a real database", async () => {
    const listings = await request(app.getHttpServer()).get("/api/v1/listings?kind=OFFER&sort=newest&page=1&limit=5").expect(200);
    expect(listings.body.meta).toMatchObject({ page: 1, limit: 5, total: 0 });
    const search = await request(app.getHttpServer()).get("/api/v1/search?q=pizza&sort=relevance").expect(200);
    expect(search.body.success).toBe(true);
    await request(app.getHttpServer()).get("/api/v1/search/suggest?q=pi").expect(200);
    await request(app.getHttpServer()).get("/api/v1/businesses/by-slug/does-not-exist-abcd").expect(404);
    await request(app.getHttpServer()).get("/api/v1/reviews?businessId=00000000-0000-4000-8000-000000000000").expect(200);
  });

  it("rejects unknown fields and weak passwords on register", async () => {
    await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email, password: "short", firstName: "A", lastName: "B", marketingOptIn: false }).expect(400);
    await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email, password, firstName: "A", lastName: "B", marketingOptIn: false, isAdmin: true }).expect(400);
  });

  it("registers, rejects a duplicate, signs in and reads the profile", async () => {
    const body = { email, password, firstName: "Eve", lastName: "Tester", marketingOptIn: false };
    await request(app.getHttpServer()).post("/api/v1/auth/register").send(body).expect(201);
    await request(app.getHttpServer()).post("/api/v1/auth/register").send(body).expect(409);

    const login = await request(app.getHttpServer()).post("/api/v1/auth/login").send({ email, password }).expect(200);
    userToken = login.body.data.accessToken;
    expect(login.body.data.refreshToken).toBeDefined();
    expect(JSON.stringify(login.body)).not.toMatch(/passwordHash|tokenHash/);

    const me = await request(app.getHttpServer()).get("/api/v1/users/me").set("Authorization", `Bearer ${userToken}`).expect(200);
    expect(me.body.data.email ?? me.body.data.user?.email).toBe(email);
  });

  it("gives the same error for a wrong password and an unknown email", async () => {
    const wrong = await request(app.getHttpServer()).post("/api/v1/auth/login").send({ email, password: "Wrong-Pass-123" }).expect(401);
    const unknown = await request(app.getHttpServer()).post("/api/v1/auth/login").send({ email: `nobody+${stamp}@example.test`, password }).expect(401);
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
  });

  it("rotates refresh tokens and detects reuse", async () => {
    const login = await request(app.getHttpServer()).post("/api/v1/auth/login").send({ email, password }).expect(200);
    const first = login.body.data.refreshToken;
    const rotated = await request(app.getHttpServer()).post("/api/v1/auth/refresh").send({ refreshToken: first }).expect(200);
    expect(rotated.body.data.refreshToken).not.toBe(first);
    await request(app.getHttpServer()).post("/api/v1/auth/refresh").send({ refreshToken: first }).expect(401);
    // Reuse revoked the whole family, so the rotated token no longer works either.
    await request(app.getHttpServer()).post("/api/v1/auth/refresh").send({ refreshToken: rotated.body.data.refreshToken }).expect(401);
  });

  it("enforces authentication, audience and permissions on admin routes", async () => {
    await request(app.getHttpServer()).get("/api/v1/admin/dashboard").expect(401);
    await request(app.getHttpServer()).get("/api/v1/admin/dashboard").set("Authorization", `Bearer ${userToken}`).expect(403);
    await request(app.getHttpServer()).get("/api/v1/audit-logs").set("Authorization", `Bearer ${userToken}`).expect(403);
  });

  it("signs the seeded Super Admin in with first-time 2FA setup, then uses the dashboard and audit log", async () => {
    // The test owns its admin so it can be re-run: a fresh invited-style Super Admin without 2FA.
    const adminEmail = `e2e-admin+${stamp}@example.com`;
    const adminPassword = "Initial-Admin-Pass-123";
    const role = await prisma.role.findUniqueOrThrow({ where: { key: "SUPER_ADMIN" } });
    await prisma.adminUser.create({
      data: { email: adminEmail, name: "E2E Admin", status: "ACTIVE", mustResetPassword: true, passwordHash: await argon2.hash(adminPassword, { type: argon2.argon2id }), roles: { create: [{ roleId: role.id }] } },
    });
    const newPassword = "A-New-Long-Admin-Pass-42";

    const first = await request(app.getHttpServer()).post("/api/v1/auth/admin/login").send({ email: adminEmail, password: adminPassword }).expect(200);
    expect(first.body.data.setupRequired).toBe(true);

    const setup = await request(app.getHttpServer())
      .post("/api/v1/auth/admin/2fa/setup")
      .send({ setupToken: first.body.data.setupToken, newPassword })
      .expect(201);
    const code = authenticator.generate(setup.body.data.secret);
    const confirmed = await request(app.getHttpServer())
      .post("/api/v1/auth/admin/2fa/confirm")
      .send({ setupToken: setup.body.data.setupToken, code })
      .expect(200);
    const adminToken = confirmed.body.data.accessToken;
    expect(confirmed.body.data.admin.roles).toContain("SUPER_ADMIN");

    await request(app.getHttpServer()).get("/api/v1/admin/dashboard").set("Authorization", `Bearer ${adminToken}`).expect(200);
    await request(app.getHttpServer()).get("/api/v1/auth/admin/me").set("Authorization", `Bearer ${adminToken}`).expect(200);
    // An admin token is not accepted on user-only routes.
    await request(app.getHttpServer()).get("/api/v1/users/me").set("Authorization", `Bearer ${adminToken}`).expect(403);

    const audit = await request(app.getHttpServer()).get("/api/v1/audit-logs").set("Authorization", `Bearer ${adminToken}`).expect(200);
    expect(audit.body.meta.total).toBeGreaterThan(0);
    expect(JSON.stringify(audit.body)).not.toContain(newPassword);

    // A second sign-in now asks for the 6-digit code.
    const again = await request(app.getHttpServer()).post("/api/v1/auth/admin/login").send({ email: adminEmail, password: newPassword }).expect(200);
    expect(again.body.data.twoFactorRequired).toBe(true);
  });
});
