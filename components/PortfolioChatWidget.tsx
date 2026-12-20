"use client";

import {
  ArrowUp,
  Globe,
  MessageCircle,
  RotateCcw,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import type { AccentColor, PublicWebsiteConfig } from "@/lib/websites";
import { MarkdownContent } from "./MarkdownContent";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  error?: boolean;
}

const ACCENT_STYLES: Record<
  AccentColor,
  { button: string; badge: string; bubble: string }
> = {
  indigo: {
    button: "bg-indigo-600 hover:bg-indigo-700 shadow-indigo-600/25",
    badge: "bg-indigo-50 text-indigo-600 border-indigo-200",
    bubble: "bg-indigo-600 text-white border-indigo-600",
  },
  emerald: {
    button: "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/25",
    badge: "bg-emerald-50 text-emerald-600 border-emerald-200",
    bubble: "bg-emerald-600 text-white border-emerald-600",
  },
  cyan: {
    button: "bg-cyan-600 hover:bg-cyan-700 shadow-cyan-600/25",
    badge: "bg-cyan-50 text-cyan-600 border-cyan-200",
    bubble: "bg-cyan-600 text-white border-cyan-600",
  },
  violet: {
    button: "bg-violet-600 hover:bg-violet-700 shadow-violet-600/25",
    badge: "bg-violet-50 text-violet-600 border-violet-200",
    bubble: "bg-violet-600 text-white border-violet-600",
  },
  rose: {
    button: "bg-rose-600 hover:bg-rose-700 shadow-rose-600/25",
    badge: "bg-rose-50 text-rose-600 border-rose-200",
    bubble: "bg-rose-600 text-white border-rose-600",
  },
};

interface PortfolioChatWidgetProps {
  siteId?: string;
  apiBaseUrl?: string;
  configOverride?: PublicWebsiteConfig;
  embedded?: boolean;
  defaultOpen?: boolean;
}

