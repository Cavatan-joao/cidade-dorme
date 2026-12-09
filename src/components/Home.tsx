import { useEffect, useState } from 'react';
import { BookOpen, DoorOpen, FolderOpen, Moon, Swords } from 'lucide-react';
import { api } from '../lib/api';
import { MyRoomsModal } from './MyRooms';

/** Tela inicial: a capa ocupa a tela (paisagem) ou o topo (retrato), com a frase logo abaixo da linha decorativa. */
export function Home({ onCreate, onJoin, onRules, onManual, onEnter }: {
  onCreate: () => void; onJoin: () => void; onRules: () => void; onManual: () => void; onEnter: (id: string) => void;
}) {
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  useEffect(() => { api.myRooms().then((r) => setCount(r.length)).catch(() => {}); }, []);

  return (
    <div className="home">
      <img className="home-art" src="/capa.png" alt="" draggable={false} />
      <div className="home-fade" aria-hidden />

      <main className="home-menu">
        <h1 className="sr-only">Cidade Dorme</h1>
        <p className="home-tag">Uma cidade adormece. Alguém continua acordado.</p>

        <nav className="home-actions animate-rise" aria-label="Menu principal">
          <button className="btn-primary home-main" onClick={onCreate}><Swords size={18} />Criar nova partida</button>
          <button className="btn-ghost home-main" onClick={onJoin}><DoorOpen size={18} />Participar de partida</button>
          <div className="home-sub">
            <button className="btn-ghost" onClick={onRules}><BookOpen size={16} />Regras do jogo</button>
            <button className="btn-ghost" onClick={onManual}><Moon size={16} />Manual do sistema</button>
          </div>
          {count > 0 && (
            <button className="btn-ghost home-wide" onClick={() => setOpen(true)}><FolderOpen size={16} />Minhas salas ({count})</button>
          )}
        </nav>
      </main>

      <MyRoomsModal open={open} onClose={() => setOpen(false)} onEnter={onEnter} onChanged={setCount} />
    </div>
  );
}
