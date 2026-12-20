export type AccentColor = "indigo" | "emerald" | "cyan" | "violet" | "rose";

export interface CrawledSection {
  heading: string;
  parentHeading?: string;
  content: string;
}

export interface CrawledPage {
  url: string;
  title: string;
  description: string;
  sections: CrawledSection[];
  emails: string[];
  phones?: string[];
  socialLinks: string[];
  crawledAt: number;
}

export interface WebsiteBot {
  id: string;
  name: string;
  url: string;
  botName: string;
  botSubtitle: string;
  welcomeMessage: string;
  accentColor: AccentColor;
  starterQuestions: string[];
  enabled: boolean;
  pages: CrawledPage[];
  lastSyncedAt: number | null;
  lastError: string | null;
  createdAt: number;
}

export interface PublicWebsiteConfig {
  id: string;
  name: string;
  url: string;
  botName: string;
  botSubtitle: string;
  welcomeMessage: string;
  accentColor: AccentColor;
  starterQuestions: string[];
  enabled: boolean;
  pageCount: number;
  lastSyncedAt: number | null;
}

export function toPublicConfig(site: WebsiteBot): PublicWebsiteConfig {
  return {
    id: site.id,
    name: site.name,
    url: site.url,
    botName: site.botName,
    botSubtitle: site.botSubtitle,
    welcomeMessage: site.welcomeMessage,
    accentColor: site.accentColor,
    starterQuestions: site.starterQuestions,
    enabled: site.enabled,
    pageCount: site.pages.length,
    lastSyncedAt: site.lastSyncedAt,
  };
}
