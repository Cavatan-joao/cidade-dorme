import { Skull, Sun } from 'lucide-react';

export function WinnerBanner({ winner }: { winner: 'CIDADE' | 'ASSASSINOS' }) {
  const city = winner === 'CIDADE';
  return (
    <div className={`animate-rise rounded-xl border p-5 text-center ${city ? 'border-sky-300/50 bg-sky-900/20' : 'border-blood-500/60 bg-blood-600/15'}`} role="status">
      {city ? <Sun className="mx-auto mb-2 text-sky-200" /> : <Skull className="mx-auto mb-2 text-red-200" />}
      <p className="title-serif text-2xl">{city ? 'A cidade venceu' : 'Os assassinos venceram'}</p>
      <p className="mt-1 text-sm text-silver-300">
        {city ? 'Todos os assassinos foram eliminados.' : 'Os assassinos vivos igualaram ou superaram os demais jogadores.'}
      </p>
      <p className="mt-2 text-xs text-silver-500">Todas as classes foram reveladas.</p>
    </div>
  );
}
