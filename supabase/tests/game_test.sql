-- Testes da lógica do jogo e da segurança (RLS). Rodam contra um Postgres com as migrações aplicadas.
-- Requer um stub de auth.uid() fora do Supabase (veja README, seção "Testes"). Tudo roda numa transação revertida.
\set ON_ERROR_STOP on
begin;
create schema t;
grant usage on schema t to authenticated;

create function t.u(n int) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid $$;
create function t.as_user(n int) returns void language plpgsql as $$
begin reset role; perform set_config('request.jwt.claim.sub', t.u(n)::text, true); set local role authenticated; end $$;
create function t.admin() returns void language plpgsql as $$ begin reset role; end $$;
create function t.ok(c boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(c,false) then raise exception 'FALHOU: %', msg; end if; raise notice 'ok - %', msg; end $$;
create function t.fails(q text, frag text, msg text) returns void language plpgsql as $$
declare m text;
begin
  begin execute q; exception when others then m := sqlerrm; end;
  if m is null then raise exception 'FALHOU (nao lancou erro): %', msg; end if;
  if frag is not null and position(lower(frag) in lower(m)) = 0 then raise exception 'FALHOU (erro inesperado "%"): %', m, msg; end if;
  raise notice 'ok - % [%]', msg, m;
end $$;
create function t.pid(r uuid, n int) returns uuid language sql security definer as $$ select id from public.players where room_id = r and user_id = t.u(n) $$;
create function t.sess(r uuid) returns uuid language sql security definer as $$ select id from public.game_sessions where room_id = r order by session_number desc limit 1 $$;
create function t.usr(s uuid, rl text, k int default 1) returns int language sql security definer as $$
  select right(p.user_id::text,12)::int from public.player_roles pr join public.players p on p.id = pr.player_id
   where pr.session_id = s and pr.role = rl order by p.joined_at, p.id offset k-1 limit 1 $$;
create function t.victim(s uuid) returns int language sql security definer as $$
  select right(p.user_id::text,12)::int from public.player_roles pr join public.players p on p.id = pr.player_id
   where pr.session_id = s and pr.role <> 'ASSASSINO' and p.is_alive order by p.joined_at limit 1 $$;
create function t.narr(r uuid) returns int language sql security definer as $$
  select right(p.user_id::text,12)::int from public.rooms ro join public.players p on p.id = ro.current_narrator_id where ro.id = r $$;
create function t.ordinary(r uuid) returns int language sql security definer as $$
  select right(p.user_id::text,12)::int from public.players p join public.rooms ro on ro.id = p.room_id
   where p.room_id = r and p.id <> ro.current_narrator_id and p.user_id <> ro.host_user_id order by p.joined_at limit 1 $$;
create function t.mkroom(host int, mode text, total int, name text default 'Sala') returns jsonb language plpgsql as $$
declare r jsonb; i int;
begin
  perform t.admin();
  delete from public.rooms where host_user_id = t.u(host);
  perform t.as_user(host);
  r := public.create_room(name, 'Jogador '||host, 'crown', mode);
  for i in 1..total loop
    if i <> host then
      perform t.as_user(i);
      perform public.join_room(r->>'room_code', null, 'Jogador '||i, 'sword');
    end if;
  end loop;
  return r;
end $$;

-- 1. Tabela de distribuição --------------------------------------------------------------
do $$
declare r record; n int;
begin
  for n in 6..24 loop
    select * into r from public.role_counts(n);
    perform t.ok(r.assassins + r.detectives + r.doctors + r.citizens = n, 'role_counts soma '||n);
    perform t.ok((n between 6 and 7 and r.assassins=1 and r.detectives=1 and r.doctors=1)
      or (n between 8 and 10 and r.assassins=2 and r.detectives=1 and r.doctors=1)
      or (n between 11 and 16 and r.assassins=3 and r.detectives=2 and r.doctors=2)
      or (n between 17 and 20 and r.assassins=4 and r.detectives=2 and r.doctors=2)
      or (n between 21 and 24 and r.assassins=5 and r.detectives=3 and r.doctors=3), 'faixa correta para '||n);
  end loop;
  perform t.fails('select * from public.role_counts(5)', 'pelo menos 6', 'menos de 6 jogadores efetivos');
  perform t.fails('select * from public.role_counts(25)', 'máximo', 'mais de 24 jogadores efetivos');
end $$;

-- 2. Fluxo completo: Host é Narrador, vitória da CIDADE, segurança ----------------------------
do $$
declare r jsonb; rid uuid; code text; sid uuid; sid2 uuid; a int; d int; m int; c1 int; c2 int; c3 int; n int; x int; ann text; cnt int; st record;
begin
  r := t.mkroom(1, 'HOST', 8, 'Sala Teste');
  rid := (r->>'room_id')::uuid; code := r->>'room_code';
  perform t.ok(length(code) = 6, 'código de sala com 6 caracteres');

  perform t.as_user(9);
  perform t.fails(format('select public.join_room(%L,null,%L,%L)', code, 'jogador 2', 'x'), 'já existe', 'nome duplicado (sem diferenciar maiúsculas)');
  perform t.fails(format('select public.join_room(%L,null,%L,%L)', 'ZZZZZZ', 'Novo', 'x'), 'não encontrada', 'sala inexistente');
  perform t.ok((public.lookup_room('ZZZZZZ', null))->>'found' = 'false', 'lookup de sala inexistente');
  perform t.ok((public.lookup_room(lower(code), null))->>'found' = 'true', 'lookup por código (minúsculo)');
  perform t.ok((public.lookup_room(null, (select invite_token from public.rooms where id is null limit 0)))->>'found' = 'false', 'lookup sem dados');

  -- só o Host sorteia
  perform t.as_user(2);
  perform t.fails(format('select public.prepare_game(%L)', rid), 'Apenas o Host', 'jogador comum não pode preparar');
  perform t.as_user(1);
  sid := public.prepare_game(rid);
  perform t.ok(public.prepare_game(rid) = sid, 'prepare_game é idempotente (não sorteia de novo)');
  perform t.ok(t.narr(rid) = 1, 'modo HOST: Host é o Narrador');
  perform t.admin();
  perform t.ok((select count(*) from public.player_roles where session_id = sid) = 7, '7 jogadores efetivos recebem classe');
  perform t.ok((select count(*) from public.player_roles where session_id = sid and role='ASSASSINO') = 1
           and (select count(*) from public.player_roles where session_id = sid and role='DETETIVE') = 1
           and (select count(*) from public.player_roles where session_id = sid and role='MEDICO') = 1
           and (select count(*) from public.player_roles where session_id = sid and role='CIDADAO') = 4, 'distribuição 1/1/1/4');
  perform t.ok(not exists (select 1 from public.player_roles pr join public.players p on p.id=pr.player_id where pr.session_id=sid and p.user_id = t.u(1)), 'Narrador não recebe classe');

  -- entrada fecha depois do sorteio, mas quem já está volta
  perform t.as_user(9);
  perform t.fails(format('select public.join_room(%L,null,%L,%L)', code, 'Atrasado', 'x'), 'já começou', 'novos jogadores não entram após o sorteio');
  perform t.as_user(3);
  perform t.ok(public.join_room(code, null, 'qualquer', 'x') = rid, 'participante existente reconecta');

  a := t.usr(sid,'ASSASSINO'); d := t.usr(sid,'DETETIVE'); m := t.usr(sid,'MEDICO');
  c1 := t.usr(sid,'CIDADAO',1); c2 := t.usr(sid,'CIDADAO',2); c3 := t.usr(sid,'CIDADAO',3);

  -- PRIVACIDADE
  perform t.as_user(c1);
  perform t.ok((select count(*) from public.player_roles) = 1, 'cidadão enxerga só a própria classe');
  perform t.ok((select role from public.player_roles) = 'CIDADAO', 'classe própria correta');
  perform t.as_user(a);
  perform t.ok((select count(*) from public.player_roles) = 1, 'assassino único só vê a si mesmo');
  perform t.as_user(1);
  perform t.ok((select count(*) from public.player_roles) = 7, 'Narrador vê todas as classes');
  perform t.as_user(c1);
  perform t.fails('update public.players set is_alive = false', 'permission denied', 'jogador não altera is_alive');
  perform t.fails('insert into public.player_roles(session_id,player_id,role) select id, id, ''ASSASSINO'' from public.players limit 1', 'permission denied', 'jogador não escreve em player_roles');
  perform t.fails(format('update public.rooms set current_narrator_id = null where id = %L', rid), 'permission denied', 'jogador não troca narrador');
  perform t.fails(format('select public.start_game(%L)', sid), 'Apenas o Narrador', 'jogador não inicia partida');
  perform t.fails(format('select public.set_alive(%L,%L,false)', sid, t.pid(rid,a)), 'Apenas o Narrador', 'jogador não altera vivo/eliminado');
  perform t.fails(format('select public.cancel_game(%L)', sid), 'Apenas o Narrador ou o Host', 'jogador não cancela');
  perform t.fails(format('select public.new_game(%L,%L)', rid, sid), 'Apenas o Narrador ou o Host', 'jogador não reinicia');
  perform t.fails(format('select public.submit_night_action(%L,%L)', sid, t.pid(rid,a)), 'Não é noite', 'ação noturna fora da noite');

  -- Início
  perform t.as_user(1);
  perform public.start_game(sid);
  perform public.start_game(sid);
  perform public.advance(sid, 'APRESENTACAO');
  perform t.ok((select current_phase||':'||night_step||':'||current_round from public.game_sessions where id = sid) = 'NOITE:DORMINDO:1', 'noite 1 começa dormindo');
  perform public.advance(sid, 'NOITE', 'DORMINDO');

  -- Assassinos
  perform t.as_user(m);
  perform t.fails(format('select public.submit_night_action(%L,%L)', sid, t.pid(rid,c1)), 'vez do médico', 'médico não age no turno dos assassinos');
  perform t.as_user(c1);
  perform t.fails(format('select public.submit_night_action(%L,%L)', sid, t.pid(rid,c2)), 'não possui ação', 'cidadão não tem ação noturna');
  perform t.as_user(a);
  perform t.fails(format('select public.submit_night_action(%L,%L)', sid, t.pid(rid,a)), 'outro assassino', 'assassino não escolhe assassino');
  perform t.fails(format('select public.submit_night_action(%L,%L)', sid, t.pid(rid,1)), 'Alvo inválido', 'Narrador não é alvo válido');
  perform t.fails(format('select public.submit_night_action(%L,%L)', sid, gen_random_uuid()), 'Alvo inválido', 'alvo inexistente');
  perform public.submit_night_action(sid, t.pid(rid,c2));
  perform public.submit_night_action(sid, t.pid(rid,c1));   -- muda a escolha antes de encerrar o turno
  perform t.ok((select target_player_id from public.night_actions) = t.pid(rid,c1), 'assassino pode mudar de vítima antes do fim do turno');
  perform t.as_user(d);
  perform t.ok((select count(*) from public.night_actions) = 0, 'detetive não vê escolha dos assassinos');
  perform t.as_user(1);
  perform public.advance(sid, 'NOITE', 'ASSASSINOS');
  perform public.advance(sid, 'NOITE', 'ASSASSINOS');   -- clique duplicado ignorado
  perform t.ok((select night_step from public.game_sessions where id = sid) = 'MEDICO', 'clique duplicado não pula etapa');

  -- Médico
  perform t.as_user(m);
  perform public.submit_night_action(sid, t.pid(rid,c1));
  perform t.as_user(a);
  perform t.ok((select count(*) from public.night_actions where action_type='PROTECT') = 0, 'assassino não vê proteção do médico');
  perform t.as_user(c2);
  perform t.ok((select count(*) from public.night_actions) = 0, 'cidadão não vê ações noturnas');
  perform t.as_user(1);
  perform public.advance(sid, 'NOITE', 'MEDICO');

  -- Detetive
  perform t.as_user(d);
  perform t.fails(format('select public.submit_night_action(%L,%L)', sid, t.pid(rid,d)), 'a si mesmo', 'detetive não investiga a si mesmo');
  perform public.submit_night_action(sid, t.pid(rid,a));
  perform t.ok((select is_assassin from public.investigation_results) = true, 'detetive descobre ASSASSINO');
  perform t.fails(format('select public.submit_night_action(%L,%L)', sid, t.pid(rid,c3)), 'já investigou', 'detetive investiga só uma vez por noite');
  perform t.as_user(c3);
  perform t.ok((select count(*) from public.investigation_results) = 0, 'outros não leem investigações');
  perform t.as_user(m);
  perform t.ok((select count(*) from public.investigation_results) = 0, 'médico não lê investigações');
  perform t.as_user(1);
  perform public.advance(sid, 'NOITE', 'DETETIVE');
  select * into st from public.game_sessions where id = sid;
  perform t.ok(st.current_phase = 'DIA' and st.announcement = 'Ninguém foi eliminado esta noite.', 'médico salvou a vítima: ninguém eliminado');
  perform t.ok((select is_alive from public.players where id = t.pid(rid,c1)), 'vítima protegida continua viva');
  perform public.advance(sid, 'NOITE', 'DETETIVE');
  perform t.ok((select current_phase from public.game_sessions where id = sid) = 'DIA', 'avanço duplicado da resolução é ignorado');
  perform t.fails(format('select public.advance(%L,%L)', sid, 'DIA'), 'votação antes', 'não inicia noite sem votar');

  -- Votação com empate duplo
  perform t.as_user(c1);
  perform t.fails(format('select public.adjust_vote(%L,%L,1)', sid, t.pid(rid,c2)), 'Apenas o Narrador', 'jogador não registra votos');
  perform t.as_user(1);
  perform t.fails(format('select public.adjust_vote(%L,%L,1)', sid, t.pid(rid,c2)), 'Não há votação', 'voto fora da votação');
  perform public.start_voting(sid);
  perform public.adjust_vote(sid, t.pid(rid,c2), 1);
  perform public.adjust_vote(sid, t.pid(rid,c3), 1);
  perform public.adjust_vote(sid, t.pid(rid,c1), 1); perform public.adjust_vote(sid, t.pid(rid,c1), -1); perform public.adjust_vote(sid, t.pid(rid,c1), -1);
  perform t.ok((select vote_count from public.votes where target_player_id = t.pid(rid,c1)) = 0, 'votos não ficam negativos');
  perform public.close_vote(sid);
  select * into st from public.game_sessions where id = sid;
  perform t.ok(st.current_phase = 'DESEMPATE' and cardinality(st.tiebreak_candidates) = 2, 'empate leva ao DESEMPATE entre os mais votados');
  perform t.fails(format('select public.adjust_vote(%L,%L,1)', sid, t.pid(rid,c1)), 'desempate', 'desempate só vota nos empatados');
  perform public.adjust_vote(sid, t.pid(rid,c2), 1);
  perform public.adjust_vote(sid, t.pid(rid,c3), 1);
  perform public.close_vote(sid);
  select * into st from public.game_sessions where id = sid;
  perform t.ok(st.current_phase = 'DIA' and st.vote_done and st.announcement like '%empate continuou%', 'segundo empate: ninguém eliminado');
  perform t.ok((select count(*) from public.players where room_id = rid and not is_alive) = 0, 'ninguém morreu no empate');

  -- Noite 2: médico não repete proteção; vítima morre
  perform public.advance(sid, 'DIA');
  perform public.advance(sid, 'NOITE', 'DORMINDO');
  perform t.as_user(a); perform public.submit_night_action(sid, t.pid(rid,c1));
  perform t.as_user(1); perform public.advance(sid, 'NOITE', 'ASSASSINOS');
  perform t.as_user(m);
  perform t.fails(format('select public.submit_night_action(%L,%L)', sid, t.pid(rid,c1)), 'consecutivas', 'médico não protege a mesma pessoa duas noites seguidas');
  perform public.submit_night_action(sid, t.pid(rid,m));
  perform t.ok((select count(*) from public.night_actions where action_type='PROTECT' and round_number=2) = 1, 'médico pode proteger a si mesmo');
  perform t.as_user(1); perform public.advance(sid, 'NOITE', 'MEDICO'); perform public.advance(sid, 'NOITE', 'DETETIVE');
  select * into st from public.game_sessions where id = sid;
  perform t.ok(st.current_phase = 'DIA' and st.announcement like '%foi eliminado(a) durante a noite%', 'vítima sem proteção é eliminada');
  perform t.ok(not (select is_alive from public.players where id = t.pid(rid,c1)), 'c1 eliminado');
  perform t.as_user(c1);
  perform t.ok((select count(*) from public.player_roles) = 1, 'eliminado continua sem ver classes alheias');

  -- Dia 2: elimina o assassino -> vitória da cidade
  perform t.as_user(1);
  perform public.start_voting(sid);
  perform t.fails(format('select public.adjust_vote(%L,%L,1)', sid, t.pid(rid,c1)), 'vivos', 'não vota em eliminado');
  perform public.adjust_vote(sid, t.pid(rid,a), 1);
  perform public.close_vote(sid);
  select * into st from public.game_sessions where id = sid;
  perform t.ok(st.status = 'finished' and st.winner = 'CIDADE' and st.current_phase = 'FINALIZADA', 'vitória da CIDADE ao eliminar todos os assassinos');
  perform t.as_user(c2);
  perform t.ok((select count(*) from public.player_roles) = 7, 'após o fim, todas as classes são reveladas');
  perform t.as_user(1);
  perform t.fails(format('select public.advance(%L,%L)', sid, 'DIA'), 'não está em andamento', 'ações bloqueadas após a vitória');
  perform t.fails(format('select public.start_voting(%L)', sid), 'não está em andamento', 'votação bloqueada após a vitória');

  -- NOVO JOGO: nova sessão, novo narrador, classes refeitas; clique duplo é inócuo
  sid2 := public.new_game(rid, sid);
  perform t.ok(sid2 <> sid, 'NOVO JOGO cria nova sessão');
  perform t.ok(public.new_game(rid, sid) = sid2 and public.change_narrator(rid, sid) = sid2, 'cliques duplicados não criam outra sessão');
  perform t.admin();
  perform t.ok((select count(*) from public.game_sessions where room_id = rid) = 2, 'apenas 2 sessões existem');
  perform t.ok((select count(*) from public.game_sessions where room_id = rid and status in ('waiting','active')) = 1, 'apenas 1 sessão aberta');
  perform t.ok((select session_number from public.game_sessions where id = sid2) = 2, 'número da sessão incrementa');
  perform t.ok((select count(*) from public.players where room_id = rid and is_alive) = 8, 'todos voltam a ficar vivos');
  perform t.ok((select count(*) from public.player_roles where session_id = sid2) = 7, 'novas classes distribuídas');
  perform t.ok((select count(*) from public.votes where session_id = sid2) = 0, 'votos zerados');
  perform t.ok((select count(*) from public.night_actions where session_id = sid2) = 0, 'ações noturnas limpas');
  perform t.ok((select narrator_id from public.game_sessions where id = sid2) = (select current_narrator_id from public.rooms where id = rid), 'narrador persistido no banco');

  -- Host que não é narrador não vê segredos; usuário comum não reinicia
  x := t.ordinary(rid);
  perform t.as_user(x);
  perform t.fails(format('select public.change_narrator(%L,%L)', rid, sid2), 'Apenas o Narrador ou o Host', 'jogador não troca narrador');
  perform t.as_user(1);
  if t.narr(rid) <> 1 then
    perform t.ok((select count(*) from public.player_roles where session_id = sid2) = 1, 'Host que não é Narrador só vê a própria classe');
  else
    perform t.ok((select count(*) from public.player_roles where session_id = sid2) = 7, 'Host sorteado como Narrador vê todas as classes');
  end if;
  -- cancelamento pelo Host
  perform public.cancel_game(sid2);
  perform t.ok((select status from public.game_sessions where id = sid2) = 'cancelled', 'Host cancela a partida');
  perform t.as_user(x);
  perform t.ok((select count(*) from public.player_roles where session_id = sid2) = 1, 'classes não são reveladas em partida cancelada');
end $$;

-- 3. Vitória dos assassinos (1 assassino vs 6) e set_alive ------------------------------------
do $$
declare r jsonb; rid uuid; sid uuid; a int; v int; i int; st record;
begin
  r := t.mkroom(11, 'HOST', 18, 'Sala B');   -- usuários 1..18, host = 11
  perform t.as_user(11);
  rid := (r->>'room_id')::uuid;
  -- 18 pessoas tentam entrar com a sala B: já cabem. Sorteio:
  sid := public.prepare_game(rid);
  perform t.ok(t.narr(rid) = 11, 'sala B: Host é narrador');
  perform t.admin();
  perform t.ok((select count(*) from public.player_roles where session_id = sid and role='ASSASSINO') = 4, '17 efetivos => 4 assassinos');
  perform t.ok((select count(*) from public.player_roles where session_id = sid and role='DETETIVE') = 2, '17 efetivos => 2 detetives');
  perform t.ok((select count(*) from public.player_roles where session_id = sid and role='MEDICO') = 2, '17 efetivos => 2 médicos');
  perform t.ok((select count(*) from public.player_roles where session_id = sid and role='CIDADAO') = 9, '17 efetivos => 9 cidadãos');

  -- usa set_alive para levar a partida a 4 assassinos vs 4 outros
  perform t.as_user(11);
  perform public.start_game(sid);
  perform public.advance(sid, 'APRESENTACAO');
  perform t.admin();
  for v in select right(p.user_id::text,12)::int from public.player_roles pr join public.players p on p.id=pr.player_id
           where pr.session_id = sid and pr.role <> 'ASSASSINO' order by p.joined_at limit 8 loop
    perform t.as_user(11);
    select * into st from public.game_sessions where id = sid;
    perform t.ok(st.status = 'active', 'partida segue ativa enquanto assassinos < demais');
    perform public.set_alive(sid, t.pid(rid, v), false);
  end loop;
  perform t.as_user(11);
  perform t.ok((select count(*) from public.players p join public.player_roles pr on pr.player_id=p.id and pr.session_id=sid where p.is_alive and pr.role<>'ASSASSINO') = 5, '5 outros vivos');
  perform t.ok((select status from public.game_sessions where id = sid) = 'active', '4 assassinos x 5 outros continua');
  v := t.victim(sid);
  perform public.set_alive(sid, t.pid(rid, v), false);
  select * into st from public.game_sessions where id = sid;
  perform t.ok(st.status = 'finished' and st.winner = 'ASSASSINOS', '4 assassinos x 4 outros: assassinos vencem');
end $$;

-- 4. Noites até os assassinos vencerem (1 assassino) ----------------------------------------
do $$
declare r jsonb; rid uuid; sid uuid; a int; v int; i int; st record; nights int := 0;
begin
  r := t.mkroom(1, 'HOST', 8, 'Sala C');
  rid := (r->>'room_id')::uuid;
  perform t.as_user(1);
  sid := public.prepare_game(rid);
  a := t.usr(sid, 'ASSASSINO');
  perform public.start_game(sid);
  perform public.advance(sid, 'APRESENTACAO');
  for i in 1..8 loop
    exit when (select status from public.game_sessions where id = sid) = 'finished';
    nights := nights + 1;
    perform t.as_user(1);
    perform public.advance(sid, 'NOITE', 'DORMINDO');
    v := t.victim(sid);
    perform t.as_user(a); perform public.submit_night_action(sid, t.pid(rid, v));
    perform t.as_user(1);
    perform public.advance(sid, 'NOITE', 'ASSASSINOS');
    perform public.advance(sid, 'NOITE', 'MEDICO');
    perform public.advance(sid, 'NOITE', 'DETETIVE');
    exit when (select status from public.game_sessions where id = sid) = 'finished';
    perform public.start_voting(sid);
    perform public.close_vote(sid);   -- sem votos: ninguém eliminado
    perform public.advance(sid, 'DIA');
  end loop;
  select * into st from public.game_sessions where id = sid;
  perform t.ok(st.status = 'finished' and st.winner = 'ASSASSINOS' and nights = 5, 'assassino vence após eliminar 5 de 6 (noites='||nights||')');
end $$;

-- 5. Todas as faixas de jogadores, limites e capacidade ------------------------------------
do $$
declare r jsonb; rid uuid; sid uuid; n int; c record; code text;
begin
  for n in 6..24 loop
    r := t.mkroom(1, 'HOST', n + 1, 'Faixa '||n);
    rid := (r->>'room_id')::uuid;
    perform t.as_user(1);
    sid := public.prepare_game(rid);
    perform t.admin();
    select * into c from public.role_counts(n);
    perform t.ok((select count(*) from public.player_roles where session_id = sid) = n
      and (select count(*) from public.player_roles where session_id = sid and role='ASSASSINO') = c.assassins
      and (select count(*) from public.player_roles where session_id = sid and role='DETETIVE') = c.detectives
      and (select count(*) from public.player_roles where session_id = sid and role='MEDICO') = c.doctors
      and (select count(*) from public.player_roles where session_id = sid and role='CIDADAO') = c.citizens,
      'distribuição real para '||n||' jogadores efetivos');
  end loop;

  r := t.mkroom(1, 'HOST', 6, 'Pequena');   -- 5 efetivos
  rid := (r->>'room_id')::uuid;
  perform t.as_user(1);
  perform t.fails(format('select public.prepare_game(%L)', rid), 'pelo menos 6', 'impede iniciar com 5 efetivos');
  perform t.admin();
  perform t.ok(not exists (select 1 from public.game_sessions where room_id = rid), 'falha não deixa sessão parcial');

  r := t.mkroom(1, 'HOST', 25, 'Cheia');    -- 24 efetivos: ok
  rid := (r->>'room_id')::uuid; code := r->>'room_code';
  perform t.as_user(26);
  perform t.fails(format('select public.join_room(%L,null,%L,%L)', code, 'Excedente', 'x'), 'cheia', 'sala lotada com 25');
  perform t.as_user(1);
  perform t.ok(public.prepare_game(rid) is not null, '24 efetivos são aceitos');
end $$;

-- 6. Sorteio aleatório de Narrador e aleatoriedade das classes ----------------------------------
do $$
declare r jsonb; rid uuid; sid uuid; i int; narrs int[] := '{}'; cnt int; a1 int[] := '{}'; prev uuid; hostnarr int := 0;
begin
  r := t.mkroom(1, 'RANDOM', 9, 'Aleatória');
  rid := (r->>'room_id')::uuid;
  perform t.as_user(1);
  sid := public.prepare_game(rid);
  perform t.ok((select initial_narrator_mode from public.rooms where id = rid) = 'RANDOM', 'modo RANDOM registrado');
  perform t.admin();
  perform t.ok(t.narr(rid) between 1 and 9, 'narrador sorteado entre os participantes');
  perform t.ok((select count(*) from public.player_roles where session_id = sid) = 8, 'narrador sorteado fica fora da contagem');
  narrs := array[t.narr(rid)];
  for i in 1..40 loop
    perform t.as_user(1);
    sid := public.new_game(rid, sid);
    perform t.admin();
    narrs := narrs || t.narr(rid);
    a1 := a1 || t.usr(sid, 'ASSASSINO');
  end loop;
  select count(distinct x) into cnt from unnest(narrs) x;
  perform t.ok(cnt >= 5, 'narradores variam entre jogos ('||cnt||' distintos em 41)');
  select count(distinct x) into cnt from unnest(a1) x;
  perform t.ok(cnt >= 5, 'assassino varia entre jogos ('||cnt||' distintos em 40)');
end $$;

-- 7. Configuração de classes pelo Host -------------------------------------------------------
do $$
declare r jsonb; rid uuid; sid uuid; c record;
begin
  select * into c from public.role_counts_custom(10, 1, 1);
  perform t.ok(c.assassins = 1 and c.detectives = 1 and c.doctors = 1 and c.citizens = 7, 'custom: mínimo 1/1/1 com 10 efetivos');
  select * into c from public.role_counts_custom(10, 9, 9);
  perform t.ok(c.assassins = 2 and c.detectives = 1 and c.doctors = 1, 'custom: acima da tabela é reduzido ao máximo');
  select * into c from public.role_counts_custom(14, null, null);
  perform t.ok(c.assassins = 3 and c.detectives = 2 and c.doctors = 2 and c.citizens = 7, 'custom: nulo usa a tabela');
  select * into c from public.role_counts_custom(14, 3, 1);
  perform t.ok(c.detectives = c.doctors and c.citizens = 14 - 3 - 2, 'custom: detetives sempre iguais a médicos');

  r := t.mkroom(1, 'HOST', 15, 'Config');   -- 14 efetivos
  rid := (r->>'room_id')::uuid;
  perform t.as_user(2);
  perform t.fails(format('select public.set_role_config(%L,14,1,1)', rid), 'Apenas o Host', 'jogador comum não configura classes');
  perform t.as_user(1);
  perform t.fails(format('select public.set_role_config(%L,14,4,1)', rid), 'Assassinos: de 1 a 3', 'assassinos acima da tabela');
  perform t.fails(format('select public.set_role_config(%L,14,1,3)', rid), 'de 1 a 2', 'especiais acima da tabela');
  perform t.fails(format('select public.set_role_config(%L,14,0,1)', rid), 'Assassinos', 'assassinos abaixo de 1');
  perform t.fails(format('select public.set_role_config(%L,5,1,1)', rid), '6 a 24', 'esperado fora de 6..24');
  perform public.set_role_config(rid, 14, 2, 1);
  sid := public.prepare_game(rid);
  perform t.admin();
  perform t.ok((select count(*) from public.player_roles where session_id = sid and role='ASSASSINO') = 2
           and (select count(*) from public.player_roles where session_id = sid and role='DETETIVE') = 1
           and (select count(*) from public.player_roles where session_id = sid and role='MEDICO') = 1
           and (select count(*) from public.player_roles where session_id = sid and role='CIDADAO') = 10, 'sorteio respeita 2 assassinos, 1 detetive, 1 médico');

  -- o ajuste continua valendo em novo jogo e é limitado pelo número real de jogadores
  perform t.as_user(1);
  perform public.set_role_config(rid, 24, 5, 3);
  sid := public.new_game(rid, sid);
  perform t.admin();
  perform t.ok((select count(*) from public.player_roles where session_id = sid and role='ASSASSINO') = 3
           and (select count(*) from public.player_roles where session_id = sid and role='DETETIVE') = 2, 'config acima do real é reduzida à tabela de 14 (3/2/2)');
end $$;

-- 8. Apagar salas, minhas salas, limite e limpeza ---------------------------------------------------
do $$
declare r jsonb; rid uuid; i int; n int;
begin
  r := t.mkroom(30, 'HOST', 3, 'Para apagar');
  rid := (r->>'room_id')::uuid;
  perform t.as_user(31);
  perform t.fails(format('select public.delete_room(%L)', rid), 'não é o Host', 'jogador não apaga sala');
  perform t.ok(jsonb_array_length(public.my_rooms()) = 0, 'minhas salas: quem não é host não vê salas');
  perform t.as_user(30);
  perform t.ok(jsonb_array_length(public.my_rooms()) = 1, 'minhas salas: host vê a própria sala');
  perform public.prepare_game(rid) where false;
  perform public.delete_room(rid);
  perform t.admin();
  perform t.ok(not exists (select 1 from public.rooms where id = rid) and not exists (select 1 from public.players where room_id = rid), 'apagar sala remove sala e jogadores');

  -- apagar sala com partida em andamento (cascata completa)
  r := t.mkroom(40, 'HOST', 8, 'Em jogo');
  rid := (r->>'room_id')::uuid;
  perform t.as_user(40);
  perform public.start_game(public.prepare_game(rid));
  perform public.delete_room(rid);
  perform t.admin();
  perform t.ok(not exists (select 1 from public.game_sessions where room_id = rid) and not exists (select 1 from public.player_roles pr where not exists (select 1 from public.players p where p.id = pr.player_id)),
               'apagar sala em jogo remove sessões e classes');

  -- limite de 5 salas por pessoa
  perform t.admin(); delete from public.rooms where host_user_id = t.u(50);
  perform t.as_user(50);
  for i in 1..5 loop perform public.create_room('S'||i, 'Host', 'crown', 'HOST'); end loop;
  perform t.fails($q$select public.create_room('S6','Host','crown','HOST')$q$, '5 salas', 'limite de 5 salas por pessoa');
  perform t.admin();
  update public.rooms set last_activity_at = now() - interval '25 hours' where host_user_id = t.u(50);
  perform t.as_user(50);
  perform public.create_room('Nova','Host','crown','HOST');
  perform t.admin();
  select count(*) into n from public.rooms where host_user_id = t.u(50);
  perform t.ok(n = 1, 'salas inativas há mais de 24h são apagadas ao criar nova sala');
end $$;

rollback;
\echo === TODOS OS TESTES PASSARAM ===
