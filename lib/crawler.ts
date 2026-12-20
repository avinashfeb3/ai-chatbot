import type { CrawledPage, CrawledSection } from "./websites";

const SKIP_EXTENSIONS =
  /\.(png|jpe?g|gif|webp|svg|ico|pdf|zip|gz|tar|mp4|mp3|woff2?|ttf|eot|css|js|json|xml)$/i;

const SOCIAL_DOMAINS = [
  "github.com",
  "linkedin.com",
  "twitter.com",
  "x.com",
  "youtube.com",
  "instagram.com",
  "dribbble.com",
  "behance.net",
];

const UI_NOISE_LINES = [
  /^\d{2}\s*\/\/\s*.+$/i,
  /^\/\/\s*[^/\n]{2,40}$/i,
  /^(inquire for project|view case study\s*→?|view full interactive resume|call directly|send email|copy|scroll|explore projects|resume|contact me|>\s*terminal|connect:?|available to call|quick response)$/i,
  /^(all|featured)\s*(featured)?$/i,
  /^category\s*:\s*.+$/i,
  /^(php|react js|next js|all)(\s+(php|react js|next js|featured|all))+$/i,
  /^all technologies\b.+$/i,
];

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) =>
      String.fromCharCode(parseInt(hex, 16))
    );
}

function cleanText(html: string): string {
  const raw = decodeHtmlEntities(
    html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|tr|h[1-6]|section|article)>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\r/g, "");

  const lines = raw
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => {
      if (!line) return false;
      return !UI_NOISE_LINES.some((re) => re.test(line));
    });

  // Compact skill meter patterns like: "HTML5 Primary" + "98 %" + "Frontend"
  const compacted: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const cur = lines[i];
    const next = lines[i + 1];
    const next2 = lines[i + 2];
    if (next && /^\d{1,3}\s*%$/.test(next)) {
      const skillName = cur.replace(/\s+Primary$/i, "").trim();
      const pct = next.replace(/\s+/g, "");
      if (
        next2 &&
        next2.length <= 32 &&
        /^(frontend|backend|devops|tools|ai|database|cloud|mobile|design|testing)/i.test(
          next2
        )
      ) {
        compacted.push(`- **${skillName}** (${pct} — ${next2})`);
        i += 2;
      } else {
        compacted.push(`- **${skillName}** (${pct})`);
        i += 1;
      }
      continue;
    }
    compacted.push(cur);
  }

  return compacted.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function normalizeWebsiteUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error("Website URL is required.");
  }
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(withProtocol);
  } catch {
    throw new Error(
      "Please enter a valid website URL (e.g. https://example.com)."
    );
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http:// and https:// URLs are supported.");
  }

  parsed.hash = "";
  return parsed.toString();
}

function extractMetaDescription(html: string): string {
  const metaMatches = [
    /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i,
    /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i,
  ];
  for (const regex of metaMatches) {
    const match = regex.exec(html);
    if (match?.[1]) {
      return decodeHtmlEntities(match[1]).trim();
    }
  }
  return "";
}

function extractTitle(html: string, fallbackUrl: string): string {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  if (titleMatch?.[1]) {
    const cleaned = decodeHtmlEntities(
      titleMatch[1].replace(/<[^>]+>/g, " ")
    )
      .replace(/\s+/g, " ")
      .trim();
    if (cleaned) return cleaned;
  }
  const h1Match = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  if (h1Match?.[1]) {
    const cleaned = cleanText(h1Match[1]);
    if (cleaned) return cleaned;
  }
  return new URL(fallbackUrl).hostname;
}

function extractEmails(text: string, html: string): string[] {
  const found = new Set<string>();
  const mailtoRegex =
    /mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi;
  let m: RegExpExecArray | null;
  while ((m = mailtoRegex.exec(html)) !== null) {
    found.add(m[1].toLowerCase());
  }
  const textRegex = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g;
  while ((m = textRegex.exec(text)) !== null) {
    if (!m[0].endsWith(".png") && !m[0].endsWith(".jpg")) {
      found.add(m[0].toLowerCase());
    }
  }
  return Array.from(found).slice(0, 6);
}

