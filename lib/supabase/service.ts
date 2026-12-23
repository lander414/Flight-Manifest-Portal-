import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/database.types';

/**
 * Server-only Supabase Service Client scoped strictly to FMP env vars.
 * Never falls back to any other LIPAD project's credentials.
 */
export function createFmpServiceClient(): SupabaseClient<Database> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL_FMP;
  const secretKey = process.env.SUPABASE_SECRET_KEY_FMP;

  if (!url || !secretKey) {
    throw new Error(
      'NEXT_PUBLIC_SUPABASE_URL_FMP and SUPABASE_SECRET_KEY_FMP are required when FMP_DATA_MODE=supabase'
    );
  }

  return createClient<Database>(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
