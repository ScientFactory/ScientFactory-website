export interface SearchPage {
  title: string;
  summary: string;
  url: string;
}
const normalize = (text: string) =>
  text.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[-–—]/g, " ");

export function indexPages(pages: SearchPage[], body = new Map<string, string>()) {
  return pages.map((page) => ({
    ...page,
    heading: normalize(page.title),
    description: normalize(page.summary),
    text: normalize(body.get(page.url) ?? ""),
  }));
}

export function searchPages(pages: ReturnType<typeof indexPages>, query: string) {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const phrase = terms.join(" ");
  return pages
    .flatMap((page) => {
      // Prefer a whole command or setting name to isolated words on a long page.
      const phraseRank = page.heading.includes(phrase)
        ? 3
        : page.description.includes(phrase)
          ? 2
          : page.text.includes(phrase)
            ? 1
            : 0;
      let score = 0;
      for (const term of terms) {
        if (page.heading.includes(term)) score += 4;
        else if (page.description.includes(term)) score += 2;
        else if (page.text.includes(term)) score += 1;
        else return [];
      }
      return [{ page, phraseRank, score }];
    })
    .sort((a, b) => b.phraseRank - a.phraseRank || b.score - a.score)
    .map(({ page }) => page);
}
