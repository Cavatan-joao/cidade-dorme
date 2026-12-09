-- Recursos do Host: configuração de classes, apagar salas, limpeza automática e limite de salas.

alter table public.rooms
  add column config_expected int check (config_expected between 6 and 24),
  add column config_assassins int check (config_assassins >= 1),
  add column config_specials int check (config_specials >= 1),     -- detetives e médicos andam juntos (mesmo número)
  add column last_activity_at timestamptz not null default now();
create index rooms_activity_idx on public.rooms (last_activity_at);
create index rooms_host_idx on public.rooms (host_user_id);

-- Atividade da sala (usada na limpeza automática)
create or replace function public._touch_room() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    update public.rooms set last_activity_at = now() where id = old.room_id;
  else
    update public.rooms set last_activity_at = now() where id = new.room_id;
  end if;
  return null;
end $$;
create trigger game_sessions_touch after insert or update on public.game_sessions
  for each row execute function public._touch_room();
create trigger players_touch after insert or delete on public.players
  for each row execute function public._touch_room();

create or replace function public._cleanup_old_rooms() returns void
language sql security definer set search_path = public as $$
  delete from public.rooms where last_activity_at < now() - interval '24 hours';
$$;

-- Distribuição com ajuste do Host: nunca acima da tabela, nunca abaixo de 1; detetives = médicos
create or replace function public.role_counts_custom(n int, a_cfg int, s_cfg int)
returns table (assassins int, detectives int, doctors int, citizens int)
language plpgsql immutable set search_path = public as $$
declare t record; a int; s int;
begin
  select * into t from public.role_counts(n);   -- valida 6..24
  a := greatest(1, least(coalesce(a_cfg, t.assassins), t.assassins));
  s := greatest(1, least(coalesce(s_cfg, t.detectives), t.detectives));
  return query select a, s, s, n - a - 2 * s;
end $$;

create or replace function public.set_role_config(p_room uuid, p_expected int, p_assassins int, p_specials int)
returns void language plpgsql security definer set search_path = public as $$
declare r public.rooms%rowtype; t record;
begin
  select * into r from public.rooms where id = p_room for update;
  if not found then raise exception 'Sala não encontrada.'; end if;
  if r.host_user_id <> public._me() then raise exception 'Apenas o Host pode configurar as classes.'; end if;
  if p_expected is null or p_expected < 6 or p_expected > 24 then
    raise exception 'Informe de 6 a 24 jogadores efetivos esperados.';
  end if;
  select * into t from public.role_counts(p_expected);
  if p_assassins is not null and (p_assassins < 1 or p_assassins > t.assassins) then
    raise exception 'Assassinos: de 1 a % para % jogadores.', t.assassins, p_expected;
  end if;
  if p_specials is not null and (p_specials < 1 or p_specials > t.detectives) then
    raise exception 'Detetives e médicos: de 1 a % para % jogadores.', t.detectives, p_expected;
  end if;
  update public.rooms set config_expected = p_expected, config_assassins = p_assassins, config_specials = p_specials
   where id = p_room;
end $$;

