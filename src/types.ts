export type Role = 'ASSASSINO' | 'DETETIVE' | 'MEDICO' | 'CIDADAO';
export type Phase = 'AGUARDANDO' | 'APRESENTACAO' | 'NOITE' | 'DIA' | 'VOTACAO' | 'DESEMPATE' | 'FINALIZADA';
export type NightStep = 'DORMINDO' | 'ASSASSINOS' | 'MEDICO' | 'DETETIVE';

export interface Room {
  id: string;
  room_code: string;
  invite_token: string;
  name: string;
  host_user_id: string;
  initial_narrator_mode: 'HOST' | 'RANDOM';
  current_narrator_id: string | null;
  status: 'lobby' | 'active' | 'closed';
  config_expected: number | null;
  config_assassins: number | null;
  config_specials: number | null;
  created_at: string;
}

export interface Player {
  id: string;
  room_id: string;
  user_id: string;
  display_name: string;
  avatar: string;
  is_alive: boolean;
  connection_status: 'online' | 'offline';
  joined_at: string;
}

export interface GameSession {
  id: string;
  room_id: string;
  session_number: number;
  narrator_id: string;
  status: 'waiting' | 'active' | 'finished' | 'cancelled';
  current_phase: Phase;
  night_step: NightStep | null;
  current_round: number;
  voting_stage: 1 | 2;
  tiebreak_candidates: string[];
  vote_done: boolean;
  announcement: string | null;
  winner: 'CIDADE' | 'ASSASSINOS' | null;
  started_at: string | null;
  ended_at: string | null;
}

export interface PlayerRole { id: string; session_id: string; player_id: string; role: Role }
export interface NightAction {
  id: string; session_id: string; round_number: number; player_id: string;
  action_type: 'KILL' | 'PROTECT' | 'INVESTIGATE'; target_player_id: string;
}
export interface Investigation {
  id: string; session_id: string; round_number: number; detective_player_id: string;
  target_player_id: string; is_assassin: boolean;
}
export interface Vote {
  id: string; session_id: string; round_number: number; voting_stage: number;
  target_player_id: string; vote_count: number;
}

export interface RoomState {
  room: Room;
  players: Player[];
  session: GameSession | null;
  roles: PlayerRole[];
  nightActions: NightAction[];
  investigations: Investigation[];
  votes: Vote[];
  me: Player | null;
  myRole: Role | null;
  isHost: boolean;
  isNarrator: boolean;
}
