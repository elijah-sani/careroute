"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import type { AIChatResponse, ChatMessage } from "@/lib/ai/schemas";

type ChatApiSuccessResponse = AIChatResponse & {
  session_id?: string;
};

function buildAssistantMessage(response: ChatApiSuccessResponse) {
  const questions =
    response.follow_up_questions && response.follow_up_questions.length > 0
        ? `\n\n${response.follow_up_questions
          .map((question: string, index: number) => `${index + 1}. ${question}`)
          .join("\n")}`
      : "";

  return `${response.message}${questions}`;
}

export default function PatientChatPage() {
  const router = useRouter();
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content:
        "Tell me what is going on, and I will ask a few questions to help route you to the right care.",
    },
  ]);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [finalResponse, setFinalResponse] = useState<ChatApiSuccessResponse | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading, finalResponse]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const trimmedInput = input.trim();

    if (!trimmedInput || isLoading || finalResponse) {
      return;
    }

    const nextMessages: ChatMessage[] = [
      ...messages,
      {
        role: "user",
        content: trimmedInput,
      },
    ];

    setMessages(nextMessages);
    setInput("");
    setIsLoading(true);

    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: nextMessages,
      }),
    });

    const payload = (await response.json().catch(() => null)) as
      | (ChatApiSuccessResponse & { error?: string })
      | null;

    if (!response.ok || !payload || "error" in payload) {
      setError(payload?.error ?? "I had trouble processing that. Please try again.");
      setIsLoading(false);
      return;
    }

    const assistantMessage: ChatMessage = {
      role: "assistant",
      content: buildAssistantMessage(payload),
    };

    setMessages((currentMessages) => [...currentMessages, assistantMessage]);

    if (payload.type === "final") {
      setFinalResponse(payload);

      if (payload.session_id) {
        window.setTimeout(() => {
          router.push(`/providers?session_id=${encodeURIComponent(payload.session_id ?? "")}`);
        }, 1800);
      }
    }

    setIsLoading(false);
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col px-4 py-6 sm:px-6">
      <div className="mb-4 space-y-2">
        <h1 className="text-3xl font-semibold text-slate-900">AI Health Chat</h1>
        <p className="text-sm leading-6 text-slate-600">
          CareRoute does not diagnose or replace a healthcare professional. It
          helps route you to suitable care.
        </p>
      </div>

      {finalResponse?.urgency_level === "emergency" ? (
        <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <p className="font-semibold">Emergency warning</p>
          <p className="mt-1">
            {finalResponse.safety_message ||
              "Your symptoms may need urgent attention. Please seek emergency care immediately."}
          </p>
        </div>
      ) : null}

      {error ? (
        <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      <div className="flex-1 space-y-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
        {messages.map((message, index) => (
          <div
            key={`${message.role}-${index}`}
            className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-6 ${
                message.role === "user"
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-100 text-slate-800"
              }`}
            >
              {message.content}
            </div>
          </div>
        ))}

        {isLoading ? (
          <div className="flex justify-start">
            <div className="rounded-2xl bg-slate-100 px-4 py-3 text-sm text-slate-600">
              CareRoute is thinking...
            </div>
          </div>
        ) : null}

        {finalResponse ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <p className="font-semibold">Complaint summary</p>
            <p className="mt-1">{finalResponse.complaint_summary}</p>
            <p className="mt-3">
              Urgency: <span className="font-semibold">{finalResponse.urgency_level}</span>
            </p>
            <p className="mt-1">
              Suggested services: {finalResponse.suggested_service_tags?.join(", ")}
            </p>
            <p className="mt-3 text-emerald-700">
              Redirecting to provider results...
            </p>
          </div>
        ) : null}

        <div ref={bottomRef} />
      </div>

      <form onSubmit={handleSubmit} className="mt-4 flex gap-3">
        <input
          type="text"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Describe what you are feeling..."
          className="flex-1 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          disabled={isLoading || Boolean(finalResponse)}
        />
        <button
          type="submit"
          disabled={isLoading || !input.trim() || Boolean(finalResponse)}
          className="rounded-2xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-70"
        >
          Send
        </button>
      </form>
    </main>
  );
}
