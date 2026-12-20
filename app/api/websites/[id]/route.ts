import { connection } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { normalizeWebsiteUrl } from "@/lib/crawler";
import { toPublicConfig } from "@/lib/websites";
import {
  readWebsites,
  sanitizeAccent,
  writeWebsites,
} from "@/lib/websites-store";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const { id } = await context.params;
  const sites = await readWebsites();

  const site =
    id === "default" ? sites.find((s) => s.enabled) ?? sites[0] : sites.find((s) => s.id === id);

  if (!site) {
    return Response.json(
      { error: "Website chatbot not found." },
      { status: 404, headers: CORS_HEADERS }
    );
  }

  return Response.json(
    { config: toPublicConfig(site) },
    { headers: CORS_HEADERS }
  );
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const sites = await readWebsites();
  const index = sites.findIndex((s) => s.id === id);
  if (index === -1) {
    return Response.json({ error: "Website not found." }, { status: 404 });
  }

  let body: {
    name?: string;
    url?: string;
    botName?: string;
    botSubtitle?: string;
    welcomeMessage?: string;
    accentColor?: string;
    starterQuestions?: string[];
    enabled?: boolean;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const current = sites[index];
  let nextUrl = current.url;
  if (typeof body.url === "string" && body.url.trim()) {
    try {
      nextUrl = normalizeWebsiteUrl(body.url);
    } catch (err) {
      return Response.json(
        { error: err instanceof Error ? err.message : "Invalid URL." },
        { status: 400 }
      );
    }
  }

  const updated = {
    ...current,
    name: body.name?.trim() || current.name,
    url: nextUrl,
    botName: body.botName?.trim() || current.botName,
    botSubtitle: body.botSubtitle?.trim() || current.botSubtitle,
    welcomeMessage: body.welcomeMessage?.trim() || current.welcomeMessage,
    accentColor: body.accentColor
      ? sanitizeAccent(body.accentColor)
      : current.accentColor,
    starterQuestions: Array.isArray(body.starterQuestions)
      ? body.starterQuestions
          .map((q) => String(q).trim())
          .filter(Boolean)
          .slice(0, 4)
      : current.starterQuestions,
    enabled:
      typeof body.enabled === "boolean" ? body.enabled : current.enabled,
  };

  sites[index] = updated;
  await writeWebsites(sites);

  return Response.json({ website: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const decodedId = decodeURIComponent(id);
    const sites = await readWebsites();
    const next = sites.filter((s) => s.id !== decodedId);
    if (next.length === sites.length) {
      return Response.json({ error: "Website not found." }, { status: 404 });
    }

    await writeWebsites(next);
    return Response.json({ ok: true, deletedId: decodedId });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to delete website.";
    return Response.json({ error: message }, { status: 500 });
  }
}
