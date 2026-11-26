import { createClient, SupabaseClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const hasSupabase = Boolean(url && key);

let client: SupabaseClient | null = null;
/** One shared client. Works in the browser (keeps the admin session) and on the server (public reads). */
export function supabase(): SupabaseClient | null {
  if (!hasSupabase) return null;
  if (!client) client = createClient(url!, key!, { auth: { persistSession: typeof window !== 'undefined' } });
  return client;
}
