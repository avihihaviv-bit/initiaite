/** Public by design: the anon key only grants what row-level security allows. The Gemini key exists only on the server. */
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
export const cloudConfigured = !!SUPABASE_URL && !!SUPABASE_ANON_KEY;
