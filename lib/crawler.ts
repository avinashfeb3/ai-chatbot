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
  return decodeHtmlEntities(
    html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|tr|h[1-6]|section|article)>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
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
    throw new Error("Please enter a valid website URL (e.g. https://example.com).");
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
    const cleaned = cleanText(titleMatch[1]);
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
  const mailtoRegex = /mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi;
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

function extractLinks(html: string, pageUrl: string, origin: string) {
  const internalLinks = new Set<string>();
  const socialLinks = new Set<string>();
  const hrefRegex = /<a[^>]+href=["']([^"'#]+)["']/gi;
  let m: RegExpExecArray | null;

  while ((m = hrefRegex.exec(html)) !== null) {
    const rawHref = m[1].trim();
    if (!rawHref || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:") || rawHref.startsWith("javascript:")) {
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
  // Prefer <main> or <article> or <body>
  const bodyMatch =
    /<main[^>]*>([\s\S]*?)<\/main>/i.exec(html) ??
    /<body[^>]*>([\s\S]*?)<\/body>/i.exec(html);
  const rawBody = bodyMatch?.[1] ?? html;

  const stripped = rawBody
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|iframe|template)[^>]*>[\s\S]*?<\/\1>/gi, " ");

  const sections: CrawledSection[] = [];
  const headingSplitRegex = /(<h[1-4][^>]*>[\s\S]*?<\/h[1-4]>)/gi;
  const parts = stripped.split(headingSplitRegex);

  let currentHeading = pageTitle || "Overview";

  for (const part of parts) {
    if (!part.trim()) continue;
    const isHeading = /^<h[1-4][^>]*>/i.test(part);
    if (isHeading) {
      const headingText = cleanText(part).replace(/\n/g, " ").trim();
      if (headingText.length >= 2 && headingText.length <= 160) {
        currentHeading = headingText;
      }
      continue;
    }

    const content = cleanText(part);
    if (content.length < 25) continue;

    // Split very large chunks so search retrieval stays focused
    if (content.length <= 1200) {
      sections.push({ heading: currentHeading, content });
    } else {
      const paragraphs = content.split(/\n+/).filter((p) => p.trim().length > 0);
      let buffer = "";
      for (const para of paragraphs) {
        if ((buffer + "\n" + para).length > 1000 && buffer.length > 0) {
          sections.push({ heading: currentHeading, content: buffer.trim() });
          buffer = para;
        } else {
          buffer = buffer ? `${buffer}\n${para}` : para;
        }
      }
      if (buffer.trim().length >= 25) {
        sections.push({ heading: currentHeading, content: buffer.trim() });
      }
    }
  }

  // Fallback if page has minimal semantic structure
  if (sections.length === 0) {
    const fallbackText = cleanText(stripped);
    if (fallbackText.length > 15) {
      sections.push({
        heading: pageTitle || "Page Content",
        content: fallbackText.slice(0, 1500),
      });
    }
  }

  return sections.slice(0, 40);
}

export async function crawlWebsite(
  rawUrl: string,
  maxPages = 5
): Promise<{ pages: CrawledPage[]; siteTitle: string; normalizedUrl: string }> {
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
      if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
        if (pages.length === 0) {
          firstError = `URL did not return HTML content (${contentType || "unknown type"}).`;
        }
        continue;
      }

      const html = await res.text();
      const title = extractTitle(html, res.url || currentUrl);
      const description = extractMetaDescription(html);
      const sections = extractSections(html, title);
      const fullText = `${description}\n${sections.map((s) => s.content).join("\n")}`;
      const emails = extractEmails(fullText, html);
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

  return {
    pages,
    siteTitle: pages[0].title,
    normalizedUrl,
  };
}
