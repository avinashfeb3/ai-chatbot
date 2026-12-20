import { connection } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { crawlWebsite } from "@/lib/crawler";
import {
  generateSiteId,
  readWebsites,
  sanitizeAccent,
  writeWebsites,
} from "@/lib/websites-store";
import type { WebsiteBot } from "@/lib/websites";

export async function GET() {
  await connection();
  const session = await getAdminSession();
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const websites = await readWebsites();
  return Response.json({ websites });
}

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    name?: string;
    url?: string;
    botName?: string;
    botSubtitle?: string;
    welcomeMessage?: string;
    accentColor?: string;
    starterQuestions?: string[];
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const rawUrl = body.url?.trim() ?? "";
  if (!rawUrl) {
    return Response.json({ error: "Website URL is required." }, { status: 400 });
  }

  let crawlResult;
  try {
    crawlResult = await crawlWebsite(rawUrl);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to crawl website URL.";
    return Response.json({ error: message }, { status: 422 });
  }

  const siteName = body.name?.trim() || crawlResult.siteTitle || "My Website";
  const now = Date.now();

  const newSite: WebsiteBot = {
    id: generateSiteId(siteName),
    name: siteName,
    url: crawlResult.normalizedUrl,
    botName: body.botName?.trim() || `${siteName} Assistant`,
    botSubtitle:
      body.botSubtitle?.trim() ||
      `Answers from ${new URL(crawlResult.normalizedUrl).hostname}`,
    welcomeMessage:
      body.welcomeMessage?.trim() ||
      `Hi! Ask me anything about ${siteName}. I answer directly from the website's live content.`,
    accentColor: sanitizeAccent(body.accentColor),
    starterQuestions:
      Array.isArray(body.starterQuestions) && body.starterQuestions.length > 0
        ? body.starterQuestions.map((q) => String(q).trim()).filter(Boolean).slice(0, 4)
        : [
            `What is ${siteName} about?`,
            "How can I contact you?",
            "What topics or projects are on this site?",
          ],
    enabled: true,
    pages: crawlResult.pages,
    lastSyncedAt: now,
    lastError: null,
    createdAt: now,
  };

  const existing = await readWebsites();
  await writeWebsites([newSite, ...existing]);

  return Response.json({ website: newSite }, { status: 201 });
}
