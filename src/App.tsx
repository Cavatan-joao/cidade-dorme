import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { ensureAuth, isConfigured } from './lib/supabase';
import { parseInvite } from './lib/utils';
import { MANUAL } from './lib/manual';
import { RULES } from './lib/rules';
import { useRoomState } from './hooks/useRoomState';
import { BookModal } from './components/BookModal';
import { CreateRoom } from './components/CreateRoom';
import { Home } from './components/Home';
import { JoinRoom } from './components/JoinRoom';
import { NarratorPanel } from './components/NarratorPanel';
import { PlayerScreen } from './components/PlayerScreen';
import { Spinner, ToastProvider, useToast } from './components/ui';
import { WaitingScreen } from './components/WaitingScreen';
import { api } from './lib/api';

const STORAGE_KEY = 'cidade-dorme:sala';
type View = 'home' | 'create' | 'join';

function Shell() {
  const { push } = useToast();
  const [userId, setUserId] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [view, setView] = useState<View>('home');
  const [roomId, setRoomId] = useState<string | null>(() => localStorage.getItem(STORAGE_KEY));
  const [invite, setInvite] = useState<{ code: string | null; token: string | null } | null>(null);
  const [book, setBook] = useState<'rules' | 'manual' | null>(null);

  // identidade + link de convite (?sala=…&convite=…)
  useEffect(() => {
    ensureAuth().then(setUserId).catch((e) => setAuthError((e as Error).message));
    const q = new URLSearchParams(window.location.search);
    const code = q.get('sala'), token = q.get('convite');
    if (code || token) {
      setInvite(parseInvite(`${window.location.origin}/?${q.toString()}`));
      setView('join');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const enter = useCallback((id: string) => { localStorage.setItem(STORAGE_KEY, id); setRoomId(id); }, []);
  const leave = useCallback(() => { localStorage.removeItem(STORAGE_KEY); setRoomId(null); setView('home'); }, []);

  const { state, loading, missing, error, connection, onlineIds } = useRoomState(roomId, userId);

  // sala guardada que não existe mais / eu não pertenço mais
  useEffect(() => {
    if (roomId && !loading && missing) {
      push('error', 'Você não está mais nesta sala: ela foi encerrada ou você foi removido pelo Host.');
      leave();
    }
  }, [roomId, loading, missing, leave, push]);

  // saída iniciada pela própria pessoa (ex.: Host apagou a sala)
  useEffect(() => {
    const f = () => leave();
    window.addEventListener('cd:left', f);
    return () => window.removeEventListener('cd:left', f);
  }, [leave]);

  const modals = (
    <>
      <BookModal open={book === 'rules'} onClose={() => setBook(null)} title="Regras do jogo" blocks={RULES} />
      <BookModal open={book === 'manual'} onClose={() => setBook(null)} title="Manual do sistema" blocks={MANUAL} />
    </>
  );

  if (!isConfigured) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
        <AlertTriangle className="text-amber-300" />
        <h1 className="title-serif text-xl">Supabase não configurado</h1>
        <p className="text-sm text-silver-400">Copie <code>.env.example</code> para <code>.env.local</code>, preencha <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_ANON_KEY</code> e reinicie o servidor.</p>
      </div>
    );
  }
  if (authError) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
        <AlertTriangle className="text-amber-300" />
        <h1 className="title-serif text-xl">Não foi possível entrar</h1>
        <p className="text-sm text-silver-400">{authError}</p>
        <button className="btn-ghost" onClick={() => window.location.reload()}>Tentar de novo</button>
      </div>
    );
  }
  if (!userId || (roomId && loading)) {
    return <div className="flex min-h-dvh items-center justify-center text-silver-300"><Spinner className="mr-2" />Carregando…</div>;
  }

  // ---- dentro de uma sala ----
  if (roomId && state) {
    const s = state;
    const help = () => setBook('rules');
    const session = s.session;
    let screen;
    if (session && s.isNarrator) {
      screen = <NarratorPanel s={s} onlineIds={onlineIds} connection={connection} onHelp={help} />;
    } else if (session && (session.status === 'active' || session.status === 'finished')) {
      screen = <PlayerScreen s={s} onlineIds={onlineIds} connection={connection} onHelp={help} />;
    } else {
      screen = <WaitingScreen s={s} onlineIds={onlineIds} onHelp={help} onLeave={() => { void api.leaveRoom(s.room.id).catch(() => {}); leave(); }} />;
    }
    return (<>{screen}{modals}{error && <p className="fixed inset-x-0 top-0 z-[90] bg-amber-900/90 px-3 py-1 text-center text-xs text-amber-100">Problema de conexão: {error}</p>}</>);
  }

  if (view === 'create') return <CreateRoom onBack={() => setView('home')} onEnter={enter} />;
  if (view === 'join') return <JoinRoom initial={invite} onBack={() => { setInvite(null); setView('home'); }} onEnter={enter} />;
  return (
    <>
      <Home onCreate={() => setView('create')} onJoin={() => setView('join')} onRules={() => setBook('rules')} onManual={() => setBook('manual')} onEnter={enter} />
      {modals}
    </>
  );
}

export default function App() {
  return <ToastProvider><Shell /></ToastProvider>;
}
