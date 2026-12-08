import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

type Message = Database["public"]["Tables"]["chat_messages"]["Row"];

export async function mediaForMessage(
  client: SupabaseClient<Database>,
  row: Message,
) {
  const paths = row.image_paths?.length
    ? row.image_paths
    : row.image_url
      ? [row.image_url]
      : [];
  const [audio, photos] = await Promise.all([
    row.audio_url
      ? client.storage.from("voice-notes").createSignedUrl(row.audio_url, 3600)
      : null,
    paths.length
      ? client.storage.from("symptom-images").createSignedUrls(paths, 3600)
      : null,
  ]);
  return {
    audio: audio?.data?.signedUrl,
    photos:
      photos?.data?.flatMap((p) => (p.signedUrl ? [p.signedUrl] : [])) ?? [],
  };
}
