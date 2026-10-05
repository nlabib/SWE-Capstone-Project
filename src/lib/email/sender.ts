// Outbound email behind a small interface, so the provider can change once
// the sponsor decides on institutional email (SDS Appendix E). Resend is the
// default. Without RESEND_API_KEY every send is skipped, not failed, the same
// way AI extraction waits for its API key.

export interface EmailAttachment {
  filename: string;
  content: string; // UTF-8 text, e.g. a CSV
  contentType?: string;
}

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  attachments?: EmailAttachment[];
}

export type SendResult =
  | { status: "sent"; id: string | null }
  | { status: "skipped"; reason: string }
  | { status: "failed"; error: string };

export interface EmailSender {
  /** Provider name for logs, e.g. "resend". */
  readonly provider: string;
  /** False when sends will be skipped (no API key). */
  readonly configured: boolean;
  send(message: EmailMessage): Promise<SendResult>;
}

export const DEFAULT_FROM = "CCSE CIPP <onboarding@resend.dev>";

export class ResendSender implements EmailSender {
  readonly provider = "resend";
  readonly configured = true;

  constructor(
    private readonly apiKey: string,
    private readonly from: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async send(message: EmailMessage): Promise<SendResult> {
    try {
      const res = await this.fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: this.from,
          to: [message.to],
          subject: message.subject,
          html: message.html,
          text: message.text,
          attachments: message.attachments?.map((a) => ({
            filename: a.filename,
            content: Buffer.from(a.content, "utf8").toString("base64"),
            content_type: a.contentType,
          })),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
      if (!res.ok) return { status: "failed", error: body.message ?? `Resend returned ${res.status}` };
      return { status: "sent", id: body.id ?? null };
    } catch (err) {
      return { status: "failed", error: err instanceof Error ? err.message : String(err) };
    }
  }
}

/** Used when no provider key is set: nothing leaves the app. */
export class DisabledSender implements EmailSender {
  readonly provider = "none";
  readonly configured = false;
  async send(): Promise<SendResult> {
    return { status: "skipped", reason: "Email needs an API key (RESEND_API_KEY)." };
  }
}

export function getEmailSender(env: Record<string, string | undefined> = process.env): EmailSender {
  const key = env.RESEND_API_KEY?.trim();
  if (!key) return new DisabledSender();
  return new ResendSender(key, env.EMAIL_FROM?.trim() || DEFAULT_FROM);
}
