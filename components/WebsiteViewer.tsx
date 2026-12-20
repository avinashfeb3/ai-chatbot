"use client";

import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { PublicWebsiteConfig } from "@/lib/websites";
import { PortfolioChatWidget } from "./PortfolioChatWidget";

export function WebsiteViewer({ siteId }: { siteId: string }) {
  const [config, setConfig] = useState<PublicWebsiteConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/websites/${encodeURIComponent(siteId)}`)
      .then((res) => {
        if (!res.ok) {
          if (!cancelled) {
            setNotFound(true);
            setLoading(false);
          }
          return null;
        }
        return res.json();
      })
      .then((data: { config?: PublicWebsiteConfig } | null) => {
        if (cancelled || !data?.config) return;
        setConfig(data.config);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setNotFound(true);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [siteId]);

  if (loading) {
    return (
      <div className="flex h-dvh w-full items-center justify-center bg-gray-100 text-sm text-gray-500">
        Loading live website...
      </div>
    );
  }

  if (notFound || !config) {
    return (
      <div className="flex h-dvh w-full flex-col items-center justify-center bg-gray-100 px-4 text-center text-gray-800">
        <h1 className="text-lg font-semibold text-gray-900">
          Website Not Found
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          This site link does not exist or was removed from the Admin Panel.
        </p>
        <Link
          href="/"
          className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          Go to Admin Login
        </Link>
      </div>
    );
  }

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-gray-100">
      {/* Live Website Full-Screen Frame */}
      <iframe
        src={config.url}
        title={config.name}
        className="h-full w-full border-0 bg-white"
        allow="clipboard-write; fullscreen"
      />

      {/* Subtle fallback link if the target site ever blocks iframe display */}
      <a
        href={config.url}
        target="_blank"
        rel="noopener noreferrer"
        className="fixed bottom-4 left-4 z-40 inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white/90 px-3 py-1.5 text-[11px] font-medium text-gray-700 shadow-sm backdrop-blur-xs transition hover:bg-white hover:text-gray-900"
      >
        <ExternalLink className="h-3 w-3" />
        Open Original Site
      </a>

      {/* Floating Chat Bubble Overlay */}
      <PortfolioChatWidget configOverride={config} />
    </div>
  );
}
