-- CIDADE DORME — lógica do jogo (toda escrita passa por aqui, validada no servidor)

create or replace function public._me() returns uuid
language plpgsql stable set search_path = public as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Sessão inválida. Recarregue a página.' using errcode = '28000'; end if;
  return u;
end $$;

-- Tabela de distribuição de classes ---------------------------------------
create or replace function public.role_counts(n int)
returns table (assassins int, detectives int, doctors int, citizens int)
language plpgsql immutable set search_path = public as $$
declare a int; d int; m int;
begin
  if n < 6 then
    raise exception 'São necessários pelo menos 6 jogadores efetivos (sem contar o Narrador). Há apenas %.', greatest(n,0);
  elsif n > 24 then
    raise exception 'O máximo é de 24 jogadores efetivos (sem contar o Narrador). Há %.', n;
  end if;
  if n <= 7 then a := 1; d := 1; m := 1;
  elsif n <= 10 then a := 2; d := 1; m := 1;
  elsif n <= 16 then a := 3; d := 2; m := 2;
  elsif n <= 20 then a := 4; d := 2; m := 2;
  else a := 5; d := 3; m := 3;
  end if;
  return query select a, d, m, n - a - d - m;
end $$;

-- Código curto da sala (sem caracteres ambíguos) ---------------------------
create or replace function public._gen_room_code() returns text
language plpgsql volatile set search_path = public as $$
declare alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; code text; i int; tries int := 0;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.rooms where room_code = code);
    tries := tries + 1;
    if tries > 20 then raise exception 'Não foi possível gerar um código de sala. Tente novamente.'; end if;
  end loop;
  return code;
end $$;

