"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";

export function CareForm({
  action,
  label,
  children,
}: {
  action: string;
  label: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      className="care-form"
      onSubmit={async (event) => {
        event.preventDefault();
        if (pending) return;
        const body = Object.fromEntries(new FormData(event.currentTarget));
        setPending(true);
        setError("");
        try {
          const response = await fetch(action, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
          const result = await response.json();
          if (!response.ok)
            throw new Error(result.error || "Please try again.");
          router.push(result.href);
          router.refresh();
        } catch (failure) {
          setError(
            failure instanceof Error
              ? failure.message
              : "Unable to save. Try again.",
          );
          setPending(false);
        }
      }}
    >
      {children}
      {error && <p role="alert">{error}</p>}
      <button className="care-primary" disabled={pending}>
        {pending ? "Saving…" : label}
      </button>
    </form>
  );
}
