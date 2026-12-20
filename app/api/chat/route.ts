import { answerFromWebsite } from "@/lib/site-qa";
import { readWebsites } from "@/lib/websites-store";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: Request) {
  let body: {
    siteId?: string;
    messages?: Array<{ role: "user" | "assistant"; content: string }>;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json(
      { error: "Invalid JSON body." },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  const messages = Array.isArray(body.messages) ? body.messages : [];
  const lastUserMessage =
    [...messages].reverse().find((m) => m.role === "user")?.content?.trim() ??
    "";

  if (!lastUserMessage) {
    return Response.json(
      { error: "Please enter a message." },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  const sites = await readWebsites();
  const site =
    body.siteId && body.siteId !== "default"
      ? sites.find((s) => s.id === body.siteId)
      : sites.find((s) => s.enabled) ?? sites[0];

  if (!site) {
    return Response.json(
      {
        error:
          "No website connected yet. Open /admin to add your first website URL.",
      },
      { status: 404, headers: CORS_HEADERS }
    );
  }

  if (!site.enabled) {
    return Response.json(
      { error: "This chatbot widget is currently disabled by the admin." },
      { status: 503, headers: CORS_HEADERS }
    );
  }

  const answer = answerFromWebsite(lastUserMessage, site);
  const tokens = answer.match(/\S+\s*|\n+/g) ?? [answer];
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      for (const token of tokens) {
        if (request.signal.aborted) break;
        controller.enqueue(encoder.encode(token));
        await sleep(10);
      }
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
