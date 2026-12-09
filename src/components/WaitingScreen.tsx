import { useState } from 'react';
import { LogOut, Share2, Users, X } from 'lucide-react';
import { api } from '../lib/api';
import { Avatar } from '../lib/avatars';
import { countMessage } from '../lib/utils';
import type { RoomState } from '../types';
import { DeleteRoomButton } from './DeleteRoomButton';
import { PlayerList } from './PlayerList';
import { RoleConfigButton, RoleConfigPanel } from './RoleConfig';
import { ShareCard } from './ShareCard';
import { Btn, ConfirmDialog, Cover, HelpButton, Modal, useAction } from './ui';

/** Sala de espera. Antes do sorteio o Host encerra as entradas; depois, todos aguardam o Narrador. */
export function WaitingScreen({ s, onlineIds, onHelp, onLeave }: {
  s: RoomState; onlineIds: Set<string>; onHelp: () => void; onLeave: () => void;
}) {
  const { room, players, session, me, isHost } = s;
  const { run, busy } = useAction();
  const [share, setShare] = useState(false);
  const [confirmDraw, setConfirmDraw] = useState(false);
  const [kick, setKick] = useState<string | null>(null);

  const prepared = !!session && session.status === 'waiting';
  const cancelled = session?.status === 'cancelled';
  const finishedOrCancelled = session && (session.status === 'cancelled');
  const effectiveIfHostNarrates = players.length - 1;
  const problem = countMessage(effectiveIfHostNarrates);

  return (
    <Cover strong>
      <main className="mx-auto flex min-h-dvh max-w-2xl flex-col px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[48vw] md:pt-44">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="title-serif truncate text-2xl">{room.name}</h1>
            <p className="text-sm text-silver-400">Código <span className="font-serif tracking-[.25em] text-silver-100">{room.room_code}</span></p>
          </div>
          <div className="flex items-center gap-2">
            {isHost && !prepared && !session && (
              <button className="btn-ghost !px-3 !py-2" onClick={() => setShare(true)} aria-label="Compartilhar sala"><Share2 size={16} /></button>
            )}
            <HelpButton onClick={onHelp} />
          </div>
        </div>

        {me && (
          <div className="panel mb-4 flex items-center gap-3 p-3">
            <Avatar id={me.avatar} size={48} />
            <div>
              <p className="font-medium text-silver-100">{me.display_name}</p>
              <p className="text-xs text-silver-400">{isHost ? 'Host da sala' : 'Participante'}</p>
            </div>
          </div>
        )}

        {cancelled && (
          <div className="mb-4 rounded-lg border border-blood-500/50 bg-blood-600/15 p-3 text-sm text-red-100" role="alert">
            A partida foi cancelada.{isHost ? ' Você pode sortear uma nova partida abaixo.' : ' Aguarde o Host ou o Narrador iniciarem outra.'}
          </div>
        )}

        <div className="panel flex-1 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-medium text-silver-300"><Users size={16} />Participantes ({players.length})</h2>
            {prepared && <span className="text-xs text-emerald-300">Sorteio concluído</span>}
          </div>
          {isHost && !session ? (
            <ul className="grid gap-2 sm:grid-cols-2">
              {players.map((p) => (
                <li key={p.id} className="relative">
                  <PlayerList players={[p]} narratorId={null} hostUserId={room.host_user_id} onlineIds={onlineIds} meId={me?.id} />
                  {p.user_id !== room.host_user_id && (
                    <button className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-silver-500 hover:bg-blood-600/30 hover:text-red-200" aria-label={`Remover ${p.display_name}`} onClick={() => setKick(p.id)}><X size={16} /></button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <PlayerList players={players} narratorId={prepared ? room.current_narrator_id : null} hostUserId={room.host_user_id} onlineIds={onlineIds} meId={me?.id} />
          )}
        </div>

        {isHost && (!session || cancelled) && (
          <div className="panel mt-4 p-4">
            <h2 className="mb-3 text-sm font-medium text-silver-300">Configuração de classes</h2>
            <RoleConfigPanel room={room} playersCount={players.length} />
          </div>
        )}

        <div className="mt-5 space-y-3 text-center">
          {(!session || finishedOrCancelled) && (
            isHost ? (
              <>
                {problem && room.initial_narrator_mode === 'HOST' && <p className="text-sm text-silver-400">{problem}</p>}
                <Btn className="w-full !py-4" disabled={players.length < 7} loading={busy === 'draw'} onClick={() => setConfirmDraw(true)}>
                  Encerrar entradas e sortear
                </Btn>
                <p className="text-xs text-silver-500">
                  {room.initial_narrator_mode === 'HOST' ? 'Você será o Narrador.' : 'O Narrador será sorteado entre todos os participantes.'}
                  {' '}São necessários 7 a 25 participantes (6 a 24 jogadores efetivos, fora o Narrador).
                </p>
              </>
            ) : (
              <p className="animate-drift font-serif text-lg tracking-wide text-silver-200">AGUARDE O INÍCIO DA PARTIDA</p>
            )
          )}
          {prepared && (
            <p className="animate-drift font-serif text-lg tracking-wide text-silver-200">AGUARDE O INÍCIO DA PARTIDA</p>
          )}
          {isHost && session && prepared && (
            <p className="text-xs text-silver-500">O Narrador sorteado conduz a partida. Você pode cancelar ou refazer o sorteio, se precisar.</p>
          )}
          {isHost && session && prepared && (
            <RoleConfigButton room={room} playersCount={players.length} className="w-full" />
          )}
          {isHost && session && prepared && (
            <div className="grid grid-cols-2 gap-3">
              <Btn variant="ghost" loading={busy === 'redo'} onClick={() => run('redo', () => api.newGame(room.id, session.id), 'Novo sorteio feito.')}>Refazer sorteio</Btn>
              <Btn variant="danger" loading={busy === 'cancel'} onClick={() => run('cancel', () => api.cancelGame(session.id))}>Cancelar</Btn>
            </div>
          )}
          {isHost && <DeleteRoomButton roomId={room.id} roomName={room.name} className="w-full" />}
          {!isHost && !session && (
            <button className="inline-flex items-center gap-1 text-sm text-silver-500 hover:text-silver-200" onClick={onLeave}><LogOut size={14} />Sair da sala</button>
          )}
        </div>
      </main>

      <Modal open={share} onClose={() => setShare(false)} title="Convidar jogadores">
        <ShareCard code={room.room_code} token={room.invite_token} roomName={room.name} />
      </Modal>
      <ConfirmDialog open={confirmDraw} danger={false} title="Encerrar entradas e sortear?" confirmLabel="Sortear"
        text={`A sala será fechada com ${players.length} participantes. Depois do sorteio ninguém mais poderá entrar, e as classes não podem ser escolhidas ou trocadas.`}
        onClose={() => setConfirmDraw(false)} onConfirm={() => run('draw', () => (session ? api.newGame(room.id, session.id) : api.prepareGame(room.id)))} />
      <ConfirmDialog open={!!kick} title="Remover participante?" confirmLabel="Remover"
        text={`${players.find((p) => p.id === kick)?.display_name ?? 'O participante'} sairá da sala e poderá entrar de novo com o código.`}
        onClose={() => setKick(null)} onConfirm={() => kick ? run('kick', () => api.kickPlayer(room.id, kick)) : undefined} />
    </Cover>
  );
}
