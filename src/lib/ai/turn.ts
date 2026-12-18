import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getGroqClient } from "./groq";
import { respond } from "./intake";
import { calculateActivePath } from "./branching";

const fail = (error: string, status: number) =>
  Response.json({ error }, { status });
const images = ["image/jpeg", "image/png", "image/webp"];
const sounds = [
  "audio/webm",
  "audio/mp4",
  "audio/ogg",
  "audio/wav",
  "audio/mpeg",
];
const maxBytes = 8 * 1024 * 1024;

export async function intake(request: Request, voice = false) {
  const client = await createClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user)
    return fail("Sign in to start or continue your conversation.", 401);
  if (Number(request.headers.get("content-length")) > maxBytes + 65536)
    return fail("Upload up to 8 MB per message.", 413);
  const isForm = request.headers
    .get("content-type")
    ?.includes("multipart/form-data");
  const form = isForm ? await request.formData().catch(() => null) : null;
  const body = isForm
    ? Object.fromEntries(form ?? [])
    : await request.json().catch(() => null);
  if (
    !body ||
    (body.session_id && !z.uuid().safeParse(body.session_id).success)
  )
    return fail("Invalid conversation.", 400);
  const sessionId = body.session_id || crypto.randomUUID();
  const photos = (form?.getAll("photo") ?? []).filter(
    (file): file is File => file instanceof File,
  );
  const audio = form?.get("audio");
  if (
    voice &&
    (!(audio instanceof File) ||
      !sounds.includes(audio.type.split(";")[0]) ||
      !audio.size)
  )
    return fail("Choose a supported audio recording.", 400);
  if (
    photos.length > 3 ||
    photos.some((f) => !images.includes(f.type) || !f.size)
  )
    return fail("Attach up to three JPEG, PNG or WebP images.", 400);
  if (
    photos.reduce(
      (n, f) => n + f.size,
      audio instanceof File ? audio.size : 0,
    ) > maxBytes
  )
    return fail("Upload up to 8 MB per message.", 413);
  const admin = createAdminClient();
  const uploaded: { bucket: string; path: string }[] = [];
  let committed = false;
  try {
    if (body.session_id) {
      const { data: session, error } = await client
        .from("chat_sessions")
        .select("id")
        .eq("user_id", user.id)
        .eq("id", sessionId)
        .maybeSingle();
      if (error) throw error;
      if (!session) return fail("Conversation unavailable.", 404);
    }
    const { data: rows, error } = await client
      .from("chat_messages")
      .select("id,parent_message_id,created_at,role,content")
      .eq("session_id", sessionId)
      .order("created_at")
      .order("id");
    if (error) throw error;
    const path = calculateActivePath(rows ?? []);
    const history = (rows ?? [])
      .filter((r) => path.has(r.id))
      .flatMap((r) =>
        r.role === "tool" || !r.content
          ? []
          : [{ role: r.role, content: r.content }],
      );
    let message = typeof body.message === "string" ? body.message.trim() : "";
    if (voice && audio instanceof File) {
      const transcript = await getGroqClient().audio.transcriptions.create(
        { file: audio, model: "whisper-large-v3-turbo" },
        { signal: request.signal },
      );
      message = transcript.text.trim();
    }
    if (!message && photos.length)
      message = "I attached a photo for this conversation.";
    if (!message || message.length > (voice ? 4000 : 500))
      return fail("Enter a shorter message or record again.", 400);
    const result = await respond(history, message, photos, request.signal);
    request.signal.throwIfAborted();
    async function save(file: File, bucket: string) {
      request.signal.throwIfAborted();
      const path = `${sessionId}/${crypto.randomUUID()}`;
      const { error } = await admin.storage
        .from(bucket)
        .upload(path, file, { contentType: file.type });
      if (error) throw error;
      uploaded.push({ bucket, path });
      return path;
    }
    const photoPaths: string[] = [];
    for (const file of photos)
      photoPaths.push(await save(file, "symptom-images"));
    const audioPath =
      audio instanceof File ? await save(audio, "voice-notes") : null;
    request.signal.throwIfAborted();
    const { data: messageId, error: writeError } = await admin.rpc(
      "save_intake_turn",
      {
        patient: user.id,
        session_key: sessionId,
        previous: rows?.at(-1)?.id ?? null,
        payload: {
          message,
          audio: audioPath,
          photos: photoPaths,
          duration: String(body.duration || "").slice(0, 12),
          ...result,
        },
      },
    );
    if (writeError?.code === "40001")
      return fail(
        "This conversation changed. Reopen it before sending again.",
        409,
      );
    if (writeError) throw writeError;
    committed = true;
    return Response.json({
      status: "ok",
      session_id: sessionId,
      message_id: messageId,
      content: result.content,
      category: result.category,
      directory: result.directory,
      reminder: !!result.reminder,
      ...(voice ? { transcript: message } : {}),
      links: result.links,
    });
  } catch {
    return fail(
      "CareRoute could not complete this turn. Please try again.",
      503,
    );
  } finally {
    if (!committed)
      await Promise.allSettled(
        uploaded.map(({ bucket, path }) =>
          admin.storage.from(bucket).remove([path]),
        ),
      );
  }
}
