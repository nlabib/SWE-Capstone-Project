import type { SendResult } from "@/lib/email/sender";
import { getSmsSender } from "./sms.ts";

// Team-chat alerts (FR-41, SCRUM-91) behind a small interface, like email.
// One incoming-webhook URL (a Microsoft Teams Workflows or Slack incoming
// webhook) gets a short digest of each new batch of alerts. Without
// ALERTS_WEBHOOK_URL every post is skipped, not failed. Text messages
// (src/lib/messaging/sms.ts, Twilio) ride along through MultiChatSender.

export interface ChatMessage {
  title: string;
  lines: string[];
  link?: string | null;
}

export interface ChatSender {
  readonly provider: string;
  readonly configured: boolean;
  post(message: ChatMessage): Promise<SendResult>;
}

/** Most lines in one post; the rest are counted. */
export const MAX_CHAT_LINES = 15;

export function chatText({ title, lines, link }: ChatMessage): string {
  const shown = lines.slice(0, MAX_CHAT_LINES).map((l) => `- ${l}`);
  if (lines.length > MAX_CHAT_LINES) shown.push(`- and ${lines.length - MAX_CHAT_LINES} more`);
  return [title, "", ...shown, ...(link ? ["", link] : [])].join("\n");
}

export class WebhookChatSender implements ChatSender {
  readonly configured = true;

  constructor(
    private readonly url: string,
    readonly provider: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async post(message: ChatMessage): Promise<SendResult> {
    try {
      const res = await this.fetchImpl(this.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: chatText(message) }),
      });
      if (!res.ok) return { status: "failed", error: `Chat webhook returned ${res.status}` };
      return { status: "sent", id: null };
    } catch (err) {
      return { status: "failed", error: err instanceof Error ? err.message : String(err) };
    }
  }
}

export class DisabledChat implements ChatSender {
  readonly provider = "none";
  readonly configured = false;
  async post(): Promise<SendResult> {
    return {
      status: "skipped",
      reason: "Team chat and text alerts need ALERTS_WEBHOOK_URL, or the Twilio settings and SMS_TO.",
    };
  }
}

/** "teams", "slack" or "webhook", from the URL's host. */
export function chatProvider(url: string): string {
  const host = new URL(url).hostname;
  if (host.endsWith("slack.com")) return "slack";
  if (host.endsWith("office.com") || host.endsWith("logic.azure.com") || host.endsWith("powerplatform.com")) return "teams";
  return "webhook";
}

/** Posts to every configured channel; sent if any channel took it. */
export class MultiChatSender implements ChatSender {
  readonly configured = true;
  readonly provider: string;

  constructor(private readonly senders: ChatSender[]) {
    this.provider = senders.map((s) => s.provider).join("+");
  }

  async post(message: ChatMessage): Promise<SendResult> {
    const results = await Promise.all(this.senders.map((s) => s.post(message)));
    const sent = results.find((r) => r.status === "sent");
    if (sent) return sent;
    const failed = results.filter((r) => r.status === "failed").map((r) => (r.status === "failed" ? r.error : ""));
    if (failed.length) return { status: "failed", error: failed.join("; ") };
    return results[0];
  }
}

/** Team chat webhook and text messages, whichever are set up. */
export function getChatSender(env: Record<string, string | undefined> = process.env): ChatSender {
  const senders = [getWebhookSender(env), getSmsSender(env)].filter((s) => s.configured);
  if (senders.length === 0) return new DisabledChat();
  return senders.length === 1 ? senders[0] : new MultiChatSender(senders);
}

export function getWebhookSender(env: Record<string, string | undefined> = process.env): ChatSender {
  const url = env.ALERTS_WEBHOOK_URL?.trim();
  if (!url) return new DisabledChat();
  try {
    if (new URL(url).protocol !== "https:") return new DisabledChat();
  } catch {
    return new DisabledChat();
  }
  return new WebhookChatSender(url, chatProvider(url));
}
