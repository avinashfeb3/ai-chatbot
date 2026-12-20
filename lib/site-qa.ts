import type { CrawledPage, CrawledSection, WebsiteBot } from "./websites";

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "can", "could", "do",
  "does", "for", "from", "get", "has", "have", "he", "her", "his", "how",
  "i", "in", "is", "it", "its", "me", "my", "of", "on", "or", "our", "she",
  "some", "tell", "that", "the", "their", "them", "there", "these", "they",
  "this", "to", "us", "was", "we", "were", "what", "when", "where", "which",
  "who", "why", "will", "with", "would", "you", "your", "about", "please",
  "more", "info", "information", "details", "give", "show", "website", "site",
  "built", "use", "uses", "offer", "offers",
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

interface SectionEntry {
  page: CrawledPage;
  section: CrawledSection;
}

function formatGroupAnswer(
  groupTitle: string,
  entries: SectionEntry[],
  siteUrl: string
): string {
  const intro = entries.find((e) => !e.section.parentHeading);
  const children = entries.filter((e) => Boolean(e.section.parentHeading));
  const sources = new Map<string, string>();
  entries.forEach((e) => sources.set(e.page.url, e.page.title));

  const lines: string[] = [`### ${groupTitle}`];

  if (intro && intro.section.content.length > 0) {
    // If there are no child items (like Skills), show the full formatted content
    if (children.length === 0) {
      const merged = entries.map((e) => e.section.content).join("\n");
      lines.push(merged.slice(0, 2200));
    } else {
      lines.push(intro.section.content.split("\n")[0]);
    }
  }

  if (children.length > 0) {
    const items = children.map(({ section }) => {
      const firstLines = section.content
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 4)
        .join(" — ");
      return `- **${section.heading}**: ${firstLines.slice(0, 260)}`;
    });
    lines.push(items.join("\n"));
  } else if (!intro) {
    const merged = entries
      .map((e) => `#### ${e.section.heading}\n${e.section.content.slice(0, 500)}`)
      .join("\n\n");
    lines.push(merged);
  }

  const sourceLinks =
    sources.size > 0
      ? Array.from(sources.entries())
          .map(([url, title]) => `[${title}](${url})`)
          .join(" · ")
      : `[${siteUrl}](${siteUrl})`;

  lines.push(`---\n*Source: ${sourceLinks}*`);
  return lines.join("\n\n");
}

function findGroupByPattern(
  allEntries: SectionEntry[],
  pattern: RegExp
): { title: string; entries: SectionEntry[] } | null {
  // Prefer actual section headings over the page's root <title>
  const matchingParent =
    allEntries.find(
      (e) =>
        e.section.heading !== e.page.title &&
        ((!e.section.parentHeading && pattern.test(e.section.heading)) ||
          (e.section.parentHeading && pattern.test(e.section.parentHeading)))
    ) ??
    allEntries.find(
      (e) =>
        (!e.section.parentHeading && pattern.test(e.section.heading)) ||
        (e.section.parentHeading && pattern.test(e.section.parentHeading))
    );

  if (!matchingParent) return null;

  const groupHeading =
    matchingParent.section.parentHeading || matchingParent.section.heading;

  const groupEntries = allEntries.filter(
    (e) =>
      e.section.heading === groupHeading ||
      e.section.parentHeading === groupHeading
  );

  return { title: groupHeading, entries: groupEntries };
}

function summarizeSnippet(content: string, queryTokens: string[]): string {
  const lines = content
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  if (lines.length <= 5 || content.length <= 520) {
    return content.slice(0, 680);
  }

  const scored = lines.map((line, idx) => {
    const tokens = new Set(tokenize(line));
    let hits = 0;
    for (const qt of queryTokens) {
      if (tokens.has(qt)) hits++;
    }
    return { line, idx, hits };
  });

  const top = scored
    .sort((a, b) => b.hits - a.hits || a.idx - b.idx)
    .slice(0, 6)
    .sort((a, b) => a.idx - b.idx)
    .map((s) => s.line);

  return top.join("\n").slice(0, 750);
}

