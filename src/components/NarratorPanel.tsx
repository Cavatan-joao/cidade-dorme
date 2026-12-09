import { useState } from 'react';
import { Check, Gavel, Minus, Moon, Play, Plus, RefreshCw, Shuffle, Sun, WifiOff, XOctagon } from 'lucide-react';
import { api } from '../lib/api';
import { Avatar } from '../lib/avatars';
import { NIGHT_STEP_LABEL, PHASE_LABEL, ROLE_INFO, countMessage } from '../lib/utils';
import type { Connection } from '../hooks/useRoomState';
import type { RoomState } from '../types';
import { DeleteRoomButton } from './DeleteRoomButton';
import { RoleConfigButton } from './RoleConfig';
import { WinnerBanner } from './WinnerBanner';
import { Btn, ConfirmDialog, HelpButton, useAction } from './ui';

const NIGHT_SCRIPT: Record<string, string> = {
  DORMINDO: 'Todos dormem. Peça que fechem os olhos.',
  ASSASSINOS: 'Assassinos, acordem e escolham uma vítima.',
  MEDICO: 'Médico, acorde e escolha quem proteger.',
  DETETIVE: 'Detetive, acorde e escolha quem investigar.',
};

export function NarratorPanel({ s, onlineIds, connection, onHelp }: {
  s: RoomState; onlineIds: Set<string>; connection: Connection; onHelp: () => void;
}) {
  const { room, session, players, roles, votes, nightActions } = s;
  const { run, busy } = useAction();
  const [confirm, setConfirm] = useState<'new' | 'narrator' | 'cancel' | null>(null);
  if (!session) return null;

  const phase = session.current_phase;
  const effective = players.filter((p) => p.id !== session.narrator_id);
  const aliveCount = effective.filter((p) => p.is_alive).length;
  const roleOf = (id: string) => roles.find((r) => r.player_id === id)?.role;
  const nameOf = (id: string) => players.find((p) => p.id === id)?.display_name ?? '?';
  const nRole = (r: string) => roles.filter((x) => x.role === r).length;
  const problem = countMessage(effective.length);

  const waiting = session.status === 'waiting';
  const active = session.status === 'active';
  const finished = session.status === 'finished';
  const cancelled = session.status === 'cancelled';
  const voting = phase === 'VOTACAO' || phase === 'DESEMPATE';
  const currentVotes = votes.filter((v) => v.round_number === session.current_round && v.voting_stage === session.voting_stage);
  const totalVotes = currentVotes.reduce((a, v) => a + v.vote_count, 0);
  const step = session.night_step;

  // próximo passo do fluxo
  let next: { label: string; icon: React.ReactNode; action: () => Promise<unknown>; hint?: string } | null = null;
  if (active) {
    if (phase === 'APRESENTACAO') next = { label: 'Começar a primeira noite', icon: <Moon size={18} />, hint: 'Os jogadores estão vendo seus personagens.', action: () => api.advance(session.id, 'APRESENTACAO', null) };
    else if (phase === 'NOITE' && step === 'DORMINDO') next = { label: 'Chamar os assassinos', icon: <Moon size={18} />, action: () => api.advance(session.id, 'NOITE', 'DORMINDO') };
    else if (phase === 'NOITE' && step === 'ASSASSINOS') next = { label: 'Chamar o médico', icon: <Moon size={18} />, action: () => api.advance(session.id, 'NOITE', 'ASSASSINOS') };
    else if (phase === 'NOITE' && step === 'MEDICO') next = { label: 'Chamar o detetive', icon: <Moon size={18} />, action: () => api.advance(session.id, 'NOITE', 'MEDICO') };
    else if (phase === 'NOITE' && step === 'DETETIVE') next = { label: 'Amanhecer e resolver a noite', icon: <Sun size={18} />, action: () => api.advance(session.id, 'NOITE', 'DETETIVE') };
    else if (phase === 'DIA' && !session.vote_done) next = { label: 'Iniciar votação', icon: <Gavel size={18} />, action: () => api.startVoting(session.id) };
    else if (phase === 'DIA') next = { label: `Iniciar noite ${session.current_round + 1}`, icon: <Moon size={18} />, action: () => api.advance(session.id, 'DIA', null) };
    else if (voting) next = { label: phase === 'DESEMPATE' ? 'Encerrar desempate' : 'Encerrar votação', icon: <Gavel size={18} />, hint: totalVotes === 0 ? 'Nenhum voto registrado ainda.' : undefined, action: () => api.closeVote(session.id) };
  }

  const actionDone = (playerId: string) => nightActions.find((a) => a.player_id === playerId && a.round_number === session.current_round);

  return (
    <div className="min-h-dvh bg-gradient-to-b from-night-950 via-night-900 to-night-950 pb-10">
      <header className="sticky top-0 z-20 border-b border-silver-400/15 bg-night-950/90 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="title-serif text-2xl leading-none">NARRADOR</h1>
            <p className="mt-1 truncate text-xs text-silver-400">
              {room.name} · código <span className="font-serif tracking-widest text-silver-200">{room.room_code}</span> · sessão {session.session_number}
            </p>
          </div>
          <HelpButton onClick={onHelp} />
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-4 px-4 pt-4">
        {connection === 'reconnecting' && (
          <div className="flex items-center gap-2 text-xs text-amber-200" role="status"><WifiOff size={14} />Reconectando… o estado será restaurado.</div>
        )}

        {cancelled && <div className="rounded-lg border border-blood-500/50 bg-blood-600/15 p-3 text-sm text-red-100" role="alert">Partida cancelada. Os participantes foram avisados. Use NOVO JOGO para recomeçar.</div>}
        {finished && session.winner && <WinnerBanner winner={session.winner} />}

        {/* Estado da partida */}
        <section className="panel p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="title-serif text-lg">{PHASE_LABEL[phase]}{session.current_round > 0 && !finished ? ` · Rodada ${session.current_round}` : ''}</p>
            <p className="text-xs text-silver-400">{aliveCount} vivos de {effective.length} jogadores</p>
          </div>
          {waiting && (
            <p className="mt-2 text-sm text-silver-300">
              {problem ?? `Distribuição sorteada: ${nRole('ASSASSINO')} assassino(s), ${nRole('DETETIVE')} detetive(s), ${nRole('MEDICO')} médico(s) e ${nRole('CIDADAO')} cidadão(s).`}
            </p>
          )}
          {active && phase === 'NOITE' && step && (
            <p className="mt-2 rounded-lg border border-silver-400/20 bg-night-950/60 p-3 font-serif text-silver-100">“{NIGHT_SCRIPT[step]}” <span className="text-xs text-silver-500">({NIGHT_STEP_LABEL[step]})</span></p>
          )}
          {session.announcement && (phase === 'DIA' || voting) && (
            <p className="mt-2 rounded-lg border border-amber-200/30 bg-amber-100/5 p-3 text-silver-100">Anuncie: {session.announcement}</p>
          )}
          {phase === 'DIA' && !session.vote_done && <p className="mt-2 text-sm text-silver-400">Anuncie o resultado da noite, deixe a cidade discutir e abra a votação.</p>}
          {voting && <p className="mt-2 text-sm text-silver-400">{phase === 'DESEMPATE' ? 'Desempate: registre votos só entre os destacados.' : 'Registre os votos de cada jogador com [−] e [+].'} Total: {totalVotes}</p>}
        </section>

        {next && (
          <Btn className="w-full !py-4 text-base" loading={busy === 'next'} onClick={() => run('next', next!.action)}>{next.icon}{next.label}</Btn>
        )}
        {next?.hint && <p className="-mt-2 text-center text-xs text-silver-500">{next.hint}</p>}

        {/* Jogadores */}
        <section aria-label="Jogadores">
          <ul className="space-y-2">
            {effective.map((p) => {
              const r = roleOf(p.id);
              const cand = phase === 'DESEMPATE' ? session.tiebreak_candidates.includes(p.id) : true;
              const canVote = voting && p.is_alive && cand;
              const n = currentVotes.find((v) => v.target_player_id === p.id)?.vote_count ?? 0;
              const online = onlineIds.has(p.user_id);
              const act = active && phase === 'NOITE' ? actionDone(p.id) : undefined;
              return (
                <li key={p.id} className={`flex flex-wrap items-center gap-3 rounded-xl border px-3 py-3 transition-colors duration-500 ${
                  phase === 'DESEMPATE' && cand && p.is_alive ? 'border-amber-200/60 bg-amber-100/5' : 'border-silver-400/15 bg-night-900/80'}`}>
                  <span className="relative"><Avatar id={p.avatar} alive={p.is_alive} size={48} />
                    <span title={online ? 'Conectado' : 'Desconectado'} className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-night-900 ${online ? 'bg-emerald-400' : 'bg-silver-500'}`} /></span>
                  <div className="min-w-0 flex-1 basis-32">
                    <p className={`truncate font-medium ${p.is_alive ? 'text-silver-100' : 'text-silver-500 line-through'}`}>{p.display_name}</p>
                    <p className="text-sm">
                      <span className={r === 'ASSASSINO' ? 'text-red-300' : r === 'DETETIVE' ? 'text-sky-300' : r === 'MEDICO' ? 'text-emerald-300' : 'text-silver-300'}>
                        {r ? `${ROLE_INFO[r].emoji} ${ROLE_INFO[r].name}` : '—'}
                      </span>
                      <span className={`ml-2 text-xs ${p.is_alive ? 'text-emerald-300' : 'text-silver-500'}`}>{p.is_alive ? 'VIVO' : 'ELIMINADO'}</span>
                    </p>
                    {act && <p className="flex items-center gap-1 text-xs text-silver-400"><Check size={12} className="text-emerald-300" />Ação feita → {nameOf(act.target_player_id)}</p>}
                  </div>

                  <div className="flex items-center gap-1" role="group" aria-label={`Votos de ${p.display_name}`}>
                    <button className="btn-ghost !p-2" disabled={!canVote || n === 0 || !!busy} onClick={() => run(`v-${p.id}`, () => api.adjustVote(session.id, p.id, -1))} aria-label="Remover voto"><Minus size={16} /></button>
                    <span className="w-9 text-center font-serif text-xl tabular-nums" aria-live="polite">{n}</span>
                    <button className="btn-ghost !p-2" disabled={!canVote || !!busy} onClick={() => run(`v-${p.id}`, () => api.adjustVote(session.id, p.id, 1))} aria-label="Adicionar voto"><Plus size={16} /></button>
                  </div>

                  <button role="switch" aria-checked={p.is_alive} disabled={!active || !!busy}
                    onClick={() => run(`a-${p.id}`, () => api.setAlive(session.id, p.id, !p.is_alive))}
                    className={`relative h-8 w-[5.25rem] shrink-0 rounded-full border text-[10px] font-semibold tracking-wide transition disabled:opacity-40 ${p.is_alive ? 'border-emerald-400/50 bg-emerald-900/40 text-emerald-100' : 'border-silver-500/50 bg-night-700 text-silver-400'}`}
                    aria-label={`${p.display_name}: ${p.is_alive ? 'vivo' : 'eliminado'}. Alternar`}>
                    <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-silver-100 transition-all ${p.is_alive ? 'left-[3.4rem]' : 'left-0.5'}`} />
                    <span className={`absolute top-1/2 -translate-y-1/2 ${p.is_alive ? 'left-2.5' : 'right-2'}`}>{p.is_alive ? 'VIVO' : 'ELIM.'}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Controles inferiores */}
        <section className="grid grid-cols-2 gap-3 pt-2" aria-label="Controles da partida">
          <Btn variant="ghost" onClick={() => setConfirm('new')} loading={busy === 'new'}><RefreshCw size={16} />Novo jogo</Btn>
          <Btn variant="ghost" onClick={() => setConfirm('narrator')} loading={busy === 'narr'}><Shuffle size={16} />Trocar narrador</Btn>
          <Btn disabled={!waiting || !!problem} loading={busy === 'start'} onClick={() => run('start', () => api.startGame(session.id), 'Partida iniciada.')}>
            <Play size={16} />Iniciar partida
          </Btn>
          <Btn variant="danger" disabled={!active} loading={busy === 'cancel'} onClick={() => setConfirm('cancel')}><XOctagon size={16} />Cancelar partida</Btn>
        </section>
        {waiting && problem && <p className="text-center text-sm text-silver-400">{problem}</p>}
        {s.isHost && (
          <section className="grid grid-cols-2 gap-3 border-t border-silver-400/15 pt-4" aria-label="Administração do Host">
            <RoleConfigButton room={room} playersCount={players.length} />
            <DeleteRoomButton roomId={room.id} roomName={room.name} />
          </section>
        )}
      </main>

      <ConfirmDialog open={confirm === 'new'} danger={false} title="Novo jogo?" confirmLabel="Novo jogo"
        text="A sessão atual será encerrada. Um novo Narrador (que pode ser você de novo) e todas as classes serão sorteados e a partida recomeça do zero."
        onClose={() => setConfirm(null)} onConfirm={() => run('new', () => api.newGame(room.id, session.id), 'Novo jogo criado.')} />
      <ConfirmDialog open={confirm === 'narrator'} danger={false} title="Trocar narrador?" confirmLabel="Trocar narrador"
        text="A partida atual será encerrada e um novo Narrador será sorteado, com novo sorteio de todas as classes. Você perde o painel se não for sorteado."
        onClose={() => setConfirm(null)} onConfirm={() => run('narr', () => api.changeNarrator(room.id, session.id), 'Novo narrador sorteado.')} />
      <ConfirmDialog open={confirm === 'cancel'} title="Cancelar partida?" confirmLabel="Cancelar partida"
        text="A partida será encerrada e todos os participantes serão avisados. Esta ação não pode ser desfeita."
        onClose={() => setConfirm(null)} onConfirm={() => run('cancel', () => api.cancelGame(session.id))} />
    </div>
  );
}