function extractPhones(text: string, html: string): string[] {
  const byLast10 = new Map<string, string>();
  const addPhone = (raw: string) => {
    const cleaned = raw.replace(/\s+/g, " ").trim();
    const digits = cleaned.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 15) return;
    const key = digits.slice(-10);
    const existing = byLast10.get(key);
    // Prefer formatted number with country code (+)
    if (!existing || (cleaned.startsWith("+") && !existing.startsWith("+"))) {
      byLast10.set(key, cleaned);
    }
  };

  const telRegex = /tel:([+\d][\d\s().-]{7,18}\d)/gi;
  let m: RegExpExecArray | null;
  while ((m = telRegex.exec(html)) !== null) {
    addPhone(m[1]);
  }
  const phoneRegex =
    /(\+\d{1,3}[\s.-]?\d{3,5}[\s.-]?\d{3,6}(?:[\s.-]?\d{2,4})?)/g;
  while ((m = phoneRegex.exec(text)) !== null) {
    addPhone(m[1]);
  }
  return Array.from(byLast10.values()).slice(0, 4);
}

function extractLinks(html: string, pageUrl: string, origin: string) {
  const internalLinks = new Set<string>();
  const socialLinks = new Set<string>();
  const hrefRegex = /<a[^>]+href=["']([^"'#]+)["']/gi;
  let m: RegExpExecArray | null;

  while ((m = hrefRegex.exec(html)) !== null) {
    const rawHref = m[1].trim();
    if (
      !rawHref ||
      rawHref.startsWith("mailto:") ||
      rawHref.startsWith("tel:") ||
      rawHref.startsWith("javascript:")
    ) {
      continue;
    }
    try {
      const resolved = new URL(rawHref, pageUrl);
      resolved.hash = "";
      if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
        continue;
      }

      if (SOCIAL_DOMAINS.some((domain) => resolved.hostname.includes(domain))) {
        socialLinks.add(resolved.toString());
        continue;
      }

      if (
        resolved.origin === origin &&
        !SKIP_EXTENSIONS.test(resolved.pathname) &&
        !resolved.pathname.startsWith("/api/") &&
        !resolved.pathname.startsWith("/admin")
      ) {
        internalLinks.add(resolved.toString());
      }
    } catch {
      // Ignore malformed links
    }
  }

  return {
    internalLinks: Array.from(internalLinks),
    socialLinks: Array.from(socialLinks).slice(0, 8),
  };
}

function extractSections(html: string, pageTitle: string): CrawledSection[] {
  const bodyMatch =
    /<main[^>]*>([\s\S]*?)<\/main>/i.exec(html) ??
    /<body[^>]*>([\s\S]*?)<\/body>/i.exec(html);
  const rawBody = bodyMatch?.[1] ?? html;

  const stripped = rawBody
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(
      /<(script|style|noscript|svg|iframe|template|nav)[^>]*>[\s\S]*?<\/\1>/gi,
      " "
    );

  const sections: CrawledSection[] = [];
  const headingSplitRegex = /(<h([1-4])[^>]*>[\s\S]*?<\/h\2>)/gi;

  let currentH2: string | undefined = undefined;
  let currentHeading = pageTitle || "Overview";
  let currentLevel = 1;
  let lastIndex = 0;

  const pushContent = (rawSegment: string) => {
    const content = cleanText(rawSegment);
    if (content.length < 20) return;

    const parentHeading =
      currentLevel >= 3 && currentH2 && currentH2 !== currentHeading
        ? currentH2
        : undefined;

    if (content.length <= 2400) {
      sections.push({
        heading: currentHeading,
        ...(parentHeading ? { parentHeading } : {}),
        content,
      });
      return;
    }

    const lines = content.split("\n").filter((l) => l.trim().length > 0);
    let buffer = "";
    for (const line of lines) {
      if ((buffer + "\n" + line).length > 1800 && buffer.length > 0) {
        sections.push({
          heading: currentHeading,
          ...(parentHeading ? { parentHeading } : {}),
          content: buffer.trim(),
        });
        buffer = line;
      } else {
        buffer = buffer ? `${buffer}\n${line}` : line;
      }
    }
    if (buffer.trim().length >= 20) {
      sections.push({
        heading: currentHeading,
        ...(parentHeading ? { parentHeading } : {}),
        content: buffer.trim(),
      });
    }
  };

  let match: RegExpExecArray | null;
  while ((match = headingSplitRegex.exec(stripped)) !== null) {
    const beforeHeading = stripped.slice(lastIndex, match.index);
    pushContent(beforeHeading);

    const level = Number(match[2]);
    const headingText = decodeHtmlEntities(match[1].replace(/<[^>]+>/g, " "))
      .replace(/\s+/g, " ")
      .trim();

    if (headingText.length >= 2 && headingText.length <= 160) {
      currentHeading = headingText;
      currentLevel = level;
      if (level <= 2) {
        currentH2 = headingText;
      }
    }

    lastIndex = match.index + match[0].length;
  }

  pushContent(stripped.slice(lastIndex));

  if (sections.length === 0) {
    const fallbackText = cleanText(stripped);
    if (fallbackText.length > 15) {
      sections.push({
        heading: pageTitle || "Page Content",
        content: fallbackText.slice(0, 1500),
      });
    }
  }

  return sections.slice(0, 60);
}

