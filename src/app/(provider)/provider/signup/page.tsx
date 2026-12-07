"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { AuthShell } from "@/components/layout/AuthShell";
import { Alert } from "@/components/ui/Alert";
import { Button, buttonClasses } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { createClient } from "@/lib/supabase/client";
import type { ProviderCategory } from "@/types/database";

const providerCategories: ProviderCategory[] = [
  "pharmacy",
  "clinic",
  "laboratory",
  "hospital",
];

function parseCommaSeparatedList(input: string) {
  return input
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export default function ProviderSignupPage() {
  const router = useRouter();
  const supabase = createClient();
  const [providerName, setProviderName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [category, setCategory] = useState<ProviderCategory>("clinic");
  const [services, setServices] = useState("");
  const [address, setAddress] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function signInAfterSignup(email: string, password: string) {
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) {
      throw new Error(signInError.message);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (
      !providerName.trim() ||
      !email.trim() ||
      !password.trim() ||
      !address.trim() ||
      !latitude.trim() ||
      !longitude.trim()
    ) {
      setError("Provider name, email, password, address, latitude, and longitude are required.");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    const parsedLatitude = Number(latitude);
    const parsedLongitude = Number(longitude);

    if (Number.isNaN(parsedLatitude) || Number.isNaN(parsedLongitude)) {
      setError("Latitude and longitude must be valid numbers.");
      return;
    }

    setIsSubmitting(true);

    const response = await fetch("/api/auth/provider-signup", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        provider_name: providerName.trim(),
        email: email.trim(),
        password,
        category,
        services: parseCommaSeparatedList(services),
        address: address.trim(),
        latitude: parsedLatitude,
        longitude: parsedLongitude,
        phone: phone.trim() || null,
        whatsapp: whatsapp.trim() || null,
      }),
    });

    const payload = (await response.json().catch(() => null)) as
      | {
          success?: boolean;
          error?: string;
        }
      | null;

    if (!response.ok || !payload?.success) {
      setError(payload?.error ?? "Failed to create provider account.");
      setIsSubmitting(false);
      return;
    }

    try {
      await signInAfterSignup(email.trim(), password);
    } catch (caughtError) {
      setSuccess("Provider account created. Please sign in to continue.");
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Account created, but automatic sign-in failed.",
      );
      setIsSubmitting(false);
      return;
    }

    router.replace("/provider/dashboard");
    router.refresh();
  }

  return (
    <AuthShell
      title="Provider signup"
      description="Create a provider dashboard account for CareRoute."
      containerClassName="max-w-2xl"
      footer={
        <div className="flex flex-col gap-3 text-sm">
          <Link href="/provider/login" className="font-semibold text-primary-strong">
            Already have a provider account? Sign in
          </Link>
          <Link href="/signup" className={buttonClasses({ variant: "ghost" })}>
            Create a patient account instead
          </Link>
        </div>
      }
    >
      <Alert variant="warning">
        For prototype purposes, provider accounts are auto-verified.
      </Alert>

      <form className="mt-4 space-y-4" onSubmit={handleSubmit}>
        <FormField label="Provider name" htmlFor="providerName">
          <Input
            id="providerName"
            type="text"
            value={providerName}
            onChange={(event) => setProviderName(event.target.value)}
            placeholder="CareBridge Clinic"
          />
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Email" htmlFor="email">
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="provider@example.com"
              autoComplete="email"
            />
          </FormField>

          <FormField label="Category" htmlFor="category">
            <Select
              id="category"
              value={category}
              onChange={(event) => setCategory(event.target.value as ProviderCategory)}
            >
              {providerCategories.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Password" htmlFor="password">
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Create a password"
              autoComplete="new-password"
            />
          </FormField>

          <FormField label="Confirm password" htmlFor="confirmPassword">
            <Input
              id="confirmPassword"
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Confirm your password"
              autoComplete="new-password"
            />
          </FormField>
        </div>

        <FormField
          label="Services"
          htmlFor="services"
          description="Separate service tags with commas."
        >
          <Input
            id="services"
            type="text"
            value={services}
            onChange={(event) => setServices(event.target.value)}
            placeholder="general_consultation, laboratory_testing"
          />
        </FormField>

        <FormField label="Address" htmlFor="address">
          <Input
            id="address"
            type="text"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder="Rayfield Road, Jos"
          />
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Latitude" htmlFor="latitude">
            <Input
              id="latitude"
              type="text"
              value={latitude}
              onChange={(event) => setLatitude(event.target.value)}
              placeholder="9.8965"
            />
          </FormField>

          <FormField label="Longitude" htmlFor="longitude">
            <Input
              id="longitude"
              type="text"
              value={longitude}
              onChange={(event) => setLongitude(event.target.value)}
              placeholder="8.8583"
            />
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Phone" htmlFor="phone">
            <Input
              id="phone"
              type="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="+234..."
            />
          </FormField>

          <FormField label="WhatsApp" htmlFor="whatsapp">
            <Input
              id="whatsapp"
              type="tel"
              value={whatsapp}
              onChange={(event) => setWhatsapp(event.target.value)}
              placeholder="+234..."
            />
          </FormField>
        </div>

        {error ? <Alert variant="danger">{error}</Alert> : null}
        {success ? <Alert variant="success">{success}</Alert> : null}

        <Button type="submit" fullWidth size="lg" disabled={isSubmitting}>
          {isSubmitting ? "Creating provider account..." : "Create provider account"}
        </Button>
      </form>
    </AuthShell>
  );
}
