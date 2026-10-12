// Keyword-matching recommender (SDS v3 section 4.12, FR-28). Deterministic
// and explainable: it scores the overlap between the user's words and each
// conference's keywords, themes, name and description, and reports which
// terms matched. No AI service is involved.

const STOPWORDS = new Set(
  (
    "a an and are as at be by for from has have in into is it its of on or our that the their this to was we were " +
    "which with using use used based paper papers approach approaches method methods results result study propose " +
    "proposed show shows new also can these those than then such via over under between both more most each other " +
    "work works research system systems data"
  ).split(" "),
);

/** Lower-case word stems from free text, without stopwords or short words. */
export function terms(text: string | null | undefined): string[] {
  if (!text) return [];
  const words = text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}/gu, "") // "Görlitz" -> "gorlitz", not "go rlitz"
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/[\s-]+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w))
    .map(stem);
  return [...new Set(words)];
}

/** Very small stemmer: enough to match "networks" with "network", "learning" with "learn". */
export function stem(word: string): string {
  if (word.length > 5 && word.endsWith("ing")) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

export interface RecommendCandidate {
  id: string;
  name: string;
  acronym: string | null;
  description: string | null;
  keywords: string[];
  themes: string[];
}

export interface Recommendation<C> {
  conference: C;
  score: number;
  matched: string[];
}

// Where a term matched, and how much it counts.
const WEIGHTS = { keyword: 3, theme: 2, name: 2, description: 1 } as const;

export function recommend<C extends RecommendCandidate>(
  query: string,
  candidates: C[],
  limit = 10,
): Recommendation<C>[] {
  const wanted = terms(query);
  if (wanted.length === 0) return [];
  const lowerQuery = query.toLowerCase();

  return candidates
    .map((c) => {
      const fields = {
        keyword: new Set(c.keywords.flatMap(terms)),
        theme: new Set(c.themes.flatMap(terms)),
        name: new Set(terms(`${c.name} ${c.acronym ?? ""}`)),
        description: new Set(terms(c.description)),
      };
      let score = 0;
      const matched = new Set<string>();
      for (const t of wanted) {
        // A term counts once, at the strongest place it appears.
        const where = (Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[]).find((k) => fields[k].has(t));
        if (where) {
          score += WEIGHTS[where];
          matched.add(t);
        }
      }
      // Whole multi-word keyword phrases in the text are a strong signal.
      for (const k of c.keywords) {
        if (k.includes(" ") && lowerQuery.includes(k.toLowerCase())) {
          score += WEIGHTS.keyword;
          matched.add(k.toLowerCase());
        }
      }
      return { conference: c, score, matched: [...matched] };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.conference.name.localeCompare(b.conference.name))
    .slice(0, limit);
}
