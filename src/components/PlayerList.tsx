import { Crown, Eye } from 'lucide-react';
import { Avatar } from '../lib/avatars';
import { ROLE_INFO } from '../lib/utils';
import type { Player, Role, Vote } from '../types';

/** Lista pública. `roleOf` só traz classes que o servidor liberou para quem está vendo. */
export function PlayerList({ players, narratorId, hostUserId, roleOf, votes, onlineIds, meId, highlight, single }: {
  players: Player[]; narratorId: string | null; hostUserId?: string;
  roleOf?: (id: string) => Role | undefined; votes?: Vote[]; onlineIds?: Set<string>; meId?: string; highlight?: Set<string>; single?: boolean;
}) {
  return (
    <ul className={`grid gap-2 ${single ? '' : 'sm:grid-cols-2'}`}>
      {players.map((p) => {
        const isNarr = p.id === narratorId;
        const role = roleOf?.(p.id);
        const v = votes?.find((x) => x.target_player_id === p.id)?.vote_count ?? 0;
        const online = onlineIds ? onlineIds.has(p.user_id) : p.connection_status === 'online';
        return (
          <li key={p.id} className={`flex items-center gap-3 rounded-lg border px-3 py-2 transition-colors duration-500 ${
            highlight?.has(p.id) ? 'border-blood-500/70 bg-blood-600/15' : 'border-silver-400/15 bg-night-900/70'} ${p.is_alive || isNarr ? '' : 'opacity-70'}`}>
            <span className="relative">
              <Avatar id={p.avatar} alive={p.is_alive || isNarr} size={40} />
              <span title={online ? 'Conectado' : 'Desconectado'} className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-night-900 ${online ? 'bg-emerald-400' : 'bg-silver-500'}`} />
            </span>
            <span className="min-w-0 flex-1">
              <span className={`flex items-center gap-1 truncate text-sm font-medium ${p.is_alive || isNarr ? 'text-silver-100' : 'text-silver-400 line-through decoration-silver-500/60'}`}>
                {p.display_name}{p.id === meId && <span className="text-xs font-normal text-silver-500">(você)</span>}
                {hostUserId === p.user_id && <Crown size={12} className="shrink-0 text-amber-300" aria-label="Host" />}
              </span>
              <span className="flex items-center gap-2 text-xs">
                {isNarr
                  ? <span className="inline-flex items-center gap-1 text-sky-300"><Eye size={12} />Narrador</span>
                  : <span className={p.is_alive ? 'text-emerald-300' : 'text-silver-500'}>{p.is_alive ? 'Vivo' : 'Eliminado'}</span>}
                {role && !isNarr && <span className="text-silver-300">· {ROLE_INFO[role].name}</span>}
              </span>
            </span>
            {v > 0 && <span className="rounded-full bg-silver-100 px-2 py-0.5 text-xs font-semibold text-night-950" aria-label={`${v} votos`}>{v}</span>}
          </li>
        );
      })}
    </ul>
  );
}
