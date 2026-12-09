import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { inlineImages, refImages } from './cloudImages';

/** The library as stored in the cloud: backup text and when it was last written. */
export interface CloudRow {
  text: string;
  updatedAt: number;
}

export interface Cloud {
  pull(): Promise<CloudRow | null>;
  /** Save the whole library; resolves to the stored row's new `updatedAt`. */
  push(text: string): Promise<number>;
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

/** null without the env variables: the app then keeps everything in this browser only. */
export const supabase = url && key ? createClient(url, key) : null;

const BUCKET = 'covers';

async function sha256(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/**
 * Cover images as files in the user's folder of the `covers` bucket, named by the hash of the image:
 * an image is uploaded once, then only its name travels with the library.
 */
// ponytail: files of removed covers stay in the bucket. Delete the ones no row names if storage grows.
function coverFiles(client: SupabaseClient, userId: string) {
  const bucket = client.storage.from(BUCKET);
  let known: Promise<Set<string>> | null = null;
  const listKnown = async () => {
    const { data, error } = await bucket.list(userId, { limit: 10000 });
    if (error) throw error;
    return new Set(data.map((f) => f.name));
  };
  return {
    async save(dataUrl: string) {
      const name = await sha256(dataUrl);
      const names = await (known ??= listKnown().catch((err) => ((known = null), Promise.reject(err))));
      if (!names.has(name)) {
        const blob = await (await fetch(dataUrl)).blob();
        const { error } = await bucket.upload(`${userId}/${name}`, blob, { contentType: blob.type });
        // Already there (uploaded from another tab or device): same name, same image.
        if (error && !/exists|duplicate/i.test(error.message)) throw error;
        names.add(name);
      }
      return name;
    },
    async load(name: string) {
      const { data, error } = await bucket.download(`${userId}/${name}`);
      if (error) throw error;
      return toDataUrl(data);
    },
  };
}

/** The signed-in user's library row in the `library` table. */
export function supabaseCloud(userId: string): Cloud {
  const client = supabase!;
  const files = coverFiles(client, userId);
  return {
    async pull() {
      const { data, error } = await client.from('library').select('data, updated_at').eq('user_id', userId).maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return { text: await inlineImages(JSON.stringify(data.data), files.load), updatedAt: Date.parse(data.updated_at) };
    },
    async push(text) {
      const light = await refImages(text, files.save);
      const { data, error } = await client
        .from('library')
        .upsert({ user_id: userId, data: JSON.parse(light), updated_at: new Date().toISOString() })
        .select('updated_at')
        .single();
      if (error) throw error;
      return Date.parse(data.updated_at);
    },
  };
}
