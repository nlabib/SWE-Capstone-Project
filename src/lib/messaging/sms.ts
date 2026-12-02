import type { SendResult } from "@/lib/email/sender";
import type { ChatMessage, ChatSender } from "./chat.ts";

// Text-message alerts (FR-41) behind the same small interface as team chat.
// Twilio is the built-in provider; another one only needs a class with
// post(). Each alert run's digest goes to the numbers in SMS_TO. Without
// all four settings every text is skipped, not failed.

/** Longest text sent: two SMS segments. */
export const MAX_SMS_LENGTH = 320;

const E164 = /^\+[1-9]\d{7,14}$/;

/** Parses SMS_TO ("+14045551234, +16785550000") into valid E.164 numbers. */
export function smsRecipients(value: string | undefined): string[] {
  return [...new Set((value ?? "").split(/[,;\s]+/).map((n) => n.trim()).filter((n) => E164.test(n)))];
}

/** A short text: the title, the first lines and the link, cut to fit. */
export function smsText({ title, lines, link }: ChatMessage): string {
  const tail = link ? `\n${link}` : "";
  let body = title;
  let shown = 0;
  for (const line of lines) {
    const next = `${body}\n- ${line}`;
    const rest = lines.length - shown - 1;
    const more = rest > 0 ? `\n+${rest} more` : "";
    if ((next + more + tail).length > MAX_SMS_LENGTH) break;
    body = next;
    shown++;
  }
  if (shown < lines.length) body += `\n+${lines.length - shown} more`;
  const text = body + tail;
  return text.length > MAX_SMS_LENGTH ? text.slice(0, MAX_SMS_LENGTH - 1) + "…" : text;
}

export class TwilioSmsSender implements ChatSender {
  readonly provider = "twilio";
  readonly configured = true;

  constructor(
    private readonly accountSid: string,
    private readonly authToken: string,
    private readonly from: string,
    private readonly to: string[],
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async post(message: ChatMessage): Promise<SendResult> {
    const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(this.accountSid)}/Messages.json`;
    const auth = Buffer.from(`${this.accountSid}:${this.authToken}`).toString("base64");
    const body = smsText(message);
    const errors: string[] = [];
    const ids: string[] = [];
    for (const to of this.to) {
      try {
        const res = await this.fetchImpl(url, {
          method: "POST",
          headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ To: to, From: this.from, Body: body }).toString(),
        });
        if (!res.ok) {
          errors.push(`Twilio returned ${res.status} for ${to.slice(0, -4)}****`);
          continue;
        }
        const json = (await res.json().catch(() => ({}))) as { sid?: string };
        if (json.sid) ids.push(json.sid);
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err));
      }
    }
    if (errors.length === this.to.length) return { status: "failed", error: errors.join("; ") };
    return { status: "sent", id: ids[0] ?? null };
  }
}

export class DisabledSms implements ChatSender {
  readonly provider = "none";
  readonly configured = false;
  async post(): Promise<SendResult> {
    return {
      status: "skipped",
      reason: "Text alerts need TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM and SMS_TO.",
    };
  }
}

export function getSmsSender(env: Record<string, string | undefined> = process.env): ChatSender {
  const sid = env.TWILIO_ACCOUNT_SID?.trim();
  const token = env.TWILIO_AUTH_TOKEN?.trim();
  const from = env.TWILIO_FROM?.trim();
  const to = smsRecipients(env.SMS_TO);
  if (!sid || !token || !from || to.length === 0) return new DisabledSms();
  return new TwilioSmsSender(sid, token, from, to);
}
