import { createHash, createHmac } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { EmailMessage, EmailProvider } from "../email.provider";
import { DEFAULT_REPLY_TO, parseSender } from "./http-email";

export interface AwsCredentials {
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
}

const sha256 = (v: string) => createHash("sha256").update(v, "utf8").digest("hex");
const hmac = (key: string | Buffer, v: string) => createHmac("sha256", key).update(v, "utf8").digest();

/** AWS Signature V4 for one JSON POST. `now` is injectable so the signature can be checked against a fixed date. */
export function signV4(opts: { host: string; path: string; body: string; creds: AwsCredentials; service: string; now: Date }) {
  const amzDate = opts.now.toISOString().replace(/[:-]|\.\d{3}/g, ""); // 20261214T101500Z
  const day = amzDate.slice(0, 8);
  const payloadHash = sha256(opts.body);
  const signedHeaders = "content-type;host;x-amz-date";
  const canonical = ["POST", opts.path, "", `content-type:application/json\nhost:${opts.host}\nx-amz-date:${amzDate}\n`, signedHeaders, payloadHash].join("\n");
  const scope = `${day}/${opts.creds.region}/${opts.service}/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonical)].join("\n");
  const kDate = hmac(`AWS4${opts.creds.secretAccessKey}`, day);
  const key = hmac(hmac(hmac(kDate, opts.creds.region), opts.service), "aws4_request");
  const signature = createHmac("sha256", key).update(toSign, "utf8").digest("hex");
  return {
    amzDate,
    authorization: `AWS4-HMAC-SHA256 Credential=${opts.creds.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

/** Amazon SES v2 over HTTPS (no SDK). The From domain or address must be verified in SES. */
@Injectable()
export class SesProvider extends EmailProvider {
  readonly name = "ses";
  constructor(
    private readonly creds: AwsCredentials,
    private readonly from: string,
    private readonly replyTo: string = DEFAULT_REPLY_TO,
    private readonly clock: () => Date = () => new Date(),
  ) {
    super();
  }

  async send(message: EmailMessage): Promise<void> {
    const sender = parseSender(this.from);
    const host = `email.${this.creds.region}.amazonaws.com`;
    const path = "/v2/email/outbound-emails";
    const body = JSON.stringify({
      FromEmailAddress: sender.name ? `${sender.name} <${sender.email}>` : sender.email,
      Destination: { ToAddresses: [message.to] },
      ReplyToAddresses: [this.replyTo],
      Content: { Simple: { Subject: { Data: message.subject, Charset: "UTF-8" }, Body: { Text: { Data: message.text, Charset: "UTF-8" }, ...(message.html ? { Html: { Data: message.html, Charset: "UTF-8" } } : {}) } } },
    });
    const { amzDate, authorization } = signV4({ host, path, body, creds: this.creds, service: "ses", now: this.clock() });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const res = await fetch(`https://${host}${path}`, { method: "POST", headers: { "Content-Type": "application/json", "X-Amz-Date": amzDate, Authorization: authorization }, body, signal: controller.signal });
      if (!res.ok) {
        let detail = "";
        try {
          detail = ((await res.json()) as { message?: string }).message ?? "";
        } catch {
          /* non-JSON error body */
        }
        throw new Error(`ses answered ${res.status}${detail ? `: ${detail}` : ""}`);
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") throw new Error("ses did not answer within 10 seconds");
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }
}
