"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { AuthShell } from "@/components/layout/AuthShell";
import { Alert } from "@/components/ui/Alert";
import { Button, buttonClasses } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const supabase = createClient();
    setError("");

    if (!email.trim() || !password.trim()) {
      setError("Email and password are required.");
      return;
    }

    setIsSubmitting(true);

    const { data: authData, error: signInError } =
      await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

    if (signInError) {
      setError(signInError.message);
      setIsSubmitting(false);
      return;
    }

    const userId = authData.user?.id;

    if (!userId) {
      setError("Login succeeded, but no user session was returned.");
      setIsSubmitting(false);
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id, profile_complete")
      .eq("id", userId)
      .maybeSingle();

    if (profileError) {
      setError(profileError.message);
      setIsSubmitting(false);
      return;
    }

    if (!profile) {
      await supabase.auth.signOut();
      setError("This account is not registered as a patient.");
      setIsSubmitting(false);
      return;
    }

    const wantsChat = new URLSearchParams(window.location.search).get("mode") === "chat";
    router.replace(profile.profile_complete ? (wantsChat ? "/?mode=chat" : "/dashboard") : "/onboarding/profile");
    router.refresh();
  }

  return (
    <AuthShell
      title="Patient login"
      description="Sign in to continue your CareRoute health journey."
      footer={
        <div className="flex flex-col gap-3 text-sm">
          <Link href="/signup" className="font-semibold text-primary-strong">
            Create a patient account
          </Link>
          <Link href="/provider/login" className={buttonClasses({ variant: "ghost" })}>
            Continue to provider login
          </Link>
        </div>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit}>
        <FormField label="Email" htmlFor="email">
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
          />
        </FormField>

        <FormField label="Password" htmlFor="password">
          <Input
            id="password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Enter your password"
            autoComplete="current-password"
          />
        </FormField>

        {error ? <Alert variant="danger">{error}</Alert> : null}

        <Button type="submit" fullWidth size="lg" disabled={isSubmitting}>
          {isSubmitting ? "Signing in..." : "Sign in"}
        </Button>
      </form>
    </AuthShell>
  );
}
