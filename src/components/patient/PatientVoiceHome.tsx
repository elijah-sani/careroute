"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  HeartPulse,
  MessageCircle,
  Copy,
  Flag,
  History,
  Key,
  Keyboard,
  MapPin,
  Mic,
  MicOff,
  Pause,
  Play,
  Plus,
  Search,
  SendHorizonal,
  Square,
  UserRound,
  X,
  MoreHorizontal,
  Pencil,
} from "lucide-react";

import {
  PatientMono,
} from "@/components/patient/PatientPrimitives";
import type { SessionSummary } from "./ChatHistoryList";
import { calculateActivePath } from "@/lib/ai/branching";
import { mediaForMessage } from "@/lib/conversation-media";
import { hospitalSearch } from "@/lib/provider-directory";
import { cn } from "@/lib/utils";
import { fetchWithBackoff } from "@/lib/api-client";
import { createClient } from "@/lib/supabase/client";

// ─── Types ────────────────────────────────────────────────────────────────────

interface HomeVisit {
  id: string;
  title: string;
  subtitle: string;
  detail: string;
}

interface VoiceHomeProps {
  initialSession?: string;
  startChat?: boolean;
  isAuthenticated: boolean;
  recentVisits: HomeVisit[];
  activeAccessCodeCount: number;
  nearbyProviderCount: number;
  unreadNotificationCount: number;
  newVisitCount: number;
  profileName?: string | null;
  latestSessionId?: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  type: "voice" | "text";
  content: string;
  duration?: string;
  volumePoints?: number[];
  sessionId?: string;
  audioSignedUrl?: string;   // signed URL for voice playback (persistent)
  photoUrls?: string[];
  links?: {title: string; url: string}[];
  directory?: boolean;
  hospital?: ReturnType<typeof hospitalSearch>;
  reminder?: boolean;
  safetyWarning?: boolean;
  safetyMessage?: string;
  safetyCategory?: "none" | "medical_emergency" | "mental_health_crisis" | null;
  patientSafetyMessage?: string | null;
  flagged?: boolean;
  temporary?: boolean;
}

interface PendingAttachment {
  file: File;
  previewUrl: string;
  storagePath?: string;      // filled after upload completes
  uploading?: boolean;
}

function publicReferences(value: unknown): { title: string; url: string }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap(item => {
    if (!item || typeof item !== "object" || typeof item.url !== "string" || typeof item.title !== "string") return [];
    return /^https:\/\/(medlineplus\.gov|www\.nhs\.uk|www\.who\.int)\//.test(item.url) ? [{url:item.url,title:item.title}] : [];
  });
}

function confirmedReply(result: {
  message_id: string; session_id: string; content: string;
  category?: ChatMessage["safetyCategory"]; directory?: boolean;
  reminder?: boolean; links?: unknown;
}, patientMessage = ""): ChatMessage {
  return {
    id: result.message_id, role: "assistant", type: "text", sessionId: result.session_id,
    content: result.content, safetyCategory: result.category ?? null,
    safetyWarning: result.category === "medical_emergency" || result.category === "mental_health_crisis",
    directory: result.directory === true, reminder: result.reminder === true,
    hospital: result.directory ? hospitalSearch(patientMessage) : undefined,
    links: publicReferences(result.links),
  };
}

function trapDialogTab(event: KeyboardEvent, dialog: HTMLElement | null) {
  if (event.key !== "Tab" || !dialog) return;
  const controls = Array.from(dialog.querySelectorAll<HTMLElement>(
    'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)',
  )).filter(control => control.getClientRects().length);
  const first = controls[0];
  const last = controls.at(-1);
  if (event.shiftKey && document.activeElement === first && last) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last && first) {
    event.preventDefault();
    first.focus();
  }
}

function getRelativeTimeString(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);
  const diffWeeks = Math.floor(diffDays / 7);
  const diffMonths = Math.floor(diffDays / 30);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m. ago`;
  if (diffHours < 24) return `${diffHours}h. ago`;
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d. ago`;
  if (diffWeeks < 4) return `${diffWeeks}wk. ago`;
  return `${diffMonths}mo. ago`;
}

