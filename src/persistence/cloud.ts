import { createClient } from '@supabase/supabase-js';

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

/** The signed-in user's library row in the `library` table. */
export function supabaseCloud(userId: string): Cloud {
  const client = supabase!;
  return {
    async pull() {
      const { data, error } = await client.from('library').select('data, updated_at').eq('user_id', userId).maybeSingle();
      if (error) throw error;
      return data ? { text: JSON.stringify(data.data), updatedAt: Date.parse(data.updated_at) } : null;
    },
    async push(text) {
      const { data, error } = await client
        .from('library')
        .upsert({ user_id: userId, data: JSON.parse(text), updated_at: new Date().toISOString() })
        .select('updated_at')
        .single();
      if (error) throw error;
      return Date.parse(data.updated_at);
    },
  };
}
