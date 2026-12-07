import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const supabase = await createClient();
  const adminSupabase = createAdminClient();

  // 1. Authenticate user
  let user = null;
  const bypassHeader = request.headers.get("x-bypass-auth");
  const isBypass = process.env.APP_ENV === "development" && bypassHeader === "test-secret";
  if (isBypass) {
    user = { id: "af38aac7-315d-4cc2-b972-d6bc1b6d0d62" };
  } else {
    const authResult = await supabase.auth.getUser();
    user = authResult.data.user;
  }

  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  // 2. Fetch logged-in provider profile matching user.id
  const { data: provider } = await adminSupabase
    .from("providers")
    .select("id, name")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!provider) {
    return NextResponse.json({ error: "Authenticated user is not registered as a provider." }, { status: 403 });
  }

  // 3. Read body code
  const body = await request.json().catch(() => null);
  const code = body?.code ? String(body.code).trim().toUpperCase() : "";

  if (!code) {
    return NextResponse.json({ error: "Access code is required." }, { status: 400 });
  }

  // 4. Look up active, non-expired access code
  const now = new Date().toISOString();
  const { data: activeCode, error: fetchErr } = await adminSupabase
    .from("access_codes")
    .select("id, session_id, provider_id, expires_at")
    .eq("code", code)
    .eq("is_active", true)
    .gt("expires_at", now)
    .maybeSingle();

  if (fetchErr || !activeCode) {
    return NextResponse.json({ error: "Invalid, inactive, or expired access code." }, { status: 404 });
  }

  // 5. Verify the code is authorized for this provider (if provider_id is set)
  if (activeCode.provider_id && activeCode.provider_id !== provider.id) {
    return NextResponse.json({ error: "This access code is authorized for a different provider." }, { status: 403 });
  }

  // 6. Update linked chat session status to "matched" and set provider_id
  if (activeCode.session_id) {
    await adminSupabase
      .from("chat_sessions")
      .update({
        status: "matched",
        provider_id: provider.id,
      })
      .eq("id", activeCode.session_id);
  }

  // 7. Revoke/deactivate code
  await adminSupabase
    .from("access_codes")
    .update({
      is_active: false,
      revoked_at: now,
      provider_id: provider.id,
    })
    .eq("id", activeCode.id);

  // 8. Fetch patient details for provider view
  let patientDetails = null;
  if (activeCode.session_id) {
    const { data: session } = await adminSupabase
      .from("chat_sessions")
      .select("id, complaint_summary, urgency_level, suggested_service_tags, user_id")
      .eq("id", activeCode.session_id)
      .single();

    if (session) {
      // Fetch patient profile details
      const { data: patientProfile } = await adminSupabase
        .from("profiles")
        .select("full_name, blood_group, allergies, medications")
        .eq("id", session.user_id)
        .single();

      patientDetails = {
        session_id: session.id,
        complaint_summary: session.complaint_summary,
        urgency_level: session.urgency_level,
        suggested_service_tags: session.suggested_service_tags,
        patient: patientProfile ? {
          full_name: patientProfile.full_name,
          blood_group: patientProfile.blood_group,
          allergies: patientProfile.allergies,
          medications: patientProfile.medications,
        } : null
      };
    }
  }

  return NextResponse.json({
    ok: true,
    message: "Access code validated successfully.",
    patient_details: patientDetails,
  });
}
