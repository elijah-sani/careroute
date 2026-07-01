import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";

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

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as
    | {
        full_name?: string;
        email?: string;
        password?: string;
      }
    | null;

  const fullName = body?.full_name?.trim() ?? "";
  const email = body?.email?.trim().toLowerCase() ?? "";
  const password = body?.password ?? "";

  if (!fullName || !email || !password) {
    return errorResponse("Full name, email, and password are required.", 400);
  }

  if (password.length < 6) {
    return errorResponse("Password must be at least 6 characters.", 400);
  }

  const supabaseAdmin = createAdminClient();

  const { data: createdUserData, error: createUserError } =
    await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        role: "patient",
        full_name: fullName,
      },
    });

  if (createUserError || !createdUserData.user) {
    return errorResponse(
      mapAuthError(createUserError?.message ?? "Failed to create patient account."),
      400,
    );
  }

  const userId = createdUserData.user.id;

  const { error: profileInsertError } = await supabaseAdmin.from("profiles").insert({
    id: userId,
    full_name: fullName,
    profile_complete: false,
  });

  if (profileInsertError) {
    await supabaseAdmin.auth.admin.deleteUser(userId);

    return errorResponse(
      "Patient account was created, but profile setup failed. Please try again.",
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
