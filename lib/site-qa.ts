import type { CrawledPage, CrawledSection, WebsiteBot } from "./websites";

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "can", "could", "do",
  "does", "for", "from", "get", "has", "have", "he", "her", "his", "how",
  "i", "in", "is", "it", "its", "me", "my", "of", "on", "or", "our", "she",
  "some", "tell", "that", "the", "their", "them", "there", "these", "they",
  "this", "to", "us", "was", "we", "were", "what", "when", "where", "which",
  "who", "why", "will", "with", "would", "you", "your", "about", "please",
  "more", "info", "information", "details", "give", "show", "website", "site",
]);

function stem(word: string): string {
  if (word.length > 5 && word.endsWith("ing")) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && word.endsWith("es")) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) {
    return word.slice(0, -1);
  }
  if (word.length > 4 && word.endsWith("ed")) return word.slice(0, -2);
  return word;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9+#.-]+/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w))
    .map(stem);
}

interface IndexedSection {
  page: CrawledPage;
  section: CrawledSection;
  score: number;
}

function summarizeSnippet(content: string, queryTokens: string[]): string {
  const sentences = content
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  if (sentences.length <= 3 || content.length <= 420) {
    return content.slice(0, 520);
  }

  const scored = sentences.map((sentence, idx) => {
    const tokens = new Set(tokenize(sentence));
    let hits = 0;
    for (const qt of queryTokens) {
      if (tokens.has(qt)) hits++;
    }
    return { sentence, idx, hits };
  });

  const top = scored
    .sort((a, b) => b.hits - a.hits || a.idx - b.idx)
    .slice(0, 4)
    .sort((a, b) => a.idx - b.idx)
    .map((s) => s.sentence);

  return top.join("\n\n").slice(0, 620);
}