-- Salas --------------------------------------------------------------------
create or replace function public.create_room(p_room_name text, p_name text, p_avatar text, p_mode text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._me(); v_room public.rooms%rowtype;
begin
  if p_mode not in ('HOST','RANDOM') then raise exception 'Modo de narrador inválido.'; end if;
  if char_length(btrim(coalesce(p_name,''))) < 2 then raise exception 'Informe um nome com pelo menos 2 caracteres.'; end if;
  if char_length(btrim(coalesce(p_room_name,''))) < 2 then raise exception 'Informe um nome para a sala.'; end if;
  insert into public.rooms (room_code, invite_token, name, host_user_id, initial_narrator_mode)
  values (public._gen_room_code(), replace(gen_random_uuid()::text,'-',''), btrim(p_room_name), v_uid, p_mode)
  returning * into v_room;
  insert into public.players (room_id, user_id, display_name, avatar)
  values (v_room.id, v_uid, btrim(p_name), p_avatar);
  return jsonb_build_object('room_id', v_room.id, 'room_code', v_room.room_code, 'invite_token', v_room.invite_token);
end $$;

-- Consulta pública mínima (não expõe o token nem dados de jogadores)
create or replace function public.lookup_room(p_code text, p_token text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.rooms%rowtype; n int; mine boolean;
begin
  perform public._me();
  select * into r from public.rooms
   where (p_token is not null and p_token <> '' and invite_token = p_token)
      or (p_code is not null and p_code <> '' and room_code = upper(btrim(p_code)))
   limit 1;
  if not found then return jsonb_build_object('found', false); end if;
  select count(*) into n from public.players where room_id = r.id;
  mine := exists (select 1 from public.players where room_id = r.id and user_id = auth.uid());
  return jsonb_build_object('found', true, 'room_id', r.id, 'name', r.name, 'status', r.status,
                            'players', n, 'full', n >= 25, 'already_member', mine);
end $$;

create or replace function public.join_room(p_code text, p_token text, p_name text, p_avatar text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._me(); r public.rooms%rowtype; n int;
begin
  select * into r from public.rooms
   where (p_token is not null and p_token <> '' and invite_token = p_token)
      or (p_code is not null and p_code <> '' and room_code = upper(btrim(p_code)))
   limit 1 for update;
  if not found then raise exception 'Sala não encontrada. Confira o código.'; end if;
  -- quem já está na sala apenas volta (reconexão)
  if exists (select 1 from public.players where room_id = r.id and user_id = v_uid) then
    update public.players set connection_status = 'online' where room_id = r.id and user_id = v_uid;
    return r.id;
  end if;
  if r.status <> 'lobby' then raise exception 'A partida já começou. Não é possível entrar agora.'; end if;
  select count(*) into n from public.players where room_id = r.id;
  if n >= 25 then raise exception 'A sala está cheia (máximo de 25 participantes).'; end if;
  if char_length(btrim(coalesce(p_name,''))) < 2 then raise exception 'Informe um nome com pelo menos 2 caracteres.'; end if;
  begin
    insert into public.players (room_id, user_id, display_name, avatar) values (r.id, v_uid, btrim(p_name), p_avatar);
  exception when unique_violation then
    raise exception 'Já existe um participante com esse nome nesta sala. Escolha outro.';
  end;
  return r.id;
end $$;

create or replace function public.leave_room(p_room uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.rooms%rowtype;
begin
  select * into r from public.rooms where id = p_room for update;
  if not found then return; end if;
  if r.host_user_id = public._me() then raise exception 'O Host não pode sair da sala. Cancele a partida se quiser encerrar.'; end if;
  if r.status = 'lobby' then
    delete from public.players where room_id = p_room and user_id = auth.uid();
  else
    update public.players set connection_status = 'offline' where room_id = p_room and user_id = auth.uid();
  end if;
end $$;

create or replace function public.kick_player(p_room uuid, p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.rooms%rowtype;
begin
  select * into r from public.rooms where id = p_room for update;
  if not found then raise exception 'Sala não encontrada.'; end if;
  if r.host_user_id <> public._me() then raise exception 'Apenas o Host pode remover participantes.'; end if;
  if r.status <> 'lobby' then raise exception 'Só é possível remover participantes antes do sorteio.'; end if;
  if exists (select 1 from public.players where id = p_player and user_id = r.host_user_id) then
    raise exception 'O Host não pode ser removido.';
  end if;
  delete from public.players where id = p_player and room_id = p_room;
end $$;

create or replace function public.touch_presence(p_room uuid, p_online boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.players
     set connection_status = case when p_online then 'online' else 'offline' end
   where room_id = p_room and user_id = public._me()
     and connection_status <> case when p_online then 'online' else 'offline' end;
end $$;

-- Criação de sessão: sorteio de Narrador + classes (operação atômica) -------
create or replace function public._create_session(p_room uuid, p_first boolean, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  r public.rooms%rowtype; v_narr uuid; v_total int; v_eff int; c record; v_sid uuid; v_num int; v_cnt int;
begin
  select * into r from public.rooms where id = p_room;
  select count(*) into v_total from public.players where room_id = p_room;
  v_eff := v_total - 1;
  select * into c from public.role_counts(v_eff);   -- lança erro se a quantidade for inválida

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

  -- verificações finais da distribuição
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

-- Primeira partida da sala (somente Host). Idempotente.
create or replace function public.prepare_game(p_room uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare r public.rooms%rowtype; v uuid;
begin
  select * into r from public.rooms where id = p_room for update;
  if not found then raise exception 'Sala não encontrada.'; end if;
  if r.host_user_id <> public._me() then raise exception 'Apenas o Host pode encerrar as entradas e sortear.'; end if;
  select id into v from public.game_sessions where room_id = p_room order by session_number desc limit 1;
  if v is not null then return v; end if;   -- o sorteio inicial só acontece uma vez
  return public._create_session(p_room, true, 'INICIAL');
end $$;

-- NOVO JOGO / TROCAR NARRADOR: ambos refazem Narrador e classes.
-- p_expected = sessão que o usuário estava vendo; se já mudou, é um clique duplicado (não faz nada).
create or replace function public._restart(p_room uuid, p_expected uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare r public.rooms%rowtype; v_cur uuid; v_narr_user uuid;
begin
  select * into r from public.rooms where id = p_room for update;   -- serializa reinícios da sala
  if not found then raise exception 'Sala não encontrada.'; end if;
  select gs.id, p.user_id into v_cur, v_narr_user
    from public.game_sessions gs join public.players p on p.id = gs.narrator_id
   where gs.room_id = p_room order by gs.session_number desc limit 1;
  if v_cur is null then raise exception 'Nenhuma partida foi preparada ainda.'; end if;
  if r.host_user_id <> public._me() and v_narr_user <> auth.uid() then
    raise exception 'Apenas o Narrador ou o Host podem reiniciar a partida.';
  end if;
  if p_expected is not null and p_expected <> v_cur then return v_cur; end if;
  return public._create_session(p_room, false, p_reason);
end $$;

create or replace function public.new_game(p_room uuid, p_expected uuid) returns uuid
language sql security definer set search_path = public as $$ select public._restart(p_room, p_expected, 'NOVO_JOGO'); $$;
create or replace function public.change_narrator(p_room uuid, p_expected uuid) returns uuid
language sql security definer set search_path = public as $$ select public._restart(p_room, p_expected, 'TROCAR_NARRADOR'); $$;

-- Utilitários internos --------------------------------------------------------
create or replace function public._lock_session(p_session uuid, p_need_narrator boolean default true)
returns public.game_sessions language plpgsql security definer set search_path = public as $$
declare s public.game_sessions%rowtype;
begin
  select * into s from public.game_sessions where id = p_session for update;
  if not found then raise exception 'Partida não encontrada.'; end if;
  if p_need_narrator and not exists (select 1 from public.players where id = s.narrator_id and user_id = public._me()) then
    raise exception 'Apenas o Narrador pode executar esta ação.';
  end if;
  return s;
end $$;

create or replace function public._event(p_session uuid, p_type text, p_data jsonb default '{}'::jsonb) returns void
language sql security definer set search_path = public as $$
  insert into public.game_events (session_id, event_type, event_data) values (p_session, p_type, p_data);
$$;

create or replace function public._check_winner(p_session uuid) returns text
language plpgsql security definer set search_path = public as $$
declare a int; o int;
begin
  select count(*) filter (where r.role = 'ASSASSINO'), count(*) filter (where r.role <> 'ASSASSINO')
    into a, o
    from public.player_roles r join public.players p on p.id = r.player_id
   where r.session_id = p_session and p.is_alive;
  if a = 0 then return 'CIDADE'; end if;
  if a >= o then return 'ASSASSINOS'; end if;
  return null;
end $$;

create or replace function public._finish(p_session uuid, p_winner text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.game_sessions
     set status = 'finished', current_phase = 'FINALIZADA', night_step = null,
         winner = p_winner, ended_at = now(), tiebreak_candidates = '{}'
   where id = p_session;
  perform public._event(p_session, 'VITORIA', jsonb_build_object('vencedor', p_winner));
end $$;

-- Narrador: iniciar partida -------------------------------------------------
create or replace function public.start_game(p_session uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s public.game_sessions; n int;
begin
  s := public._lock_session(p_session);
  if s.status = 'active' then return; end if;
  if s.status <> 'waiting' then raise exception 'Esta partida não pode mais ser iniciada.'; end if;
  select count(*) into n from public.player_roles where session_id = s.id;
  perform public.role_counts(n);
  update public.game_sessions set status = 'active', current_phase = 'APRESENTACAO', started_at = now() where id = s.id;
  perform public._event(s.id, 'PARTIDA_INICIADA');
end $$;

-- Resolução da noite ----------------------------------------------------------
create or replace function public._resolve_night(p_session uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s public.game_sessions; v_kill uuid; v_prot uuid; v_ann text; v_elim uuid; v_name text; w text;
begin
  select * into s from public.game_sessions where id = p_session;
  -- vítima: alvo mais votado entre assassinos vivos; empate ou ausência => ninguém
  with votes_k as (
    select na.target_player_id t, count(*) c
      from public.night_actions na
      join public.player_roles pr on pr.session_id = na.session_id and pr.player_id = na.player_id and pr.role = 'ASSASSINO'
      join public.players p on p.id = na.player_id and p.is_alive
     where na.session_id = s.id and na.round_number = s.current_round and na.action_type = 'KILL'
     group by na.target_player_id
  ), ranked as (select t, c, rank() over (order by c desc) rk from votes_k)
  select (array_agg(t))[1] into v_kill from ranked where rk = 1 having count(*) = 1;

  select na.target_player_id into v_prot
    from public.night_actions na
    join public.players p on p.id = na.player_id and p.is_alive
   where na.session_id = s.id and na.round_number = s.current_round and na.action_type = 'PROTECT'
   limit 1;

  if v_kill is null then
    v_ann := 'A noite terminou sem vítimas.';
  elsif v_kill = v_prot then
    v_ann := 'Ninguém foi eliminado esta noite.';
  else
    v_elim := v_kill;
    update public.players set is_alive = false where id = v_elim returning display_name into v_name;
    v_ann := v_name || ' foi eliminado(a) durante a noite.';
  end if;

  update public.game_sessions
     set current_phase = 'DIA', night_step = null, vote_done = false, announcement = v_ann
   where id = s.id;
  perform public._event(s.id, 'RESULTADO_NOITE', jsonb_build_object('eliminado', v_elim, 'rodada', s.current_round));
  w := public._check_winner(s.id);
  if w is not null then perform public._finish(s.id, w); end if;
end $$;

-- Narrador: avançar fase/etapa (p_from_* protege contra cliques duplicados) -------
create or replace function public.advance(p_session uuid, p_from_phase text, p_from_step text default null) returns void
language plpgsql security definer set search_path = public as $$
declare s public.game_sessions;
begin
  s := public._lock_session(p_session);
  if s.status <> 'active' then raise exception 'A partida não está em andamento.'; end if;
  if s.current_phase <> p_from_phase
     or (s.current_phase = 'NOITE' and s.night_step is distinct from p_from_step) then
    return;
  end if;

  if s.current_phase = 'APRESENTACAO' then
    update public.game_sessions set current_phase = 'NOITE', night_step = 'DORMINDO', current_round = 1, announcement = null where id = s.id;
  elsif s.current_phase = 'NOITE' then
    if s.night_step = 'DORMINDO' then
      update public.game_sessions set night_step = 'ASSASSINOS' where id = s.id;
    elsif s.night_step = 'ASSASSINOS' then
      update public.game_sessions set night_step = 'MEDICO' where id = s.id;
    elsif s.night_step = 'MEDICO' then
      update public.game_sessions set night_step = 'DETETIVE' where id = s.id;
    else
      perform public._resolve_night(s.id);
    end if;
  elsif s.current_phase = 'DIA' then
    if not s.vote_done then raise exception 'Realize a votação antes de iniciar a noite.'; end if;
    update public.game_sessions
       set current_phase = 'NOITE', night_step = 'DORMINDO', current_round = s.current_round + 1,
           vote_done = false, announcement = null, voting_stage = 1, tiebreak_candidates = '{}'
     where id = s.id;
  else
    raise exception 'Esta fase não pode ser avançada por aqui.';
  end if;
  perform public._event(s.id, 'FASE', jsonb_build_object('de', p_from_phase));
end $$;

-- Ações noturnas dos jogadores -----------------------------------------------------
create or replace function public.submit_night_action(p_session uuid, p_target uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  s public.game_sessions%rowtype; me public.players%rowtype; my_role text;
  v_t_alive boolean; v_t_role text; v_prev uuid;
begin
  select * into s from public.game_sessions where id = p_session for update;
  if not found then raise exception 'Partida não encontrada.'; end if;
  if s.status <> 'active' or s.current_phase <> 'NOITE' then raise exception 'Não é noite.'; end if;
  select * into me from public.players where room_id = s.room_id and user_id = public._me();
  if not found then raise exception 'Você não participa desta sala.'; end if;
  select role into my_role from public.player_roles where session_id = s.id and player_id = me.id;
  if my_role is null then raise exception 'O Narrador não possui ações noturnas.'; end if;
  if not me.is_alive then raise exception 'Jogadores eliminados não podem agir.'; end if;
  select p.is_alive, pr.role into v_t_alive, v_t_role
    from public.players p join public.player_roles pr on pr.player_id = p.id and pr.session_id = s.id
   where p.id = p_target and p.room_id = s.room_id;
  if v_t_role is null or not coalesce(v_t_alive, false) then raise exception 'Alvo inválido.'; end if;

  if my_role = 'ASSASSINO' then
    if s.night_step <> 'ASSASSINOS' then raise exception 'Ainda não é a vez dos assassinos.'; end if;
    if v_t_role = 'ASSASSINO' then raise exception 'Assassinos não podem escolher outro assassino como vítima.'; end if;
    insert into public.night_actions (session_id, round_number, player_id, action_type, target_player_id)
    values (s.id, s.current_round, me.id, 'KILL', p_target)
    on conflict (session_id, round_number, player_id) do update set target_player_id = excluded.target_player_id, created_at = now();
  elsif my_role = 'MEDICO' then
    if s.night_step <> 'MEDICO' then raise exception 'Ainda não é a vez do médico.'; end if;
    select target_player_id into v_prev from public.night_actions
     where session_id = s.id and round_number = s.current_round - 1 and player_id = me.id and action_type = 'PROTECT';
    if v_prev is not null and v_prev = p_target then
      raise exception 'Você não pode proteger a mesma pessoa em noites consecutivas.';
    end if;
    insert into public.night_actions (session_id, round_number, player_id, action_type, target_player_id)
    values (s.id, s.current_round, me.id, 'PROTECT', p_target)
    on conflict (session_id, round_number, player_id) do update set target_player_id = excluded.target_player_id, created_at = now();
  elsif my_role = 'DETETIVE' then
    if s.night_step <> 'DETETIVE' then raise exception 'Ainda não é a vez do detetive.'; end if;
    if p_target = me.id then raise exception 'Você não pode investigar a si mesmo.'; end if;
    if exists (select 1 from public.night_actions where session_id = s.id and round_number = s.current_round and player_id = me.id) then
      raise exception 'Você já investigou nesta noite.';
    end if;
    insert into public.night_actions (session_id, round_number, player_id, action_type, target_player_id)
    values (s.id, s.current_round, me.id, 'INVESTIGATE', p_target);
    insert into public.investigation_results (session_id, round_number, detective_player_id, target_player_id, is_assassin)
    values (s.id, s.current_round, me.id, p_target, v_t_role = 'ASSASSINO');
  else
    raise exception 'Seu personagem não possui ação noturna.';
  end if;
end $$;

-- Votação ------------------------------------------------------------------------------
create or replace function public.start_voting(p_session uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s public.game_sessions;
begin
  s := public._lock_session(p_session);
  if s.status <> 'active' then raise exception 'A partida não está em andamento.'; end if;
  if s.current_phase in ('VOTACAO','DESEMPATE') then return; end if;
  if s.current_phase <> 'DIA' then raise exception 'A votação só pode começar durante o dia.'; end if;
  if s.vote_done then raise exception 'A votação desta rodada já foi concluída.'; end if;
  delete from public.votes where session_id = s.id and round_number = s.current_round;   -- votos zerados
  update public.game_sessions set current_phase = 'VOTACAO', voting_stage = 1, tiebreak_candidates = '{}' where id = s.id;
  perform public._event(s.id, 'VOTACAO_INICIADA', jsonb_build_object('rodada', s.current_round));
end $$;

create or replace function public.adjust_vote(p_session uuid, p_target uuid, p_delta int) returns void
language plpgsql security definer set search_path = public as $$
declare s public.game_sessions; v_alive int;
begin
  s := public._lock_session(p_session);
  if p_delta not in (-1, 1) then raise exception 'Ajuste de voto inválido.'; end if;
  if s.status <> 'active' or s.current_phase not in ('VOTACAO','DESEMPATE') then raise exception 'Não há votação em andamento.'; end if;
  if not exists (select 1 from public.players p join public.player_roles pr on pr.player_id = p.id and pr.session_id = s.id
                  where p.id = p_target and p.is_alive) then
    raise exception 'Só é possível votar em jogadores vivos.';
  end if;
  if s.current_phase = 'DESEMPATE' and not (p_target = any (s.tiebreak_candidates)) then
    raise exception 'No desempate só é possível votar nos mais votados.';
  end if;
  select count(*) into v_alive from public.players p join public.player_roles pr on pr.player_id = p.id and pr.session_id = s.id where p.is_alive;
  insert into public.votes (session_id, round_number, voting_stage, target_player_id, vote_count)
  values (s.id, s.current_round, s.voting_stage, p_target, greatest(0, p_delta))
  on conflict (session_id, round_number, voting_stage, target_player_id)
  do update set vote_count = least(v_alive, greatest(0, public.votes.vote_count + p_delta));
end $$;

create or replace function public.close_vote(p_session uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s public.game_sessions; mx int; tied uuid[]; v_elim uuid; v_ann text; v_name text; v_names text; w text;
begin
  s := public._lock_session(p_session);
  if s.status <> 'active' or s.current_phase not in ('VOTACAO','DESEMPATE') then raise exception 'Não há votação em andamento.'; end if;

  select coalesce(max(v.vote_count), 0) into mx
    from public.votes v join public.players p on p.id = v.target_player_id and p.is_alive
   where v.session_id = s.id and v.round_number = s.current_round and v.voting_stage = s.voting_stage;

  if mx = 0 then
    tied := '{}';
  else
    select array_agg(v.target_player_id) into tied
      from public.votes v join public.players p on p.id = v.target_player_id and p.is_alive
     where v.session_id = s.id and v.round_number = s.current_round and v.voting_stage = s.voting_stage and v.vote_count = mx;
  end if;

  if mx = 0 then
    v_ann := 'Nenhum voto foi registrado. Ninguém foi eliminado.';
  elsif array_length(tied, 1) = 1 then
    v_elim := tied[1];
  elsif s.voting_stage = 1 then
    select string_agg(display_name, ', ' order by display_name) into v_names from public.players where id = any (tied);
    update public.game_sessions
       set current_phase = 'DESEMPATE', voting_stage = 2, tiebreak_candidates = tied,
           announcement = 'Empate entre ' || v_names || '. Nova votação entre os mais votados.'
     where id = s.id;
    perform public._event(s.id, 'DESEMPATE', jsonb_build_object('candidatos', tied));
    return;
  else
    v_ann := 'O empate continuou. Ninguém foi eliminado.';
  end if;

  if v_elim is not null then
    update public.players set is_alive = false where id = v_elim returning display_name into v_name;
    v_ann := v_name || ' foi eliminado(a) pela votação.';
  end if;

  update public.game_sessions
     set current_phase = 'DIA', vote_done = true, announcement = v_ann, tiebreak_candidates = '{}'
   where id = s.id;
  perform public._event(s.id, 'RESULTADO_VOTACAO', jsonb_build_object('eliminado', v_elim, 'rodada', s.current_round));
  w := public._check_winner(s.id);
  if w is not null then perform public._finish(s.id, w); end if;
end $$;

-- Narrador: alternar VIVO / ELIMINADO manualmente ---------------------------------------
create or replace function public.set_alive(p_session uuid, p_player uuid, p_alive boolean) returns void
language plpgsql security definer set search_path = public as $$
declare s public.game_sessions; w text;
begin
  s := public._lock_session(p_session);
  if s.status <> 'active' then raise exception 'A partida não está em andamento.'; end if;
  if not exists (select 1 from public.player_roles where session_id = s.id and player_id = p_player) then
    raise exception 'Jogador inválido.';
  end if;
  update public.players set is_alive = p_alive where id = p_player;
  perform public._event(s.id, 'STATUS_MANUAL', jsonb_build_object('jogador', p_player, 'vivo', p_alive));
  w := public._check_winner(s.id);
  if w is not null then perform public._finish(s.id, w); end if;
end $$;

-- Host ou Narrador: cancelar -----------------------------------------------------------------
create or replace function public.cancel_game(p_session uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s public.game_sessions; r public.rooms%rowtype;
begin
  s := public._lock_session(p_session, false);
  select * into r from public.rooms where id = s.room_id;
  if r.host_user_id <> public._me()
     and not exists (select 1 from public.players where id = s.narrator_id and user_id = auth.uid()) then
    raise exception 'Apenas o Narrador ou o Host podem cancelar a partida.';
  end if;
  if s.status not in ('waiting','active') then return; end if;
  update public.game_sessions set status = 'cancelled', current_phase = 'FINALIZADA', night_step = null, ended_at = now() where id = s.id;
  perform public._event(s.id, 'PARTIDA_CANCELADA');
end $$;
