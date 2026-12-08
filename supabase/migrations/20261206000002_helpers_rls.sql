-- Funções auxiliares usadas pelas políticas RLS (SECURITY DEFINER evita recursão de políticas)

create or replace function public.is_room_member(p_room uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.players where room_id = p_room and user_id = auth.uid());
$$;

create or replace function public.session_room(p_session uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select room_id from public.game_sessions where id = p_session;
$$;

create or replace function public.is_own_player(p_player uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.players where id = p_player and user_id = auth.uid());
$$;

create or replace function public.is_session_narrator(p_session uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.game_sessions gs
    join public.players p on p.id = gs.narrator_id
    where gs.id = p_session and p.user_id = auth.uid());
$$;

create or replace function public.my_session_role(p_session uuid) returns text
language sql stable security definer set search_path = public as $$
  select pr.role from public.player_roles pr
  join public.players p on p.id = pr.player_id
  where pr.session_id = p_session and p.user_id = auth.uid();
$$;

create or replace function public.session_is_finished(p_session uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.game_sessions where id = p_session and status = 'finished');
$$;

alter table public.rooms                 enable row level security;
alter table public.players               enable row level security;
alter table public.game_sessions         enable row level security;
alter table public.player_roles          enable row level security;
alter table public.night_actions         enable row level security;
alter table public.investigation_results enable row level security;
alter table public.votes                 enable row level security;
alter table public.game_events           enable row level security;

-- Informação pública da sala: apenas membros
create policy rooms_select on public.rooms for select to authenticated
  using (public.is_room_member(id));
create policy players_select on public.players for select to authenticated
  using (public.is_room_member(room_id));
create policy sessions_select on public.game_sessions for select to authenticated
  using (public.is_room_member(room_id));
create policy votes_select on public.votes for select to authenticated
  using (public.is_room_member(public.session_room(session_id)));
create policy events_select on public.game_events for select to authenticated
  using (public.is_room_member(public.session_room(session_id)));

-- Classes: o próprio jogador, o Narrador da sessão, assassinos entre si e todos após o fim da partida.
-- O Host NÃO ganha acesso por ser Host.
create policy roles_select on public.player_roles for select to authenticated
  using (
    public.is_room_member(public.session_room(session_id))
    and (
      public.is_own_player(player_id)
      or public.is_session_narrator(session_id)
      or public.session_is_finished(session_id)
      or (role = 'ASSASSINO' and public.my_session_role(session_id) = 'ASSASSINO')
    )
  );

-- Ações noturnas: a própria, as do Narrador e a escolha de vítima visível entre assassinos
create policy night_actions_select on public.night_actions for select to authenticated
  using (
    public.is_room_member(public.session_room(session_id))
    and (
      public.is_own_player(player_id)
      or public.is_session_narrator(session_id)
      or (action_type = 'KILL' and public.my_session_role(session_id) = 'ASSASSINO')
    )
  );

-- Investigações: somente o detetive que investigou (e o Narrador)
create policy investigations_select on public.investigation_results for select to authenticated
  using (
    public.is_own_player(detective_player_id)
    or public.is_session_narrator(session_id)
  );

-- Nenhuma política de INSERT/UPDATE/DELETE: o cliente nunca escreve direto nas tabelas.
