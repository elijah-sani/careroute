"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bell,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Flag,
  History,
  Key,
  Keyboard,
  MapPin,
  MessageSquareText,
  Mic,
  MicOff,
  PanelLeft,
  Paperclip,
  Pause,
  Play,
  Plus,
  Search,
  SendHorizonal,
  ShieldPlus,
  Square,
  UserRound,
  Waves,
  X,
  MoreHorizontal,
  Pencil,
} from "lucide-react";

import {
  PatientButton,
  PatientCard,
  PatientMono,
  patientInputClass,
} from "@/components/patient/PatientPrimitives";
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
  isAuthenticated: boolean;
  recentVisits: HomeVisit[];
  activeAccessCodeCount: number;
  nearbyProviderCount: number;
  unreadNotificationCount: number;
  newVisitCount: number;
  profileName?: string | null;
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
  safetyWarning?: boolean;
  safetyMessage?: string;
  safetyCategory?: "none" | "medical_emergency" | "mental_health_crisis" | null;
  patientSafetyMessage?: string | null;
  flagged?: boolean;
}

interface PendingAttachment {
  file: File;
  previewUrl: string;
  storagePath?: string;      // filled after upload completes
  uploading?: boolean;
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
  isAuthenticated,
  recentVisits,
  activeAccessCodeCount,
  nearbyProviderCount,
  unreadNotificationCount,
  newVisitCount,
  profileName,
}: VoiceHomeProps) {
  const router = useRouter();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [isVoiceActive, setIsVoiceActive] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  // Chat state
  const [sessionState, setSessionState] = useState<"home" | "transcribing" | "chatting">("home");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [allDbMessages, setAllDbMessages] = useState<any[]>([]);
  const [activeLeafId, setActiveLeafId] = useState<string | null>(null);
  const signedUrlCacheRef = useRef<Record<string, string>>({});
  const [inputMessage, setInputMessage] = useState("");
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionData, setSessionData] = useState<{ status: string; urgency_level: string; suggested_service_tags: string[]; provider_id?: string | null } | null>(null);

  // Image attachments
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);

  // Abort controller for stop-generation
  const abortControllerRef = useRef<AbortController | null>(null);

  // Message queue (for messages sent while AI is loading)
  const messageQueueRef = useRef<{ text: string; attachments: PendingAttachment[] }[]>([]);

  // Pending get_location tool call
  const pendingLocationCallRef = useRef<{ id: string } | null>(null);
  const resumedLocationCallsRef = useRef<Record<string, boolean>>({});
  const generatingTitleSessionsRef = useRef<Record<string, boolean>>({});

  // Copy, flag, and scroll features
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);

  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [statusText, setStatusText] = useState("Reviewing your symptoms...");
  const chatContainerRef = useRef<HTMLDivElement | null>(null);

  // Sidebar state
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [sidebarSessions, setSidebarSessions] = useState<any[]>([]);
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
  const audioChunksRef = useRef<Blob[]>([]);
  const recordStartTimeRef = useRef<number>(0);
  const durationTimerRef = useRef<number | null>(null);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);
  const recordedVolumePointsRef = useRef<number[]>([]);
  const lastVolumePointTimeRef = useRef<number>(0);
  const isWaitingForUploadRef = useRef<boolean>(false);
  const pendingVoiceMessageRef = useRef<{ id: string; duration: string; volumePoints: number[]; parentMessageId?: string | null } | null>(null);

  const startAudioListening = async () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const audioContext = new AudioCtx();
      audioContextRef.current = audioContext;

      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 64;
      analyserRef.current = analyser;

      const source = audioContext.createMediaStreamSource(stream);
      source.connect(analyser);

      recordedVolumePointsRef.current = [];
      lastVolumePointTimeRef.current = Date.now();

      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const updateVolume = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);

        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
        const average = sum / dataArray.length;
        const scale = 1.0 + (average / 255) * 0.65;

        if (sphereRef.current) sphereRef.current.style.transform = `scale(${scale})`;

        const nowTime = Date.now();
        if (nowTime - lastVolumePointTimeRef.current > 150) {
          const rawHeight = Math.max(4, Math.floor(4 + (average / 180) * 36));
          recordedVolumePointsRef.current.push(rawHeight);
          lastVolumePointTimeRef.current = nowTime;
        }

        animationFrameRef.current = requestAnimationFrame(updateVolume);
      };

      updateVolume();

      audioChunksRef.current = [];
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        if (isWaitingForUploadRef.current && pendingVoiceMessageRef.current) {
          isWaitingForUploadRef.current = false;
          const { id, duration, volumePoints, parentMessageId } = pendingVoiceMessageRef.current;
          pendingVoiceMessageRef.current = null;
          uploadAndProcessAudio(audioBlob, id, duration, volumePoints, parentMessageId);
        }
      };

      mediaRecorder.start();
      recordStartTimeRef.current = Date.now();

      const updateDuration = () => {
        const elapsed = Math.floor((Date.now() - recordStartTimeRef.current) / 1000);
        const m = String(Math.floor(elapsed / 60)).padStart(2, "0");
        const s = String(elapsed % 60).padStart(2, "0");
        setAudioDuration(`${m}:${s}`);
      };
      updateDuration();
      durationTimerRef.current = window.setInterval(updateDuration, 1000);
    } catch (err) {
      console.warn("Microphone or recorder initialization failed:", err);
    }
  };

  const stopAudioListening = () => {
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
  };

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

  // ── get_location Client Round-Trip ────────────────────────────────────────

  const fetchSessionMessagesRef = useRef<any>(null);

  const resolveLocation = useCallback(async (overrideSessionId?: string) => {
    const activeSessionId = overrideSessionId || sessionId;
    if (!pendingLocationCallRef.current || !activeSessionId) return;

    return new Promise<void>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const toolResponse = {
            tool_call_id: pendingLocationCallRef.current!.id,
            name: "get_location" as const,
            output: {
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
            },
          };
          pendingLocationCallRef.current = null;

          const res = await fetchWithBackoff("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ session_id: activeSessionId, message: "", tool_response: toolResponse }),
          });
          const payload = await res.json();
          if (payload.status === "ok") {
            await fetchSessionMessagesRef.current?.(activeSessionId, payload.message_id);
          }
          resolve();
        },
        async (error: any) => {
          console.error("[CareRoute Geolocation Diagnostic Log]", {
            isSecureContext: typeof window !== "undefined" ? window.isSecureContext : undefined,
            code: error?.code,
            message: error?.message,
          });
          // Permission denied
          const toolResponse = {
            tool_call_id: pendingLocationCallRef.current!.id,
            name: "get_location" as const,
            output: { error: "permission_denied" as const },
          };
          pendingLocationCallRef.current = null;

          const res = await fetchWithBackoff("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ session_id: activeSessionId, message: "", tool_response: toolResponse }),
          });
          const payload = await res.json();
          if (payload.status === "ok") {
            await fetchSessionMessagesRef.current?.(activeSessionId, payload.message_id);
          }
          resolve();
        }
      );
    });
  }, [sessionId]);

  // ── Session Rehydration & Message Branching ───────────────────────────────

  const getNewestLeaf = useCallback((msgId: string, messagesList: any[]): string => {
    const childrenMap = new Map<string | null, any[]>();
    for (const m of messagesList) {
      const parent = m.parent_message_id;
      if (!childrenMap.has(parent)) {
        childrenMap.set(parent, []);
      }
      childrenMap.get(parent)!.push(m);
    }

    let currentId = msgId;
    while (true) {
      const children = childrenMap.get(currentId) ?? [];
      if (children.length === 0) break;
      const newest = children[children.length - 1];
      currentId = newest.id;
    }
    return currentId;
  }, []);

  const fetchSessionMessages = useCallback(async (sid: string, targetLeafId?: string) => {
    const supabase = createClient();

    // Fetch session details to check triage status and title
    const { data: sessionRow } = await supabase
      .from("chat_sessions")
      .select("title, status, urgency_level, suggested_service_tags, provider_id")
      .eq("id", sid)
      .maybeSingle();

    if (sessionRow) {
      setSessionData(sessionRow);
    }

    const { data: dbMessages, error } = await supabase
      .from("chat_messages")
      .select("*")
      .eq("session_id", sid)
      .order("created_at", { ascending: true });

    if (error || !dbMessages || dbMessages.length === 0) return;

    setAllDbMessages(dbMessages);

    // Determine the active leaf message
    let leafId = targetLeafId;
    if (!leafId) {
      // Pick the latest message in the session as the default active leaf
      leafId = dbMessages[dbMessages.length - 1].id;
    }
    setActiveLeafId(leafId);

    // Build the active path from leaf up to root
    const messageMap = new Map<string, any>(dbMessages.map((m) => [m.id, m]));
    const path: any[] = [];
    let currentId: string | null = leafId;
    while (currentId) {
      const msg = messageMap.get(currentId);
      if (!msg) break;
      path.push(msg);
      currentId = msg.parent_message_id;
    }
    path.reverse();

    // Map DB rows to ChatMessage structure
    const mappedMessages: ChatMessage[] = [];
    for (const msg of path) {
      if (msg.role === "tool") continue;
      // Do not skip assistant messages that have pending tool calls (even if they have empty content)
      if (msg.role === "assistant" && !msg.content && !msg.safety_warning && !msg.tool_calls) continue;

      let signedUrl = "";
      if (msg.audio_url) {
        if (signedUrlCacheRef.current[msg.audio_url]) {
          signedUrl = signedUrlCacheRef.current[msg.audio_url];
        } else {
          const { data } = await supabase.storage
            .from("voice-notes")
            .createSignedUrl(msg.audio_url, 3600);
          if (data?.signedUrl) {
            signedUrl = data.signedUrl;
            signedUrlCacheRef.current[msg.audio_url] = signedUrl;
          }
        }
      }

      let content = msg.content || "";
      // Skip intermediate tool-call assistant messages that carry no user-facing text.
      // These are internal steps (get_location, find_provider handoffs) that should never
      // appear as chat bubbles. Only keep them if they are the final message in the path
      // AND still pending (slow-path location request not yet resolved).
      if (
        msg.role === "assistant" &&
        !msg.content &&
        !msg.safety_warning &&
        msg.tool_calls?.length > 0
      ) {
        // Check if this is the very last message and is a pending get_location call
        const isLastMsg = path.indexOf(msg) === path.length - 1;
        const isPendingLocation = msg.tool_calls.some((tc: any) => tc.name === "get_location");
        if (!isLastMsg || !isPendingLocation) continue;
        // It IS the last message and IS a pending location call — show the placeholder
        content = "CareRoute is requesting your location to find nearby clinics. Please allow location access when prompted.";
      }

      mappedMessages.push({
        id: msg.id,
        role: msg.role as "user" | "assistant",
        type: msg.audio_url ? "voice" : "text",
        content: content,
        duration: msg.duration || undefined,
        volumePoints: msg.volume_points || undefined,
        sessionId: msg.session_id,
        audioSignedUrl: signedUrl || undefined,
        safetyWarning: msg.safety_warning,
        safetyMessage: msg.safety_message || undefined,
        safetyCategory: msg.safety_category,
        patientSafetyMessage: msg.patient_safety_message,
        flagged: msg.flagged,
      });
    }

    setChatMessages(mappedMessages);
    maybeGenerateTitle(sid, mappedMessages, sessionRow?.title || undefined);

    // Rehydrate/re-trigger geolocation if the last message in history is a pending get_location call
    const lastMsg = mappedMessages[mappedMessages.length - 1];
    if (lastMsg && lastMsg.role === "assistant") {
      const dbMsg = path.find((m) => m.id === lastMsg.id);
      const locCall = dbMsg?.tool_calls?.find((tc: any) => tc.name === "get_location");
      if (locCall) {
        if (!resumedLocationCallsRef.current[locCall.id]) {
          resumedLocationCallsRef.current[locCall.id] = true;
          pendingLocationCallRef.current = { id: locCall.id };
          setTimeout(() => {
            resolveLocation(sid);
          }, 100);
        }
      }
    }
  }, [maybeGenerateTitle, resolveLocation]);

  fetchSessionMessagesRef.current = fetchSessionMessages;

  const handleSelectBranch = useCallback(async (msgId: string) => {
    if (!sessionId) return;
    const targetLeafId = getNewestLeaf(msgId, allDbMessages);
    await fetchSessionMessages(sessionId, targetLeafId);

    fetch("/api/chat/select-branch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: sessionId, message_id: msgId }),
    }).catch(console.warn);
  }, [sessionId, allDbMessages, getNewestLeaf, fetchSessionMessages]);

  // ── Sidebar History Sessions ────────────────────────────────────────────────

  const fetchSidebarSessions = useCallback(async (query: string = "") => {
    setIsSidebarLoading(true);
    try {
      const res = await fetch(`/api/chat/history?q=${encodeURIComponent(query)}`);
      if (res.ok) {
        const payload = await res.json();
        let sessions = payload.sessions || [];
        if (filterUrgency === "emergency") {
          sessions = sessions.filter((s: any) => s.urgency_level === "emergency");
        } else if (filterUrgency === "matched") {
          sessions = sessions.filter((s: any) => s.status === "matched");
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
    setSidebarSessions((prev) => prev.filter((s) => s.id !== sid));
    if (sessionId === sid) {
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

    try {
      const supabase = createClient();
      await supabase.from("chat_sessions").delete().eq("id", sid);
    } catch (err) {
      console.warn("Failed to delete session:", err);
    }
  }, [sessionId]);

  useEffect(() => {
    if (isSidebarOpen) {
      fetchSidebarSessions(sidebarSearch);
    }
  }, [isSidebarOpen, sidebarSearch, fetchSidebarSessions]);

  // ── Send Text Message ─────────────────────────────────────────────────────

  const postMessageToAPI = useCallback(
    async (text: string, msgAttachments: PendingAttachment[], parentMessageId?: string | null) => {
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const imageStoragePath = msgAttachments.find((a) => a.storagePath)?.storagePath;

      // ── Silently prefetch coordinates if browser permission is already granted ──
      // This lets the server skip the get_location round-trip entirely, so the
      // misleading placeholder message is never shown to the user.
      let prefetchedLocation: { latitude: number; longitude: number } | undefined;
      if (
        typeof window !== "undefined" &&
        typeof navigator?.permissions?.query === "function" &&
        navigator.geolocation
      ) {
        try {
          const perm = await navigator.permissions.query({ name: "geolocation" });
          if (perm.state === "granted") {
            prefetchedLocation = await new Promise<{ latitude: number; longitude: number } | undefined>(
              (resolve) => {
                navigator.geolocation.getCurrentPosition(
                  (pos) =>
                    resolve({
                      latitude: pos.coords.latitude,
                      longitude: pos.coords.longitude,
                    }),
                  // Silent failure — fall back to the normal round-trip flow
                  () => resolve(undefined)
                );
              }
            );
          }
        } catch {
          // permissions API not supported in this browser — fall back gracefully
        }
      }

      const requestBody = {
        session_id: sessionId ?? undefined,
        message: text,
        image_storage_path: imageStoragePath,
        parent_message_id: parentMessageId !== undefined ? parentMessageId : undefined,
        ...(prefetchedLocation ? { prefetched_location: prefetchedLocation } : {}),
      };

      const res = await fetchWithBackoff("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });

      const payload = await res.json();

      if (payload.status === "tool_call_pending" && payload.tool_call?.name === "get_location") {
        // Store the pending call and show location UI
        pendingLocationCallRef.current = { id: payload.tool_call.id };
        if (payload.session_id) {
          setSessionId(payload.session_id);
          if (typeof window !== "undefined") {
            window.history.pushState(null, "", `?session_id=${payload.session_id}`);
          }
        }

        setChatMessages((prev) => [
          ...prev,
          {
            id: `location-pending-${Date.now()}`,
            role: "assistant",
            type: "text",
            content: "CareRoute is requesting your location to find nearby clinics. Please allow location access when prompted.",
          },
        ]);

        await resolveLocation(payload.session_id);
        return;
      }

      if (payload.session_id) {
        setSessionId(payload.session_id);
        if (typeof window !== "undefined") {
          window.history.pushState(null, "", `?session_id=${payload.session_id}`);
        }
        await fetchSessionMessages(payload.session_id, payload.message_id);
      }
    },
    [sessionId, resolveLocation, fetchSessionMessages]
  );

  const sendMessage = useCallback(
    async (text: string, msgAttachments: PendingAttachment[], parentMessageId?: string | null) => {
      if (isAiLoading) {
        // Append to UI immediately so it feels responsive
        const queuedMsg: ChatMessage = {
          id: `queued-${Date.now()}`,
          role: "user",
          type: "text",
          content: text,
        };
        setChatMessages((prev) => [...prev, queuedMsg]);
        messageQueueRef.current.push({ text, attachments: msgAttachments });
        return;
      }

      setIsAiLoading(true);
      setInputMessage("");
      setAttachments([]);

      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        role: "user",
        type: "text",
        content: text,
      };
      if (parentMessageId !== undefined) {
        if (parentMessageId === null) {
          setChatMessages([userMsg]);
        } else {
          const parentIndex = chatMessages.findIndex((m) => m.id === parentMessageId);
          if (parentIndex !== -1) {
            setChatMessages([...chatMessages.slice(0, parentIndex + 1), userMsg]);
          } else {
            setChatMessages((prev) => [...prev, userMsg]);
          }
        }
      } else {
        setChatMessages((prev) => [...prev, userMsg]);
      }
      setSessionState("transcribing");

      try {
        await postMessageToAPI(text, msgAttachments, parentMessageId);
      } catch (err: any) {
        if (err?.name !== "AbortError") {
          setChatMessages((prev) => [
            ...prev,
            {
              id: `err-${Date.now()}`,
              role: "assistant",
              type: "text",
              content: "Sorry, I had trouble processing that. Please try again.",
            },
          ]);
        }
      } finally {
        setIsAiLoading(false);
        setSessionState("chatting");
        abortControllerRef.current = null;

        // Process queue
        if (messageQueueRef.current.length > 0) {
          const nextItem = messageQueueRef.current.shift()!;
          sendMessage(nextItem.text, nextItem.attachments, chatMessages[chatMessages.length - 1]?.id ?? null);
        }
      }
    },
    [isAiLoading, postMessageToAPI, chatMessages]
  );

  const handleEditMessage = useCallback(
    async (msgId: string, newText: string) => {
      const dbMsg = allDbMessages.find((m) => m.id === msgId);
      if (!dbMsg) return;
      const parentId = dbMsg.parent_message_id;

      setEditingMessageId(null);
      setEditingText("");

      await sendMessage(newText, [], parentId);
    },
    [allDbMessages, sendMessage]
  );

  // ── Upload Voice Note ─────────────────────────────────────────────────────

  const uploadAndProcessAudio = async (
    blob: Blob,
    voiceMessageId: string,
    duration: string,
    volumePoints: number[],
    parentMessageId?: string | null
  ) => {
    try {
      const formData = new FormData();
      formData.append("audio", blob, "voice-note.webm");
      if (sessionId) formData.append("session_id", sessionId);
      if (parentMessageId) formData.append("parent_message_id", parentMessageId);

      const response = await fetchWithBackoff("/api/voice-chat", {
        method: "POST",
        body: formData,
      });

      const payload = await response.json();

      if (payload.session_id) {
        setSessionId(payload.session_id);
        if (typeof window !== "undefined") {
          window.history.pushState(null, "", `?session_id=${payload.session_id}`);
        }
        await fetchSessionMessages(payload.session_id, payload.message_id);
      }
    } catch (err) {
      console.error("Voice upload error:", err);
      setChatMessages((prev) => {
        const updated = prev.map((msg) =>
          msg.id === voiceMessageId ? { ...msg, content: "Voice intake note recorded." } : msg
        );
        return [
          ...updated,
          {
            id: `err-${Date.now()}`,
            role: "assistant" as const,
            type: "text" as const,
            content: "I received your voice note but had trouble transcribing it. Please try describing your symptoms below.",
          },
        ];
      });
    } finally {
      setSessionState("chatting");
    }
  };

  const handleVoiceSend = () => {
    const finalDuration = audioDuration || "00:05";
    stopAudioListening();
    setIsVoiceActive(false);
    setSessionState("transcribing");

    if (typeof window !== "undefined") {
      window.history.pushState(null, "", "?mode=chat");
    }

    let finalPoints = [...recordedVolumePointsRef.current];
    if (finalPoints.length > 40) {
      const step = finalPoints.length / 40;
      finalPoints = Array.from({ length: 40 }, (_, i) => finalPoints[Math.floor(i * step)]);
    } else if (finalPoints.length < 15) {
      while (finalPoints.length < 15) finalPoints.push(4 + Math.floor(Math.random() * 6));
    }

    const parentId = chatMessages[chatMessages.length - 1]?.id ?? null;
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

    pendingVoiceMessageRef.current = { id: voiceMessageId, duration: finalDuration, volumePoints: finalPoints, parentMessageId: parentId };
    isWaitingForUploadRef.current = true;
  };

  // ── Image Attachment Handlers ─────────────────────────────────────────────

  const handleFilesAdded = (files: File[]) => {
    const imageFiles = files.filter((f) => f.type.startsWith("image/")).slice(0, 3 - attachments.length);
    const newAttachments: PendingAttachment[] = imageFiles.map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
      uploading: true,
    }));
    setAttachments((prev) => [...prev, ...newAttachments]);

    // Upload each to private storage (via a dedicated upload endpoint if needed)
    // For now, they are carried as local files to the send call
    // Mark as done (not actually uploading to bucket separately yet)
    newAttachments.forEach((att) => {
      setAttachments((prev) =>
        prev.map((a) => (a.previewUrl === att.previewUrl ? { ...a, uploading: false } : a))
      );
    });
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

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputMessage(e.target.value);
    const el = e.target;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  };

  // ── Effects ───────────────────────────────────────────────────────────────

  useEffect(() => {
    if (isVoiceActive && !isMuted) {
      startAudioListening();
    } else {
      stopAudioListening();
    }
    return () => stopAudioListening();
  }, [isVoiceActive, isMuted]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const sid = params.get("session_id");
      const mode = params.get("mode");

      if (sid) {
        setSessionId(sid);
        setSessionState("chatting");
        fetchSessionMessages(sid);
      } else if (mode === "chat") {
        setSessionState("chatting");
      }
    }
  }, [fetchSessionMessages]);

  useEffect(() => {
    if (sessionState !== "home") {
      chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [chatMessages, sessionState]);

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
      await fetch("/api/chat/flag", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message_id: msgId, flagged: !currentFlagged }),
      });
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
      behavior: "smooth",
    });
  }, []);

  // Status labels loop when waiting for response
  useEffect(() => {
    if (sessionState !== "transcribing") return;
    const STATUS_STEPS = [
      "Reviewing your symptoms...",
      "Checking for warning signs...",
      "Consulting clinical guidelines...",
      "Preparing your follow-up questions...",
      "Formulating care advice..."
    ];
    let step = 0;
    setStatusText(STATUS_STEPS[0]);
    const interval = setInterval(() => {
      step = (step + 1) % STATUS_STEPS.length;
      setStatusText(STATUS_STEPS[step]);
    }, 2000);
    return () => clearInterval(interval);
  }, [sessionState]);

  // ── Derived UI values ─────────────────────────────────────────────────────

  const sheetHeightClass = isSheetOpen ? "translate-y-0" : "translate-y-full";
  const greeting = isAuthenticated ? `Hi${profileName ? `, ${profileName}` : ""}` : "Hi there";

  const SUBTITLE = "Tell me what\u2019s going on, or just start talking";
  const [typedText, setTypedText] = useState("");
  const [typingDone, setTypingDone] = useState(false);

  useEffect(() => {
    const start = setTimeout(() => {
      let i = 0;
      const tick = setInterval(() => {
        i++;
        setTypedText(SUBTITLE.slice(0, i));
        if (i >= SUBTITLE.length) {
          clearInterval(tick);
          setTypingDone(true);
        }
      }, 38);
      return () => clearInterval(tick);
    }, 1200);
    return () => clearTimeout(start);
  }, []);

  const dragStartY = useRef<number | null>(null);

  function handleTouchStart(e: React.TouchEvent) {
    dragStartY.current = e.touches[0].clientY;
  }
  function handleTouchEnd(e: React.TouchEvent) {
    if (dragStartY.current === null) return;
    const delta = dragStartY.current - e.changedTouches[0].clientY;
    if (delta > 50) setIsSheetOpen(true);
    if (delta < -50) setIsSheetOpen(false);
    dragStartY.current = null;
  }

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
        if (sessionState === "home") {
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
    <div
      className={cn(
        "cr-page relative min-h-screen overflow-hidden",
        sessionState !== "home" ? "no-gradient" : ""
      )}
      onTouchStart={handleMainTouchStart}
      onTouchEnd={handleMainTouchEnd}
      onDragOver={sessionState !== "home" ? handleDragOver : undefined}
      onDragLeave={sessionState !== "home" ? handleDragLeave : undefined}
      onDrop={sessionState !== "home" ? handleDrop : undefined}
    >
      {/* Drag-to-attach overlay */}
      {isDragOver && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-cr-teal/10 backdrop-blur-sm">
          <div className="rounded-2xl border-2 border-dashed border-cr-teal bg-white/80 px-10 py-8 text-center shadow-xl">
            <p className="text-lg font-semibold text-cr-teal">Drop image to attach</p>
            <p className="mt-1 text-sm text-cr-ink-secondary">JPEG or PNG accepted</p>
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
        @keyframes crBounceArrow {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-8px); }
        }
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
        className={cn(
          "relative z-20 mx-auto flex h-[100dvh] max-h-[100dvh] w-full flex-col pt-5 overflow-hidden transition-transform duration-300 ease-in-out",
          sessionState !== "home" ? "pb-0" : "pb-5",
          isSidebarOpen ? "translate-x-[85vw] rounded-[20px]" : ""
        )}
      >

        {/* ── Top Nav Bar ── */}
        <div
          className="relative flex items-center justify-between max-w-5xl mx-auto w-full px-4 sm:px-6"
          style={{ animation: "crReveal 0.6s ease-out both" }}
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setIsSidebarOpen(true);
                setIsSheetOpen(false);
              }}
              className="text-cr-ink-secondary transition hover:text-cr-ink"
              aria-label="Toggle sidebar"
            >
              <History className="size-[22px]" />
            </button>
            {sessionState !== "home" && (
              <button
                type="button"
                onClick={() => {
                  setSessionState("home");
                  setChatMessages([]);
                  setSessionId(null);
                  setAttachments([]);
                  if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; }
                  setPlayingMessageId(null);
                  if (typeof window !== "undefined") {
                    window.history.pushState(null, "", window.location.pathname);
                  }
                }}
                className="text-cr-ink-secondary transition hover:text-cr-ink flex items-center gap-0.5 text-sm font-medium"
                aria-label="Close chat session"
              >
                <ChevronLeft className="size-4 shrink-0" />
                <span>Home</span>
              </button>
            )}
          </div>

          <span
            style={{ fontFamily: "var(--font-albert), sans-serif", fontWeight: 500 }}
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-[17px] tracking-tight text-cr-ink"
          >
            CareRoute
          </span>

          {isAuthenticated ? (
            <Link href="/profile" aria-label="Profile" className="flex items-center justify-center">
              <span className="flex size-8 items-center justify-center rounded-full bg-cr-teal/12">
                <span className="flex size-6 items-center justify-center rounded-full bg-cr-teal text-[11px] font-semibold text-white">
                  {profileName ? profileName[0].toUpperCase() : <UserRound className="size-3" />}
                </span>
              </span>
            </Link>
          ) : (
            <Link
              href="/provider/login"
              className="rounded-full border border-cr-sand-deep bg-white px-4 py-2 text-sm text-cr-ink-secondary"
            >
              Provider sign in
            </Link>
          )}
        </div>

        {/* ── Main Content Area ── */}
        <div
          className={cn(
            "relative flex flex-1 flex-col w-full z-10 transition-all duration-300 min-h-0 overflow-hidden",
            sessionState !== "home"
              ? "justify-between pb-0 pt-0 items-stretch"
              : "items-center justify-center pb-28 pt-8 text-center"
          )}
        >
          {/* Home Welcome Text */}
          {sessionState === "home" && (
            <div
              className={cn(
                "flex flex-col items-center justify-center transition-all duration-500 ease-in-out max-w-5xl mx-auto w-full px-4 sm:px-6",
                isVoiceActive ? "opacity-0 scale-95 pointer-events-none" : "opacity-100 scale-100"
              )}
            >
              <div
                className="mt-6 flex items-end gap-[5px]"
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
              <p
                className="mt-5 font-cr-display text-[22px] font-medium text-cr-ink"
                style={{ animation: "crReveal 0.6s ease-out both", animationDelay: "0.45s" }}
              >
                {greeting}
              </p>
              <p
                className="mt-2 max-w-[220px] text-sm leading-6 text-cr-ink-secondary"
                style={{ animation: "crReveal 0.6s ease-out both", animationDelay: "0.55s" }}
              >
                {typedText}
                {!typingDone && (
                  <span
                    style={{ animation: "crCursor 0.8s step-end infinite" }}
                    className="ml-[1px] inline-block h-[1em] w-[1.5px] translate-y-[2px] rounded-full bg-cr-ink-secondary"
                  />
                )}
              </p>
            </div>
          )}

          {/* Voice Visualizer (home mode) */}
          {sessionState === "home" && (
            <div
              className={cn(
                "absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none transition-all duration-700 ease-in-out",
                isVoiceActive ? "opacity-100 scale-100" : "opacity-0 scale-90"
              )}
              style={{ paddingBottom: "110px" }}
            >
              <div
                ref={sphereRef}
                className="relative flex size-[240px] items-center justify-center select-none sm:size-[280px] transition-transform duration-75 origin-center"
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
                  {isMuted ? "Muted" : `I'm Listening... (${audioDuration})`}
                </p>
              </div>
            </div>
          )}

          {/* Home Action Buttons */}
          {sessionState === "home" && (
            <div
              className={cn(
                "relative mt-6 flex flex-row items-center justify-center transition-all duration-700 ease-in-out max-w-5xl mx-auto w-full px-4 sm:px-6",
                isVoiceActive ? "translate-y-[26vh] sm:translate-y-[30vh] gap-6 sm:gap-8" : "translate-y-0 gap-3"
              )}
              style={{ zIndex: 25, animation: "crReveal 0.6s ease-out both", animationDelay: "0.65s" }}
            >
              {/* Type / Cancel */}
              <button
                type="button"
                onClick={() => {
                  if (isVoiceActive) {
                    setIsVoiceActive(false);
                  } else {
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
                    setIsMuted(!isMuted);
                  } else {
                    setIsVoiceActive(true);
                  }
                }}
                className={cn(
                  "transition-all duration-500 ease-in-out flex items-center justify-center font-medium shadow-sm",
                  isVoiceActive
                    ? cn("relative size-16 p-0 rounded-full text-white active:scale-95 border-0", isMuted ? "bg-cr-ink hover:opacity-95" : "bg-cr-teal hover:opacity-95")
                    : "bg-cr-teal text-white min-h-[44px] px-5 rounded-full hover:opacity-95 w-[110px] h-[44px]"
                )}
                style={!isVoiceActive ? { color: "white" } : undefined}
                aria-label={isVoiceActive ? (isMuted ? "Unmute microphone" : "Mute microphone") : "Speak"}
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
                aria-label="Send voice input"
              >
                <Check className="size-5 shrink-0" />
              </button>
            </div>
          )}

          {/* ── Chat Thread ── */}
          {sessionState !== "home" && (
            <div className="w-full flex-1 flex flex-col mt-4 overflow-hidden text-left relative">
              <div ref={chatContainerRef} onScroll={handleScroll} className="flex-1 overflow-y-auto pb-28 pt-6 px-4 cr-scrollbar-premium relative">
                <div className="max-w-2xl mx-auto space-y-4 w-full">
                  {chatMessages.map((message) => {
                  const waveBars =
                    message.volumePoints ||
                    [12, 16, 10, 14, 18, 12, 16, 22, 28, 20, 24, 32, 26, 36, 42, 38, 44, 48, 36, 40, 32, 28, 22, 26, 18, 22, 14, 16, 10, 12, 8, 10, 6, 8, 4];

                  // Resolve sibling branching variants
                  const dbMsg = allDbMessages.find((m) => m.id === message.id);
                  const parentId = dbMsg?.parent_message_id ?? null;
                  const siblings = dbMsg ? allDbMessages.filter((m) => m.parent_message_id === parentId) : [];
                  const currentIndex = siblings.findIndex((s) => s.id === message.id);
                  const showSelector = siblings.length > 1 && currentIndex !== -1;

                  const versionSelector = showSelector && (
                    <div className={cn("flex items-center gap-1.5 text-[11px] text-cr-ink-secondary/70 select-none px-2 mt-1", message.role === "user" ? "justify-end" : "justify-start")}>
                      <button
                        type="button"
                        disabled={currentIndex === 0}
                        onClick={() => handleSelectBranch(siblings[currentIndex - 1].id)}
                        className="p-0.5 rounded hover:bg-cr-sand-deep/40 transition disabled:opacity-30"
                      >
                        <ChevronLeft className="size-3.5" />
                      </button>
                      <span>{currentIndex + 1} of {siblings.length}</span>
                      <button
                        type="button"
                        disabled={currentIndex === siblings.length - 1}
                        onClick={() => handleSelectBranch(siblings[currentIndex + 1].id)}
                        className="p-0.5 rounded hover:bg-cr-sand-deep/40 transition disabled:opacity-30"
                      >
                        <ChevronRight className="size-3.5" />
                      </button>
                    </div>
                  );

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
                            <div className="mt-2 pt-2 border-t border-white/10 text-white/90 text-[12.5px] leading-5 italic">
                              "{message.content}"
                            </div>
                          )}
                        </div>
                        {versionSelector}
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
                          "max-w-[82%] rounded-[22px] px-4 py-3 text-sm leading-6 w-full sm:max-w-[82%]",
                          message.role === "user"
                            ? "bg-cr-teal text-white"
                            : "bg-cr-sand-light text-cr-ink flex flex-col gap-1"
                        )}
                      >
                        {editingMessageId === message.id ? (
                          <div className="flex flex-col gap-2 w-full">
                            <textarea
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              className="w-full bg-transparent text-white border-0 outline-none resize-none text-sm focus:ring-0 p-0"
                              rows={Math.min(5, Math.max(1, editingText.split("\n").length))}
                              autoFocus
                            />
                            <div className="flex items-center justify-end gap-2 border-t border-white/10 pt-2">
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
                                Save
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="whitespace-pre-line">{renderFormattedContent(message.content)}</p>
                        )}

                        {/* Provider routing CTA */}
                        {message.role === "assistant" && message.sessionId && (
                          <div className="mt-3 flex flex-col gap-2">
                            {sessionData?.provider_id && (
                              <Link
                                href={`/providers?session_id=${message.sessionId}&provider=${sessionData.provider_id}`}
                                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-cr-teal px-4 text-xs font-semibold text-white hover:opacity-95 shadow-sm transition"
                              >
                                <MapPin className="size-3.5" />
                                See Provider Location
                              </Link>
                            )}
                            {/* Medical Emergency fast-track button */}
                            {safetyCta && message.safetyCategory === "medical_emergency" && (
                              <Link
                                href={`/providers?session_id=${message.sessionId}&urgency=emergency`}
                                className="inline-flex h-9 items-center justify-center gap-2 rounded-full border border-cr-coral bg-white px-4 text-xs font-semibold text-cr-coral hover:bg-red-50 shadow-sm transition"
                              >
                                <AlertTriangle className="size-3.5" />
                                Find emergency care near you
                              </Link>
                            )}
                            {/* Mental Health Crisis click-to-call button */}
                            {safetyCta && message.safetyCategory === "mental_health_crisis" && (
                              <a
                                href="tel:08000787746"
                                className="inline-flex h-9 items-center justify-center gap-2 rounded-full border border-cr-coral bg-white px-4 text-xs font-semibold text-cr-coral hover:bg-red-50 shadow-sm transition"
                              >
                                <AlertTriangle className="size-3.5" />
                                Call SURPIN Helpline (0800 078 7746)
                              </a>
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
                            className="flex items-center gap-1 p-0.5 hover:text-cr-teal transition-colors active:scale-95 text-[11px]"
                            title="Copy message text"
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
                              "p-0.5 hover:text-cr-teal transition-colors active:scale-95",
                              message.flagged ? "text-cr-coral hover:text-red-600" : ""
                            )}
                            title={message.flagged ? "Unflag message" : "Flag message"}
                          >
                            <Flag className={cn("size-3.5", message.flagged ? "fill-cr-coral text-cr-coral" : "")} />
                          </button>
                        </div>
                      )}

                      {/* Copy and Edit toolbar for User text messages */}
                      {message.role === "user" && message.type === "text" && editingMessageId !== message.id && (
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
                            className="flex items-center gap-1 p-0.5 hover:text-cr-teal transition-colors active:scale-95 text-[11px]"
                            title="Edit message"
                          >
                            <Pencil className="size-3.5" />
                          </button>
                          {showSelector && (
                            <div className="flex items-center gap-1.5 text-[11px] select-none">
                              <button
                                type="button"
                                disabled={currentIndex === 0}
                                onClick={() => handleSelectBranch(siblings[currentIndex - 1].id)}
                                className="p-0.5 rounded hover:bg-cr-sand-deep/40 transition disabled:opacity-30"
                              >
                                <ChevronLeft className="size-3.5" />
                              </button>
                              <span>{currentIndex + 1} of {siblings.length}</span>
                              <button
                                type="button"
                                disabled={currentIndex === siblings.length - 1}
                                onClick={() => handleSelectBranch(siblings[currentIndex + 1].id)}
                                className="p-0.5 rounded hover:bg-cr-sand-deep/40 transition disabled:opacity-30"
                              >
                                <ChevronRight className="size-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Version selector (only if not already rendered beside edit button) */}
                      {!(message.role === "user" && message.type === "text") && versionSelector}
                    </div>
                  );
                })}

                {/* AI thinking status labels */}
                {sessionState === "transcribing" && (
                  <div className="flex justify-start animate-[crReveal_0.4s_ease-out_both] pl-1">
                    <div className="rounded-[22px] bg-cr-sand-light px-4 py-3 max-w-[85%]">
                      <div className="flex items-center gap-2">
                        <span className="size-2 shrink-0 rounded-full bg-cr-teal animate-ping" />
                        <span className="text-[12.5px] font-medium text-cr-ink-secondary">
                          {statusText}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
                <div ref={chatBottomRef} className="h-2" />
                </div>
              </div>

              {/* ── Composer ── */}
              <div
                className={cn(
                  "absolute bottom-0 left-0 right-0 bg-gradient-to-t from-cr-canvas via-cr-canvas/95 to-transparent pt-8 pb-4 transition-all duration-700 ease-in-out z-20 w-full",
                  (sessionState === "chatting" || sessionState === "transcribing") ? "opacity-100 translate-y-0 pointer-events-auto" : "opacity-0 translate-y-6 pointer-events-none"
                )}
              >
                {/* Floating Scroll to Bottom Button */}
                {showScrollBottom && chatMessages.length > 0 && (
                  <div className="absolute -top-8 left-0 right-0 max-w-2xl mx-auto w-full px-4 pointer-events-none">
                    <button
                      type="button"
                      onClick={scrollToBottom}
                      className="pointer-events-auto absolute right-4 flex size-9 items-center justify-center rounded-full bg-cr-sand-light text-cr-ink-secondary/70 shadow-sm hover:bg-cr-sand-deep/40 hover:text-cr-ink active:scale-95 transition"
                      aria-label="Scroll to bottom"
                    >
                      <ChevronDown className="size-5" />
                    </button>
                  </div>
                )}

                <div className="max-w-2xl mx-auto px-4">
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

                <div className="flex items-end gap-3 w-full pb-0.5">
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
                    accept="image/*"
                    multiple
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={sessionState === "transcribing" || attachments.length >= 3}
                    className="flex shrink-0 size-10 items-center justify-center rounded-full bg-cr-sand-light text-cr-ink-secondary/70 shadow-sm hover:bg-cr-sand-deep/40 hover:text-cr-ink transition disabled:opacity-30 disabled:pointer-events-none"
                    aria-label="Attach images"
                  >
                    <Plus className="size-5" />
                  </button>

                  {/* Input Pill Capsule */}
                  <div className="flex-1 flex items-end gap-2 rounded-[22px] bg-cr-sand-light px-3 py-1 shadow-sm">
                    {/* Auto-growing textarea */}
                    <textarea
                      ref={textareaRef}
                      value={inputMessage}
                      onChange={handleTextareaChange}
                      onPaste={handlePaste}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          if (inputMessage.trim() && !isAiLoading && sessionState !== "transcribing") {
                            sendMessage(inputMessage.trim(), attachments, chatMessages[chatMessages.length - 1]?.id ?? null);
                          }
                        }
                      }}
                      rows={1}
                      maxLength={500}
                      placeholder={sessionState === "transcribing" ? "AI is thinking..." : "Message CareRoute..."}
                      disabled={sessionState === "transcribing"}
                      className="flex-1 min-h-0 border-0 bg-transparent px-1 py-2 text-sm resize-none overflow-y-auto focus:outline-none focus:ring-0 focus:border-0 focus-visible:ring-0 focus-visible:outline-none text-cr-ink max-h-[140px]"
                      style={{ lineHeight: "1.5" }}
                    />

                    {/* Dynamic action button */}
                    <button
                      type="button"
                      onClick={() => {
                        if (composerMode === "stop") {
                          abortControllerRef.current?.abort();
                          setIsAiLoading(false);
                          setSessionState("chatting");
                        } else if (composerMode === "send") {
                          if (inputMessage.trim() || attachments.length > 0) {
                            sendMessage(inputMessage.trim(), attachments, chatMessages[chatMessages.length - 1]?.id ?? null);
                          }
                        } else {
                          // mic — trigger voice mode
                          if (!isAuthenticated) { router.push("/login"); return; }
                          setIsVoiceActive(true);
                          setSessionState("home");
                          if (typeof window !== "undefined") {
                            window.history.pushState(null, "", window.location.pathname);
                          }
                        }
                      }}
                      disabled={sessionState === "transcribing" && composerMode !== "stop"}
                      className={cn(
                        "flex shrink-0 size-10 items-center justify-center rounded-full transition active:scale-95",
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

        {/* Drag zone for sheet */}
        {!isVoiceActive && sessionState === "home" && (
          <div
            className="absolute inset-x-0 bottom-0"
            style={{ height: "35dvh", zIndex: 10 }}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            aria-hidden="true"
          />
        )}

        {!isVoiceActive && sessionState === "home" && (
          <button
            type="button"
            onClick={() => setIsSheetOpen((current) => !current)}
            className="absolute inset-x-0 bottom-10 z-20 mx-auto flex w-fit flex-col items-center gap-2 text-cr-ink-muted"
            style={{ animation: "crReveal 0.6s ease-out both", animationDelay: "0.8s" }}
          >
            <span
              className={cn("inline-flex", isSheetOpen && "rotate-180 transition-transform duration-300")}
              style={!isSheetOpen ? { animation: "crBounceArrow 1.6s ease-in-out infinite" } : undefined}
            >
              <ChevronUp className="size-5" />
            </span>
            <span className="text-xs">Swipe up for your visits</span>
          </button>
        )}

        {/* Dim overlay on pushed content — clicking closes the sidebar */}
        {isSidebarOpen && (
          <div
            className="absolute inset-0 z-50 bg-black/30 rounded-[20px] cursor-pointer"
            onClick={() => setIsSidebarOpen(false)}
            aria-hidden="true"
          />
        )}
      </div>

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
        <section
          className={cn(
            "absolute inset-x-0 bottom-0 z-40 mx-auto flex max-w-5xl flex-col rounded-t-[28px] border border-cr-sand-deep bg-cr-canvas px-4 pb-6 pt-4 transition duration-300 ease-out sm:px-6",
            sheetHeightClass,
          )}
        >
          <button
            type="button"
            onClick={() => setIsSheetOpen((current) => !current)}
            className="mx-auto mb-4 h-1.5 w-14 rounded-full bg-cr-sand-deep"
            aria-label="Toggle sheet"
          />
          <div className="flex flex-col gap-2 w-full pb-2">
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
                <span className="font-cr-mono text-[11px] text-cr-ink-muted">{newVisitCount} new</span>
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
                <span className="font-cr-mono text-[11px] text-cr-ink-muted">{nearbyProviderCount} near you</span>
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
      <aside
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
          </h2>
        </div>

        {/* Session List (Borderless List with Relative Timestamps & Delete Actions) */}
        <div className="flex-1 overflow-y-auto pt-14 pb-28 scrollbar-thin bg-cr-canvas">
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

                  <div
                    onClick={() => {
                      setSessionId(session.id);
                      setSessionState("chatting");
                      fetchSessionMessages(session.id);
                      setIsSidebarOpen(false);
                      if (typeof window !== "undefined") {
                        window.history.pushState(null, "", `?session_id=${session.id}`);
                      }
                    }}
                    className={cn(
                      "group relative flex items-start justify-between w-full text-left px-4 py-3.5 hover:bg-cr-sand-light/35 transition cursor-pointer select-none",
                      isSelected ? "bg-cr-teal/5" : "bg-transparent"
                    )}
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

                    {/* Ellipsis actions menu */}
                    <div className="relative shrink-0 self-center">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveMenuSessionId(activeMenuSessionId === session.id ? null : session.id);
                        }}
                        className="p-1 text-cr-ink-secondary/40 hover:text-cr-ink rounded hover:bg-cr-sand-deep/40 transition active:scale-90"
                        title="Actions"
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
                setSessionState("home");
                setChatMessages([]);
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
    </div>
  );
}
