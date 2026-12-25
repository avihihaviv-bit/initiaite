import { createClient } from 'npm:@supabase/supabase-js@2';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

// Deletes only the caller. Every table cascades from auth.users.
Deno.serve(async req => {
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  const { data } = await admin.auth.getUser(req.headers.get('Authorization')?.replace(/^Bearer /, '') ?? '');
  if (!data.user) return reply(401, { error: 'unauthorized' });
  if ((await req.json().catch(() => null))?.confirm !== true) return reply(400, { error: 'confirm' });
  const { error } = await admin.auth.admin.deleteUser(data.user.id);
  return error ? reply(500, { error: 'failed' }) : reply(200, { deleted: true });
});
