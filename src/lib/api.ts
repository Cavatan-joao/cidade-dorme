import { supabase } from './supabase';

/** Traduz erros do Postgres/PostgREST para mensagens legíveis. */
export function errorMessage(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e);
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Sem conexão com o servidor. Verifique sua internet.';
  if (/JWT|not authenticated|28000/i.test(m)) return 'Sua sessão expirou. Recarregue a página.';
  return m;
}

async function rpc<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(errorMessage(error));
  return data as T;
}

export interface RoomLookup {
  found: boolean;
  room_id?: string;
  name?: string;
  status?: 'lobby' | 'active' | 'closed';
  players?: number;
  full?: boolean;
  already_member?: boolean;
}

export interface MyRoom { id: string; name: string; room_code: string; status: string; players: number; created_at: string }

export const api = {
  createRoom: (roomName: string, name: string, avatar: string, mode: 'HOST' | 'RANDOM') =>
    rpc<{ room_id: string; room_code: string; invite_token: string }>('create_room', {
      p_room_name: roomName, p_name: name, p_avatar: avatar, p_mode: mode,
    }),
  lookupRoom: (code: string | null, token: string | null) => rpc<RoomLookup>('lookup_room', { p_code: code, p_token: token }),
  joinRoom: (code: string | null, token: string | null, name: string, avatar: string) =>
    rpc<string>('join_room', { p_code: code, p_token: token, p_name: name, p_avatar: avatar }),
  leaveRoom: (room: string) => rpc('leave_room', { p_room: room }),
  kickPlayer: (room: string, player: string) => rpc('kick_player', { p_room: room, p_player: player }),
  touchPresence: (room: string, online: boolean) => rpc('touch_presence', { p_room: room, p_online: online }),
  setRoleConfig: (room: string, expected: number, assassins: number | null, specials: number | null) =>
    rpc('set_role_config', { p_room: room, p_expected: expected, p_assassins: assassins, p_specials: specials }),
  deleteRoom: (room: string) => rpc('delete_room', { p_room: room }),
  myRooms: () => rpc<MyRoom[]>('my_rooms', {}),
  prepareGame: (room: string) => rpc<string>('prepare_game', { p_room: room }),
  newGame: (room: string, expected: string) => rpc<string>('new_game', { p_room: room, p_expected: expected }),
  changeNarrator: (room: string, expected: string) => rpc<string>('change_narrator', { p_room: room, p_expected: expected }),
  startGame: (session: string) => rpc('start_game', { p_session: session }),
  advance: (session: string, phase: string, step: string | null) =>
    rpc('advance', { p_session: session, p_from_phase: phase, p_from_step: step }),
  nightAction: (session: string, target: string) => rpc('submit_night_action', { p_session: session, p_target: target }),
  startVoting: (session: string) => rpc('start_voting', { p_session: session }),
  adjustVote: (session: string, target: string, delta: 1 | -1) =>
    rpc('adjust_vote', { p_session: session, p_target: target, p_delta: delta }),
  closeVote: (session: string) => rpc('close_vote', { p_session: session }),
  setAlive: (session: string, player: string, alive: boolean) =>
    rpc('set_alive', { p_session: session, p_player: player, p_alive: alive }),
  cancelGame: (session: string) => rpc('cancel_game', { p_session: session }),
};
