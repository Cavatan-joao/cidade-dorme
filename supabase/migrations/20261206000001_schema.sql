-- CIDADE DORME — esquema base
-- Toda escrita acontece por funções SECURITY DEFINER (migração 3). O navegador só lê (RLS, migração 2).

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique,
  invite_token text not null unique,
  name text not null check (char_length(btrim(name)) between 2 and 40),
  host_user_id uuid not null,
  initial_narrator_mode text not null check (initial_narrator_mode in ('HOST','RANDOM')),
  current_narrator_id uuid,
  status text not null default 'lobby' check (status in ('lobby','active','closed')),
  created_at timestamptz not null default now()
);

create table public.players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null,
  display_name text not null check (char_length(btrim(display_name)) between 2 and 20),
  avatar text not null,
  is_alive boolean not null default true,
  connection_status text not null default 'online' check (connection_status in ('online','offline')),
  joined_at timestamptz not null default now(),
  unique (room_id, user_id)
);
create unique index players_room_name_uq on public.players (room_id, lower(btrim(display_name)));
create index players_room_idx on public.players (room_id);
create index players_user_idx on public.players (user_id);

alter table public.rooms
  add constraint rooms_narrator_fk foreign key (current_narrator_id) references public.players(id) on delete set null;

create table public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  session_number int not null,
  narrator_id uuid not null references public.players(id) on delete cascade,
  status text not null default 'waiting' check (status in ('waiting','active','finished','cancelled')),
  current_phase text not null default 'AGUARDANDO'
    check (current_phase in ('AGUARDANDO','APRESENTACAO','NOITE','DIA','VOTACAO','DESEMPATE','FINALIZADA')),
  night_step text check (night_step in ('DORMINDO','ASSASSINOS','MEDICO','DETETIVE')),
  current_round int not null default 0,
  voting_stage int not null default 1 check (voting_stage in (1,2)),
  tiebreak_candidates uuid[] not null default '{}',
  vote_done boolean not null default false,
  announcement text,
  winner text check (winner in ('CIDADE','ASSASSINOS')),
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  unique (room_id, session_number)
);
-- no máximo UMA sessão aberta por sala (proteção contra reinicializações concorrentes)
create unique index game_sessions_one_open_uq on public.game_sessions (room_id) where status in ('waiting','active');
create index game_sessions_room_idx on public.game_sessions (room_id, session_number desc);

create table public.player_roles (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.game_sessions(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  role text not null check (role in ('ASSASSINO','DETETIVE','MEDICO','CIDADAO')),
  unique (session_id, player_id)
);
create index player_roles_session_idx on public.player_roles (session_id);

create table public.night_actions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.game_sessions(id) on delete cascade,
  round_number int not null,
  player_id uuid not null references public.players(id) on delete cascade,
  action_type text not null check (action_type in ('KILL','PROTECT','INVESTIGATE')),
  target_player_id uuid not null references public.players(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (session_id, round_number, player_id)
);
create index night_actions_session_idx on public.night_actions (session_id, round_number);

create table public.investigation_results (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.game_sessions(id) on delete cascade,
  round_number int not null,
  detective_player_id uuid not null references public.players(id) on delete cascade,
  target_player_id uuid not null references public.players(id) on delete cascade,
  is_assassin boolean not null,
  created_at timestamptz not null default now(),
  unique (session_id, round_number, detective_player_id)
);

create table public.votes (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.game_sessions(id) on delete cascade,
  round_number int not null,
  voting_stage int not null check (voting_stage in (1,2)),
  target_player_id uuid not null references public.players(id) on delete cascade,
  vote_count int not null default 0 check (vote_count >= 0),
  unique (session_id, round_number, voting_stage, target_player_id)
);

create table public.game_events (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.game_sessions(id) on delete cascade,
  event_type text not null,
  event_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index game_events_session_idx on public.game_events (session_id, id);
-- ATENÇÃO: game_events é PÚBLICA para a sala. Nunca grave classes, proteções ou investigações aqui.
