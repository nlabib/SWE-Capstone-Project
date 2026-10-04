"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

// URL / name intake. The server-side fetcher (SCRUM-36) and structured
// extraction (SCRUM-37) aren't built yet, so checking only validates the input
// and explains what will happen. Nothing is fetched or saved.
export function UrlCheck() {
  const [message, setMessage] = useState<string | null>(null);

  function check(formData: FormData) {
    const value = String(formData.get("source") ?? "").trim();
    if (!value) {
      setMessage("Enter an official conference URL or a conference name.");
      return;
    }
    let isUrl = false;
    try {
      const u = new URL(value);
      isUrl = u.protocol === "http:" || u.protocol === "https:";
    } catch {}
    setMessage(
      isUrl
        ? `Pulling candidate information from ${new URL(value).host} isn't available yet. When it is, extracted values will appear below as unverified candidates for review.`
        : `Name lookup isn't available yet. Paste the conference's official URL, or use Manual Recommendation below.`,
    );
  }

  return (
    <form action={check} className="space-y-3">
      <label className="block text-sm font-medium" htmlFor="source">
        Conference URL or name
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="source"
          name="source"
          placeholder="https://conference.example.org or conference name"
          className="block w-full rounded-lg border border-line px-3 py-2 text-sm"
        />
        <Button type="submit" variant="gold" className="shrink-0">
          Check / Pull Information
        </Button>
      </div>
      {message && (
        <p role="status" className="rounded-lg border border-line bg-zinc-50 px-3 py-2 text-sm">
          {message}
        </p>
      )}
    </form>
  );
}
