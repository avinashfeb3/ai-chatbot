import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { AccentColor, WebsiteBot } from "./websites";

const DATA_PATH = path.join(process.cwd(), "data", "websites.json");

export async function readWebsites(): Promise<WebsiteBot[]> {
  try {
    const raw = await readFile(DATA_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as WebsiteBot[]) : [];
  } catch {
    return [];
  }
}

export async function writeWebsites(sites: WebsiteBot[]): Promise<void> {
  await mkdir(path.dirname(DATA_PATH), { recursive: true });
  await writeFile(DATA_PATH, JSON.stringify(sites, null, 2), "utf-8");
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
