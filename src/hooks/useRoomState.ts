import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { api } from '../lib/api';
import type {
  GameSession, Investigation, NightAction, Player, PlayerRole, Room, RoomState, Vote,
} from '../types';

export type Connection = 'connecting' | 'online' | 'reconnecting';

/**
 * Fonte da verdade = banco. O Realtime apenas avisa "algo mudou": a cada aviso (ou reconexão, volta
 * de aba, ou intervalo de segurança) o estado é lido de novo. Assim eventos duplicados, fora de ordem
 * ou perdidos não corrompem a tela, e o RLS decide o que cada pessoa pode ver.
 */
export function useRoomState(roomId: string | null, userId: string | null) {
  const [state, setState] = useState<RoomState | null>(null);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [connection, setConnection] = useState<Connection>('connecting');
  const [onlineIds, setOnlineIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const seq = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const inflight = useRef(false);
  const again = useRef(false);

  const load = useCallback(async () => {
    if (!roomId || !userId) return;
    if (inflight.current) { again.current = true; return; }
    inflight.current = true;
    const my = ++seq.current;
    try {
      const [roomQ, playersQ, sessQ] = await Promise.all([
        supabase.from('rooms').select('*').eq('id', roomId).maybeSingle(),
        supabase.from('players').select('*').eq('room_id', roomId).order('joined_at'),
        supabase.from('game_sessions').select('*').eq('room_id', roomId).order('session_number', { ascending: false }).limit(1),
      ]);
      if (roomQ.error) throw roomQ.error;
      if (playersQ.error) throw playersQ.error;
      if (sessQ.error) throw sessQ.error;
      if (!roomQ.data) { setMissing(true); setLoading(false); return; }

      const room = roomQ.data as Room;
      const players = playersQ.data as Player[];
      const session = ((sessQ.data ?? [])[0] ?? null) as GameSession | null;

      let roles: PlayerRole[] = [], nightActions: NightAction[] = [], investigations: Investigation[] = [], votes: Vote[] = [];
      if (session) {
        const [r, n, i, v] = await Promise.all([
          supabase.from('player_roles').select('*').eq('session_id', session.id),
          supabase.from('night_actions').select('*').eq('session_id', session.id),
          supabase.from('investigation_results').select('*').eq('session_id', session.id),
          supabase.from('votes').select('*').eq('session_id', session.id),
        ]);
        for (const q of [r, n, i, v]) if (q.error) throw q.error;
        roles = r.data as PlayerRole[];
        nightActions = n.data as NightAction[];
        investigations = i.data as Investigation[];
        votes = v.data as Vote[];
      }

      if (my !== seq.current) return; // resposta antiga
      const me = players.find((p) => p.user_id === userId) ?? null;
      const myRole = me ? roles.find((r) => r.player_id === me.id)?.role ?? null : null;
      setState({
        room, players, session, roles, nightActions, investigations, votes, me, myRole,
        isHost: room.host_user_id === userId,
        isNarrator: !!me && !!session && session.narrator_id === me.id,
      });
      setMissing(!me);
      setError(null);
      setLoading(false);
    } catch (e) {
      setError((e as Error).message);
      setLoading(false);
    } finally {
      inflight.current = false;
      if (again.current) { again.current = false; void load(); }
    }
  }, [roomId, userId]);

  const refresh = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void load(), 120);
  }, [load]);

  useEffect(() => {
    if (!roomId || !userId) return;
    setLoading(true); setMissing(false); setState(null); setConnection('connecting');
    void load();

    let wasDown = false;
    const ch = supabase
      .channel(`sala:${roomId}`, { config: { presence: { key: userId } } })
      // INSERT/UPDATE aceitam filtro por coluna; DELETE NÃO (o Realtime só conhece a chave primária no DELETE),
      // por isso os DELETE são assinados sem filtro e apenas disparam uma releitura do banco.
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'players', filter: `room_id=eq.${roomId}` }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_sessions', filter: `room_id=eq.${roomId}` }, refresh)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'players' }, refresh)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'rooms' }, refresh)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'game_sessions' }, refresh)
      // tabelas sem room_id: o RLS só entrega eventos de salas das quais a pessoa faz parte
      .on('postgres_changes', { event: '*', schema: 'public', table: 'player_roles' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'night_actions' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'investigation_results' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'votes' }, refresh)
      .on('presence', { event: 'sync' }, () => setOnlineIds(new Set(Object.keys(ch.presenceState()))))
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          setConnection('online');
          await ch.track({ at: Date.now() });
          if (wasDown) void load(); // recuperou: reconstrói do banco
          wasDown = false;
          api.touchPresence(roomId, true).catch(() => {});
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          wasDown = true;
          setConnection('reconnecting');
        }
      });

    const poll = window.setInterval(() => void load(), 10000); // rede de segurança
    const onManual = () => refresh();
    window.addEventListener('cd:refresh', onManual);
    const onVisible = () => {
      if (document.visibilityState === 'visible') { void load(); api.touchPresence(roomId, true).catch(() => {}); }
      else api.touchPresence(roomId, false).catch(() => {});
    };
    const onOnline = () => void load();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    window.addEventListener('focus', onOnline);

    return () => {
      window.clearTimeout(timer.current);
      window.clearInterval(poll);
      window.removeEventListener('cd:refresh', onManual);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('focus', onOnline);
      void supabase.removeChannel(ch);
    };
  }, [roomId, userId, load, refresh]);

  return { state, loading, missing, error, connection, onlineIds, reload: load };
}
