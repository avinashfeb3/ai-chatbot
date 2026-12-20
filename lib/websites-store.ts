import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { AccentColor, WebsiteBot } from "./websites";

const REPO_DATA_PATH = path.join(process.cwd(), "data", "websites.json");
const TMP_DATA_PATH = path.join(os.tmpdir(), "sitebot-websites.json");
const REDIS_KEY = "sitebot:websites:v1";

function getRedisConfig() {
  const url =
    process.env.UPSTASH_REDIS_REST_URL?.trim() ||
    process.env.KV_REST_API_URL?.trim();
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ||
    process.env.KV_REST_API_TOKEN?.trim();
  return url && token ? { url: url.replace(/\/$/, ""), token } : null;
}

async function readJsonFile(filePath: string): Promise<WebsiteBot[] | null> {
  try {
    const raw = await readFile(filePath, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as WebsiteBot[]) : null;
  } catch {
    return null;
  }
}

export async function readWebsites(): Promise<WebsiteBot[]> {
  // 1. Permanent Redis / Vercel KV storage if configured
  const redis = getRedisConfig();
  if (redis) {
    try {
      const res = await fetch(redis.url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${redis.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(["GET", REDIS_KEY]),
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as { result?: string | null };
        if (typeof data.result === "string") {
          const parsed = JSON.parse(data.result);
          if (Array.isArray(parsed)) return parsed as WebsiteBot[];
        }
      }
    } catch {
      // Fall back to bundled seed file
    }
  }

  // 2. Serverless runtime /tmp file (if modified at runtime on Vercel)
  if (process.env.VERCEL) {
    const tmpSites = await readJsonFile(TMP_DATA_PATH);
    if (tmpSites !== null) return tmpSites;
  }

  // 3. Local or bundled data/websites.json
  const repoSites = await readJsonFile(REPO_DATA_PATH);
  return repoSites ?? [];
}

export async function writeWebsites(sites: WebsiteBot[]): Promise<void> {
  const serialized = JSON.stringify(sites, null, 2);

  // 1. Permanent Redis / Vercel KV storage if configured
  const redis = getRedisConfig();
  if (redis) {
    const res = await fetch(redis.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${redis.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(["SET", REDIS_KEY, serialized]),
    });
    if (res.ok) return;
  }

  // 2. Local filesystem write (or /tmp fallback on read-only serverless FS)
  try {
    await mkdir(path.dirname(REPO_DATA_PATH), { recursive: true });
    await writeFile(REPO_DATA_PATH, serialized, "utf-8");
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "EROFS" || code === "EACCES" || process.env.VERCEL) {
      await writeFile(TMP_DATA_PATH, serialized, "utf-8");
      return;
    }
    throw err;
  }
}

export async function getWebsiteById(id: string): Promise<WebsiteBot | null> {
  const sites = await readWebsites();
  return sites.find((s) => s.id === id) ?? null;
}

export function sanitizeAccent(color: unknown): AccentColor {
  const allowed: AccentColor[] = ["indigo", "emerald", "cyan", "violet", "rose"];
  return typeof color === "string" && allowed.includes(color as AccentColor)
    ? (color as AccentColor)
    : "indigo";
}

export function generateSiteId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 20);
  const rand = Math.random().toString(36).slice(2, 6);
  return `${slug || "site"}-${rand}`;
}
