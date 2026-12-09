import { useState } from 'react';
import { Gavel, Sun, WifiOff } from 'lucide-react';
import { api } from '../lib/api';
import { PHASE_LABEL } from '../lib/utils';
import type { Connection } from '../hooks/useRoomState';
import type { RoomState } from '../types';
import { DetectiveLog, NightPanel } from './NightPanel';
import { DeleteRoomButton } from './DeleteRoomButton';
import { PlayerList } from './PlayerList';
import { RoleConfigButton } from './RoleConfig';
import { RoleCard } from './RoleCard';
import { WinnerBanner } from './WinnerBanner';
import { Btn, ConfirmDialog, HelpButton, useAction } from './ui';

export function PlayerScreen({ s, onlineIds, connection, onHelp }: {
  s: RoomState; onlineIds: Set<string>; connection: Connection; onHelp: () => void;
}) {
  const { session, room, players, roles, votes, me, myRole, isHost } = s;
  const { run, busy } = useAction();
  const [confirm, setConfirm] = useState<'cancel' | 'new' | null>(null);
  if (!session || !me) return null;

  const finished = session.status === 'finished';
  const phase = session.current_phase;
  const effective = players.filter((p) => p.id !== session.narrator_id);
  const showRoles = finished || myRole === 'ASSASSINO';
  const roleOf = showRoles ? (id: string) => roles.find((r) => r.player_id === id)?.role : undefined;
  const currentVotes = votes.filter((v) => v.round_number === session.current_round && v.voting_stage === session.voting_stage);
  const narrator = players.find((p) => p.id === session.narrator_id);

  return (
    <div className="min-h-dvh bg-gradient-to-b from-night-950 via-night-900 to-night-950 pb-10">
      {myRole && <RoleCard role={myRole} sessionId={session.id} dead={!me.is_alive} />}

      <header className="mx-auto flex max-w-2xl items-start gap-3 px-3 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="w-[8.5rem] shrink-0" aria-hidden /> {/* espaço do cartão fixo */}
        <div className="min-w-0 flex-1 pt-1">
          <p className="truncate text-xs text-silver-500">{room.name} · Narrador: {narrator?.display_name}</p>
          <p className="title-serif text-xl">{PHASE_LABEL[phase]}{session.current_round > 0 && phase !== 'FINALIZADA' ? ` · Rodada ${session.current_round}` : ''}</p>
          {phase === 'VOTACAO' && <p className="text-xs text-silver-400">Votação em andamento</p>}
          {phase === 'DESEMPATE' && <p className="text-xs text-amber-200">Votação de desempate</p>}
        </div>
        <HelpButton onClick={onHelp} className="mt-1" />
      </header>

      {connection === 'reconnecting' && (
        <div className="mx-auto mb-3 flex max-w-2xl items-center gap-2 px-4 text-xs text-amber-200" role="status"><WifiOff size={14} />Reconectando… o estado será restaurado.</div>
      )}

      <main className="mx-auto max-w-2xl space-y-4 px-4">
        {finished && session.winner && <WinnerBanner winner={session.winner} />}

        {!me.is_alive && !finished && phase !== 'NOITE' && (
          <div className="rounded-lg border border-silver-400/25 bg-night-900/70 p-3 text-center text-sm text-silver-400">Você foi eliminado. Continue acompanhando em silêncio.</div>
        )}

        {session.announcement && !finished && (phase === 'DIA' || phase === 'VOTACAO' || phase === 'DESEMPATE') && (
          <div className="panel flex items-start gap-3 p-4 animate-rise" role="status">
            <Sun className="mt-0.5 shrink-0 text-amber-200" size={20} />
            <p className="text-silver-100">{session.announcement}</p>
          </div>
        )}

        {phase === 'APRESENTACAO' && (
          <div className="panel p-5 text-center">
            <p className="title-serif text-lg">Conheça seu personagem</p>
            <p className="mt-1 text-sm text-silver-400">Não mostre sua tela a ninguém. O Narrador logo chamará a primeira noite.</p>
          </div>
        )}

        {phase === 'NOITE' && <NightPanel s={s} />}

        {phase === 'DIA' && !finished && (
          <div className="panel p-5 text-center">
            <p className="title-serif text-lg">A cidade acordou</p>
            <p className="mt-1 text-sm text-silver-400">{session.vote_done ? 'Aguardem o Narrador chamar a noite.' : 'Discutam. Quando o Narrador abrir a votação, defendam seus votos.'}</p>
          </div>
        )}

        {(phase === 'VOTACAO' || phase === 'DESEMPATE') && (
          <div className="panel flex items-center gap-3 p-4">
            <Gavel size={20} className="shrink-0 text-silver-300" />
            <p className="text-sm text-silver-300">
              {phase === 'DESEMPATE' ? 'Empate! Nova votação apenas entre os mais votados.' : 'Digam em voz alta em quem votam. O Narrador registra os votos abaixo.'}
            </p>
          </div>
        )}

        <DetectiveLog s={s} />

        <section aria-label="Jogadores">
          <h2 className="mb-2 text-sm font-medium text-silver-300">Jogadores ({effective.filter((p) => p.is_alive).length} vivos de {effective.length})</h2>
          <PlayerList players={effective} narratorId={null} hostUserId={undefined} roleOf={roleOf} votes={phase === 'VOTACAO' || phase === 'DESEMPATE' ? currentVotes : undefined}
            onlineIds={onlineIds} meId={me.id}
            highlight={phase === 'DESEMPATE' ? new Set(session.tiebreak_candidates) : undefined} />
        </section>

        {finished && (isHost ? (
          <Btn className="w-full !py-4" loading={busy === 'new'} onClick={() => setConfirm('new')}>Novo jogo</Btn>
        ) : (
          <p className="text-center text-sm text-silver-500">Aguarde o Narrador ou o Host iniciarem um novo jogo.</p>
        ))}

        {isHost && (
          <div className="space-y-2 rounded-lg border border-silver-400/15 p-3">
            <p className="text-xs text-silver-500">Administração (Host)</p>
            {!finished && <Btn variant="danger" className="w-full" loading={busy === 'cancel'} onClick={() => setConfirm('cancel')}>Cancelar partida</Btn>}
            <div className="grid grid-cols-2 gap-2">
              <RoleConfigButton room={room} playersCount={players.length} />
              <DeleteRoomButton roomId={room.id} roomName={room.name} />
            </div>
          </div>
        )}
      </main>

      <ConfirmDialog open={confirm === 'cancel'} title="Cancelar partida?" confirmLabel="Cancelar partida"
        text="A partida será encerrada para todos os participantes."
        onClose={() => setConfirm(null)} onConfirm={() => run('cancel', () => api.cancelGame(session.id))} />
      <ConfirmDialog open={confirm === 'new'} danger={false} title="Novo jogo?" confirmLabel="Sortear novo jogo"
        text="Uma nova sessão será criada, com novo sorteio de Narrador e de todas as classes."
        onClose={() => setConfirm(null)} onConfirm={() => run('new', () => api.newGame(room.id, session.id))} />
    </div>
  );
}