export function PortfolioChatWidget({
  siteId = "default",
  apiBaseUrl = "",
  configOverride,
  embedded = false,
  defaultOpen = false,
}: PortfolioChatWidgetProps) {
  const [loadedConfig, setLoadedConfig] = useState<PublicWebsiteConfig | null>(
    null
  );
  const [isOpen, setIsOpen] = useState(embedded || defaultOpen);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const base = apiBaseUrl.replace(/\/$/, "");
  const effectiveSiteId = configOverride?.id ?? siteId;

  useEffect(() => {
    if (configOverride) return;
    let cancelled = false;
    fetch(`${base}/api/websites/${encodeURIComponent(siteId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { config?: PublicWebsiteConfig } | null) => {
        if (!cancelled && data?.config) {
          setLoadedConfig(data.config);
        }
      })
      .catch(() => {
        // Ignore fetch errors
      });
    return () => {
      cancelled = true;
    };
  }, [base, siteId, configOverride]);

  const config = configOverride ?? loadedConfig;
  const lastContent = messages[messages.length - 1]?.content ?? "";

  useEffect(() => {
    if (isOpen || embedded) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [isOpen, embedded, messages.length, lastContent]);

  const stopGeneration = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  }, []);

  const resetChat = () => {
    stopGeneration();
    setMessages([]);
  };

  const sendMessage = useCallback(
    async (textOverride?: string) => {
      const text = (textOverride ?? input).trim();
      if (!text || isStreaming) return;

      setInput("");
      const userMsg: Message = {
        id: `u_${Date.now()}`,
        role: "user",
        content: text,
      };
      const botMsgId = `a_${Date.now() + 1}`;
      const botPlaceholder: Message = {
        id: botMsgId,
        role: "assistant",
        content: "",
      };

      const history = [
        ...messages
          .filter((m) => !m.error && m.content.trim().length > 0)
          .map((m) => ({ role: m.role, content: m.content })),
        { role: "user" as const, content: text },
      ];

      setMessages((prev) => [...prev, userMsg, botPlaceholder]);

      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);

      try {
        const res = await fetch(`${base}/api/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            siteId: effectiveSiteId,
            messages: history,
          }),
        });

        if (!res.ok) {
          let errText = `Request failed (${res.status})`;
          try {
            const errJson = (await res.json()) as { error?: string };
            if (errJson.error) errText = errJson.error;
          } catch {
            // Keep default error
          }
          setMessages((prev) =>
            prev.map((m) =>
              m.id === botMsgId ? { ...m, content: errText, error: true } : m
            )
          );
          return;
        }

        if (!res.body) throw new Error("Empty stream.");
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let full = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          full += decoder.decode(value, { stream: true });
          const current = full;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === botMsgId ? { ...m, content: current } : m
            )
          );
        }

        const tail = decoder.decode();
        if (tail) {
          full += tail;
          const final = full;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === botMsgId ? { ...m, content: final } : m
            )
          );
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        const message = err instanceof Error ? err.message : "Network error.";
        setMessages((prev) =>
          prev.map((m) =>
            m.id === botMsgId ? { ...m, content: message, error: true } : m
          )
        );
      } finally {
        abortRef.current = null;
        setIsStreaming(false);
      }
    },
    [base, effectiveSiteId, input, isStreaming, messages]
  );

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  };

  if (!config || (!config.enabled && !configOverride)) {
    return null;
  }

  const accent = ACCENT_STYLES[config.accentColor] ?? ACCENT_STYLES.indigo;

  const chatCard = (
    <div
      className={
        embedded
          ? "flex h-dvh w-full flex-col overflow-hidden bg-gray-100"
          : "mb-3 flex h-[540px] max-h-[80vh] w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-gray-200 bg-gray-100 shadow-2xl sm:w-[390px]"
      }
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-gray-200 bg-white px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${accent.badge}`}
          >
            <Sparkles className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-gray-900">
              {config.botName}
            </h3>
            <p className="flex items-center gap-1 truncate text-xs text-gray-500">
              <Globe className="h-3 w-3 shrink-0" />
              <span className="truncate">{config.botSubtitle}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={resetChat}
              className="rounded-lg p-1.5 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900"
              title="Reset conversation"
              aria-label="Reset conversation"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          )}
          {!embedded && (
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="rounded-lg p-1.5 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900"
              aria-label="Close chat"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-4">
        <div className="rounded-2xl rounded-tl-sm border border-gray-200 bg-white px-3.5 py-3 text-sm leading-relaxed text-gray-800 shadow-2xs">
          {config.welcomeMessage}
        </div>

        {messages.length === 0 && config.starterQuestions.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {config.starterQuestions.map((question, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => void sendMessage(question)}
                className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-left text-xs text-gray-700 shadow-2xs transition hover:border-gray-300 hover:bg-gray-50 hover:text-gray-900"
              >
                {question}
              </button>
            ))}
          </div>
        )}

        {messages.map((msg, idx) => {
          const isUser = msg.role === "user";
          const isCurrentStreaming =
            isStreaming && !isUser && idx === messages.length - 1;

          if (isUser) {
            return (
              <div key={msg.id} className="flex justify-end">
                <div
                  className={`max-w-[85%] rounded-2xl rounded-tr-sm border px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${accent.bubble}`}
                >
                  {msg.content}
                </div>
              </div>
            );
          }

          return (
            <div
              key={msg.id}
              className={`rounded-2xl rounded-tl-sm border px-3.5 py-2.5 shadow-2xs ${
                msg.error
                  ? "border-rose-200 bg-rose-50 text-rose-700"
                  : "border-gray-200 bg-white"
              }`}
            >
              {msg.content ? (
                <MarkdownContent
                  content={msg.content}
                  isStreaming={isCurrentStreaming}
                />
              ) : (
                <div className="flex items-center gap-1.5 py-1.5">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400 [animation-delay:-0.2s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400 [animation-delay:-0.1s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400" />
                </div>
              )}
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {/* Input */}
      <div className="border-t border-gray-200 bg-white p-3">
        <div className="flex items-end gap-2 rounded-xl border border-gray-300 bg-gray-50 px-2.5 py-2 focus-within:border-indigo-500 focus-within:bg-white">
          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={`Ask ${config.botName}...`}
            className="max-h-28 flex-1 resize-none bg-transparent text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none"
          />
          {isStreaming ? (
            <button
              type="button"
              onClick={stopGeneration}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-600 text-white transition hover:bg-rose-700"
              aria-label="Stop generating"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void sendMessage()}
              disabled={!input.trim()}
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white transition disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-400 ${accent.button}`}
              aria-label="Send message"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  if (embedded) {
    return chatCard;
  }

  return (
    <div className="fixed right-4 bottom-4 z-50 flex flex-col items-end sm:right-6 sm:bottom-6">
      {isOpen && chatCard}

      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className={`flex h-13 w-13 items-center justify-center rounded-full text-white shadow-lg transition hover:scale-105 active:scale-95 ${accent.button}`}
        aria-label={isOpen ? "Close chat" : "Open chat"}
      >
        {isOpen ? (
          <X className="h-5.5 w-5.5" />
        ) : (
          <MessageCircle className="h-5.5 w-5.5" />
        )}
      </button>
    </div>
  );
}
