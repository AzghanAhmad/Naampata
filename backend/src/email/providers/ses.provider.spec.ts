import { SesProvider, signV4 } from "./ses.provider";

const creds = { region: "eu-west-1", accessKeyId: "AKIDEXAMPLE", secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY" };
const fixed = new Date("2026-12-14T10:15:00.000Z");

describe("SES provider", () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  it("signs with the SigV4 header shape for a fixed date", () => {
    const { amzDate, authorization } = signV4({ host: "email.eu-west-1.amazonaws.com", path: "/v2/email/outbound-emails", body: "{}", creds, service: "ses", now: fixed });
    expect(amzDate).toBe("20261214T101500Z");
    expect(authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE\/20261214\/eu-west-1\/ses\/aws4_request, SignedHeaders=content-type;host;x-amz-date, Signature=[0-9a-f]{64}$/);
    // Deterministic: same input, same signature; a different body changes it.
    const again = signV4({ host: "email.eu-west-1.amazonaws.com", path: "/v2/email/outbound-emails", body: "{}", creds, service: "ses", now: fixed });
    const other = signV4({ host: "email.eu-west-1.amazonaws.com", path: "/v2/email/outbound-emails", body: "{ }", creds, service: "ses", now: fixed });
    expect(again.authorization).toBe(authorization);
    expect(other.authorization).not.toBe(authorization);
  });

  it("posts a SendEmail request with reply-to and never leaks the secret", async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 200 });
    global.fetch = fetchMock as never;
    await new SesProvider(creds, "NAAMPATA <no-reply@naampata.com>", "support@naampata.com", () => fixed).send({ to: "p@example.com", subject: "Hi", text: "Body", html: "<p>Body</p>" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://email.eu-west-1.amazonaws.com/v2/email/outbound-emails");
    expect(init.headers["X-Amz-Date"]).toBe("20261214T101500Z");
    expect(init.headers.Authorization).toContain("AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20261214/eu-west-1/ses/aws4_request");
    expect(init.headers.Authorization).not.toContain(creds.secretAccessKey);
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ FromEmailAddress: "NAAMPATA <no-reply@naampata.com>", Destination: { ToAddresses: ["p@example.com"] }, ReplyToAddresses: ["support@naampata.com"] });
    expect(body.Content.Simple.Body.Html.Data).toBe("<p>Body</p>");
  });

  it("reports the status on failure", async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 403, json: async () => ({ message: "Email address is not verified" }) }) as never;
    await expect(new SesProvider(creds, "a@example.com").send({ to: "p@example.com", subject: "s", text: "t" })).rejects.toThrow("ses answered 403: Email address is not verified");
  });
});
