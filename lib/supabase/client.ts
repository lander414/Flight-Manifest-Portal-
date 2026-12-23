import { createBrowserClient } from '@supabase/ssr';
import type { Database } from '@/lib/database.types';

export function createFmpBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL_FMP;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY_FMP;

  if (!url || !anonKey) {
    throw new Error(
      'NEXT_PUBLIC_SUPABASE_URL_FMP and NEXT_PUBLIC_SUPABASE_ANON_KEY_FMP are required'
    );
  }

  return createBrowserClient<Database>(url, anonKey);
}