export function answerFromWebsite(question: string, site: WebsiteBot): string {
  const trimmed = question.trim();
  const lower = trimmed.toLowerCase();

  if (site.pages.length === 0) {
    return `I don't have any synced content from **${site.name}** (${site.url}) yet. Please open the **Admin Panel** and click **Re-Sync URL** to fetch pages from this website.`;
  }

  const homepage = site.pages[0];

  // 1. Greeting intent
  if (/^(hi|hello|hey|good\s+(morning|afternoon|evening)|greetings)[!.?\s]*$/i.test(trimmed)) {
    const topics = Array.from(
      new Set(
        site.pages
          .flatMap((p) => p.sections.map((s) => s.heading))
          .filter((h) => h.length > 2 && h.length < 60)
      )
    ).slice(0, 5);

    const summary = homepage.description
      ? `\n\n${homepage.description}`
      : "";
    const topicsList =
      topics.length > 0
        ? `\n\n**Topics I can help with from [${site.name}](${site.url}):**\n${topics
            .map((t) => `- ${t}`)
            .join("\n")}`
        : "";

    return `Hi! I'm **${site.botName}**, trained directly on **${site.name}** (${site.pages.length} synced page${site.pages.length === 1 ? "" : "s"}).${summary}${topicsList}`;
  }

  // 2. Contact / email / social links intent
  if (
    /\b(contact|email|mail|reach|hire|social|github|linkedin|twitter|phone)\b/i.test(
      lower
    )
  ) {
    const emails = Array.from(new Set(site.pages.flatMap((p) => p.emails)));
    const socials = Array.from(new Set(site.pages.flatMap((p) => p.socialLinks)));

    const contactSections = site.pages.flatMap((page) =>
      page.sections
        .filter((s) => /contact|reach|connect|email|hire|get in touch/i.test(`${s.heading} ${s.content}`))
        .map((section) => ({ page, section }))
    );

    if (emails.length > 0 || socials.length > 0 || contactSections.length > 0) {
      const parts: string[] = [`### Contact Information from ${site.name}`];
      if (emails.length > 0) {
        parts.push(
          `**Email:** ${emails.map((e) => `[${e}](mailto:${e})`).join(", ")}`
        );
      }
      if (socials.length > 0) {
        parts.push(
          `**Links:**\n${socials.map((l) => `- [${l}](${l})`).join("\n")}`
        );
      }
      if (contactSections.length > 0) {
        const first = contactSections[0];
        parts.push(
          `> ${first.section.content.slice(0, 320)}\n\n*Source: [${first.page.title}](${first.page.url})*`
        );
      }
      return parts.join("\n\n");
    }
  }

  // 3. Site overview / "what is this site about" intent
  if (
    /\b(overview|summary|summarize|what is this|about this (site|website|portfolio)|who are you)\b/i.test(
      lower
    )
  ) {
    const intro =
      homepage.description ||
      homepage.sections[0]?.content.slice(0, 360) ||
      `Content fetched from ${site.url}.`;
    const pagesList = site.pages
      .map((p) => `- **[${p.title}](${p.url})**${p.description ? ` — ${p.description.slice(0, 110)}` : ""}`)
      .join("\n");

    return `### About ${site.name}\n\n${intro}\n\n#### Synced Pages (${site.pages.length})\n${pagesList}`;
  }

  // 4. Ranked keyword & phrase retrieval across all crawled sections
  const queryTokens = tokenize(trimmed);
  const allSections: Array<{ page: CrawledPage; section: CrawledSection }> =
    site.pages.flatMap((page) =>
      page.sections.map((section) => ({ page, section }))
    );

  // Document frequency for IDF weighting
  const docFreq = new Map<string, number>();
  for (const { section, page } of allSections) {
    const unique = new Set(
      tokenize(`${page.title} ${section.heading} ${section.content}`)
    );
    for (const token of unique) {
      docFreq.set(token, (docFreq.get(token) ?? 0) + 1);
    }
  }

  const totalDocs = Math.max(1, allSections.length);
  const scored: IndexedSection[] = [];

  for (const { page, section } of allSections) {
    const headingTokens = tokenize(section.heading);
    const titleTokens = tokenize(`${page.title} ${page.description}`);
    const bodyTokens = tokenize(section.content);
    const bodyLower = `${section.heading} ${section.content}`.toLowerCase();

    let score = 0;

    // Exact phrase boost
    if (trimmed.length >= 4 && bodyLower.includes(lower)) {
      score += 8;
    }

    for (const qt of queryTokens) {
      const df = docFreq.get(qt) ?? 1;
      const idf = Math.log(1 + totalDocs / df);

      const headingHits = headingTokens.filter((t) => t === qt || t.includes(qt)).length;
      const titleHits = titleTokens.filter((t) => t === qt).length;
      const bodyHits = bodyTokens.filter((t) => t === qt).length;

      score += headingHits * 3.5 * idf;
      score += titleHits * 2.0 * idf;
      score += Math.min(bodyHits, 5) * 1.2 * idf;
    }

    if (score > 0) {
      scored.push({ page, section, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    const headings = Array.from(
      new Set(
        site.pages
          .flatMap((p) => p.sections.map((s) => s.heading))
          .filter((h) => h.length > 2 && h.length < 70)
      )
    ).slice(0, 6);

    return `I searched all **${site.pages.length} synced page${site.pages.length === 1 ? "" : "s"}** on **${site.name}**, but couldn't find an exact match for *"${trimmed}"*.\n\n**Available topics on this website:**\n${
      headings.length > 0
        ? headings.map((h) => `- ${h}`).join("\n")
        : `- [${homepage.title}](${homepage.url})`
    }\n\nTry asking about one of the topics above, or visit [${site.url}](${site.url}).`;
  }

  const topMatches = scored.slice(0, 3);
  const uniqueSources = new Map<string, string>();

  const answerBlocks = topMatches.map((item) => {
    uniqueSources.set(item.page.url, item.page.title);
    const snippet = summarizeSnippet(item.section.content, queryTokens);
    return `#### ${item.section.heading}\n${snippet}`;
  });

  const sourcesLine = Array.from(uniqueSources.entries())
    .map(([url, title]) => `[${title}](${url})`)
    .join(" · ");

  return `${answerBlocks.join("\n\n")}\n\n---\n*Sources: ${sourcesLine}*`;
}