export function answerFromWebsite(question: string, site: WebsiteBot): string {
  const trimmed = question.trim();
  const lower = trimmed.toLowerCase();

  if (site.pages.length === 0) {
    return `I don't have any synced content from **${site.name}** (${site.url}) yet. Please open the **Admin Panel** and click **Re-Sync URL** to fetch pages from this website.`;
  }

  const homepage = site.pages[0];
  const allEntries: SectionEntry[] = site.pages.flatMap((page) =>
    page.sections.map((section) => ({ page, section }))
  );

  // 1. Greeting intent
  if (
    /^(hi|hello|hey|good\s+(morning|afternoon|evening)|greetings)[!.?\s]*$/i.test(
      trimmed
    )
  ) {
    const summary = homepage.description ? `\n\n${homepage.description}` : "";
    const suggestions =
      site.starterQuestions.length > 0
        ? `\n\n**You can ask me:**\n${site.starterQuestions
            .map((q) => `- ${q}`)
            .join("\n")}`
        : "";

    return `Hi! I'm **${site.botName}** for [${site.name}](${site.url}).${summary}${suggestions}`;
  }

  // 2. Contact / email / phone / social links intent
  if (
    /\b(contact|email|mail|reach|hire|social|github|linkedin|twitter|phone|call|number|whatsapp)\b/i.test(
      lower
    )
  ) {
    const emails = Array.from(new Set(site.pages.flatMap((p) => p.emails)));
    const phones = Array.from(
      new Set(site.pages.flatMap((p) => p.phones ?? []))
    );
    const socials = Array.from(
      new Set(site.pages.flatMap((p) => p.socialLinks))
    );

    if (emails.length > 0 || phones.length > 0 || socials.length > 0) {
      const parts: string[] = [`### Contact Details — ${site.name}`];
      if (emails.length > 0) {
        parts.push(
          `**Email:** ${emails.map((e) => `[${e}](mailto:${e})`).join(", ")}`
        );
      }
      if (phones.length > 0) {
        parts.push(
          `**Phone:** ${phones
            .map((p) => `[${p}](tel:${p.replace(/\s+/g, "")})`)
            .join(", ")}`
        );
      }
      if (socials.length > 0) {
        parts.push(
          `**Social & Profiles:**\n${socials
            .map((l) => `- [${l}](${l})`)
            .join("\n")}`
        );
      }
      parts.push(`---\n*Source: [${homepage.title}](${homepage.url})*`);
      return parts.join("\n\n");
    }
  }

  // 2.5 Exact child item match (e.g. "Tell me about LRS Services" or "Online Travel Agency")
  // Exclude headings that are simply the site/owner name from the page <title>
  const pageTitleLower = homepage.title.toLowerCase();
  const exactChildMatch = allEntries.find(
    (e) =>
      Boolean(e.section.parentHeading) &&
      e.section.heading.length >= 4 &&
      !pageTitleLower.includes(e.section.heading.toLowerCase()) &&
      lower.includes(e.section.heading.toLowerCase())
  );
  if (exactChildMatch) {
    const { page, section } = exactChildMatch;
    return `### ${section.heading}\n*${section.parentHeading}*\n\n${section.content}\n\n---\n*Source: [${page.title}](${page.url})*`;
  }

  // 3. Dedicated category / parent-group intents (returns ALL items under that section!)
  if (
    /\b(projects?|portfolio|case stud(?:y|ies)|implementations?|apps? built)\b/i.test(
      lower
    ) &&
    !/\b(inquire|contact|hire)\b/i.test(lower)
  ) {
    const group = findGroupByPattern(
      allEntries,
      /\b(projects?|portfolio|case stud(?:y|ies)|implementations?)\b/i
    );
    if (group) {
      return formatGroupAnswer(group.title, group.entries, site.url);
    }
  }

  if (/\b(skills?|tech stack|technologies|tools?|frameworks?|stacks?|arsenal)\b/i.test(lower)) {
    const group = findGroupByPattern(
      allEntries,
      /\b(skills?|tools?|frameworks?|modern stacks?|tech stack|technolog(?:y|ies)|arsenal)\b/i
    );
    if (group) {
      return formatGroupAnswer(group.title, group.entries, site.url);
    }
  }

  if (/\b(services?|expertise|what.*offer|solutions?|pricing)\b/i.test(lower)) {
    const group = findGroupByPattern(
      allEntries,
      /\b(services?|expertise|solutions?|pricing|plans?)\b/i
    );
    if (group) {
      return formatGroupAnswer(group.title, group.entries, site.url);
    }
  }

  if (/\b(education|degree|college|university|mca|bca|school|qualification)\b/i.test(lower) && !/\b(work|experience|job|career)\b/i.test(lower)) {
    const eduEntries = allEntries.filter(
      (e) =>
        !/^(internship|full-time|part-time|contract)\b/i.test(
          e.section.content
        ) &&
        (/^education\b/i.test(e.section.content) ||
          /\b(mca|bca|b\.?tech|m\.?tech|bachelor|master|cbse|secondary|degree|education)\b/i.test(
            e.section.heading
          ))
    );
    if (eduEntries.length > 0) {
      return formatGroupAnswer("Education", eduEntries, site.url);
    }
  }

  if (/\b(experience|work history|career|track record|jobs?|intern|resume|background)\b/i.test(lower)) {
    const group = findGroupByPattern(
      allEntries,
      /\b(experience|track record|career|work)\b/i
    );
    if (group) {
      return formatGroupAnswer(group.title, group.entries, site.url);
    }
  }

  // 4. Site overview / "about" intent
  if (
    /\b(overview|summary|summarize|what is this|about this|who is|about me|about)\b/i.test(
      lower
    ) &&
    tokenize(trimmed).length <= 3
  ) {
    const intro =
      homepage.description ||
      homepage.sections[0]?.content.slice(0, 360) ||
      `Content fetched from ${site.url}.`;
    const topGroups = Array.from(
      new Set(
        allEntries
          .map((e) => e.section.parentHeading || e.section.heading)
          .filter((h) => h.length > 3 && h.length < 75 && h !== homepage.title)
      )
    ).slice(0, 6);

    return `### About ${site.name}\n\n${intro}\n\n${
      topGroups.length > 0
        ? `#### Key Sections on This Website\n${topGroups
            .map((h) => `- ${h}`)
            .join("\n")}\n\n`
        : ""
    }---\n*Source: [${homepage.title}](${homepage.url})*`;
  }

  // 5. Ranked keyword & phrase retrieval across all crawled sections
  const queryTokens = tokenize(trimmed);

  const docFreq = new Map<string, number>();
  for (const { section, page } of allEntries) {
    const unique = new Set(
      tokenize(
        `${page.title} ${section.parentHeading ?? ""} ${section.heading} ${section.content}`
      )
    );
    for (const token of unique) {
      docFreq.set(token, (docFreq.get(token) ?? 0) + 1);
    }
  }

  const totalDocs = Math.max(1, allEntries.length);
  const scored: Array<{ entry: SectionEntry; score: number }> = [];

  for (const entry of allEntries) {
    const { page, section } = entry;
    const headingTokens = tokenize(section.heading);
    const parentTokens = tokenize(section.parentHeading ?? "");
    const titleTokens = tokenize(`${page.title} ${page.description}`);
    const bodyTokens = tokenize(section.content);
    const combinedLower = `${section.parentHeading ?? ""} ${section.heading} ${section.content}`.toLowerCase();

    let score = 0;

    if (trimmed.length >= 4 && combinedLower.includes(lower)) {
      score += 8;
    }

    for (const qt of queryTokens) {
      const df = docFreq.get(qt) ?? 1;
      const idf = Math.log(1 + totalDocs / df);

      const headingHits = headingTokens.filter(
        (t) => t === qt || t.includes(qt)
      ).length;
      const parentHits = parentTokens.filter(
        (t) => t === qt || t.includes(qt)
      ).length;
      const titleHits = titleTokens.filter((t) => t === qt).length;
      const bodyHits = bodyTokens.filter((t) => t === qt).length;

      score += headingHits * 3.5 * idf;
      score += parentHits * 1.5 * idf;
      score += titleHits * 1.2 * idf;
      score += Math.min(bodyHits, 5) * 1.3 * idf;
    }

    if (score > 0) {
      scored.push({ entry, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    const suggestions =
      site.starterQuestions.length > 0
        ? site.starterQuestions.map((q) => `- ${q}`).join("\n")
        : `- [${homepage.title}](${homepage.url})`;

    return `I searched **${site.name}** (${site.pages.length} synced page${site.pages.length === 1 ? "" : "s"}), but couldn't find an exact match for *"${trimmed}"*.\n\n**Try asking:**\n${suggestions}\n\nOr visit [${site.url}](${site.url}).`;
  }

  // If the top match is a parent heading with child items, return the full group!
  const topSection = scored[0].entry.section;
  if (!topSection.parentHeading) {
    const children = allEntries.filter(
      (e) => e.section.parentHeading === topSection.heading
    );
    if (children.length >= 2) {
      return formatGroupAnswer(
        topSection.heading,
        [scored[0].entry, ...children],
        site.url
      );
    }
  }

  const topMatches = scored.slice(0, 3);
  const uniqueSources = new Map<string, string>();

  const answerBlocks = topMatches.map(({ entry }) => {
    uniqueSources.set(entry.page.url, entry.page.title);
    const snippet = summarizeSnippet(entry.section.content, queryTokens);
    const label = entry.section.parentHeading
      ? `${entry.section.heading} *(${entry.section.parentHeading})*`
      : entry.section.heading;
    return `#### ${label}\n${snippet}`;
  });

  const sourcesLine = Array.from(uniqueSources.entries())
    .map(([url, title]) => `[${title}](${url})`)
    .join(" · ");

  return `${answerBlocks.join("\n\n")}\n\n---\n*Sources: ${sourcesLine}*`;
}
