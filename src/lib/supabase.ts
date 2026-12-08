import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isConfigured = Boolean(url && anon);

// Somente a chave pública (anon) vai ao navegador. A service_role NUNCA é usada aqui.
export const supabase = createClient(url ?? 'http://localhost:54321', anon ?? 'missing-anon-key', {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'cidade-dorme-auth' },
  realtime: { params: { eventsPerSecond: 10 } },
});

/** Garante uma identidade (login anônimo controlado). Mantém a mesma identidade entre recarregamentos. */
export async function ensureAuth(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  if (data.session?.user) return data.session.user.id;
  const { data: res, error } = await supabase.auth.signInAnonymously();
  if (error || !res.user) {
    throw new Error(
      'Não foi possível entrar. Verifique se o login anônimo está ativado no Supabase (Authentication > Sign In / Providers).',
    );
  }
  return res.user.id;
}