function renderFormattedContent(text: string) {
  const parts = text.split(/(\*\*.*?\*\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={index} className="font-bold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}

// ─── Component ────────────────────────────────────────────────────────────────

export function PatientVoiceHome({
  initialSession, startChat,
  isAuthenticated,
  recentVisits,
  activeAccessCodeCount,
  nearbyProviderCount,
  unreadNotificationCount,
  newVisitCount,
  profileName,
  latestSessionId,
}: VoiceHomeProps) {
  const router = useRouter();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [isVoiceActive, setIsVoiceActive] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isMicrophoneReady, setIsMicrophoneReady] = useState(false);
  const shellRef = useRef<HTMLDivElement>(null);
  const sheetTrigger = useRef<HTMLButtonElement>(null);
  const closeSheet = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isSheetOpen) return;
    closeSheet.current?.focus({ preventScroll: true });
    function dismiss(event: KeyboardEvent) {
      if (event.key === "Escape") setIsSheetOpen(false);
      trapDialogTab(event, closeSheet.current?.closest("[role=dialog]") ?? null);
    }
    window.addEventListener("keydown", dismiss);
    const trigger = sheetTrigger.current;
    return () => {
      window.removeEventListener("keydown", dismiss);
      trigger?.focus({ preventScroll: true });
    };
  }, [isSheetOpen]);

  // iOS and Android may resize only the visual viewport when the keyboard opens.
  useEffect(() => {
    const viewport = window.visualViewport;
    const shell = shellRef.current;
    if (!viewport || !shell) return;
    const fitKeyboard = () => {
      const editing = document.activeElement?.matches("input, textarea, [contenteditable=true]");
      if (editing && viewport.scale === 1 && window.innerHeight - viewport.height > 100) {
        shell.style.setProperty("--cr-keyboard-height", `${viewport.height}px`);
        shell.style.setProperty("--cr-keyboard-offset", `${viewport.offsetTop}px`);
      } else {
        shell.style.removeProperty("--cr-keyboard-height");
        shell.style.removeProperty("--cr-keyboard-offset");
      }
    };
    viewport.addEventListener("resize", fitKeyboard);
    viewport.addEventListener("scroll", fitKeyboard);
    shell.addEventListener("focusin", fitKeyboard);
    shell.addEventListener("focusout", fitKeyboard);
    return () => {
      viewport.removeEventListener("resize", fitKeyboard);
      viewport.removeEventListener("scroll", fitKeyboard);
      shell.removeEventListener("focusin", fitKeyboard);
      shell.removeEventListener("focusout", fitKeyboard);
    };
  }, []);

  // Chat state
  const [sessionState, setSessionState] = useState<"home" | "transcribing" | "chatting">(initialSession || startChat ? "chatting" : "home");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [feedback, setFeedback] = useState("");
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [historyUnavailable, setHistoryUnavailable] = useState(false);
  const [retrySend, setRetrySend] = useState(false);
  const [unsentVoice, setUnsentVoice] = useState<{blob: Blob; id: string; duration: string; session: string | null} | null>(null);
  const [inputMessage, setInputMessage] = useState("");
  const [isAiLoading, setIsAiLoading] = useState(false);
  const showWelcome = sessionState === "home" || isVoiceActive;
  const [sessionId, setSessionId] = useState<string | null>(initialSession ?? null);
  const [lastSessionId, setLastSessionId] = useState(latestSessionId);
  const [sessionData, setSessionData] = useState<{ status: string; urgency_level: string; suggested_service_tags: string[]; provider_id?: string | null } | null>(null);

  // Image attachments
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);

  // Abort controller for stop-generation
  const abortControllerRef = useRef<AbortController | null>(null);

  const generatingTitleSessionsRef = useRef<Record<string, boolean>>({});

  // Copy, flag, and scroll features
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);

  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const statusText = pendingText !== null ? "Waiting for a reply…" : "Transcribing your recording…";
  const chatContainerRef = useRef<HTMLDivElement | null>(null);

  // Sidebar state
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const closeHistory = useRef<HTMLButtonElement>(null);
  const openHistory = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!isSidebarOpen) return;
    const opener = openHistory.current;
    closeHistory.current?.focus();
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsSidebarOpen(false);
      trapDialogTab(event, closeHistory.current?.closest("[role=dialog]") ?? null);
    };
    window.addEventListener("keydown", dismiss);
    return () => { window.removeEventListener("keydown", dismiss); opener?.focus(); };
  }, [isSidebarOpen]);
  const [sidebarSessions, setSidebarSessions] = useState<SessionSummary[]>([]);
  const [sidebarSearch, setSidebarSearch] = useState("");
  const [isSidebarLoading, setIsSidebarLoading] = useState(false);
  const [filterUrgency, setFilterUrgency] = useState<"all" | "emergency" | "matched">("all");
  const [activeMenuSessionId, setActiveMenuSessionId] = useState<string | null>(null);

  // Message editing states
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");

  // Audio duration display
  const [audioDuration, setAudioDuration] = useState("00:00");

  // Audio playback states — keyed by message id
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);
  const [audioCurrentTime, setAudioCurrentTime] = useState(0);
  const [audioTotalDuration, setAudioTotalDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeAudioMessageIdRef = useRef<string | null>(null);

  // Textarea auto-grow ref
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const formatTime = (secs: number) => {
    const m = String(Math.floor(secs / 60)).padStart(2, "0");
    const s = String(Math.floor(secs % 60)).padStart(2, "0");
    return `${m}:${s}`;
  };

  const toggleAudioPlayback = (message: ChatMessage) => {
    if (!message.audioSignedUrl) return;

    // If a different message is already playing, stop it
    if (activeAudioMessageIdRef.current && activeAudioMessageIdRef.current !== message.id) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      setPlayingMessageId(null);
      setAudioCurrentTime(0);
    }

    if (playingMessageId === message.id) {
      // Toggle pause/play on same message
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

    // Start playing new message
    const audio = new Audio(message.audioSignedUrl);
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

  // ── Audio Recording ──────────────────────────────────────────────────────

  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const sphereRef = useRef<HTMLDivElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordStartTimeRef = useRef<number>(0);
  const durationTimerRef = useRef<number | null>(null);
  const recordedVolumePointsRef = useRef<number[]>([]);
  const lastVolumePointTimeRef = useRef<number>(0);
  const isWaitingForUploadRef = useRef<boolean>(false);
  const pendingVoiceMessageRef = useRef<{ id: string; duration: string; volumePoints: number[] } | null>(null);

  const recordingGeneration = useRef(0);
  const startAudioListening = async () => {
    const generation = ++recordingGeneration.current;
    setIsVoiceActive(true);
    setIsMuted(false);
    setIsMicrophoneReady(false);
    setAudioDuration("00:00");
    setFeedback("");
    try {
      const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) throw new Error("Microphone unavailable");

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (generation !== recordingGeneration.current) { stream.getTracks().forEach(track => track.stop()); return; }
      streamRef.current = stream;

      const audioContext = new AudioCtx();
      audioContextRef.current = audioContext;

      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 64;
      analyserRef.current = analyser;

      const source = audioContext.createMediaStreamSource(stream);
      source.connect(analyser);

      recordedVolumePointsRef.current = [];
      lastVolumePointTimeRef.current = audioContext.currentTime * 1000;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const updateVolume = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);

        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
        const average = sum / dataArray.length;
        const scale = 1.0 + (average / 255) * 0.65;

        if (sphereRef.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          sphereRef.current.style.transform = `scale(${scale})`;
        }

        const nowTime = audioContext.currentTime * 1000;
        if (nowTime - lastVolumePointTimeRef.current > 150) {
          const rawHeight = Math.max(4, Math.floor(4 + (average / 180) * 36));
          recordedVolumePointsRef.current.push(rawHeight);
          lastVolumePointTimeRef.current = nowTime;
        }

        animationFrameRef.current = requestAnimationFrame(updateVolume);
      };

      updateVolume();

      const audioChunks: Blob[] = [];
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunks.push(event.data);
      };

      mediaRecorder.onstop = () => {
        if (mediaRecorderRef.current !== mediaRecorder) return;
        const audioBlob = new Blob(audioChunks, { type: mediaRecorder.mimeType || audioChunks[0]?.type || "audio/webm" });
        if (isWaitingForUploadRef.current && pendingVoiceMessageRef.current) {
          isWaitingForUploadRef.current = false;
          const { id, duration } = pendingVoiceMessageRef.current;
          pendingVoiceMessageRef.current = null;
          uploadAndProcessAudio(audioBlob, id, duration);
        }
      };

      mediaRecorder.start();
      setIsMicrophoneReady(true);
      recordStartTimeRef.current = audioContext.currentTime;

      const updateDuration = () => {
        const elapsed = Math.floor(audioContext.currentTime - recordStartTimeRef.current);
        const m = String(Math.floor(elapsed / 60)).padStart(2, "0");
        const s = String(elapsed % 60).padStart(2, "0");
        setAudioDuration(`${m}:${s}`);
      };
      updateDuration();
      durationTimerRef.current = window.setInterval(updateDuration, 1000);
    } catch {
      if (generation !== recordingGeneration.current) return;
      stopAudioListening();
      setFeedback("Microphone unavailable. Check microphone permission or choose Type.");
      setIsVoiceActive(false);
    }
  };

  const stopAudioListening = useCallback(() => {
    recordingGeneration.current++;
    if (durationTimerRef.current) {
      clearInterval(durationTimerRef.current);
      durationTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioContextRef.current) {
      if (audioContextRef.current.state !== "closed") audioContextRef.current.close();
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    if (sphereRef.current) sphereRef.current.style.transform = "scale(1)";
  }, []);

  // ── Title Auto-Generation ─────────────────────────────────────────────────

  const maybeGenerateTitle = useCallback(
    async (sid: string, messages: ChatMessage[], currentTitle?: string) => {
      const userCount = messages.filter((m) => m.role === "user").length;
      if (
        userCount === 1 &&
        (!currentTitle || currentTitle === "Untitled Triage Session") &&
        !generatingTitleSessionsRef.current[sid]
      ) {
        generatingTitleSessionsRef.current[sid] = true;
        fetch("/api/chat/generate-title", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ session_id: sid }),
        })
          .then((res) => {
            if (!res.ok) {
              generatingTitleSessionsRef.current[sid] = false;
            }
          })
          .catch((err) => {
            console.warn(err);
            generatingTitleSessionsRef.current[sid] = false;
          });
      }
    },
    []
  );

  const messageLoadGeneration = useRef(0);
  const fetchSessionMessages = useCallback(async (sid: string, targetLeafId?: string) => {
    const generation = ++messageLoadGeneration.current;
    const supabase = createClient();
    const timeout = AbortSignal.timeout(12000);

    // Fetch session details to check triage status and title
    const { data: sessionRow } = await supabase
      .from("chat_sessions")
      .select("title, status, urgency_level, suggested_service_tags, provider_id")
      .eq("id", sid)
      .abortSignal(timeout)
      .maybeSingle();

    const { data: dbMessages, error } = await supabase
      .from("chat_messages")
      .select("*")
      .eq("session_id", sid)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .abortSignal(timeout);

    if (generation !== messageLoadGeneration.current) return;
    if (error || !dbMessages || (targetLeafId && !dbMessages.some(row => row.id === targetLeafId))) {
      setHistoryUnavailable(true);
      return;
    }
    setHistoryUnavailable(false);

    const path = calculateActivePath(dbMessages, targetLeafId);
    const visible = dbMessages.filter(row => path.has(row.id) && row.role !== "tool" && (row.content || row.safety_warning));
    const byId = new Map(visible.map(row => [row.id, row]));
    const mapped = await Promise.all(visible.map(async (row): Promise<ChatMessage> => {
      const media = await mediaForMessage(supabase, row);
      const actions = row.actions && typeof row.actions === "object" && !Array.isArray(row.actions) ? row.actions : {};
      const links = publicReferences(actions.links);
      const patientMessage = row.parent_message_id ? byId.get(row.parent_message_id)?.content : undefined;
      return { id: row.id, role: row.role === "user" ? "user" : "assistant", type: row.audio_url ? "voice" : "text", content: row.content,
        sessionId: sid, audioSignedUrl: media.audio, photoUrls: media.photos, links, directory: actions.directory === true,
        hospital: actions.directory === true && patientMessage ? hospitalSearch(patientMessage) : undefined,
        reminder: actions.reminder === true, duration: row.duration ?? undefined, volumePoints: row.volume_points ?? undefined,
        safetyWarning: row.safety_warning, safetyCategory: row.safety_category, patientSafetyMessage: row.patient_safety_message, flagged: row.flagged };
    }));
    if (generation !== messageLoadGeneration.current) return;
    setSessionData(sessionRow);
    setChatMessages(mapped);
    maybeGenerateTitle(sid, mapped, sessionRow?.title ?? undefined);
  }, [maybeGenerateTitle]);

  const fetchSidebarSessions = useCallback(async (query: string = "") => {
    setIsSidebarLoading(true);
    try {
      const res = await fetch(`/api/chat/history?q=${encodeURIComponent(query)}`);
      if (res.ok) {
        const payload = await res.json();
        let sessions: SessionSummary[] = payload.sessions || [];
        if (filterUrgency === "emergency") {
          sessions = sessions.filter((s) => s.urgency_level === "emergency");
        } else if (filterUrgency === "matched") {
          sessions = sessions.filter((s) => s.status === "matched");
        }
        setSidebarSessions(sessions);
      }
    } catch (err) {
      console.warn("Failed to fetch sidebar sessions history:", err);
    } finally {
      setIsSidebarLoading(false);
    }
  }, [filterUrgency]);

  const handleDeleteSession = useCallback(async (sid: string) => {
    const { data, error } = await createClient().from("chat_sessions").delete().eq("id", sid).select("id").maybeSingle();
    if (error || !data) { setFeedback("Could not delete this conversation."); return; }
    setSidebarSessions((prev) => prev.filter((s) => s.id !== sid));
    if (sessionId === sid) {
      messageLoadGeneration.current++;
      setSessionState("home");
      setChatMessages([]);
      setSessionId(null);
      setSessionData(null);
      setAttachments([]);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      setPlayingMessageId(null);
      if (typeof window !== "undefined") {
        window.history.pushState(null, "", window.location.pathname);
      }
    }


  }, [sessionId]);

  useEffect(() => {
    if (!isSidebarOpen) return;
    const timer = setTimeout(() => void fetchSidebarSessions(sidebarSearch), 120);
    return () => clearTimeout(timer);
  }, [isSidebarOpen, sidebarSearch, fetchSidebarSessions]);

  // ── Send Text Message ─────────────────────────────────────────────────────

  const sendMessage = async (text: string, files: PendingAttachment[]) => {
    if (abortControllerRef.current || sessionState === "transcribing" || (!text && !files.length)) return;
    if (!isAuthenticated) { router.push("/login?mode=chat"); return; }
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsAiLoading(true);
    setSessionState("transcribing");
    setPendingText(text || (files.length === 1 ? "Photo attached" : `${files.length} photos attached`));
    setRetrySend(false);
    setFeedback("");
    try {
      const form = new FormData();
      if (sessionId) form.set("session_id", sessionId);
      form.set("message", text);
      files.forEach(item => form.append("photo", item.file));
      const response = await fetch("/api/chat", { method: "POST", body: form, signal: controller.signal });
      const result = await response.json().catch(() => null);
      if (response.status === 409 && sessionId) {
        await fetchSessionMessages(sessionId);
        throw new Error("This conversation changed while you were typing. Review the latest messages and try again.");
      }
      if (!response.ok || !result?.session_id || !result?.message_id || typeof result.content !== "string") {
        throw new Error(result?.error || "Could not send your message. Your draft is still here.");
      }
      const sid: string = result.session_id;
      const replyId: string = result.message_id;
      setSessionId(sid);
      window.history.replaceState(null, "", `?session_id=${sid}`);
      setChatMessages(previous => [...previous, {
        id: `sent-${replyId}`, role: "user", type: "text",
        content: text || (files.length === 1 ? "Photo attached" : `${files.length} photos attached`),
        temporary: true,
      }, confirmedReply(result, text)]);
      setInputMessage("");
      setAttachments([]);
      files.forEach(item => URL.revokeObjectURL(item.previewUrl));
      void fetchSessionMessages(sid, replyId);
    } catch (error) {
      setRetrySend(true);
      setFeedback(controller.signal.aborted ? "Sending stopped. Check the conversation before retrying; your draft is still here." : error instanceof Error ? error.message : "Could not send your message.");
    } finally {
      setPendingText(null);
      setIsAiLoading(false);
      setSessionState("chatting");
      abortControllerRef.current = null;
    }
  };

  const handleEditMessage = async (id: string, newText: string) => {
    if (isAiLoading || sessionState === "transcribing") return;
    if (inputMessage.trim() || attachments.length) {
      setFeedback("Send or clear your current draft before correcting an earlier message.");
      return;
    }
    const previous = chatMessages.find(row => row.id === id);
    if (!previous) return;
    setEditingMessageId(null);
    const correction = `Correction: ${newText}`;
    setInputMessage(correction);
    await sendMessage(correction, []);
  };

  // ── Upload Voice Note ─────────────────────────────────────────────────────

  const uploadAndProcessAudio = async (
    blob: Blob,
    voiceMessageId: string,
    duration: string
  ) => {
    try {
      const formData = new FormData();
      const extensions: Record<string, string> = {
        "audio/mp4": "m4a", "audio/ogg": "ogg", "audio/wav": "wav", "audio/mpeg": "mp3",
      };
      formData.append("audio", blob, `voice-note.${extensions[blob.type.split(";")[0]] ?? "webm"}`);
      if (sessionId) formData.append("session_id", sessionId);
      formData.set("duration", duration);

      const response = await fetchWithBackoff("/api/voice-chat", {
        method: "POST",
        body: formData,
      });

      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.session_id || !payload?.message_id || typeof payload.content !== "string") {
        throw new Error(payload?.error || "Recording could not be sent.");
      }

      setSessionId(payload.session_id);
      window.history.replaceState(null, "", `?session_id=${payload.session_id}`);
      setChatMessages(previous => [
        ...previous.map(message => message.id === voiceMessageId
          ? { ...message, content: payload.transcript || "Recording sent." }
          : message),
        confirmedReply(payload, payload.transcript),
      ]);
      void fetchSessionMessages(payload.session_id, payload.message_id);
      setUnsentVoice(null);
      setFeedback("");
    } catch {
      setUnsentVoice({blob, id: voiceMessageId, duration, session: sessionId});
      setFeedback("The voice note could not be sent. Your recording is available to retry in this conversation.");
    } finally {
      setSessionState("chatting");
    }
  };

  const handleVoiceSend = () => {
    if (mediaRecorderRef.current?.state !== "recording") { setFeedback("Wait for the microphone to start or choose Type."); return; }
    const finalDuration = audioDuration || "00:00";
    setIsVoiceActive(false);
    setSessionState("transcribing");
    setRetrySend(false);

    if (!sessionId) window.history.replaceState(null, "", "?mode=chat");

    let finalPoints = [...recordedVolumePointsRef.current];
    if (finalPoints.length > 40) {
      const step = finalPoints.length / 40;
      finalPoints = Array.from({ length: 40 }, (_, i) => finalPoints[Math.floor(i * step)]);
    } else if (finalPoints.length < 15) {
      while (finalPoints.length < 15) finalPoints.push(4 + Math.floor(Math.random() * 6));
    }


    const voiceMessageId = `voice-${Date.now()}`;
    setChatMessages((prev) => [
      ...prev,
      {
        id: voiceMessageId,
        role: "user",
        type: "voice",
        content: "",
        duration: finalDuration,
        volumePoints: finalPoints,
      },
    ]);

    pendingVoiceMessageRef.current = { id: voiceMessageId, duration: finalDuration, volumePoints: finalPoints };
    isWaitingForUploadRef.current = true;
    stopAudioListening();
  };

  // ── Image Attachment Handlers ─────────────────────────────────────────────

  const handleFilesAdded = (files: File[]) => {
    const accepted = files.filter(file => ["image/jpeg","image/png","image/webp"].includes(file.type));
    if (accepted.length !== files.length || attachments.length + accepted.length > 3 ||
        [...attachments.map(item => item.file), ...accepted].reduce((bytes,file) => bytes + file.size, 0) > 8 * 1024 * 1024) {
      setFeedback("Choose up to three JPEG, PNG or WebP images, totalling 8 MB or less.");
      return;
    }
    setFeedback("");
    setRetrySend(false);
    setAttachments(prev => [...prev, ...accepted.map(file => ({ file, previewUrl: URL.createObjectURL(file) }))]);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => setIsDragOver(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    handleFilesAdded(files);
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = Array.from(e.clipboardData.items);
    const imageFiles = items
      .filter((item) => item.type.startsWith("image/"))
      .map((item) => item.getAsFile())
      .filter(Boolean) as File[];
    if (imageFiles.length > 0) {
      e.preventDefault();
      handleFilesAdded(imageFiles);
    }
  };

  // ── Auto-grow textarea ────────────────────────────────────────────────────

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [inputMessage, showWelcome]);

  // ── Effects ───────────────────────────────────────────────────────────────

  useEffect(() => stopAudioListening, [stopAudioListening]);
  useEffect(() => {
    if (!initialSession) return;
    let active = true;
    queueMicrotask(() => { if (active) void fetchSessionMessages(initialSession); });
    return () => { active = false; };
  }, [initialSession, fetchSessionMessages]);

  useEffect(() => {
    if (!showWelcome) {
      const thread = chatContainerRef.current;
      if (thread) thread.scrollTop = thread.scrollHeight;
    }
  }, [chatMessages, pendingText, sessionState, showWelcome]);

  // Copy and flag handlers
  const handleCopyText = useCallback((text: string, msgId: string) => {
    if (typeof window !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => {
        setCopiedMessageId(msgId);
        setTimeout(() => setCopiedMessageId(null), 2000);
      }).catch(console.warn);
    }
  }, []);

  const handleToggleFlag = useCallback(async (msgId: string, currentFlagged: boolean) => {
    setChatMessages((prev) =>
      prev.map((msg) => (msg.id === msgId ? { ...msg, flagged: !currentFlagged } : msg))
    );

    try {
      const result = await fetch("/api/chat/flag", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message_id: msgId, flagged: !currentFlagged }),
      });
      if (!result.ok) throw new Error("Flag update failed.");
    } catch (err) {
      console.warn("Failed to toggle flag:", err);
      setChatMessages((prev) =>
        prev.map((msg) => (msg.id === msgId ? { ...msg, flagged: currentFlagged } : msg))
      );
    }
  }, []);

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const target = e.currentTarget;
    if (target.scrollHeight <= target.clientHeight) {
      setShowScrollBottom(false);
      return;
    }
    const isScrolledUp = target.scrollHeight - target.scrollTop - target.clientHeight > 150;
    setShowScrollBottom(isScrolledUp);
  }, []);

  const scrollToBottom = useCallback(() => {
    chatContainerRef.current?.scrollTo({
      top: chatContainerRef.current.scrollHeight,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }, []);

  const sheetHeightClass = isSheetOpen ? "translate-y-0" : "translate-y-full";
  const greeting = "What’s on your mind today?";

  const dragStartX = useRef<number | null>(null);
  const dragStartYRef = useRef<number | null>(null);

  function handleMainTouchStart(e: React.TouchEvent) {
    dragStartX.current = e.touches[0].clientX;
    dragStartYRef.current = e.touches[0].clientY;
  }

  function handleMainTouchEnd(e: React.TouchEvent) {
    if (dragStartX.current === null || dragStartYRef.current === null) return;
    const deltaX = e.changedTouches[0].clientX - dragStartX.current;
    const deltaY = e.changedTouches[0].clientY - dragStartYRef.current;

    // Detect horizontal swipes (threshold of 60px)
    if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 60) {
      if (deltaX > 0) {
        // Swipe left-to-right (right swipe): open sidebar on home page
        if (sessionState === "home" && !isVoiceActive) {
          setIsSidebarOpen(true);
          setIsSheetOpen(false);
        }
      } else {
        // Swipe right-to-left (left swipe): close sidebar
        setIsSidebarOpen(false);
      }
    }
    dragStartX.current = null;
    dragStartYRef.current = null;
  }

  // Character counter color
  const charCount = inputMessage.length;
  const charCountColor =
    charCount >= 480
      ? "text-cr-coral"
      : charCount >= 450
        ? "text-yellow-600"
        : "text-cr-ink-secondary/70";

  // Dynamic action button state
  const hasContent = inputMessage.trim().length > 0 || attachments.length > 0;
  const composerMode: "mic" | "send" | "stop" = isAiLoading
    ? "stop"
    : hasContent
      ? "send"
      : "mic";

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <main
      data-workspace="care-home"
      className={cn(
        "cr-page relative min-h-screen overflow-hidden",
        sessionState !== "home" ? "no-gradient" : ""
      )}
      onTouchStart={handleMainTouchStart}
      onTouchEnd={handleMainTouchEnd}
      onDragOver={!showWelcome ? handleDragOver : undefined}
      onDragLeave={!showWelcome ? handleDragLeave : undefined}
      onDrop={!showWelcome ? handleDrop : undefined}
    >
      {feedback && showWelcome && <div role="alert" className="fixed left-1/2 top-16 z-50 w-[min(90%,34rem)] -translate-x-1/2 rounded-2xl border border-cr-sand-deep bg-white p-3 text-sm shadow">{feedback}</div>}
      {/* Drag-to-attach overlay */}
      {isDragOver && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-cr-teal/10 backdrop-blur-sm">
          <div className="rounded-2xl border-2 border-dashed border-cr-teal bg-white/80 px-10 py-8 text-center shadow-xl">
            <p className="text-lg font-semibold text-cr-teal">Drop image to attach</p>
            <p className="mt-1 text-sm text-cr-ink-secondary">JPEG, PNG or WebP accepted</p>
          </div>
        </div>
      )}

      {/* Voice-active immersive gradient */}
      <div
        className={cn(
          "absolute inset-0 transition-opacity duration-700 ease-in-out pointer-events-none z-10",
          isVoiceActive ? "opacity-100" : "opacity-0"
        )}
        style={{
          background: `radial-gradient(circle at 50% 120%, rgba(31, 111, 92, 0.85) 0%, rgba(31, 111, 92, 0.3) 45%, transparent 70%)`,
        }}
      />

      <style>{`
        @keyframes crReveal {
          from { opacity: 0; transform: translateY(14px); }
          to   { opacity: 1; transform: translateY(0);    }
        }
        @keyframes crCursor {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0; }
        }
        @keyframes careRouteDotPulse {
          0%, 80%, 100% { transform: scale(1); opacity: 0.5; }
          40%            { transform: scale(1.4); opacity: 1; }
        }
      `}</style>

      <div
        ref={shellRef}
        inert={isSidebarOpen || isSheetOpen}
        className={cn(
          "cr-home-shell relative z-20 mx-auto flex w-full flex-col overflow-hidden transition-transform duration-300 ease-in-out",
          sessionState !== "home" ? "pb-0" : "pb-5",
          isSidebarOpen ? "translate-x-[min(85vw,340px)] rounded-[20px]" : ""
        )}
      >

        {/* ── Top Nav Bar ── */}
        <div
          className="cr-home-nav cr-companion-top mx-auto grid w-full max-w-5xl shrink-0 items-center px-3 sm:px-6"
          style={{ animation: "crReveal 0.6s ease-out both" }}
        >
          <div className="flex min-w-0 items-center gap-0.5 sm:gap-3">
            <button
              type="button"
              onClick={() => {
                setIsSidebarOpen(true);
                setIsSheetOpen(false);
              }}
              className="grid size-9 shrink-0 place-items-center rounded-full text-cr-ink-secondary transition hover:text-cr-ink sm:size-11"
              disabled={isVoiceActive || sessionState === "transcribing"}
              ref={openHistory} aria-expanded={isSidebarOpen} aria-controls="cr-history" aria-label="Open conversation history"
            >
              <History className="size-[22px]" />
            </button>
            {!showWelcome && (
              <button
                type="button"
                onClick={() => {
                  messageLoadGeneration.current++;
                  if (sessionId && chatMessages.length) setLastSessionId(sessionId);
                  setSessionState("home");
                  setFeedback("");
                  setRetrySend(false);
                  setHistoryUnavailable(false);
                  setInputMessage("");
                  setEditingMessageId(null);
                  setSessionData(null);
                  attachments.forEach(item => URL.revokeObjectURL(item.previewUrl));
                  setChatMessages([]);
                  setSessionId(null);
                  setAttachments([]);
                  if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; }
                  setPlayingMessageId(null);
                  if (typeof window !== "undefined") {
                    window.history.pushState(null, "", window.location.pathname);
                  }
                }}
                className="flex min-h-9 items-center gap-0.5 rounded-full text-xs font-medium text-cr-ink-secondary transition hover:text-cr-ink sm:min-h-11 sm:text-sm"
                disabled={sessionState === "transcribing"}
                aria-label="Close chat session"
              >
                <ChevronLeft className="size-4 shrink-0" />
                <span>Home</span>
              </button>
            )}
          </div>

          <span
            style={{ fontFamily: "var(--font-albert), sans-serif", fontWeight: 500 }}
            className="justify-self-center whitespace-nowrap text-[17px] tracking-tight text-cr-ink"
          >
            CareRoute
          </span>

          {isAuthenticated ? (
            <Link href="/profile" aria-label="Profile" className="flex size-11 items-center justify-center rounded-full justify-self-end">
              <span className="flex size-8 items-center justify-center rounded-full bg-cr-teal/12">
                <span className="flex size-6 items-center justify-center rounded-full bg-cr-teal text-[11px] font-semibold text-white">
                  {profileName ? profileName[0].toUpperCase() : <UserRound className="size-3" />}
                </span>
              </span>
            </Link>
          ) : (
            <Link
              href="/provider/login"
              className="min-h-9 justify-self-end inline-flex items-center rounded-full border border-cr-sand-deep bg-white px-1.5 text-center text-xs leading-tight text-cr-ink-secondary sm:min-h-11 sm:px-4 sm:text-sm"
            >
              Provider sign in
            </Link>
          )}
        </div>

        {/* ── Main Content Area ── */}
        <div
          className={cn(
            "relative flex flex-1 flex-col w-full z-10 transition-all duration-300 min-h-0 overflow-hidden",
            !showWelcome
              ? "items-stretch"
              : cn("cr-welcome items-center text-center", isVoiceActive && "cr-welcome-recording")
          )}
        >
          {/* Home Welcome Text */}
          {showWelcome && (
            <div
              className={cn(
                "flex flex-col items-center justify-center transition-all duration-500 ease-in-out max-w-5xl mx-auto w-full px-4 sm:px-6",
                isVoiceActive ? "opacity-0 scale-95 pointer-events-none" : "opacity-100 scale-100"
              )}
            >
              <div
                className="cr-welcome-wave flex items-end gap-[5px]"
                aria-hidden="true"
                style={{ animation: "crReveal 0.6s ease-out both", animationDelay: "0.3s" }}
              >
                {[22, 34, 18, 30, 24, 36, 16].map((height, index) => (
                  <span
                    key={height}
                    className="cr-wave-bar"
                    style={{ height, animationDelay: `${index * 0.1}s` }}
                  />
                ))}
              </div>
              <p className="cr-companion-eyebrow">Your care companion</p>
              <h1
                className="cr-companion-heading mt-3 font-cr-display font-medium text-cr-ink"
                style={{ animation: "crReveal 0.6s ease-out both", animationDelay: "0.45s" }}
              >
                {greeting}
              </h1>
              <p
                className="mt-2 max-w-[320px] text-sm leading-6 text-cr-ink-secondary"
                style={{ animation: "crReveal 0.6s ease-out both", animationDelay: "0.55s" }}
              >
                Talk through a health concern or find care nearby. Start with whatever is on your mind.
              </p>
            </div>
          )}

          {/* Voice Visualizer (home mode) */}
          {showWelcome && (
            <div
              className={cn(
                "cr-recording-visual absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none transition-all duration-700 ease-in-out",
                isVoiceActive ? "opacity-100 scale-100" : "opacity-0 scale-90"
              )}
              aria-hidden={!isVoiceActive}
            >
              <div
                ref={sphereRef}
                className="cr-recording-orb relative flex items-center justify-center select-none transition-transform duration-75 origin-center"
              >
                <svg viewBox="0 0 200 200" className="absolute size-full opacity-35"
                  style={{ animation: "crSpinClockwise 16s linear infinite, crPulseVisualizer 4s ease-in-out infinite" }}>
                  <circle cx="100" cy="100" r="85" fill="none" stroke="var(--color-cr-teal)" strokeWidth="2.5" strokeDasharray="2 12" strokeLinecap="round" />
                </svg>
                <svg viewBox="0 0 200 200" className="absolute size-[80%] opacity-55"
                  style={{ animation: "crSpinCounterClockwise 12s linear infinite, crPulseVisualizer 3s ease-in-out infinite" }}>
                  <circle cx="100" cy="100" r="85" fill="none" stroke="var(--color-cr-teal)" strokeWidth="3" strokeDasharray="2 14" strokeLinecap="round" />
                </svg>
                <svg viewBox="0 0 200 200" className="absolute size-[60%] opacity-75"
                  style={{ animation: "crSpinClockwise 8s linear infinite" }}>
                  <circle cx="100" cy="100" r="85" fill="none" stroke="var(--color-cr-teal)" strokeWidth="3.5" strokeDasharray="2 16" strokeLinecap="round" />
                </svg>
                <svg viewBox="0 0 200 200" className="absolute size-[38%]"
                  style={{ animation: "crVoicePulseFast 2.2s ease-in-out infinite" }}>
                  <circle cx="100" cy="100" r="85" fill="none" stroke="var(--color-cr-teal)" strokeWidth="5" strokeDasharray="2 18" strokeLinecap="round" />
                </svg>
              </div>
              <div className="mt-8 flex flex-col items-center gap-2">
                <span className="flex size-6 items-center justify-center rounded-full bg-cr-teal/10 text-cr-teal">
                  <Mic className="size-3.5 animate-pulse" />
                </span>
                <p className="font-cr-display text-[20px] font-medium text-cr-ink max-w-[280px] leading-8 px-4 text-center">
                  {isMuted ? "Microphone muted" : isMicrophoneReady ? `Recording · ${audioDuration}` : "Starting microphone…"}
                </p>
              </div>
            </div>
          )}

          {/* Home Action Buttons */}
          {showWelcome && (
            <div
              className={cn(
                "relative mt-6 flex flex-row items-center justify-center transition-all duration-700 ease-in-out max-w-5xl mx-auto w-full px-4 sm:px-6",
                isVoiceActive ? "cr-recording-actions gap-5 sm:gap-8" : "gap-3"
              )}
              style={{ zIndex: 25, animation: "crReveal 0.6s ease-out both", animationDelay: "0.65s" }}
            >
              {/* Type / Cancel */}
              <button
                type="button"
                onClick={() => {
                  if (isVoiceActive) {
                    stopAudioListening();
                    setIsVoiceActive(false);
                    setFeedback("");
                  } else {
                    if (!isAuthenticated) { router.push("/login?mode=chat"); return; }
                    setSessionState("chatting");
                    setChatMessages([]);
                    if (typeof window !== "undefined") {
                      window.history.pushState(null, "", "?mode=chat");
                    }
                  }
                }}
                className={cn(
                  "transition-all duration-500 ease-in-out flex items-center justify-center font-medium border border-cr-sand-deep bg-white text-cr-ink shadow-sm",
                  isVoiceActive
                    ? "size-12 p-0 rounded-full hover:bg-cr-sand-light active:scale-95 hover:shadow-sm"
                    : "min-h-[44px] px-5 rounded-full hover:bg-cr-sand-light w-[110px] h-[44px]"
                )}
                aria-label={isVoiceActive ? "Cancel voice mode" : "Type"}
              >
                {isVoiceActive ? <X className="size-5 shrink-0 transition-all" /> : <Keyboard className="size-4 shrink-0 transition-all" />}
                <span className={cn("transition-all duration-300 overflow-hidden whitespace-nowrap text-[14px]", isVoiceActive ? "opacity-0 w-0" : "opacity-100 ml-2")}>
                  Type
                </span>
              </button>

              {/* Speak / Mute */}
              <button
                type="button"
                onClick={() => {
                  if (!isAuthenticated) {
                    router.push("/login");
                  } else if (isVoiceActive) {
                    streamRef.current?.getAudioTracks().forEach(track => { track.enabled = isMuted; });
                    setIsMuted(!isMuted);
                  } else {
                    void startAudioListening();
                  }
                }}
                className={cn(
                  "transition-all duration-500 ease-in-out flex items-center justify-center font-medium shadow-sm",
                  isVoiceActive
                    ? cn("relative size-16 p-0 rounded-full text-white active:scale-95 border-0", isMuted ? "bg-cr-ink hover:opacity-95" : "bg-cr-teal hover:opacity-95")
                    : "bg-cr-teal text-white min-h-[44px] px-5 rounded-full hover:opacity-95 w-[110px] h-[44px]"
                )}
                style={!isVoiceActive ? { color: "white" } : undefined}
                disabled={isVoiceActive && !isMicrophoneReady}
                aria-label={isVoiceActive ? (isMuted ? "Unmute microphone" : "Mute microphone") : "Speak"}
                aria-pressed={isVoiceActive ? isMuted : undefined}
              >
                {isVoiceActive && !isMuted && (
                  <span className="absolute inset-0 rounded-full border border-cr-teal animate-ping opacity-35" />
                )}
                {isVoiceActive ? (isMuted ? <MicOff className="size-6 shrink-0" /> : <Mic className="size-6 shrink-0" />) : <Mic className="size-4 shrink-0" />}
                <span className={cn("transition-all duration-300 overflow-hidden whitespace-nowrap text-[14px]", isVoiceActive ? "opacity-0 w-0" : "opacity-100 ml-2")}>
                  Speak
                </span>
              </button>

              {/* Send voice */}
              <button
                type="button"
                onClick={handleVoiceSend}
                className={cn(
                  "transition-all duration-500 ease-in-out flex items-center justify-center rounded-full border border-cr-sand-deep bg-white text-cr-teal hover:bg-cr-sand-light active:scale-95 hover:shadow-sm shadow-sm",
                  isVoiceActive ? "size-12 opacity-100 scale-100 pointer-events-auto" : "size-0 opacity-0 scale-50 pointer-events-none overflow-hidden"
                )}
                disabled={!isVoiceActive || !isMicrophoneReady}
                aria-hidden={!isVoiceActive}
                aria-label="Send voice input"
              >
                <Check className="size-5 shrink-0" />
              </button>
            </div>
          )}

          {sessionState === "home" && !isVoiceActive && lastSessionId && (
            <button type="button" className="cr-companion-resume"
              onClick={() => {
                setSessionId(lastSessionId);
                setSessionState("chatting");
                void fetchSessionMessages(lastSessionId);
                window.history.pushState(null, "", `?session_id=${encodeURIComponent(lastSessionId)}`);
              }}>
              <span className="cr-companion-resume-icon"><MessageCircle size={19} /></span>
              <span><strong>Continue your conversation</strong><small>Pick up where you left off</small></span>
              <ChevronRight size={17} className="ml-auto shrink-0" aria-hidden="true" />
            </button>
          )}

          {/* ── Chat Thread ── */}
          {!showWelcome && (
            <div className="relative mt-2 flex min-h-0 w-full flex-1 flex-col overflow-hidden text-left sm:mt-4">
              <div ref={chatContainerRef} onScroll={handleScroll} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-4 sm:px-4 sm:pt-6 cr-scrollbar-premium">
                <div className="max-w-2xl mx-auto space-y-4 w-full">
                  {!sessionId && chatMessages.length === 0 && pendingText === null && sessionState === "chatting" && (
                    <div className="cr-companion-empty">
                      <span className="cr-companion-resume-icon" aria-hidden="true"><MessageCircle size={20} /></span>
                      <div><h1 className="font-cr-display text-xl text-cr-ink">Start wherever you are.</h1>
                        <p className="mt-1 text-sm leading-6 text-cr-ink-secondary">Type what’s on your mind, or tap the microphone to send a voice note in this chat.</p></div>
                    </div>
                  )}
                  {chatMessages.map((message) => {
                  const waveBars =
                    message.volumePoints ||
                    [12, 16, 10, 14, 18, 12, 16, 22, 28, 20, 24, 32, 26, 36, 42, 38, 44, 48, 36, 40, 32, 28, 22, 26, 18, 22, 14, 16, 10, 12, 8, 10, 6, 8, 4];

                  // Voice bubble
                  if (message.type === "voice") {
                    const isThisPlaying = playingMessageId === message.id;
                    return (
                      <div key={message.id} className="flex flex-col items-end animate-[crReveal_0.4s_ease-out_both] mb-2 pr-1">
                        <div className="max-w-[85%] rounded-[24px] rounded-br-[4px] bg-cr-teal pl-4 pr-4 py-3 border border-cr-teal/10 w-[280px] sm:w-[320px]">
                          <div className="flex items-center justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => toggleAudioPlayback(message)}
                              disabled={!message.audioSignedUrl}
                              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-cr-teal hover:bg-white/90 active:scale-95 transition disabled:opacity-40"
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
                            <div className="mt-2 pt-2 border-t border-white/10 text-white/90 text-[12.5px] leading-5 italic [overflow-wrap:anywhere]">
                              “{message.content}”
                            </div>
                          )}
                        </div>

                      </div>
                    );
                  }

                  // Safety warning banner (above the message bubble)
                  const safetyCta = message.safetyWarning && message.role === "assistant" && message.sessionId;

                  return (
                    <div
                      key={message.id}
                      className={cn("flex animate-[crReveal_0.4s_ease-out_both] flex-col gap-2", message.role === "user" ? "items-end" : "items-start")}
                    >
                      {/* Safety banner */}
                      {message.safetyWarning && message.role === "assistant" && (
                        <div className="flex w-full max-w-[82%] items-start gap-2 rounded-[14px] border border-red-200 bg-red-50 px-4 py-3">
                          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-cr-coral" />
                          <div className="flex flex-col gap-1">
                            <p className="text-[13px] font-semibold text-cr-coral">
                              {message.safetyCategory === "mental_health_crisis" ? "Crisis Support Resources" : "Urgent: Please seek immediate medical help"}
                            </p>
                            <p className="text-[12px] leading-5 text-red-700/80">
                              {message.patientSafetyMessage || message.content}
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Message bubble */}
                      <div
                        className={cn(
                          "w-full max-w-[92%] min-w-0 rounded-[22px] px-3 py-3 text-sm leading-6 [overflow-wrap:anywhere] sm:max-w-[82%] sm:px-4",
                          message.role === "user"
                            ? "bg-cr-teal text-white"
                            : "bg-cr-sand-light text-cr-ink flex flex-col gap-1"
                        )}
                      >
                        {editingMessageId === message.id ? (
                          <div className="flex flex-col gap-2 w-full">
                            <textarea
                              aria-label="Correct your message"
                              maxLength={488}
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              className="w-full bg-transparent text-white border-0 outline-none resize-none text-base sm:text-sm focus:ring-0 p-0"
                              rows={Math.min(5, Math.max(1, editingText.split("\n").length))}
                              autoFocus
                            />
                            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/10 pt-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMessageId(null);
                                  setEditingText("");
                                }}
                                className="px-2.5 py-1 rounded-full text-[11px] bg-white/10 hover:bg-white/20 text-white transition active:scale-95"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (editingText.trim()) {
                                    handleEditMessage(message.id, editingText.trim());
                                  }
                                }}
                                className="px-2.5 py-1 rounded-full text-[11px] bg-white text-cr-teal font-semibold hover:bg-white/95 transition active:scale-95"
                              >
                                Send correction
                              </button>
                            </div>
                          </div>
                        ) : (
                          !(message.safetyWarning && (message.patientSafetyMessage || message.content) === message.content) &&
                            <p className="whitespace-pre-line">{renderFormattedContent(message.content)}</p>
                        )}

                        {message.photoUrls?.map((url, index) => <Image unoptimized width={240} height={180} key={url} alt={`Attached photo ${index + 1}`} src={url} className="my-2 h-auto max-h-48 max-w-full rounded-xl object-contain"/>)}
                        {message.links?.map(link => <a key={link.url} className="underline" href={link.url} target="_blank" rel="noreferrer">{link.title}</a>)}
                        {message.reminder && <Link href="/treatments" className="underline">Review reminder</Link>}
                        {message.directory && !message.safetyWarning && message.sessionId && (
                          <Link href={{
                            pathname: "/providers",
                            query: {
                              session_id: message.sessionId,
                              ...(message.hospital ? { kind: "hospital", area: message.hospital.area, q: message.hospital.query } : {}),
                            },
                          }} className="cr-chat-care-card">
                            <span className="cr-companion-resume-icon"><MapPin size={19} aria-hidden="true" /></span>
                            <span><strong>{message.hospital ? "Find hospitals" : "Find a provider"}</strong>
                              <small>Open the care directory</small></span>
                            <ChevronRight size={17} className="ml-auto shrink-0" aria-hidden="true" />
                          </Link>
                        )}
                        {/* Provider routing CTA */}
                        {message.role === "assistant" && message.sessionId && (
                          <div className="mt-3 flex flex-col gap-2">
                            {sessionData?.provider_id && (
                              <Link
                                href={`/providers?session_id=${message.sessionId}&provider=${sessionData.provider_id}`}
                                className="inline-flex min-h-11 items-center justify-center py-2 text-center gap-1.5 rounded-full bg-cr-teal px-4 text-xs font-semibold text-white hover:opacity-95 shadow-sm transition"
                              >
                                <MapPin className="size-3.5" />
                                See Provider Location
                              </Link>
                            )}
                            {/* Medical Emergency fast-track button */}
                            {safetyCta && (
                              <Link
                                href={`/providers?session_id=${message.sessionId}&emergency=1`}
                                className="inline-flex min-h-11 items-center justify-center py-2 text-center gap-2 rounded-full border border-cr-coral bg-white px-4 text-xs font-semibold text-cr-coral hover:bg-red-50 shadow-sm transition"
                              >
                                <AlertTriangle className="size-3.5" />
                                Find emergency care near you
                              </Link>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Copy and Flag toolbar (placed under the bubble, aligned left) */}
                      {message.role === "assistant" && (
                        <div className="mt-1 ml-3.5 flex items-center justify-start gap-3.5 text-cr-ink-muted/80 opacity-75 hover:opacity-100 transition-opacity duration-200">
                          <button
                            type="button"
                            onClick={() => handleCopyText(message.content, message.id)}
                            className="inline-flex min-h-8 min-w-8 items-center justify-center gap-1 rounded-full hover:text-cr-teal transition-colors active:scale-95 text-[11px]"
                            title="Copy message text" aria-label="Copy message text"
                          >
                            {copiedMessageId === message.id ? (
                              <span className="font-semibold text-cr-teal">Copied</span>
                            ) : (
                              <Copy className="size-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleFlag(message.id, !!message.flagged)}
                            className={cn(
                              "grid size-8 place-items-center rounded-full hover:text-cr-teal transition-colors active:scale-95",
                              message.flagged ? "text-cr-coral hover:text-red-600" : ""
                            )}
                            title={message.flagged ? "Unflag message" : "Flag message"}
                            aria-label="Flag message" aria-pressed={!!message.flagged}
                          >
                            <Flag className={cn("size-3.5", message.flagged ? "fill-cr-coral text-cr-coral" : "")} />
                          </button>
                        </div>
                      )}

                      {/* Copy and Edit toolbar for User text messages */}
                      {message.role === "user" && message.type === "text" && !message.temporary && editingMessageId !== message.id && (
                        <div
                          className="mt-1 mr-3.5 flex items-center justify-end gap-0 text-cr-ink-muted/80 opacity-75 hover:opacity-100 transition-opacity duration-200"
                          style={{ marginRight: "0px", marginTop: "0px" }}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMessageId(message.id);
                              setEditingText(message.content);
                            }}
                            className="inline-flex min-h-8 min-w-8 items-center justify-center gap-1 rounded-full hover:text-cr-teal transition-colors active:scale-95 text-[11px]"
                            title="Send a correction" aria-label="Send a correction"
                          >
                            <Pencil className="size-3.5" />
                          </button>
                        </div>
                      )}

                    </div>
                  );
                })}

                {pendingText !== null && (
                  <div className="ml-auto w-fit max-w-[92%] rounded-[22px] bg-cr-teal/85 px-3 py-3 text-sm leading-6 text-white [overflow-wrap:anywhere] sm:max-w-[82%] sm:px-4">
                    <p className="whitespace-pre-wrap">{pendingText}</p>
                  </div>
                )}
                {/* AI thinking status labels */}
                {sessionState === "transcribing" && (
                  <div className="flex justify-start animate-[crReveal_0.4s_ease-out_both] pl-1">
                    <div className="rounded-[22px] bg-cr-sand-light px-4 py-3 max-w-[85%]">
                      <div className="flex items-center gap-2">
                        <span className="size-2 shrink-0 rounded-full bg-cr-teal animate-ping" />
                        <span role="status" className="text-[12.5px] font-medium text-cr-ink-secondary">
                          {statusText}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
                <div className="h-2" />
                </div>
              </div>

              {/* ── Composer ── */}
              <div
                className="cr-composer relative z-20 w-full shrink-0 bg-gradient-to-t from-cr-canvas via-cr-canvas/95 to-transparent pt-2"
              >
                {/* Floating Scroll to Bottom Button */}
                {showScrollBottom && chatMessages.length > 0 && (
                  <div className="absolute -top-8 left-0 right-0 max-w-2xl mx-auto w-full px-4 pointer-events-none">
                    <button
                      type="button"
                      onClick={scrollToBottom}
                      className="pointer-events-auto absolute right-4 -top-3 flex size-10 items-center justify-center rounded-full bg-cr-sand-light text-cr-ink-secondary/70 shadow-sm hover:bg-cr-sand-deep/40 hover:text-cr-ink active:scale-95 transition"
                      aria-label="Scroll to bottom"
                    >
                      <ChevronDown className="size-5" />
                    </button>
                  </div>
                )}

                <div className="mx-auto max-w-2xl px-3 sm:px-4">
                {feedback && (
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-1 rounded-xl border border-cr-sand-deep bg-white px-3 py-1 text-sm">
                    <p role="alert">{feedback}</p>
                    {retrySend && sessionState === "chatting" && (
                      <button type="button" className="min-h-9 underline" onClick={() => void sendMessage(inputMessage.trim(), attachments)}>Retry message</button>
                    )}
                    {unsentVoice && unsentVoice.session === sessionId && sessionState === "chatting" && (
                      <button type="button" className="min-h-9 underline" onClick={() => { setFeedback(""); setSessionState("transcribing"); void uploadAndProcessAudio(unsentVoice.blob, unsentVoice.id, unsentVoice.duration); }}>Retry recording</button>
                    )}
                  </div>
                )}
                {historyUnavailable && sessionId && (
                  <div className="mb-1 flex flex-wrap items-center gap-x-2 text-xs text-cr-ink-secondary">
                    <span role="status">Saved history couldn’t load.</span>
                    <button type="button" className="min-h-8 underline" onClick={() => void fetchSessionMessages(sessionId)}>Reload messages</button>
                  </div>
                )}
                <p className="mb-1 text-center text-xs text-cr-ink-secondary">Groq processes the text, voice and photos you send.</p>
                {/* Attachment thumbnails */}
                {attachments.length > 0 && (
                  <div className="mb-2 flex gap-2 flex-wrap">
                    {attachments.map((att, idx) => (
                      <div key={idx} className="relative size-14 rounded-xl overflow-hidden border border-cr-sand-deep shadow-sm">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={att.previewUrl} alt="attachment preview" className="size-full object-cover" />
                        {att.uploading && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                            <span className="size-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            URL.revokeObjectURL(att.previewUrl);
                            setAttachments((prev) => prev.filter((_, i) => i !== idx));
                          }}
                          className="absolute right-0.5 top-0.5 flex size-5 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                          aria-label="Remove attachment"
                        >
                          <X className="size-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex w-full items-end gap-2 pb-0.5 sm:gap-3">
                  {/* File selection trigger */}
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={(e) => {
                      if (e.target.files) {
                        handleFilesAdded(Array.from(e.target.files));
                      }
                      e.target.value = "";
                    }}
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={sessionState === "transcribing" || attachments.length >= 3}
                    className="flex shrink-0 size-11 items-center justify-center rounded-full bg-cr-sand-light text-cr-ink-secondary/70 shadow-sm hover:bg-cr-sand-deep/40 hover:text-cr-ink transition disabled:opacity-30 disabled:pointer-events-none"
                    aria-label="Attach images"
                  >
                    <Plus className="size-5" />
                  </button>

                  {/* Input Pill Capsule */}
                  <div className="flex min-w-0 flex-1 items-end gap-1 rounded-[22px] bg-cr-sand-light px-2 py-1 shadow-sm sm:gap-2 sm:px-3">
                    {/* Auto-growing textarea */}
                    <textarea
                      aria-label="Message CareRoute"
                      ref={textareaRef}
                      value={inputMessage}
                      onChange={(event) => setInputMessage(event.target.value)}
                      onPaste={handlePaste}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                          e.preventDefault();
                          if (hasContent && !isAiLoading && sessionState !== "transcribing") {
                            sendMessage(inputMessage.trim(), attachments);
                          }
                        }
                      }}
                      rows={1}
                      maxLength={500}
                      placeholder={sessionState === "transcribing" ? "AI is thinking..." : "Message CareRoute..."}
                      readOnly={sessionState === "transcribing"}
                      className="min-w-0 flex-1 min-h-0 border-0 bg-transparent px-1 py-2 text-base sm:text-sm resize-none overflow-y-auto focus:outline-none focus:ring-0 focus:border-0 focus-visible:ring-0 focus-visible:outline-none text-cr-ink max-h-[140px]"
                      style={{ lineHeight: "1.5" }}
                    />

                    {/* Dynamic action button */}
                    <button
                      type="button"
                      onClick={() => {
                        if (composerMode === "stop") {
                          abortControllerRef.current?.abort();
                        } else if (composerMode === "send") {
                          if (inputMessage.trim() || attachments.length > 0) {
                            sendMessage(inputMessage.trim(), attachments);
                          }
                        } else {
                          // mic — trigger voice mode
                          if (!isAuthenticated) { router.push("/login"); return; }
                          void startAudioListening();
                           setIsSheetOpen(false);
                        }
                      }}
                      disabled={sessionState === "transcribing" && composerMode !== "stop"}
                      className={cn(
                        "flex shrink-0 size-11 items-center justify-center rounded-full transition active:scale-95",
                        composerMode === "stop"
                          ? "bg-cr-coral text-white hover:opacity-90"
                          : composerMode === "send"
                            ? "bg-cr-teal text-white hover:opacity-90 disabled:opacity-40"
                            : "bg-transparent text-cr-ink-secondary/70 hover:text-cr-teal"
                      )}
                      aria-label={composerMode === "stop" ? "Stop generation" : composerMode === "send" ? "Send message" : "Record voice note"}
                    >
                      {composerMode === "stop" ? (
                        <Square className="size-4 fill-white" />
                      ) : composerMode === "send" ? (
                        <SendHorizonal className="size-4" />
                      ) : (
                        <Mic className="size-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Character counter */}
                {charCount > 400 && (
                  <p className={cn("mt-1 text-right text-[11px] pr-1", charCountColor)}>
                    {charCount}/500
                  </p>
                )}
                </div>
              </div>
            </div>
          )}
        </div>

        {!isVoiceActive && sessionState === "home" && (
          <nav aria-label="Patient workspace" className="cr-companion-tabs">
            <Link href="/chats"><MessageCircle size={19} aria-hidden="true" /> Chats</Link>
            <Link href="/providers"><MapPin size={19} aria-hidden="true" /> Find care</Link>
            <button type="button" onClick={() => setIsSheetOpen(true)}
              ref={sheetTrigger} aria-controls="cr-care-sheet" aria-expanded={isSheetOpen}>
              <HeartPulse size={19} aria-hidden="true" /> My care
            </button>
          </nav>
        )}

      </div>

      {isSidebarOpen && (
        <div className="fixed inset-0 z-30 cursor-pointer bg-black/30" onClick={() => setIsSidebarOpen(false)} aria-hidden="true" />
      )}

      {/* Sheet backdrop */}
      {isSheetOpen && sessionState === "home" && (
        <div
          className="fixed inset-0 z-30 bg-cr-ink/5 transition-opacity duration-300"
          onClick={() => setIsSheetOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Bottom sheet */}
      {sessionState === "home" && (
        <section id="cr-care-sheet" aria-hidden={!isSheetOpen || isSidebarOpen} role="dialog" aria-label="My care" aria-modal={isSheetOpen || undefined} inert={!isSheetOpen || isSidebarOpen}
          className={cn(
            "cr-care-sheet absolute inset-x-0 bottom-0 z-40 mx-auto flex max-w-5xl flex-col rounded-t-[28px] border border-cr-sand-deep bg-cr-canvas px-4 pt-1 transition duration-300 ease-out sm:px-6",
            sheetHeightClass,
          )}
        >
          <button
            type="button"
            onClick={() => setIsSheetOpen((current) => !current)}
            ref={closeSheet}
            className="mx-auto grid min-h-11 w-16 shrink-0 place-items-center rounded-full"
            aria-label="Close My care"
          ><span aria-hidden="true" className="h-1.5 w-14 rounded-full bg-cr-sand-deep" /></button>
          <div className="flex min-h-0 w-full flex-col gap-2 overflow-y-auto overscroll-contain p-1 [overflow-wrap:anywhere]">
            {recentVisits[0] && <Link className="rounded-2xl bg-cr-sand-light p-4" href={`/history/${recentVisits[0].id}`}><span className="block text-xs text-cr-ink-secondary">Latest visit · {recentVisits[0].detail}</span><strong>{recentVisits[0].title}</strong></Link>}
            <Link className="rounded-2xl border border-cr-sand-deep bg-white p-4 text-sm" href="/notifications">Notifications · {unreadNotificationCount} unread</Link>
            <Link className="rounded-2xl border border-cr-sand-deep bg-white p-4 text-sm" href="/treatments">Treatments and reminders</Link>
            {/* Visits */}
            <Link
              href="/history"
              className="flex items-center justify-between bg-white rounded-[16px] border-[0.5px] border-[#E9DCC9] p-4 shadow-none hover:bg-cr-sand-light transition-colors"
            >
              <div className="flex items-center gap-3">
                <History className="size-5 text-cr-teal" />
                <span className="text-[14px] font-medium text-cr-ink">Visits</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-cr-mono text-[11px] text-cr-ink-muted">{newVisitCount} recorded</span>
                <ChevronRight className="size-4 text-[#C4B6A3]" />
              </div>
            </Link>

            <Link
              href="/providers"
              className="flex items-center justify-between bg-white rounded-[16px] border-[0.5px] border-[#E9DCC9] p-4 shadow-none hover:bg-cr-sand-light transition-colors"
            >
              <div className="flex items-center gap-3">
                <MapPin className="size-5 text-cr-teal" />
                <span className="text-[14px] font-medium text-cr-ink">Nearby care</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-cr-mono text-[11px] text-cr-ink-muted">{nearbyProviderCount} listed</span>
                <ChevronRight className="size-4 text-[#C4B6A3]" />
              </div>
            </Link>

            <Link
              href="/access-codes"
              className="flex items-center justify-between bg-white rounded-[16px] border-[0.5px] border-[#E9DCC9] p-4 shadow-none hover:bg-cr-sand-light transition-colors"
            >
              <div className="flex items-center gap-3">
                <Key className="size-5 text-cr-teal" />
                <span className="text-[14px] font-medium text-cr-ink">Access codes</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-cr-mono text-[11px] text-cr-ink-muted">{activeAccessCodeCount} active</span>
                <ChevronRight className="size-4 text-[#C4B6A3]" />
              </div>
            </Link>
          </div>
        </section>
      )}

      {/* ── Sliding History Sidebar ── */}
      {/* Sidebar Drawer panel */}
      <aside id="cr-history" aria-hidden={!isSidebarOpen} inert={!isSidebarOpen} role="dialog" aria-modal={isSidebarOpen || undefined} aria-label="Conversation history"
        className={cn(
          "fixed inset-y-0 left-0 z-40 w-[85vw] max-w-[340px] bg-cr-canvas border-r border-[#F0ECE4] flex flex-col transition-transform duration-300 ease-in-out",
          isSidebarOpen ? "translate-x-0" : "-translate-x-full pointer-events-none"
        )}
      >
        {/* Header (With top fading gradient, reduced height & display font) */}
        <div className="absolute top-0 inset-x-0 z-30 flex items-center px-4 py-2.5 bg-gradient-to-b from-cr-canvas via-cr-canvas/80 to-transparent pt-3 pb-5 select-none">
          <h2
            style={{ fontFamily: "var(--font-albert), sans-serif", fontWeight: 500 }}
            className="text-[17px] tracking-tight text-cr-ink"
          >
            History
          </h2><button ref={closeHistory} onClick={() => setIsSidebarOpen(false)} className="ml-auto grid size-11 place-items-center rounded-full" aria-label="Close history"><X size={18}/></button>
        </div>

        {/* Session List (Borderless List with Relative Timestamps & Delete Actions) */}
        <div className="flex-1 overflow-y-auto pt-16 pb-28 scrollbar-thin bg-cr-canvas">
          <label className="mb-2 block text-xs text-cr-ink-secondary">Filter conversations
            <select value={filterUrgency} onChange={event => setFilterUrgency(event.target.value as typeof filterUrgency)} className="ml-2 rounded-lg border border-cr-sand-deep p-1"><option value="all">All</option><option value="emergency">Emergency</option><option value="matched">Matched</option></select>
          </label>
          {isSidebarLoading && sidebarSessions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-2 bg-cr-canvas">
              <span className="size-5 rounded-full border-2 border-cr-teal border-t-transparent animate-spin" />
              <p className="text-[11px] text-cr-ink-muted">Searching chat history...</p>
            </div>
          ) : sidebarSessions.length === 0 ? (
            <div className="text-center py-16 px-4 bg-cr-canvas">
              <p className="text-xs font-medium text-cr-ink-secondary">No chats found</p>
              <p className="text-[11px] text-cr-ink-muted mt-1">
                {sidebarSearch ? "Try checking spelling or search terms." : "Start a new triage conversation to begin."}
              </p>
            </div>
          ) : (
            sidebarSessions.map((session) => {
              const isSelected = session.id === sessionId;
              const relativeTime = getRelativeTimeString(session.updated_at);

              return (
                <div key={session.id}>
                  {/* Divider line inset 16px away from both edges */}
                  <div className="mx-4 border-b border-[#F0ECE4]/60" />

                  <div className={cn("relative flex w-full items-center px-4 hover:bg-cr-sand-light/35", isSelected && "bg-cr-teal/5")}>
                  <button type="button"
                    onClick={() => {
                      if (isVoiceActive) {
                        stopAudioListening();
                        setIsVoiceActive(false);
                      }
                      if (session.id !== sessionId) {
                        setFeedback("");
                        setRetrySend(false);
                        setHistoryUnavailable(false);
                        setInputMessage("");
                        setEditingMessageId(null);
                        setChatMessages([]);
                        setSessionData(null);
                        attachments.forEach(item => URL.revokeObjectURL(item.previewUrl));
                        setAttachments([]);
                      }
                      setSessionId(session.id);
                      setSessionState("chatting");
                      fetchSessionMessages(session.id);
                      setIsSidebarOpen(false);
                      if (typeof window !== "undefined") {
                        window.history.pushState(null, "", `?session_id=${session.id}`);
                      }
                    }}
                    aria-current={isSelected ? "true" : undefined}
                    className="flex min-h-11 min-w-0 flex-1 items-start rounded-lg py-3 text-left"
                  >
                    {/* Active vertical strip */}
                    {isSelected && (
                      <div className="absolute left-0 top-2.5 bottom-2.5 w-[3px] bg-cr-teal rounded-r animate-[crFadeIn_0.15s_ease-out_both]" />
                    )}

                    <div className="flex-1 min-w-0 pr-2">
                      <span className={cn(
                        "text-xs leading-5 block truncate font-medium",
                        isSelected ? "text-cr-teal font-semibold" : "text-cr-ink"
                      )}>
                        {session.title || "Untitled Triage Session"}
                      </span>

                      <div className="mt-1 flex items-center gap-2">
                        <span className="text-[10px] text-cr-ink-muted shrink-0">
                          {relativeTime}
                        </span>
                        {session.urgency_level && session.urgency_level !== "low" && (
                          <span className={cn(
                            "inline-flex px-1.5 py-0.5 rounded-full text-[8px] font-bold uppercase tracking-wider",
                            session.urgency_level === "emergency"
                              ? "bg-red-50 text-red-600 border border-red-100"
                              : session.urgency_level === "high"
                                ? "bg-amber-50 text-amber-600 border border-amber-100"
                                : "bg-blue-50 text-blue-600 border border-blue-100"
                          )}>
                            {session.urgency_level}
                          </span>
                        )}
                        {session.status === "matched" && (
                          <span className="inline-flex px-1.5 py-0.5 rounded-full text-[8px] font-semibold bg-emerald-50 text-emerald-600 border border-emerald-100">
                            Matched
                          </span>
                        )}
                      </div>
                    </div>

                    </button>
                    {/* Ellipsis actions menu */}
                    <div className="relative shrink-0 self-center">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveMenuSessionId(activeMenuSessionId === session.id ? null : session.id);
                        }}
                        className="grid size-9 place-items-center rounded-lg text-cr-ink-secondary hover:bg-cr-sand-deep/40 hover:text-cr-ink transition active:scale-90"
                        aria-label="Conversation actions" aria-expanded={activeMenuSessionId === session.id}
                      >
                        <MoreHorizontal className="size-4 shrink-0" />
                      </button>
                      {activeMenuSessionId === session.id && (
                        <>
                          <div
                            className="fixed inset-0 z-40 bg-transparent"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveMenuSessionId(null);
                            }}
                          />
                          <div className="absolute right-0 mt-1 w-24 bg-white border border-cr-sand-deep/70 rounded-xl shadow-lg z-50 py-1 text-[11px] animate-[crReveal_0.15s_ease-out_both]">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteSession(session.id);
                                setActiveMenuSessionId(null);
                              }}
                              className="w-full text-left px-3 py-2 text-red-600 hover:bg-red-50 transition"
                            >
                              Delete
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Floating Actions Overlay Block (at bottom of sidebar) */}
        <div className="absolute bottom-0 inset-x-0 p-4 pb-6 flex flex-col items-center z-30 pointer-events-none bg-gradient-to-t from-cr-canvas/60 via-cr-canvas/15 to-transparent pt-8">
          <div className="w-full max-w-[306px] flex flex-col items-end gap-3">
            {/* Floating New Chat FAB (aligned to the right edge) */}
            <button
              type="button"
              onClick={() => {
                messageLoadGeneration.current++;
                setSessionState("home");
                setFeedback("");
                setRetrySend(false);
                setHistoryUnavailable(false);
                setInputMessage("");
                setEditingMessageId(null);
                setSessionData(null);
                setChatMessages([]);
                attachments.forEach(item => URL.revokeObjectURL(item.previewUrl));
                setSessionId(null);
                setAttachments([]);
                if (audioRef.current) {
                  audioRef.current.pause();
                  audioRef.current = null;
                }
                setPlayingMessageId(null);
                setIsSidebarOpen(false);
                if (typeof window !== "undefined") {
                  window.history.pushState(null, "", window.location.pathname);
                }
              }}
              className="pointer-events-auto flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-cr-teal text-white hover:opacity-95 shadow-md hover:shadow-lg active:scale-95 transition text-xs font-bold font-cr-display"
            >
              <span>New</span>
              <Plus className="size-4 shrink-0" />
            </button>

            {/* Floating Search Pill (increased width) */}
            <div className="pointer-events-auto w-full relative flex items-center bg-white rounded-full border border-cr-sand-deep/80 shadow-md hover:shadow-lg px-3.5 py-2.5 text-xs transition">
              <Search className="size-4 text-cr-ink-secondary/50 shrink-0 mr-2" />
              <input
                type="text"
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                placeholder="Search..."
                className="flex-1 bg-transparent border-0 outline-none text-cr-ink placeholder-cr-ink-secondary/40 text-xs w-full font-medium"
              />
              {sidebarSearch && (
                <button
                  type="button"
                  onClick={() => setSidebarSearch("")}
                  className="text-cr-ink-secondary/70 hover:text-cr-ink ml-1 p-0.5 shrink-0"
                  aria-label="Clear search"
                >
                  <X className="size-3.5 shrink-0" />
                </button>
              )}
            </div>
          </div>
        </div>
      </aside>
    </main>
  );
}
