import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";
import type { ProviderCategory } from "@/types/database";

const validProviderCategories: ProviderCategory[] = [
  "pharmacy",
  "clinic",
  "laboratory",
  "hospital",
];

function errorResponse(message: string, status: number) {
  return NextResponse.json({ success: false, error: message }, { status });
}

function mapAuthError(message: string) {
  const normalized = message.toLowerCase();

  if (normalized.includes("already") || normalized.includes("exists")) {
    return "An account with this email already exists.";
  }

  return message;
}

function normalizeServices(input: unknown) {
  if (!Array.isArray(input)) {
    return [];
  }

  return input
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean);
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as
    | {
        provider_name?: string;
        email?: string;
        password?: string;
        category?: string;
        services?: unknown;
        address?: string;
        latitude?: number;
        longitude?: number;
        phone?: string;
        whatsapp?: string;
      }
    | null;

  const providerName = body?.provider_name?.trim() ?? "";
  const email = body?.email?.trim().toLowerCase() ?? "";
  const password = body?.password ?? "";
  const category = body?.category ?? "";
  const address = body?.address?.trim() ?? "";
  const phone = body?.phone?.trim() ?? "";
  const whatsapp = body?.whatsapp?.trim() ?? "";
  const services = normalizeServices(body?.services);
  const latitude = Number(body?.latitude);
  const longitude = Number(body?.longitude);

  if (!providerName || !email || !password || !address) {
    return errorResponse(
      "Provider name, email, password, and address are required.",
      400,
    );
  }

  if (password.length < 6) {
    return errorResponse("Password must be at least 6 characters.", 400);
  }

  if (!validProviderCategories.includes(category as ProviderCategory)) {
    return errorResponse("Invalid provider category.", 400);
  }

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return errorResponse("Latitude and longitude must be valid numbers.", 400);
  }

  const supabaseAdmin = createAdminClient();

  const { data: createdUserData, error: createUserError } =
    await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        role: "provider",
        provider_name: providerName,
      },
    });

  if (createUserError || !createdUserData.user) {
    return errorResponse(
      mapAuthError(createUserError?.message ?? "Failed to create provider account."),
      400,
    );
  }

  const userId = createdUserData.user.id;

  const { error: providerInsertError } = await supabaseAdmin.from("providers").insert({
    user_id: userId,
    name: providerName,
    category: category as ProviderCategory,
    services,
    address,
    latitude,
    longitude,
    phone: phone || null,
    whatsapp: whatsapp || null,
    opening_hours: {},
    is_open: true,
    is_verified: true,
  });

  if (providerInsertError) {
    await supabaseAdmin.auth.admin.deleteUser(userId);

    return errorResponse(
      "Provider account was created, but provider setup failed. Please try again.",
      500,
    );
  }

  return NextResponse.json({
    success: true,
    user: {
      id: userId,
      email,
    },
  });
}
