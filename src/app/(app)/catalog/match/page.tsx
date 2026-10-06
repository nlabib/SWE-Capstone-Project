import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { PageHeader } from "@/components/shell/page-header";
import { Badge, ConferenceStatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, Notice } from "@/components/ui/card";
import { Field, Textarea } from "@/components/ui/form";
import { requireUser } from "@/lib/auth/session";
import { getMyProfile, listSearchableConferences } from "@/lib/data";
import { formatDate } from "@/lib/domain";
import { recommend } from "@/lib/recommend";

export const metadata: Metadata = { title: "Match my abstract" };

// Keyword-matching recommender (SDS v3 4.12, FR-28).
export default async function MatchPage({ searchParams }: PageProps<"/catalog/match">) {
  await connection(); // "next edition" depends on today's date
  const user = await requireUser();
  const params = await searchParams;
  const [profile, conferences] = await Promise.all([getMyProfile(user.id), listSearchableConferences()]);
  const interests = profile?.research_interests ?? [];
  const useProfile = params.profile === "1";
  const text = useProfile ? interests.join(", ") : typeof params.text === "string" ? params.text : "";
  // Blacklisted conferences are never suggested.
  const candidates = conferences.filter((c) => c.status !== "blacklisted");
  const results = text ? recommend(text, candidates, 15) : [];
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <PageHeader
        title="Match my abstract"
        breadcrumbs={[{ label: "Catalog", href: "/catalog" }]}
        description="Paste an abstract or a few research interests. Conferences are ranked by how many of your terms appear in their keywords, themes, name and description."
      />

      <div className="grid gap-4 xl:grid-cols-[1fr_1.3fr]">
        <Card title="Your research">
          <form action="/catalog/match" className="space-y-3">
            <Field label="Abstract or interests">
              <Textarea name="text" rows={8} defaultValue={useProfile ? "" : text} placeholder="We study intrusion detection for industrial control networks using graph neural networks…" />
            </Field>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" variant="primary">
                Find conferences
              </Button>
              {interests.length > 0 ? (
                <Link href="/catalog/match?profile=1" className="text-sm font-medium text-blue-700 hover:underline">
                  Use my saved interests ({interests.length})
                </Link>
              ) : (
                <Link href="/account/profile" className="text-sm text-muted hover:underline">
                  Save research interests on your profile
                </Link>
              )}
            </div>
          </form>
          <div className="mt-4">
            <Notice>
              Matching is plain keyword overlap, so it explains itself and needs no AI service. Conferences with good
              keywords in the catalog match best.
            </Notice>
          </div>
        </Card>

        <Card title="Suggested conferences" description={text ? `${results.length} matched` : undefined}>
          {!text ? (
            <EmptyState icon="sparkles" title="Nothing to match yet">
              Enter some text on the left.
            </EmptyState>
          ) : results.length === 0 ? (
            <EmptyState icon="search" title="No conference shares these terms">
              Try broader words, or add keywords to conferences in the catalog.
            </EmptyState>
          ) : (
            <ol className="space-y-3">
              {results.map(({ conference: c, score, matched }) => {
                const next = c.editions
                  .filter((e) => e.startDate && e.startDate >= today)
                  .sort((a, b) => a.startDate!.localeCompare(b.startDate!))[0];
                return (
                  <li key={c.id} className="rounded-lg border border-line p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <Link href={`/catalog/${c.id}`} className="font-medium text-blue-700 hover:underline">
                          {c.name}
                        </Link>
                        <span className="block text-xs text-muted">
                          {c.acronym && `${c.acronym} · `}
                          {next ? `Next: ${formatDate(next.startDate)}` : "No upcoming edition recorded"}
                        </span>
                      </div>
                      <span className="flex items-center gap-2">
                        <ConferenceStatusBadge status={c.status} />
                        <Badge tone="blue">Score {score}</Badge>
                      </span>
                    </div>
                    <p className="mt-2 flex flex-wrap gap-1 text-xs">
                      <span className="text-muted">Matched:</span>
                      {matched.map((m) => (
                        <Badge key={m}>{m}</Badge>
                      ))}
                    </p>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>
      </div>
    </>
  );
}
