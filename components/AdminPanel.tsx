"use client";

import {
  Check,
  Code2,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  LayoutGrid,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  Save,
  Sliders,
  Sparkles,
  Trash2,
  User,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  toPublicConfig,
  type AccentColor,
  type WebsiteBot,
} from "@/lib/websites";
import { PortfolioChatWidget } from "./PortfolioChatWidget";

type AdminTab = "websites" | "settings" | "knowledge" | "embed";

const ACCENT_OPTIONS: Array<{ id: AccentColor; label: string; swatch: string }> = [
  { id: "indigo", label: "Indigo", swatch: "bg-indigo-500" },
  { id: "emerald", label: "Emerald", swatch: "bg-emerald-500" },
  { id: "cyan", label: "Cyan", swatch: "bg-cyan-500" },
  { id: "violet", label: "Violet", swatch: "bg-violet-500" },
  { id: "rose", label: "Rose", swatch: "bg-rose-500" },
];

interface AdminPanelProps {
  username: string;
}

export function AdminPanel({ username }: AdminPanelProps) {
  const router = useRouter();
  const [tab, setTab] = useState<AdminTab>("websites");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [websites, setWebsites] = useState<WebsiteBot[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Add Website Form
  const [newName, setNewName] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [adding, setAdding] = useState(false);

  // Actions
  const [saving, setSaving] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [origin, setOrigin] = useState("https://your-chatbot-host.com");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/websites")
      .then((res) => {
        if (res.status === 401) {
          router.replace("/");
          return null;
        }
        return res.ok ? res.json() : null;
      })
      .then((data: { websites?: WebsiteBot[] } | null) => {
        if (cancelled || !data) return;
        setOrigin(window.location.origin);
        const list = data.websites ?? [];
        setWebsites(list);
        if (list.length > 0) {
          setSelectedId(list[0].id);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  const selectedSite = useMemo(
    () => websites.find((w) => w.id === selectedId) ?? websites[0] ?? null,
    [websites, selectedId]
  );

  const showMessage = (type: "success" | "error", text: string) => {
    setFeedback({ type, text });
  };

  const handleAddWebsite = async (e: FormEvent) => {
    e.preventDefault();
    if (!newUrl.trim()) return;
    setAdding(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/websites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim() || undefined,
          url: newUrl.trim(),
        }),
      });

      const data = (await res.json()) as {
        website?: WebsiteBot;
        error?: string;
      };

      if (!res.ok || !data.website) {
        showMessage("error", data.error || "Could not crawl website URL.");
        return;
      }

      const added = data.website;
      setWebsites((prev) => [added, ...prev]);
      setSelectedId(added.id);
      setNewName("");
      setNewUrl("");
      showMessage(
        "success",
        `Added "${added.name}" and synced ${added.pages.length} page${added.pages.length === 1 ? "" : "s"} from URL!`
      );
    } catch {
      showMessage("error", "Network error while crawling website.");
    } finally {
      setAdding(false);
    }
  };

  const handleSyncWebsite = async (id: string) => {
    setSyncingId(id);
    setFeedback(null);

    try {
      const res = await fetch(`/api/websites/${encodeURIComponent(id)}/sync`, {
        method: "POST",
      });
      const data = (await res.json()) as {
        website?: WebsiteBot;
        error?: string;
      };

      if (!res.ok || !data.website) {
        showMessage("error", data.error || "Failed to re-sync website.");
        return;
      }

      const updated = data.website;
      setWebsites((prev) => prev.map((w) => (w.id === id ? updated : w)));
      showMessage(
        "success",
        `Re-synced "${updated.name}" (${updated.pages.length} pages fetched).`
      );
    } catch {
      showMessage("error", "Network error while syncing website.");
    } finally {
      setSyncingId(null);
    }
  };

  const handleDeleteWebsite = async (id: string) => {
    setDeletingId(id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/websites/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        if (res.status === 401) {
          router.replace("/");
          return;
        }
        showMessage("error", data.error || "Failed to delete website.");
        return;
      }
      setWebsites((prev) => {
        const next = prev.filter((w) => w.id !== id);
        if (selectedId === id) {
          setSelectedId(next[0]?.id ?? null);
        }
        if (next.length === 0) {
          setTab("websites");
        }
        return next;
      });
      setConfirmDeleteId(null);
      showMessage("success", "Website deleted successfully.");
    } catch {
      showMessage("error", "Network error while deleting website.");
    } finally {
      setDeletingId(null);
    }
  };

  const updateSelectedLocal = <K extends keyof WebsiteBot>(
    key: K,
    value: WebsiteBot[K]
  ) => {
    if (!selectedSite) return;
    setWebsites((prev) =>
      prev.map((w) => (w.id === selectedSite.id ? { ...w, [key]: value } : w))
    );
    setFeedback(null);
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedSite) return;
    setSaving(true);
    setFeedback(null);

    try {
      const res = await fetch(
        `/api/websites/${encodeURIComponent(selectedSite.id)}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: selectedSite.name,
            url: selectedSite.url,
            botName: selectedSite.botName,
            botSubtitle: selectedSite.botSubtitle,
            welcomeMessage: selectedSite.welcomeMessage,
            accentColor: selectedSite.accentColor,
            starterQuestions: selectedSite.starterQuestions,
            enabled: selectedSite.enabled,
          }),
        }
      );

      const data = (await res.json()) as {
        website?: WebsiteBot;
        error?: string;
      };
      if (!res.ok || !data.website) {
        showMessage("error", data.error || "Failed to save settings.");
        return;
      }

      const saved = data.website;
      setWebsites((prev) => prev.map((w) => (w.id === saved.id ? saved : w)));
      showMessage("success", `Saved widget settings for "${saved.name}".`);
    } catch {
      showMessage("error", "Network error while saving settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/");
    router.refresh();
  };

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "websites", label: "Websites", icon: LayoutGrid },
    { id: "settings", label: "Widget Settings", icon: Sliders },
    { id: "knowledge", label: "Synced URL Data", icon: FileText },
    { id: "embed", label: "Embed Code", icon: Code2 },
  ];

  const liveViewUrl = selectedSite ? `${origin}/view/${selectedSite.id}` : "";

  const htmlBubbleSnippet = selectedSite
    ? `<script src="${origin}/widget.js" data-site-id="${selectedSite.id}" defer></script>`
    : "";

  const nextjsBubbleSnippet = selectedSite
    ? `import Script from "next/script";

// Add inside app/layout.tsx (right before </body>):
<Script
  src="${origin}/widget.js"
  data-site-id="${selectedSite.id}"
  strategy="afterInteractive"
/>`
    : "";

  const iframeEmbedSnippet = selectedSite
    ? `<iframe
  src="${origin}/embed/${selectedSite.id}"
  title="${selectedSite.botName}"
  style="width:100%;max-width:420px;height:560px;border:1px solid #e5e7eb;border-radius:16px;"
></iframe>`
    : "";

  return (
    <div className="flex min-h-screen w-full bg-gray-100 text-gray-900">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-gray-900/30 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Admin Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-68 flex-col border-r border-gray-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Sidebar Header */}
        <div className="flex items-center justify-between border-b border-gray-200 px-4 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <Sparkles className="h-4.5 w-4.5" />
            </div>
            <div>
              <h1 className="text-sm font-semibold text-gray-900">
                SiteBot Admin
              </h1>
              <p className="text-[11px] text-gray-500">URL-Powered Chatbots</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900 lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="space-y-1 border-b border-gray-200 p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200"
                    : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Connected Websites Quick Selector */}
        <div className="flex min-h-0 flex-1 flex-col p-3">
          <div className="mb-2 flex items-center justify-between px-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
              Websites ({websites.length})
            </span>
            <button
              type="button"
              onClick={() => {
                setTab("websites");
                setSidebarOpen(false);
              }}
              className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-600 hover:bg-indigo-100"
            >
              + Add
            </button>
          </div>

          <div className="flex-1 space-y-1 overflow-y-auto">
            {websites.length === 0 ? (
              <p className="rounded-xl border border-dashed border-gray-300 bg-gray-50 px-3 py-4 text-center text-xs text-gray-500">
                No websites added yet
              </p>
            ) : (
              websites.map((site) => {
                const isSelected = site.id === selectedSite?.id;
                return (
                  <button
                    key={site.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(site.id);
                      if (tab === "websites") setTab("settings");
                      setSidebarOpen(false);
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
                      isSelected
                        ? "border border-gray-300 bg-gray-100 text-gray-900"
                        : "border border-transparent text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                    }`}
                  >
                    <Globe className="h-4 w-4 shrink-0 text-indigo-600" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium">{site.name}</p>
                      <p className="truncate text-[10px] text-gray-500">
                        {site.pages.length} page
                        {site.pages.length === 1 ? "" : "s"}
                      </p>
                    </div>
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        site.enabled ? "bg-emerald-500" : "bg-gray-300"
                      }`}
                    />
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Sidebar Footer: User & Logout */}
        <div className="border-t border-gray-200 p-3">
          <div className="mb-2 flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gray-200 text-gray-700">
              <User className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-gray-900">
                {username}
              </p>
              <p className="text-[10px] text-gray-500">Administrator</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-gray-700 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-gray-200 bg-white/95 px-4 py-3.5 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900 lg:hidden"
              aria-label="Open sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h2 className="text-base font-semibold text-gray-900">
                {navItems.find((n) => n.id === tab)?.label}
              </h2>
              {selectedSite && tab !== "websites" && (
                <p className="text-xs text-gray-500">
                  Active site:{" "}
                  <span className="font-medium text-gray-800">
                    {selectedSite.name}
                  </span>{" "}
                  ({selectedSite.url})
                </p>
              )}
            </div>
          </div>

          {selectedSite && (
            <button
              type="button"
              onClick={() => void handleSyncWebsite(selectedSite.id)}
              disabled={syncingId === selectedSite.id}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  syncingId === selectedSite.id ? "animate-spin" : ""
                }`}
              />
              {syncingId === selectedSite.id ? "Syncing..." : "Re-Sync URL"}
            </button>
          )}
        </header>

        <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-6 pb-24 sm:px-6">
          {/* Feedback Alert */}
          {feedback && (
            <div
              className={`rounded-xl border px-4 py-3 text-sm ${
                feedback.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-rose-200 bg-rose-50 text-rose-700"
              }`}
            >
              {feedback.text}
            </div>
          )}

          {loading ? (
            <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
              Loading websites...
            </div>
          ) : tab === "websites" ? (
            <>
              {/* Add Website Form */}
              <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6">
                <h3 className="text-base font-semibold text-gray-900">
                  Add a Website by URL
                </h3>
                <p className="mt-1 text-xs text-gray-500">
                  Enter any website URL (portfolio, blog, docs, or company site).
                  We fetch and index its pages automatically — no Gemini API key
                  required.
                </p>

                <form
                  onSubmit={handleAddWebsite}
                  className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12"
                >
                  <div className="sm:col-span-5">
                    <label
                      htmlFor="site-name"
                      className="mb-1 block text-xs font-medium text-gray-700"
                    >
                      Website Name (optional)
                    </label>
                    <input
                      id="site-name"
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="My Portfolio"
                      className="w-full rounded-xl border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-7">
                    <label
                      htmlFor="site-url"
                      className="mb-1 block text-xs font-medium text-gray-700"
                    >
                      Website URL <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="site-url"
                      type="text"
                      required
                      value={newUrl}
                      onChange={(e) => setNewUrl(e.target.value)}
                      placeholder="https://your-portfolio.com"
                      className="w-full rounded-xl border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-12">
                    <button
                      type="submit"
                      disabled={adding}
                      className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-60"
                    >
                      <Plus className="h-4 w-4" />
                      {adding
                        ? "Fetching Website Data..."
                        : "Fetch & Add Website"}
                    </button>
                  </div>
                </form>
              </section>

              {/* Connected Websites Grid */}
              <section className="space-y-3">
                <h3 className="text-sm font-semibold text-gray-800">
                  Connected Websites ({websites.length})
                </h3>

                {websites.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center">
                    <Globe className="mx-auto mb-3 h-8 w-8 text-gray-400" />
                    <p className="text-sm font-medium text-gray-700">
                      No websites connected yet
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      Paste your portfolio URL above to crawl its content and
                      create your first chatbot.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {websites.map((site) => (
                      <div
                        key={site.id}
                        className={`rounded-2xl border bg-white p-4 shadow-2xs transition ${
                          site.id === selectedSite?.id
                            ? "border-indigo-400 ring-1 ring-indigo-200"
                            : "border-gray-200"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="truncate text-sm font-semibold text-gray-900">
                              {site.name}
                            </h4>
                            <a
                              href={site.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-0.5 block truncate text-xs text-indigo-600 hover:underline"
                            >
                              {site.url}
                            </a>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                              site.enabled
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-gray-100 text-gray-500"
                            }`}
                          >
                            {site.enabled ? "Active" : "Disabled"}
                          </span>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-gray-500">
                          <span>
                            ID:{" "}
                            <code className="font-mono text-gray-700">
                              {site.id}
                            </code>
                          </span>
                          <span>
                            {site.pages.length} synced page
                            {site.pages.length === 1 ? "" : "s"}
                          </span>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedId(site.id);
                              setTab("settings");
                            }}
                            className="rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100"
                          >
                            Configure
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedId(site.id);
                              setTab("embed");
                            }}
                            className="rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100"
                          >
                            Embed
                          </button>
                          <a
                            href={`/view/${site.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Live View
                          </a>
                          <button
                            type="button"
                            onClick={() => void handleSyncWebsite(site.id)}
                            disabled={syncingId === site.id}
                            className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-60"
                          >
                            <RefreshCw
                              className={`h-3 w-3 ${
                                syncingId === site.id ? "animate-spin" : ""
                              }`}
                            />
                            Sync
                          </button>
                          {confirmDeleteId === site.id ? (
                            <div className="ml-auto flex items-center gap-1">
                              <button
                                type="button"
                                disabled={deletingId === site.id}
                                onClick={() => void handleDeleteWebsite(site.id)}
                                className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-60"
                              >
                                {deletingId === site.id
                                  ? "Deleting..."
                                  : "Confirm"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs text-gray-600 hover:bg-gray-100"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={deletingId === site.id}
                              onClick={() => setConfirmDeleteId(site.id)}
                              className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-gray-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-60"
                              title="Delete website"
                              aria-label={`Delete ${site.name}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : !selectedSite ? (
            <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500">
              Add a website first from the <strong>Websites</strong> tab.
            </div>
          ) : tab === "settings" ? (
            <form
              onSubmit={handleSaveSettings}
              className="space-y-5 rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-gray-900">
                    Customize Widget for {selectedSite.name}
                  </h3>
                  <p className="text-xs text-gray-500">
                    Test your changes live with the floating widget in the
                    bottom-right corner.
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-700">
                  <input
                    type="checkbox"
                    checked={selectedSite.enabled}
                    onChange={(e) =>
                      updateSelectedLocal("enabled", e.target.checked)
                    }
                    className="h-4 w-4 accent-indigo-600"
                  />
                  Widget Active
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">
                    Website Label
                  </label>
                  <input
                    type="text"
                    value={selectedSite.name}
                    onChange={(e) => updateSelectedLocal("name", e.target.value)}
                    className="w-full rounded-xl border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">
                    Source Website URL
                  </label>
                  <input
                    type="text"
                    value={selectedSite.url}
                    onChange={(e) => updateSelectedLocal("url", e.target.value)}
                    className="w-full rounded-xl border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">
                    Chatbot Name
                  </label>
                  <input
                    type="text"
                    value={selectedSite.botName}
                    onChange={(e) =>
                      updateSelectedLocal("botName", e.target.value)
                    }
                    className="w-full rounded-xl border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">
                    Subtitle
                  </label>
                  <input
                    type="text"
                    value={selectedSite.botSubtitle}
                    onChange={(e) =>
                      updateSelectedLocal("botSubtitle", e.target.value)
                    }
                    className="w-full rounded-xl border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700">
                  Welcome Message
                </label>
                <textarea
                  rows={2}
                  value={selectedSite.welcomeMessage}
                  onChange={(e) =>
                    updateSelectedLocal("welcomeMessage", e.target.value)
                  }
                  className="w-full resize-none rounded-xl border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-medium text-gray-700">
                  Accent Color
                </span>
                <div className="flex flex-wrap gap-2">
                  {ACCENT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateSelectedLocal("accentColor", opt.id)}
                      className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                        selectedSite.accentColor === opt.id
                          ? "border-gray-900 bg-gray-100 text-gray-900"
                          : "border-gray-200 bg-white text-gray-600 hover:border-gray-300"
                      }`}
                    >
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${opt.swatch}`}
                      />
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-700">
                    Starter Questions
                  </span>
                  {selectedSite.starterQuestions.length < 4 && (
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedLocal("starterQuestions", [
                          ...selectedSite.starterQuestions,
                          "",
                        ])
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add
                    </button>
                  )}
                </div>
                <div className="space-y-2">
                  {selectedSite.starterQuestions.map((q, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={q}
                        onChange={(e) =>
                          updateSelectedLocal(
                            "starterQuestions",
                            selectedSite.starterQuestions.map((item, i) =>
                              i === idx ? e.target.value : item
                            )
                          )
                        }
                        className="w-full rounded-xl border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedLocal(
                            "starterQuestions",
                            selectedSite.starterQuestions.filter(
                              (_, i) => i !== idx
                            )
                          )
                        }
                        className="rounded-lg p-2 text-gray-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 pt-4">
                {confirmDeleteId === selectedSite.id ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={deletingId === selectedSite.id}
                      onClick={() => void handleDeleteWebsite(selectedSite.id)}
                      className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-60"
                    >
                      {deletingId === selectedSite.id
                        ? "Deleting..."
                        : "Confirm Delete"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(selectedSite.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-700 transition hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Website
                  </button>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {saving ? "Saving..." : "Save Settings"}
                </button>
              </div>
            </form>
          ) : tab === "knowledge" ? (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
                <div>
                  <h3 className="text-base font-semibold text-gray-900">
                    Synced Pages from {selectedSite.url}
                  </h3>
                  <p className="text-xs text-gray-500">
                    {selectedSite.pages.length} page
                    {selectedSite.pages.length === 1 ? "" : "s"} indexed
                    {selectedSite.lastSyncedAt
                      ? ` · Last synced ${new Date(selectedSite.lastSyncedAt).toLocaleString()}`
                      : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSyncWebsite(selectedSite.id)}
                  disabled={syncingId === selectedSite.id}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      syncingId === selectedSite.id ? "animate-spin" : ""
                    }`}
                  />
                  Re-Crawl Website
                </button>
              </div>

              {selectedSite.pages.map((page, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-sm font-semibold text-gray-900">
                        {page.title}
                      </h4>
                      <a
                        href={page.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-indigo-600 hover:underline"
                      >
                        {page.url}
                      </a>
                    </div>
                    <span className="shrink-0 rounded-lg bg-gray-100 px-2 py-1 text-[11px] text-gray-600">
                      {page.sections.length} section
                      {page.sections.length === 1 ? "" : "s"}
                    </span>
                  </div>

                  {page.description && (
                    <p className="mt-2 text-xs text-gray-600">
                      {page.description}
                    </p>
                  )}

                  {(page.emails.length > 0 || page.socialLinks.length > 0) && (
                    <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                      {page.emails.map((email) => (
                        <span
                          key={email}
                          className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-700"
                        >
                          {email}
                        </span>
                      ))}
                      {page.socialLinks.slice(0, 4).map((link) => (
                        <span
                          key={link}
                          className="rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 text-gray-600"
                        >
                          {new URL(link).hostname}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-4 space-y-2">
                    {page.sections.slice(0, 6).map((sec, sIdx) => (
                      <div
                        key={sIdx}
                        className="rounded-xl border border-gray-200 bg-gray-50 p-3"
                      >
                        <p className="text-xs font-semibold text-gray-800">
                          {sec.heading}
                        </p>
                        <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-gray-600">
                          {sec.content}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </section>
          ) : (
            <section className="space-y-4">
              {/* Zero-Code Live Wrapper URL */}
              <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900">
                      No Code Access? Shareable Live Website + Floating Bubble Link
                    </h3>
                    <p className="mt-0.5 text-xs text-gray-500">
                      Opens <strong>{selectedSite.url}</strong> full-screen with
                      your floating chat bubble on top — zero edits to the
                      original website required.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={`/view/${selectedSite.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleCopy("view", liveViewUrl)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100"
                    >
                      {copiedKey === "view" ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>
                <pre className="mt-3 overflow-x-auto rounded-xl border border-gray-200 bg-gray-50 p-3.5 font-mono text-xs text-emerald-800">
                  <code>{liveViewUrl}</code>
                </pre>
              </div>

              {/* 1-Line Floating Bubble Script */}
              <div className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900">
                      Option 1 (Recommended): 1-Line Floating Chat Bubble
                    </h3>
                    <p className="mt-0.5 text-xs text-gray-500">
                      Paste before{" "}
                      <code className="font-mono text-gray-700">&lt;/body&gt;</code>{" "}
                      in any HTML / Vite / React site (or inside Google Tag
                      Manager). Adds a collapsible bottom-right chat bubble.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy("html", htmlBubbleSnippet)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100"
                  >
                    {copiedKey === "html" ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <pre className="mt-3 overflow-x-auto rounded-xl border border-gray-200 bg-gray-50 p-3.5 font-mono text-xs text-indigo-800">
                  <code>{htmlBubbleSnippet}</code>
                </pre>
              </div>

              {/* Next.js Portfolio Layout Snippet */}
              <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900">
                      Option 2: Next.js Portfolio (App Router)
                    </h3>
                    <p className="mt-0.5 text-xs text-gray-500">
                      Paste into your portfolio&apos;s{" "}
                      <code className="font-mono text-gray-700">
                        app/layout.tsx
                      </code>{" "}
                      — no extra packages needed in your portfolio.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy("nextjs", nextjsBubbleSnippet)
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100"
                  >
                    {copiedKey === "nextjs" ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <pre className="mt-3 overflow-x-auto rounded-xl border border-gray-200 bg-gray-50 p-3.5 font-mono text-xs text-emerald-800">
                  <code>{nextjsBubbleSnippet}</code>
                </pre>
              </div>

              {/* Inline Iframe */}
              <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900">
                      Option 3: Inline Iframe / Direct Chat Link
                    </h3>
                    <p className="mt-0.5 text-xs text-gray-500">
                      Direct link:{" "}
                      <code className="font-mono text-gray-700">
                        {origin}/embed/{selectedSite.id}
                      </code>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy("iframe", iframeEmbedSnippet)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100"
                  >
                    {copiedKey === "iframe" ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <pre className="mt-3 overflow-x-auto rounded-xl border border-gray-200 bg-gray-50 p-3.5 font-mono text-xs text-gray-800">
                  <code>{iframeEmbedSnippet}</code>
                </pre>
              </div>
            </section>
          )}
        </main>
      </div>

      {/* Live Preview Widget for Selected Website */}
      {selectedSite && (
        <PortfolioChatWidget
          key={selectedSite.id}
          configOverride={toPublicConfig(selectedSite)}
        />
      )}
    </div>
  );
}
