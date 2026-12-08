-- Privilégios: o navegador só LÊ tabelas (sob RLS) e chama as funções públicas abaixo.

revoke all on all tables in schema public from anon, authenticated;
grant select on public.rooms, public.players, public.game_sessions, public.player_roles,
                public.night_actions, public.investigation_results, public.votes, public.game_events
  to authenticated;

do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
  end loop;
end $$;

grant execute on function
  public.is_room_member(uuid), public.session_room(uuid), public.is_own_player(uuid),
  public.is_session_narrator(uuid), public.my_session_role(uuid), public.session_is_finished(uuid),
  public.role_counts(int),
  public.create_room(text,text,text,text), public.lookup_room(text,text), public.join_room(text,text,text,text),
  public.leave_room(uuid), public.kick_player(uuid,uuid), public.touch_presence(uuid,boolean),
  public.prepare_game(uuid), public.new_game(uuid,uuid), public.change_narrator(uuid,uuid),
  public.start_game(uuid), public.advance(uuid,text,text), public.submit_night_action(uuid,uuid),
  public.start_voting(uuid), public.adjust_vote(uuid,uuid,int), public.close_vote(uuid),
  public.set_alive(uuid,uuid,boolean), public.cancel_game(uuid)
  to authenticated;

-- Realtime (RLS é aplicada a cada assinante)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table
      public.rooms, public.players, public.game_sessions, public.player_roles,
      public.night_actions, public.investigation_results, public.votes, public.game_events;
  end if;
end $$;
