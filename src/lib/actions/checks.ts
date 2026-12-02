"use server";

import { requirePermission } from "@/lib/auth/session";
import { EMAIL_NOT_SET_UP, getEmailSender } from "@/lib/email/sender";
import { fail, ok, type FormState } from "@/lib/forms";
import { aiCandidates, aiExtractorFromEnv, NvidiaExtractor, nvidiaKey, type AiRequest } from "@/lib/intake/ai";
import { appUrl } from "@/lib/jobs/format";
import { getChatSender } from "@/lib/messaging/chat";

// The "send a real test" buttons on Admin > System checks. Each reports what
// happened in plain words and never throws.

/** Sends one short email to the signed-in admin. */
export async function sendTestEmail(): Promise<FormState> {
  const user = await requirePermission("admin:manage");
  if (!user.email) return fail("Your account has no email address to send to.");
  const sender = getEmailSender();
  if (!sender.configured) return fail(`${EMAIL_NOT_SET_UP} Nothing was sent.`);
  const when = new Date().toUTCString();
  const link = appUrl();
  const result = await sender.send({
    to: user.email,
    subject: "CCSE CIPP test email",
    text: `This is a test from Admin > System checks, sent ${when}. If you can read it, email sending works.${link ? `\n\n${link}/admin/checks` : ""}`,
    html: `<p>This is a test from <b>Admin &gt; System checks</b>, sent ${when}.</p><p>If you can read it, email sending works.</p>${
      link ? `<p><a href="${link}/admin/checks">Back to System checks</a></p>` : ""
    }`,
  });
  if (result.status === "sent") return ok(`Sent to ${user.email} via ${sender.provider === "smtp" ? "SMTP" : "Resend"}. Check your inbox and spam folder.`);
  if (result.status === "skipped") return fail(result.reason);
  return fail(`Sending failed: ${result.error}. Check the email settings, then try again.`);
}

/** A tiny page with one fact the AI must find and quote. */
const AI_TEST: AiRequest = {
  url: "https://example.org/test-conference-2027",
  title: "Test Conference 2027",
  text: "Test Conference 2027. The conference will be held in Atlanta, Georgia, United States from June 7 to June 10, 2027.",
  fields: [{ target: "conference_editions", field: "city", label: "City" }],
  today: new Date().toISOString().slice(0, 10),
};

/** Asks the configured AI to read AI_TEST and checks its answer. */
export async function testAi(): Promise<FormState> {
  await requirePermission("admin:manage");
  // Shorter waits than real extraction, so both NVIDIA models fit in one request.
  const key = nvidiaKey();
  const ai = key
    ? new NvidiaExtractor(key, process.env.AI_EXTRACTION_MODEL?.trim() || undefined, (url, init) =>
        fetch(url, { ...init, signal: AbortSignal.timeout(25_000) }),
      )
    : aiExtractorFromEnv();
  if (!ai.configured) return fail("No AI key is set (NVIDIA_API_KEY). Nothing was sent.");
  const started = Date.now();
  const result = await ai.extract({ ...AI_TEST, today: new Date().toISOString().slice(0, 10) });
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  const name = ai.provider === "nvidia" ? "NVIDIA" : "Claude";
  if (result.status === "skipped") return fail(result.reason);
  if (result.status === "failed") return fail(`${name} didn't answer: ${result.error}`);
  const city = aiCandidates(result.answers, AI_TEST).find((c) => c.field === "city");
  if (city && String(city.value).toLowerCase().includes("atlanta"))
    return ok(`${name} answered in ${seconds} s and found the city (Atlanta) with a quote from the page. AI extraction works.`);
  return fail(`${name} answered in ${seconds} s but didn't find the city with a valid quote. It's connected, but its answers may be unreliable.`);
}

/** Posts one short message to the team chat webhook. */
export async function sendTestChat(): Promise<FormState> {
  await requirePermission("admin:manage");
  const chat = getChatSender();
  if (!chat.configured)
    return fail("Team chat and text alerts need ALERTS_WEBHOOK_URL, or the Twilio settings and SMS_TO. Nothing was sent.");
  const link = appUrl();
  const result = await chat.post({
    title: "CCSE CIPP test message",
    lines: ["Sent from Admin > System checks. If you can read this, team chat alerts work."],
    link: link ? `${link}/admin/checks` : null,
  });
  const names: Record<string, string> = { teams: "Teams", slack: "Slack", webhook: "the webhook", twilio: "the SMS_TO phone numbers" };
  const where = chat.provider.split("+").map((p) => names[p] ?? p).join(" and ");
  if (result.status === "sent") return ok(`Sent to ${where}. Check the channel or phone.`);
  if (result.status === "skipped") return fail(result.reason);
  return fail(`Posting failed: ${result.error}.`);
}
