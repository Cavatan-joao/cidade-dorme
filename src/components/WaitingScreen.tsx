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
import { Btn, ConfirmDialog, HelpButton, Modal, Stage, useAction } from './ui';

/** Sala de espera. Antes do sorteio o Host encerra as entradas; depois, todos aguardam o Narrador.
 *  A página não rola: só o corpo do cartão (lista, configurações). Cabeçalho e ação principal ficam fixos. */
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
  const lobbyOpen = !session || cancelled;          // ainda dá para (re)fazer o sorteio
  const problem = countMessage(players.length - 1);

  const header = (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="title-serif truncate text-xl sm:text-2xl">{room.name}</h1>
        <p className="text-sm text-silver-400">Código <span className="font-serif tracking-[.25em] text-silver-100">{room.room_code}</span></p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {isHost && !session && (
          <button className="btn-ghost !px-3 !py-2" onClick={() => setShare(true)} aria-label="Compartilhar sala"><Share2 size={16} /></button>
        )}
        <HelpButton onClick={onHelp} />
      </div>
    </div>
  );

  const waitingMsg = <p className="animate-drift text-center font-serif text-lg tracking-wide text-silver-200">AGUARDE O INÍCIO DA PARTIDA</p>;

  const footer = lobbyOpen && isHost ? (
    <div className="space-y-2 text-center">
      <Btn className="w-full !py-3.5" disabled={players.length < 7} loading={busy === 'draw'} onClick={() => setConfirmDraw(true)}>
        Encerrar entradas e sortear
      </Btn>
      <p className="text-xs text-silver-500">
        {problem && room.initial_narrator_mode === 'HOST' ? problem : '7 a 25 participantes (6 a 24 jogadores efetivos, fora o Narrador).'}
      </p>
    </div>
  ) : waitingMsg;

  return (
    <Stage wide header={header} footer={footer}>
      <div className="space-y-4">
        {me && (
          <div className="flex items-center gap-3 rounded-lg border border-silver-400/15 bg-night-950/50 p-3">
            <Avatar id={me.avatar} size={44} />
            <div>
              <p className="font-medium text-silver-100">{me.display_name}</p>
              <p className="text-xs text-silver-400">{isHost ? 'Host da sala' : 'Participante'}</p>
            </div>
          </div>
        )}

        {cancelled && (
          <div className="rounded-lg border border-blood-500/50 bg-blood-600/15 p-3 text-sm text-red-100" role="alert">
            A partida foi cancelada.{isHost ? ' Você pode sortear uma nova partida abaixo.' : ' Aguarde o Host ou o Narrador iniciarem outra.'}
          </div>
        )}

        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-medium text-silver-300"><Users size={16} />Participantes ({players.length})</h2>
            {prepared && <span className="text-xs text-emerald-300">Sorteio concluído</span>}
          </div>
          {isHost && !session ? (
            <ul className="grid gap-2 sm:grid-cols-2">
              {players.map((p) => (
                <li key={p.id} className="relative">
                  <PlayerList single players={[p]} narratorId={null} hostUserId={room.host_user_id} onlineIds={onlineIds} meId={me?.id} />
                  {p.user_id !== room.host_user_id && (
                    <button className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-silver-500 hover:bg-blood-600/30 hover:text-red-200" aria-label={`Remover ${p.display_name}`} onClick={() => setKick(p.id)}><X size={16} /></button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <PlayerList players={players} narratorId={prepared ? room.current_narrator_id : null} hostUserId={room.host_user_id} onlineIds={onlineIds} meId={me?.id} />
          )}
        </section>

        {isHost && lobbyOpen && (
          <section className="rounded-lg border border-silver-400/15 bg-night-950/40 p-4">
            <h2 className="mb-3 text-sm font-medium text-silver-300">Configuração de classes</h2>
            <RoleConfigPanel room={room} playersCount={players.length} />
          </section>
        )}

        {isHost && prepared && session && (
          <section className="space-y-3">
            <p className="text-center text-xs text-silver-500">O Narrador sorteado conduz a partida. Você pode cancelar ou refazer o sorteio, se precisar.</p>
            <RoleConfigButton room={room} playersCount={players.length} className="w-full" />
            <div className="grid grid-cols-2 gap-3">
              <Btn variant="ghost" loading={busy === 'redo'} onClick={() => run('redo', () => api.newGame(room.id, session.id), 'Novo sorteio feito.')}>Refazer sorteio</Btn>
              <Btn variant="danger" loading={busy === 'cancel'} onClick={() => run('cancel', () => api.cancelGame(session.id))}>Cancelar</Btn>
            </div>
          </section>
        )}

        {isHost && <DeleteRoomButton roomId={room.id} roomName={room.name} className="w-full" />}
        {!isHost && !session && (
          <div className="text-center">
            <button className="inline-flex items-center gap-1 text-sm text-silver-500 hover:text-silver-200" onClick={onLeave}><LogOut size={14} />Sair da sala</button>
          </div>
        )}
      </div>

      <Modal open={share} onClose={() => setShare(false)} title="Convidar jogadores">
        <ShareCard code={room.room_code} token={room.invite_token} roomName={room.name} />
      </Modal>
      <ConfirmDialog open={confirmDraw} danger={false} title="Encerrar entradas e sortear?" confirmLabel="Sortear"
        text={`A sala será fechada com ${players.length} participantes. Depois do sorteio ninguém mais poderá entrar, e as classes não podem ser escolhidas ou trocadas.`}
        onClose={() => setConfirmDraw(false)} onConfirm={() => run('draw', () => (session ? api.newGame(room.id, session.id) : api.prepareGame(room.id)))} />
      <ConfirmDialog open={!!kick} title="Remover participante?" confirmLabel="Remover"
        text={`${players.find((p) => p.id === kick)?.display_name ?? 'O participante'} sairá da sala e poderá entrar de novo com o código.`}
        onClose={() => setKick(null)} onConfirm={() => kick ? run('kick', () => api.kickPlayer(room.id, kick)) : undefined} />
    </Stage>
  );
}
