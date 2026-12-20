import { getAdminSession } from "@/lib/auth";
import { crawlWebsite } from "@/lib/crawler";
import { readWebsites, writeWebsites } from "@/lib/websites-store";

export async function POST(
  _request: Request,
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

  const current = sites[index];
  try {
    const result = await crawlWebsite(current.url);
    const updated = {
      ...current,
      url: result.normalizedUrl,
      pages: result.pages,
      starterQuestions: result.starterQuestions,
      lastSyncedAt: Date.now(),
      lastError: null,
    };
    sites[index] = updated;
    await writeWebsites(sites);
    return Response.json({ website: updated });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to re-sync website.";
    sites[index] = { ...current, lastError: message };
    await writeWebsites(sites);
    return Response.json({ error: message }, { status: 422 });
  }
}
