"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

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
    <main className="mx-auto flex min-h-screen w-full max-w-2xl items-center px-6 py-12">
      <div className="w-full rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-6 space-y-2">
          <h1 className="text-3xl font-semibold text-slate-900">Provider Signup</h1>
          <p className="text-sm text-slate-600">
            Create a provider dashboard account for CareRoute.
          </p>
          <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
            For prototype purposes, provider accounts are auto-verified.
          </p>
        </div>

        <form className="space-y-4" onSubmit={handleSubmit}>
          <label className="block space-y-2">
            <span className="text-sm font-medium text-slate-700">Provider Name</span>
            <input
              type="text"
              value={providerName}
              onChange={(event) => setProviderName(event.target.value)}
              className="w-full rounded-2xl border border-slate-200 px-4 py-3 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              placeholder="CareBridge Clinic"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-2">
              <span className="text-sm font-medium text-slate-700">Email</span>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="w-full rounded-2xl border border-slate-200 px-4 py-3 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                placeholder="provider@example.com"
                autoComplete="email"
              />
            </label>

            <label className="block space-y-2">
              <span className="text-sm font-medium text-slate-700">Category</span>
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value as ProviderCategory)}
                className="w-full rounded-2xl border border-slate-200 px-4 py-3 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              >
                {providerCategories.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-2">
              <span className="text-sm font-medium text-slate-700">Password</span>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full rounded-2xl border border-slate-200 px-4 py-3 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                placeholder="Create a password"
                autoComplete="new-password"
              />
            </label>

            <label className="block space-y-2">
              <span className="text-sm font-medium text-slate-700">
                Confirm Password
              </span>
              <input
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                className="w-full rounded-2xl border border-slate-200 px-4 py-3 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                placeholder="Confirm your password"
                autoComplete="new-password"
              />
            </label>
          </div>

          <label className="block space-y-2">
            <span className="text-sm font-medium text-slate-700">Services</span>
            <input
              type="text"
              value={services}
              onChange={(event) => setServices(event.target.value)}
              className="w-full rounded-2xl border border-slate-200 px-4 py-3 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              placeholder="general_consultation, laboratory_testing"
            />
          </label>

          <label className="block space-y-2">
            <span className="text-sm font-medium text-slate-700">Address</span>
            <input
              type="text"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              className="w-full rounded-2xl border border-slate-200 px-4 py-3 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              placeholder="Rayfield Road, Jos"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-2">
              <span className="text-sm font-medium text-slate-700">Latitude</span>
              <input
                type="text"
                value={latitude}
                onChange={(event) => setLatitude(event.target.value)}
                className="w-full rounded-2xl border border-slate-200 px-4 py-3 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                placeholder="9.8965"
              />
            </label>

            <label className="block space-y-2">
              <span className="text-sm font-medium text-slate-700">Longitude</span>
              <input
                type="text"
                value={longitude}
                onChange={(event) => setLongitude(event.target.value)}
                className="w-full rounded-2xl border border-slate-200 px-4 py-3 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                placeholder="8.8583"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-2">
              <span className="text-sm font-medium text-slate-700">Phone</span>
              <input
                type="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                className="w-full rounded-2xl border border-slate-200 px-4 py-3 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                placeholder="+234..."
              />
            </label>

            <label className="block space-y-2">
              <span className="text-sm font-medium text-slate-700">WhatsApp</span>
              <input
                type="tel"
                value={whatsapp}
                onChange={(event) => setWhatsapp(event.target.value)}
                className="w-full rounded-2xl border border-slate-200 px-4 py-3 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                placeholder="+234..."
              />
            </label>
          </div>

          {error ? (
            <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </p>
          ) : null}

          {success ? (
            <p className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
              {success}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isSubmitting ? "Creating provider account..." : "Create Provider Account"}
          </button>
        </form>

        <div className="mt-6 flex flex-col gap-2 text-sm text-slate-600">
          <Link href="/provider/login" className="font-medium text-emerald-700">
            Already have a provider account? Sign in
          </Link>
          <Link href="/signup" className="font-medium text-slate-700">
            Create a patient account instead
          </Link>
        </div>
      </div>
    </main>
  );
}
