import { createClient } from "@supabase/supabase-js";
import { ENV } from "./env";

const BUCKET = ENV.supabaseStorageBucket ?? "avatars";

const storageClient =
  ENV.supabaseUrl && ENV.supabaseServiceKey
    ? createClient(ENV.supabaseUrl, ENV.supabaseServiceKey)
    : null;

let bucketEnsured = false;

async function ensureBucketExists() {
  if (!storageClient || bucketEnsured) return;
  try {
    const { data, error } = await storageClient.storage.getBucket(BUCKET);
    if (!error && data) {
      bucketEnsured = true;
      return;
    }
    const { error: createError } = await storageClient.storage.createBucket(BUCKET, {
      public: true,
    });
    if (createError) {
      console.error("[Storage] Falha ao criar bucket no Supabase:", createError);
      return;
    }
    bucketEnsured = true;
  } catch (err) {
    console.error("[Storage] Erro ao garantir bucket do Supabase:", err);
  }
}

export async function uploadAvatarToSupabase(
  base64Data: string,
  mimeType: string
): Promise<string | null> {
  if (!storageClient) {
    console.warn("[Storage] Supabase Storage não está configurado.");
    return null;
  }

  await ensureBucketExists();
  if (!bucketEnsured) return null;

  const buffer = Buffer.from(base64Data, "base64");
  const extension = mimeType.split("/")[1] ?? "png";
  const fileName = `${BUCKET}/${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;

  const { error } = await storageClient.storage.from(BUCKET).upload(fileName, buffer, {
    contentType: mimeType,
    upsert: false,
  });
  if (error) {
    console.error("[Storage] Falha ao enviar avatar para Supabase:", error);
    return null;
  }

  const { data } = storageClient.storage.from(BUCKET).getPublicUrl(fileName);
  return data?.publicUrl ?? null;
}
