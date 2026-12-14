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
  return pages
    .flatMap((page) => {
      const phrase = terms.join(" ");
      let score = page.heading.includes(phrase) ? 6 : page.description.includes(phrase) ? 3 : 0;
      for (const term of terms) {
        if (page.heading.includes(term)) score += 4;
        else if (page.description.includes(term)) score += 2;
        else if (page.text.includes(term)) score += 1;
        else return [];
      }
      return [{ page, score }];
    })
    .sort((a, b) => b.score - a.score)
    .map(({ page }) => page);
}