-- Sorteio de sessão agora usa a configuração do Host (limitada pela tabela do número real de jogadores)
create or replace function public._create_session(p_room uuid, p_first boolean, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  r public.rooms%rowtype; v_narr uuid; v_total int; v_eff int; c record; v_sid uuid; v_num int; v_cnt int;
begin
  select * into r from public.rooms where id = p_room;
  select count(*) into v_total from public.players where room_id = p_room;
  v_eff := v_total - 1;
  select * into c from public.role_counts_custom(v_eff, r.config_assassins, r.config_specials);

  update public.game_sessions
     set status = 'cancelled', current_phase = 'FINALIZADA', ended_at = now()
   where room_id = p_room and status in ('waiting','active');

  if p_first and r.initial_narrator_mode = 'HOST' then
    select id into v_narr from public.players where room_id = p_room and user_id = r.host_user_id;
  else
    select id into v_narr from public.players where room_id = p_room order by gen_random_uuid() limit 1;
  end if;
  if v_narr is null then raise exception 'Não foi possível definir o Narrador.'; end if;

  select coalesce(max(session_number),0) + 1 into v_num from public.game_sessions where room_id = p_room;
  insert into public.game_sessions (room_id, session_number, narrator_id, status, current_phase, current_round)
  values (p_room, v_num, v_narr, 'waiting', 'AGUARDANDO', 0)
  returning id into v_sid;

  update public.players set is_alive = true where room_id = p_room;

  insert into public.player_roles (session_id, player_id, role)
  select v_sid, pl.id, rl.role
  from (select id, row_number() over (order by gen_random_uuid()) rn
          from public.players where room_id = p_room and id <> v_narr) pl
  join (select role, row_number() over (order by gen_random_uuid()) rn from (
          select 'ASSASSINO'::text as role from generate_series(1, c.assassins)
          union all select 'DETETIVE'::text from generate_series(1, c.detectives)
          union all select 'MEDICO'::text   from generate_series(1, c.doctors)
          union all select 'CIDADAO'::text  from generate_series(1, c.citizens)) base) rl
    on rl.rn = pl.rn;

  select count(*) into v_cnt from public.player_roles where session_id = v_sid;
  if v_cnt <> v_eff
     or (select count(*) from public.player_roles where session_id = v_sid and role = 'ASSASSINO') <> c.assassins
     or (select count(*) from public.player_roles where session_id = v_sid and role = 'DETETIVE') <> c.detectives
     or (select count(*) from public.player_roles where session_id = v_sid and role = 'MEDICO')   <> c.doctors
     or (select count(*) from public.player_roles where session_id = v_sid and role = 'CIDADAO')  <> c.citizens
  then raise exception 'Falha na verificação da distribuição de classes.'; end if;

  update public.rooms set current_narrator_id = v_narr, status = 'active' where id = p_room;
  insert into public.game_events (session_id, event_type, event_data)
  values (v_sid, 'SESSAO_CRIADA', jsonb_build_object('numero', v_num, 'motivo', p_reason));
  return v_sid;
end $$;

-- Criar sala: limpa salas antigas e limita salas por pessoa (identidade anônima do navegador)
create or replace function public.create_room(p_room_name text, p_name text, p_avatar text, p_mode text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._me(); v_room public.rooms%rowtype; n int;
begin
  perform public._cleanup_old_rooms();
  if p_mode not in ('HOST','RANDOM') then raise exception 'Modo de narrador inválido.'; end if;
  if char_length(btrim(coalesce(p_name,''))) < 2 then raise exception 'Informe um nome com pelo menos 2 caracteres.'; end if;
  if char_length(btrim(coalesce(p_room_name,''))) < 2 then raise exception 'Informe um nome para a sala.'; end if;
  select count(*) into n from public.rooms where host_user_id = v_uid;
  if n >= 5 then
    raise exception 'Você já tem 5 salas criadas. Apague uma em "Minhas salas" antes de criar outra.';
  end if;
  insert into public.rooms (room_code, invite_token, name, host_user_id, initial_narrator_mode)
  values (public._gen_room_code(), replace(gen_random_uuid()::text,'-',''), btrim(p_room_name), v_uid, p_mode)
  returning * into v_room;
  insert into public.players (room_id, user_id, display_name, avatar)
  values (v_room.id, v_uid, btrim(p_name), p_avatar);
  return jsonb_build_object('room_id', v_room.id, 'room_code', v_room.room_code, 'invite_token', v_room.invite_token);
end $$;

-- Apagar sala (somente o Host dono). Remove jogadores, partidas, votos e ações em cascata.
create or replace function public.delete_room(p_room uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.rooms where id = p_room and host_user_id = public._me();
  if not found then raise exception 'Sala não encontrada ou você não é o Host.'; end if;
end $$;

create or replace function public.my_rooms() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', r.id, 'name', r.name, 'room_code', r.room_code, 'status', r.status,
           'players', (select count(*) from public.players p where p.room_id = r.id),
           'created_at', r.created_at) order by r.created_at desc), '[]'::jsonb)
    from public.rooms r where r.host_user_id = auth.uid();
$$;

-- Privilégios das funções novas
revoke all on function public._touch_room(), public._cleanup_old_rooms(), public.role_counts_custom(int,int,int)
  from public, anon, authenticated;
revoke all on function public.set_role_config(uuid,int,int,int), public.delete_room(uuid), public.my_rooms()
  from public, anon;
grant execute on function public.set_role_config(uuid,int,int,int), public.delete_room(uuid), public.my_rooms()
  to authenticated;
