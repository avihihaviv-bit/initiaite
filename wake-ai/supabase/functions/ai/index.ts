import { createClient } from 'npm:@supabase/supabase-js@2';
import { handleAi } from '../_shared/ai.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const limit = Number(Deno.env.get('AI_DAILY_LIMIT') ?? 50);

Deno.serve(req => handleAi(req, {
  authenticate: async header => {
    const token = header?.replace(/^Bearer /, '');
    if (!token) return null;
    const { data } = await admin.auth.getUser(token);
    return data.user?.id ?? null;
  },
  takeCall: async who => {
    const { data, error } = await admin.rpc('take_ai_call', { who, daily_limit: limit });
    if (error) throw error;
    return data === true;
  },
  fetch,
  apiKey: Deno.env.get('GEMINI_API_KEY')!,
  model: Deno.env.get('GEMINI_MODEL') ?? 'gemini-flash-latest',
}));
