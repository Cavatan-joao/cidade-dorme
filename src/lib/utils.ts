import type { Role } from '../types';

export function roomLink(code: string, token: string): string {
  const u = new URL(window.location.origin + window.location.pathname);
  u.searchParams.set('sala', code);
  u.searchParams.set('convite', token);
  return u.toString();
}

/** Extrai código/token de um link ou de um texto lido por QR Code. */
export function parseInvite(text: string): { code: string | null; token: string | null } {
  const t = text.trim();
  try {
    const u = new URL(t);
    return { code: u.searchParams.get('sala'), token: u.searchParams.get('convite') };
  } catch {
    return { code: t.toUpperCase().replace(/[^A-Z0-9]/g, '') || null, token: null };
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  }
}

export function roleCounts(n: number): { assassins: number; detectives: number; doctors: number; citizens: number } | null {
  if (n < 6 || n > 24) return null;
  let a: number, d: number, m: number;
  if (n <= 7) [a, d, m] = [1, 1, 1];
  else if (n <= 10) [a, d, m] = [2, 1, 1];
  else if (n <= 16) [a, d, m] = [3, 2, 2];
  else if (n <= 20) [a, d, m] = [4, 2, 2];
  else [a, d, m] = [5, 3, 3];
  return { assassins: a, detectives: d, doctors: m, citizens: n - a - d - m };
}

export const BANDS: [number, number][] = [[6, 7], [8, 10], [11, 13], [14, 16], [17, 20], [21, 24]];

/** Espelha role_counts_custom do servidor: ajuste do Host limitado pela tabela (máximo) e por 1 (mínimo). */
export function customCounts(n: number, a: number | null, s: number | null) {
  const t = roleCounts(n);
  if (!t) return null;
  const aa = Math.max(1, Math.min(a ?? t.assassins, t.assassins));
  const ss = Math.max(1, Math.min(s ?? t.detectives, t.detectives));
  return { assassins: aa, detectives: ss, doctors: ss, citizens: n - aa - 2 * ss };
}

export function countMessage(effective: number): string | null {
  if (effective < 6) return `Faltam ${6 - effective} jogador(es): são necessários pelo menos 6 jogadores efetivos (sem contar o Narrador).`;
  if (effective > 24) return 'Há jogadores demais: o máximo é de 24 jogadores efetivos (sem contar o Narrador).';
  return null;
}

export const ROLE_INFO: Record<Role, { name: string; description: string; goal: string; tone: string; emoji: string }> = {
  ASSASSINO: {
    name: 'Assassino',
    emoji: '🗡️',
    description: 'Você age nas sombras. Todas as noites, em conjunto com os outros assassinos, escolhe uma vítima.',
    goal: 'Eliminar a cidade até que os assassinos vivos sejam tantos quanto os demais jogadores.',
    tone: 'text-blood-500 border-blood-600/60',
  },
  DETETIVE: {
    name: 'Detetive',
    emoji: '🔍',
    description: 'A cada noite você investiga uma pessoa e descobre apenas se ela é assassina ou não.',
    goal: 'Encontrar os assassinos e convencer a cidade a eliminá-los.',
    tone: 'text-sky-300 border-sky-400/50',
  },
  MEDICO: {
    name: 'Médico',
    emoji: '⚕️',
    description: 'A cada noite você protege uma pessoa, inclusive a si mesmo, mas nunca a mesma em noites seguidas.',
    goal: 'Manter os inocentes vivos até que todos os assassinos sejam eliminados.',
    tone: 'text-emerald-300 border-emerald-400/50',
  },
  CIDADAO: {
    name: 'Cidadão',
    emoji: '🏘️',
    description: 'Você não tem habilidades noturnas. Sua arma é a observação, a conversa e o voto.',
    goal: 'Descobrir quem são os assassinos e eliminá-los durante as votações.',
    tone: 'text-silver-200 border-silver-400/40',
  },
};

export const PHASE_LABEL: Record<string, string> = {
  AGUARDANDO: 'Aguardando',
  APRESENTACAO: 'Apresentação dos personagens',
  NOITE: 'Noite',
  DIA: 'Dia',
  VOTACAO: 'Votação',
  DESEMPATE: 'Desempate',
  FINALIZADA: 'Finalizada',
};

export const NIGHT_STEP_LABEL: Record<string, string> = {
  DORMINDO: 'Todos dormem',
  ASSASSINOS: 'Assassinos acordam',
  MEDICO: 'Médico acorda',
  DETETIVE: 'Detetive acorda',
};
