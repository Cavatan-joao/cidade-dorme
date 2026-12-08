import { Check, Moon, Search, ShieldPlus, Swords } from 'lucide-react';
import { api } from '../lib/api';
import { Avatar } from '../lib/avatars';
import type { RoomState } from '../types';
import { Spinner, useAction } from './ui';

/** Controles noturnos privados. Assassino, médico e detetive só veem os controles na sua vez. */
export function NightPanel({ s }: { s: RoomState }) {
  const { session, me, myRole, players, roles, nightActions, investigations } = s;
  const { run, busy } = useAction();
  if (!session || !me || !myRole) return null;
  const step = session.night_step;
  const round = session.current_round;

  const asleep = (
    <div className="panel flex flex-col items-center gap-2 p-6 text-center">
      <Moon className="animate-drift text-silver-300" />
      <p className="title-serif text-xl">A cidade dorme</p>
      <p className="text-sm text-silver-400">Feche os olhos e aguarde o Narrador.</p>
    </div>
  );

  if (!me.is_alive) {
    return (
      <div className="panel p-5 text-center text-silver-300">
        <p className="title-serif text-lg">Você foi eliminado</p>
        <p className="mt-1 text-sm text-silver-400">Acompanhe em silêncio, sem revelar nada aos vivos.</p>
      </div>
    );
  }

  const myAction = nightActions.find((a) => a.player_id === me.id && a.round_number === round);
  const alive = players.filter((p) => p.is_alive && p.id !== session.narrator_id);
  const roleOf = (id: string) => roles.find((r) => r.player_id === id)?.role;

  const pick = (target: string) => run(`t:${target}`, () => api.nightAction(session.id, target));
  const nameOf = (id: string) => players.find((p) => p.id === id)?.display_name ?? '?';

  const Picker = ({ candidates, selected, disabledIds = new Set<string>(), lock = false, hint }: {
    candidates: typeof players; selected?: string; disabledIds?: Set<string>; lock?: boolean; hint?: (id: string) => string | undefined;
  }) => (
    <ul className="grid gap-2 sm:grid-cols-2">
      {candidates.map((p) => {
        const disabled = disabledIds.has(p.id) || (lock && !!selected);
        const sel = selected === p.id;
        return (
          <li key={p.id}>
            <button disabled={disabled || !!busy} onClick={() => pick(p.id)} aria-pressed={sel}
              className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition disabled:opacity-40 ${sel ? 'border-silver-100 bg-night-700' : 'border-silver-400/25 bg-night-900/70 hover:border-silver-300/60'}`}>
              <Avatar id={p.avatar} size={36} />
              <span className="min-w-0 flex-1 truncate text-sm text-silver-100">{p.display_name}{p.id === me.id ? ' (você)' : ''}
                {hint?.(p.id) && <span className="block text-xs text-silver-500">{hint(p.id)}</span>}</span>
              {busy === `t:${p.id}` ? <Spinner /> : sel ? <Check size={16} className="text-emerald-300" /> : null}
            </button>
          </li>
        );
      })}
    </ul>
  );

  if (myRole === 'ASSASSINO' && step === 'ASSASSINOS') {
    const partners = players.filter((p) => roleOf(p.id) === 'ASSASSINO');
    const kills = nightActions.filter((a) => a.action_type === 'KILL' && a.round_number === round);
    const candidates = alive.filter((p) => roleOf(p.id) !== 'ASSASSINO');
    return (
      <div className="panel space-y-4 p-4">
        <div className="flex items-center gap-2"><Swords size={18} className="text-red-300" /><h2 className="title-serif text-lg">Escolham a vítima</h2></div>
        <p className="text-sm text-silver-400">Decidam em silêncio. Vale a vítima mais escolhida entre os assassinos vivos; em caso de empate, ninguém é eliminado.</p>
        <div className="flex flex-wrap gap-2 text-xs text-silver-300">
          {partners.map((p) => {
            const k = kills.find((a) => a.player_id === p.id);
            return <span key={p.id} className="rounded-full border border-silver-400/25 px-2 py-1">{p.display_name}{!p.is_alive && ' (eliminado)'}: {k ? <b className="text-red-200">{nameOf(k.target_player_id)}</b> : 'sem escolha'}</span>;
          })}
        </div>
        <Picker candidates={candidates} selected={myAction?.target_player_id} />
      </div>
    );
  }

  if (myRole === 'MEDICO' && step === 'MEDICO') {
    const prev = nightActions.find((a) => a.player_id === me.id && a.action_type === 'PROTECT' && a.round_number === round - 1)?.target_player_id;
    return (
      <div className="panel space-y-4 p-4">
        <div className="flex items-center gap-2"><ShieldPlus size={18} className="text-emerald-300" /><h2 className="title-serif text-lg">Quem você vai proteger?</h2></div>
        <p className="text-sm text-silver-400">Você pode se proteger, mas não pode proteger a mesma pessoa duas noites seguidas.</p>
        <Picker candidates={alive} selected={myAction?.target_player_id} disabledIds={new Set(prev ? [prev] : [])}
          hint={(id) => (id === prev ? 'Protegido na noite anterior' : undefined)} />
      </div>
    );
  }

  if (myRole === 'DETETIVE' && step === 'DETETIVE') {
    const result = investigations.find((i) => i.round_number === round);
    return (
      <div className="panel space-y-4 p-4">
        <div className="flex items-center gap-2"><Search size={18} className="text-sky-300" /><h2 className="title-serif text-lg">Quem você vai investigar?</h2></div>
        {result ? (
          <div className={`rounded-lg border p-4 text-center ${result.is_assassin ? 'border-blood-500/70 bg-blood-600/20' : 'border-emerald-400/50 bg-emerald-900/20'}`} role="status">
            <p className="text-sm text-silver-300">{nameOf(result.target_player_id)}</p>
            <p className="title-serif text-2xl">{result.is_assassin ? 'ASSASSINO' : 'NÃO ASSASSINO'}</p>
            <p className="mt-1 text-xs text-silver-500">Só você viu este resultado.</p>
          </div>
        ) : (
          <Picker candidates={alive.filter((p) => p.id !== me.id)} />
        )}
      </div>
    );
  }

  return asleep;
}

/** Histórico privado do detetive. */
export function DetectiveLog({ s }: { s: RoomState }) {
  const { investigations, players } = s;
  if (s.myRole !== 'DETETIVE' || investigations.length === 0) return null;
  return (
    <div className="panel p-4">
      <h2 className="mb-2 text-sm font-medium text-silver-300">Suas investigações (privado)</h2>
      <ul className="space-y-1 text-sm">
        {[...investigations].sort((a, b) => a.round_number - b.round_number).map((i) => (
          <li key={i.id} className="flex justify-between gap-2">
            <span>Noite {i.round_number}: {players.find((p) => p.id === i.target_player_id)?.display_name}</span>
            <span className={i.is_assassin ? 'font-medium text-red-300' : 'text-emerald-300'}>{i.is_assassin ? 'Assassino' : 'Não assassino'}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
