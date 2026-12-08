"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  AlertTriangle,
  ChevronLeft,
  Clock,
  Pause,
  Play,
} from "lucide-react";
import { PatientMono } from "@/components/patient/PatientPrimitives";
import { cn } from "@/lib/utils";

interface MessageDetail {
  photos?: string[];
  id: string;
  role: "user" | "assistant";
  content: string;
  audio_signed_url: string | null;
  duration: string | null;
  volume_points: number[] | null;
  safety_warning: boolean;
  safety_message: string | null;
  safety_category?: "none" | "medical_emergency" | "mental_health_crisis" | null;
  patient_safety_message?: string | null;
  created_at: string;
}

interface Session {
  id: string;
  title: string;
  complaint_summary: string | null;
  urgency_level: string;
  status: string;
  created_at: string;
}

interface ChatSessionDetailsProps {
  session: Session;
  messages: MessageDetail[];
}

const URGENCY_BADGE: Record<string, string> = {
  low: "bg-green-50 text-green-700 border-green-200",
  medium: "bg-yellow-50 text-yellow-700 border-yellow-200",
  high: "bg-orange-50 text-orange-700 border-orange-200",
  emergency: "bg-red-50 text-cr-coral border-red-200",
};

export function ChatSessionDetails({ session, messages }: ChatSessionDetailsProps) {
  // Audio playback states
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);
  const [audioCurrentTime, setAudioCurrentTime] = useState(0);
  const [audioTotalDuration, setAudioTotalDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeAudioMessageIdRef = useRef<string | null>(null);

  const formatTime = (secs: number) => {
    const m = String(Math.floor(secs / 60)).padStart(2, "0");
    const s = String(Math.floor(secs % 60)).padStart(2, "0");
    return `${m}:${s}`;
  };

  const toggleAudioPlayback = (message: MessageDetail) => {
    if (!message.audio_signed_url) return;

    if (activeAudioMessageIdRef.current && activeAudioMessageIdRef.current !== message.id) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      setPlayingMessageId(null);
      setAudioCurrentTime(0);
    }

    if (playingMessageId === message.id) {
      if (audioRef.current) {
        if (audioRef.current.paused) {
          audioRef.current.play().catch(console.warn);
          setPlayingMessageId(message.id);
        } else {
          audioRef.current.pause();
          setPlayingMessageId(null);
        }
      }
      return;
    }

    const audio = new Audio(message.audio_signed_url);
    audioRef.current = audio;
    activeAudioMessageIdRef.current = message.id;

    audio.addEventListener("timeupdate", () => setAudioCurrentTime(audio.currentTime));
    audio.addEventListener("loadedmetadata", () => setAudioTotalDuration(audio.duration || 0));
    audio.addEventListener("ended", () => {
      setPlayingMessageId(null);
      setAudioCurrentTime(0);
      activeAudioMessageIdRef.current = null;
    });

    audio.play().catch(console.warn);
    setPlayingMessageId(message.id);
  };

  const dateStr = new Date(session.created_at).toLocaleDateString("en-NG", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className="mx-auto flex h-[100dvh] max-h-[100dvh] w-full max-w-2xl flex-col bg-white px-4 py-5 sm:px-6 shadow-sm border-x border-[#E9DCC9]">
      {/* Top Navigation */}
      <div className="flex items-center justify-between border-b border-cr-sand-deep pb-4">
        <Link
          href="/chats"
          className="flex items-center gap-1 text-sm font-medium text-cr-ink-secondary hover:text-cr-ink transition"
          aria-label="Back to chat history list"
        >
          <ChevronLeft className="size-5" />
          History
        </Link>
        <span className="font-cr-display text-base font-semibold text-cr-ink">
          Triage Transcript
        </span>
        <div className="w-14" /> {/* Spacer to align title */}
      </div>

      {/* Session Title Details */}
      <div className="mt-4 flex flex-col gap-1 border-b border-cr-sand-deep pb-4">
        <div className="flex items-start justify-between gap-3">
          <h1 className="font-cr-display text-lg font-bold text-cr-ink leading-snug">
            {session.title}
          </h1>
          {session.urgency_level !== "low" && (
            <span className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize shrink-0", URGENCY_BADGE[session.urgency_level] ?? URGENCY_BADGE.low)}>
              {session.urgency_level}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 text-cr-ink-muted text-xs">
          <Clock className="size-3.5" />
          <span>{dateStr}</span>
        </div>
      </div>

      {/* Transcript Messages List */}
      <div className="flex-1 space-y-4 overflow-y-auto py-5 scrollbar-thin">
        {messages.map((message) => {
          const waveBars =
            message.volume_points ||
            [12, 16, 10, 14, 18, 12, 16, 22, 28, 20, 24, 32, 26, 36, 42, 38, 44, 48, 36, 40, 32, 28, 22, 26, 18, 22, 14, 16, 10, 12, 8, 10, 6, 8, 4];

          if (message.audio_signed_url) {
            const isThisPlaying = playingMessageId === message.id;
            return (
              <div key={message.id} className="flex justify-end mb-2 pr-1">
                <div className="max-w-[85%] rounded-[24px] rounded-br-[4px] bg-cr-teal pl-4 pr-4 py-3 shadow-sm border border-cr-teal/10 w-[280px] sm:w-[320px]">
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => toggleAudioPlayback(message)}
                      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-cr-teal hover:bg-white/90 active:scale-95 transition shadow-sm"
                      aria-label={isThisPlaying ? "Pause voice note" : "Play voice note"}
                    >
                      {isThisPlaying ? (
                        <Pause className="size-4 fill-cr-teal text-cr-teal" />
                      ) : (
                        <Play className="size-4 fill-cr-teal text-cr-teal ml-[2px]" />
                      )}
                    </button>

                    <div className="flex-1 flex items-center justify-center gap-[2px] h-[36px] min-w-0 overflow-hidden select-none">
                      {waveBars.map((height, idx) => {
                        const isActive =
                          isThisPlaying &&
                          audioTotalDuration > 0 &&
                          (audioCurrentTime / audioTotalDuration) * waveBars.length >= idx;
                        return (
                          <span
                            key={idx}
                            className={cn("w-[2px] rounded-full transition-colors duration-150 shrink-0", isActive ? "bg-white" : "bg-white/35")}
                            style={{ height: `${height}px` }}
                          />
                        );
                      })}
                    </div>

                    <PatientMono className="text-white text-[13px] font-medium min-w-[36px] text-right shrink-0 opacity-90">
                      {isThisPlaying ? formatTime(audioCurrentTime) : (message.duration || "00:05")}
                    </PatientMono>
                  </div>
                  {message.content && (
                    <div className="mt-2 pt-2 border-t border-white/10 text-white/90 text-[12.5px] leading-5 italic">
                      “{message.content}”
                    </div>
                  )}
                </div>
              </div>
            );
          }

          return (
            <div
              key={message.id}
              className={cn("flex flex-col gap-1.5", message.role === "user" ? "items-end" : "items-start")}
            >
              {/* Safety banner */}
              {message.safety_warning && message.role === "assistant" && (
                <div className="flex w-full max-w-[85%] items-start gap-2 rounded-[14px] border border-red-200 bg-red-50 px-4 py-3">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-cr-coral" />
                  <div className="flex flex-col gap-0.5">
                    <p className="text-[13px] font-semibold text-cr-coral">
                      {message.safety_category === "mental_health_crisis" ? "Crisis Support Resources" : "Emergency Warning"}
                    </p>
                    <p className="text-[12px] leading-5 text-red-700/80">
                      {message.patient_safety_message || message.content}
                    </p>
                  </div>
                </div>
              )}

              {/* Message Bubble */}
              {message.content && (
                <div
                  className={cn(
                    "max-w-[85%] rounded-[22px] px-4 py-3 text-sm leading-6 shadow-sm",
                    message.role === "user"
                      ? "bg-cr-teal text-white"
                      : "bg-cr-sand-light text-cr-ink border border-cr-sand-deep"
                  )}
                >
                  <p>{message.content}</p>{message.photos?.map((url, index) => <Image unoptimized width={240} height={180} key={url} src={url} alt={`Attached photo ${index + 1}`} className="my-2 max-h-48 rounded-xl object-contain"/>)}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer controls */}
      <div className="border-t border-cr-sand-deep pt-4 flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <Link
            href={`/?session_id=${session.id}&mode=chat`}
            className="flex-1 inline-flex h-11 items-center justify-center rounded-full bg-cr-teal text-sm font-semibold text-white hover:opacity-95 shadow-sm transition active:scale-[0.99]"
          >
            Resume conversation
          </Link>
          {session.status !== "active" && (
            <Link
              href={`/providers?session_id=${session.id}`}
              className="flex-1 inline-flex h-11 items-center justify-center rounded-full border border-cr-sand-deep bg-white text-sm font-semibold text-cr-ink hover:bg-cr-sand-light shadow-sm transition active:scale-[0.99]"
            >
              View matching providers
            </Link>
          )}
        </div>
        <p className="text-center text-[11px] text-cr-ink-muted leading-relaxed max-w-sm mx-auto">
          This is a read-only transcript of a past chat session. Resuming will allow you to edit or send new symptom updates.
        </p>
      </div>
    </div>
  );
}
