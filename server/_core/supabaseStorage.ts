import { createClient } from "@supabase/supabase-js";
import { ENV } from "./env";

const BUCKET = process.env.SUPABASE_STORAGE_BUCKET || "avatars";

const storageClient = ENV.supabaseUrl && ENV.supabaseServiceKey
  ? createClient(ENV.supabaseUrl, ENV.supabaseServiceKey)
  : null;

export async function uploadAvatarToSupabase(
  base64Data: string,
  mimeType: string
): Promise<string | null> {
  if (!storageClient) {
    console.warn("[Storage] Supabase Storage não está configurado.");
    return null;
  }
  const buffer = Buffer.from(base64Data, "base64");
  const extension = mimeType.split("/")[1] ?? "png";
  const fileName = `avatars/${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;
  const { error } = await storageClient.storage.from(BUCKET).upload(fileName, buffer, {
    contentType: mimeType,
  });
  if (error) {
    console.error("[Storage] Falha ao enviar avatar para Supabase:", error);
    return null;
  }
  const { data } = storageClient.storage.from(BUCKET).getPublicUrl(fileName);
  return data?.publicUrl ?? null;
}