function getShortSubjectName(siteTitle: string): string {
  const cleaned = siteTitle.split(/[|–—-]/)[0]?.trim() ?? siteTitle.trim();
  if (cleaned.length >= 2 && cleaned.length <= 36) {
    return cleaned;
  }
  return "this website";
}

const NOISY_HEADING =
  /^(home|menu|navigation|skip to|copyright|all rights|privacy|terms|404|error|loading|close|search|\+?\d[\d\s()-]{6,})$/i;

function isCleanHeading(heading: string, pageTitle: string): boolean {
  const h = heading.trim();
  if (h.length < 4 || h.length > 72) return false;
  if (h.includes("@") || /^https?:\/\//i.test(h)) return false;
  if (NOISY_HEADING.test(h)) return false;
  if (pageTitle && h.toLowerCase() === pageTitle.toLowerCase()) return false;
  return true;
}

export function generateStarterQuestions(
  pages: CrawledPage[],
  siteName: string
): string[] {
  const subject = getShortSubjectName(pages[0]?.title || siteName);
  const questions: string[] = [];
  const seen = new Set<string>();

  const addQuestion = (q: string) => {
    const key = q.trim().toLowerCase();
    if (!q.trim() || seen.has(key) || questions.length >= 4) return;
    seen.add(key);
    questions.push(q.trim());
  };

  const allSections = pages.flatMap((p) => p.sections);
  const combinedHeadings = allSections
    .map((s) => `${s.parentHeading ?? ""} ${s.heading}`)
    .join("\n");
  const combinedText = allSections
    .map((s) => `${s.heading}\n${s.content}`)
    .join("\n");

  // Dynamically generate natural, accurate questions based on what was ACTUALLY found on the live URL
  if (/\b(projects?|portfolio|case stud(?:y|ies)|implementations?)\b/i.test(combinedHeadings)) {
    addQuestion(`What projects has ${subject} built?`);
  }

  if (/\b(skills?|tools?|frameworks?|stacks?|technolog(?:y|ies)|arsenal)\b/i.test(combinedHeadings)) {
    addQuestion(`What skills and technologies does ${subject} use?`);
  }

  if (/\b(experience|track record|career|intern|sopra|concentrix|employment)\b/i.test(combinedText)) {
    addQuestion(`What is ${subject}'s work experience and education?`);
  }

  if (/\b(services?|expertise|solutions?|pricing|plans?|offers?)\b/i.test(combinedHeadings)) {
    addQuestion(`What services does ${subject} offer?`);
  }

  const hasContact = pages.some(
    (p) =>
      p.emails.length > 0 ||
      (p.phones && p.phones.length > 0) ||
      p.socialLinks.length > 0
  );
  if (hasContact && questions.length < 4) {
    addQuestion(`How can I contact ${subject}?`);
  }

  // For non-portfolio websites (blogs, docs, SaaS, etc.), fill from top crawled headings
  if (questions.length < 4) {
    const topHeadings = Array.from(
      new Set(
        pages.flatMap((p) =>
          p.sections
            .map((s) => s.parentHeading || s.heading)
            .filter((h) => isCleanHeading(h, p.title))
        )
      )
    );
    for (const h of topHeadings) {
      if (questions.length >= 4) break;
      if (h.endsWith("?")) {
        addQuestion(h);
      } else {
        addQuestion(`Tell me about ${h}`);
      }
    }
  }

  if (questions.length === 0) {
    addQuestion(`What is ${subject} about?`);
    addQuestion(`How can I contact ${subject}?`);
  }

  return questions.slice(0, 4);
}

export async function crawlWebsite(
  rawUrl: string,
  maxPages = 5
): Promise<{
  pages: CrawledPage[];
  siteTitle: string;
  normalizedUrl: string;
  starterQuestions: string[];
}> {
  const normalizedUrl = normalizeWebsiteUrl(rawUrl);
  const origin = new URL(normalizedUrl).origin;
  const limit = Math.min(10, Math.max(1, Math.floor(maxPages)));

  const visited = new Set<string>();
  const queue: string[] = [normalizedUrl];
  const pages: CrawledPage[] = [];
  let firstError: string | null = null;

  while (queue.length > 0 && pages.length < limit) {
    const currentUrl = queue.shift()!;
    const canonical = currentUrl.replace(/\/$/, "");
    if (visited.has(canonical)) continue;
    visited.add(canonical);

    try {
      const res = await fetch(currentUrl, {
        headers: {
          "User-Agent": "SiteBotCrawler/1.0 (+Portfolio-Chatbot)",
          Accept: "text/html,application/xhtml+xml",
        },
        redirect: "follow",
        signal: AbortSignal.timeout(10000),
      });

      if (!res.ok) {
        if (pages.length === 0) {
          firstError = `Website returned HTTP ${res.status} (${res.statusText || "Error"}).`;
        }
        continue;
      }

      const contentType = res.headers.get("content-type") ?? "";
      if (
        !contentType.includes("text/html") &&
        !contentType.includes("application/xhtml")
      ) {
        if (pages.length === 0) {
          firstError = `URL did not return HTML content (${contentType || "unknown type"}).`;
        }
        continue;
      }

      const html = await res.text();
      const title = extractTitle(html, res.url || currentUrl);
      const description = extractMetaDescription(html);
      const sections = extractSections(html, title);
      const rawVisibleText = `${description}\n${sections
        .map((s) => `${s.heading}\n${s.content}`)
        .join("\n")}`;
      const emails = extractEmails(rawVisibleText, html);
      const phones = extractPhones(rawVisibleText, html);
      const { internalLinks, socialLinks } = extractLinks(
        html,
        res.url || currentUrl,
        origin
      );

      pages.push({
        url: res.url || currentUrl,
        title,
        description,
        sections,
        emails,
        phones,
        socialLinks,
        crawledAt: Date.now(),
      });

      for (const link of internalLinks) {
        const key = link.replace(/\/$/, "");
        if (!visited.has(key) && queue.length < limit * 4) {
          queue.push(link);
        }
      }
    } catch (err) {
      if (pages.length === 0) {
        firstError =
          err instanceof Error
            ? `Could not fetch website: ${err.message}`
            : "Could not fetch website URL.";
      }
    }
  }

  if (pages.length === 0) {
    throw new Error(
      firstError || "Could not extract any readable HTML pages from that URL."
    );
  }

  const siteTitle = pages[0].title;
  return {
    pages,
    siteTitle,
    normalizedUrl,
    starterQuestions: generateStarterQuestions(pages, siteTitle),
  };
}
