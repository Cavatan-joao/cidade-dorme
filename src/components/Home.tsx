import { BookOpen, DoorOpen, Moon, Swords } from 'lucide-react';
import { Cover } from './ui';

export function Home({ onCreate, onJoin, onRules, onManual }: {
  onCreate: () => void;
  onJoin: () => void;
  onRules: () => void;
  onManual: () => void;
}) {
  return (
    <Cover>
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-end px-6 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[60vw] md:justify-center md:pt-[18vh]">

        <h1 className="sr-only">Cidade Dorme</h1>

        <p className="mb-6 text-center font-serif text-lg text-silver-300 md:mt-40 translate-y-14 md:translate-y-13">
  		Uma cidade adormece. Alguém continua acordado.
	</p>

        <div className="flex flex-col gap-3 animate-rise md:mt-9">

          <button className="btn-primary !py-4 text-base" onClick={onCreate}>
            <Swords size={18} />
            Criar nova partida
          </button>

          <button className="btn-ghost !py-4 text-base" onClick={onJoin}>
            <DoorOpen size={18} />
            Participar de partida
          </button>

          <div className="grid grid-cols-2 gap-3">

            <button className="btn-ghost" onClick={onRules}>
              <BookOpen size={16} />
              Regras do jogo
            </button>

            <button className="btn-ghost" onClick={onManual}>
              <Moon size={16} />
              Manual do sistema
            </button>

          </div>
        </div>
      </main>
    </Cover>
  );
}