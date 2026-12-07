"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Clock,
  MessageSquareText,
  Search,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface SessionSummary {
  id: string;
  title: string;
  complaint_summary: string | null;
  urgency_level: string;
  status: string;
  created_at: string;
  updated_at: string;
  preview: string | null;
}

interface ChatHistoryListProps {
  sessions: SessionSummary[];
  initialQuery?: string;
}

const URGENCY_BADGE: Record<string, string> = {
  low: "bg-green-50 text-green-700 border-green-200",
  medium: "bg-yellow-50 text-yellow-700 border-yellow-200",
  high: "bg-orange-50 text-orange-700 border-orange-200",
  emergency: "bg-red-50 text-cr-coral border-red-200",
};

const STATUS_LABEL: Record<string, string> = {
  active: "In progress",
  matched: "Matched",
  visited: "Visited",
  closed: "Closed",
};

function formatRelativeTime(dateStr: string): string {
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diff = now - then;

  const minutes = Math.floor(diff / 60_000);
  const hours = Math.floor(diff / 3_600_000);
  const days = Math.floor(diff / 86_400_000);

  if (minutes < 2) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;

  return new Date(dateStr).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function ChatHistoryList({ sessions, initialQuery = "" }: ChatHistoryListProps) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      router.push(`/chats?q=${encodeURIComponent(query.trim())}`);
    } else {
      router.push("/chats");
    }
  };

  const handleClear = () => {
    setQuery("");
    router.push("/chats");
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <Link
          href="/"
          className="flex items-center gap-1 text-sm font-medium text-cr-ink-secondary hover:text-cr-ink transition"
          aria-label="Back to home"
        >
          <ChevronLeft className="size-5" />
          Home
        </Link>
      </div>

      <h1 className="font-cr-display text-[24px] font-semibold text-cr-ink mb-1">
        Chat History
      </h1>
      <p className="text-sm text-cr-ink-secondary mb-6">
        Continue a previous conversation or review past triage sessions.
      </p>

      {/* Search Input Form */}
      <form onSubmit={handleSearch} className="mb-6 flex gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search titles or message content..."
            className="w-full h-11 pl-10 pr-10 rounded-full border border-[#E9DCC9] bg-white text-sm text-cr-ink focus:outline-none focus:border-cr-teal/60 transition shadow-sm"
          />
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[#C4B6A3]" />
          {query && (
            <button
              type="button"
              onClick={handleClear}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#C4B6A3] hover:text-cr-ink transition"
              aria-label="Clear search query"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <button
          type="submit"
          className="h-11 px-5 rounded-full bg-cr-teal text-white text-sm font-semibold hover:opacity-95 transition shadow-sm shrink-0"
        >
          Search
        </button>
      </form>

      {sessions.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-20 text-center">
          <div className="flex size-14 items-center justify-center rounded-full bg-cr-teal/10 text-cr-teal">
            <MessageSquareText className="size-7" />
          </div>
          <p className="text-base font-medium text-cr-ink">No conversations found</p>
          <p className="text-sm text-cr-ink-secondary max-w-[240px]">
            {initialQuery
              ? `No triage sessions matched your query "${initialQuery}". Try searching for something else.`
              : "Start a new chat from the home screen to see your triage history here."}
          </p>
          {initialQuery ? (
            <button
              onClick={handleClear}
              className="mt-2 rounded-full border border-[#E9DCC9] bg-white px-6 py-2 text-sm font-semibold text-cr-ink hover:bg-cr-sand-light transition"
            >
              Clear search
            </button>
          ) : (
            <Link
              href="/"
              className="mt-2 rounded-full bg-cr-teal px-6 py-2.5 text-sm font-semibold text-white hover:opacity-90 transition"
            >
              Start a conversation
            </Link>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {sessions.map((session) => {
            const isEmergency = session.urgency_level === "emergency";
            return (
              <Link
                key={session.id}
                href={`/?session_id=${session.id}&mode=chat`}
                className={cn(
                  "group flex items-start gap-4 rounded-[20px] border bg-white p-4 shadow-sm transition hover:shadow-md hover:border-cr-teal/30 active:scale-[0.99]",
                  isEmergency ? "border-red-200" : "border-[#E9DCC9]"
                )}
              >
                {/* Icon */}
                <div className={cn("mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full", isEmergency ? "bg-red-50 text-cr-coral" : "bg-cr-teal/10 text-cr-teal")}>
                  {isEmergency ? (
                    <AlertTriangle className="size-5" />
                  ) : (
                    <MessageSquareText className="size-5" />
                  )}
                </div>

                {/* Content */}
                <div className="flex flex-1 flex-col gap-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[15px] font-semibold text-cr-ink truncate leading-snug group-hover:text-cr-teal transition-colors">
                      {session.title}
                    </p>
                    <div className="flex items-center gap-1 shrink-0 text-cr-ink-muted text-[11px]">
                      <Clock className="size-3" />
                      <span>{formatRelativeTime(session.updated_at)}</span>
                    </div>
                  </div>

                  {/* Preview */}
                  {session.preview && (
                    <p className="text-[13px] leading-5 text-cr-ink-secondary line-clamp-2">
                      {session.preview}
                    </p>
                  )}

                  {/* Badges */}
                  <div className="flex items-center gap-2 mt-1">
                    {session.urgency_level !== "low" && (
                      <span className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize", URGENCY_BADGE[session.urgency_level] ?? URGENCY_BADGE.low)}>
                        {session.urgency_level}
                      </span>
                    )}
                    <span className="inline-flex items-center rounded-full border border-cr-sand-deep bg-cr-sand-light px-2.5 py-0.5 text-[11px] font-medium text-cr-ink-secondary">
                      {STATUS_LABEL[session.status] ?? session.status}
                    </span>
                  </div>
                </div>

                <ChevronRight className="mt-1 size-4 shrink-0 text-[#C4B6A3] group-hover:text-cr-teal transition-colors" />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
