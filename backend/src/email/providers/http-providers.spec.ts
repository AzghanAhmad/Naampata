import { selectEmailProvider } from "../email.module";
import { BrevoProvider } from "./brevo.provider";
import { parseSender } from "./http-email";
import { ResendProvider } from "./resend.provider";

const message = { to: "person@example.com", subject: "Verify your email", text: "Open the link", html: "<p>Open the link</p>" };

describe("API email providers", () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  it("Brevo posts the sender, recipient and both bodies with the api-key header", async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 201 });
    global.fetch = fetchMock as never;
    await new BrevoProvider("brevo-key", "NAAMPATA <hello@example.com>").send(message);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(init.headers["api-key"]).toBe("brevo-key");
    expect(JSON.parse(init.body)).toEqual({
      sender: { name: "NAAMPATA", email: "hello@example.com" },
      to: [{ email: "person@example.com" }],
      subject: "Verify your email",
      textContent: "Open the link",
      htmlContent: "<p>Open the link</p>",
    });
  });

  it("Resend posts with a bearer token", async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 200 });
    global.fetch = fetchMock as never;
    await new ResendProvider("resend-key", "NAAMPATA <hello@example.com>").send(message);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers.Authorization).toBe("Bearer resend-key");
    expect(JSON.parse(init.body)).toMatchObject({ from: "NAAMPATA <hello@example.com>", to: ["person@example.com"] });
  });

  it("reports the provider and status on failure and never includes the key", async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({ message: "Key not found" }) }) as never;
    const err = await new BrevoProvider("super-secret-key", "a@example.com").send(message).catch((e: Error) => e);
    expect((err as Error).message).toBe("brevo answered 401: Key not found");
    expect((err as Error).message).not.toContain("super-secret-key");
  });

  it("parses a sender with and without a display name", () => {
    expect(parseSender("NAAMPATA <no-reply@example.com>")).toEqual({ name: "NAAMPATA", email: "no-reply@example.com" });
    expect(parseSender("no-reply@example.com")).toEqual({ email: "no-reply@example.com" });
  });
});

describe("selectEmailProvider", () => {
  const cfg = (email: object) => ({ get: () => ({ provider: "", apiKey: "", host: "", from: "a@example.com", port: 587, secure: false, user: "", password: "", ...email }) }) as never;

  it("uses the console when nothing is configured and SMTP when only a host is", () => {
    expect(selectEmailProvider(cfg({})).name).toBe("console");
    expect(selectEmailProvider(cfg({ host: "smtp.example.com" })).name).toBe("smtp");
  });

  it("picks Brevo or Resend by name, and refuses to start without a key", () => {
    expect(selectEmailProvider(cfg({ provider: "brevo", apiKey: "k" })).name).toBe("brevo");
    expect(selectEmailProvider(cfg({ provider: "resend", apiKey: "k" })).name).toBe("resend");
    expect(() => selectEmailProvider(cfg({ provider: "brevo" }))).toThrow("EMAIL_API_KEY");
  });
});
