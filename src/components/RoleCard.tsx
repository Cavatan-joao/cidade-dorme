import { useEffect, useState } from 'react';
import { ROLE_INFO } from '../lib/utils';
import type { Role } from '../types';

/**
 * Cartão do personagem: nasce centralizado e em destaque; após 3 s encolhe e fixa no canto superior esquerdo.
 * Tocar nele mostra os detalhes novamente por 3 s.
 */
export function RoleCard({ role, sessionId, dead }: { role: Role; sessionId: string; dead: boolean }) {
  const info = ROLE_INFO[role];
  const [expanded, setExpanded] = useState(true);

  useEffect(() => { setExpanded(true); }, [sessionId, role]);
  useEffect(() => {
    if (!expanded) return;
    const t = setTimeout(() => setExpanded(false), 3000);
    return () => clearTimeout(t);
  }, [expanded]);

  return (
    <>
      <div className={`fixed inset-0 z-30 bg-black/70 backdrop-blur-sm transition-opacity duration-700 ${expanded ? 'opacity-100' : 'pointer-events-none opacity-0'}`} aria-hidden />
      <button type="button" onClick={() => setExpanded(true)} aria-label={`Seu personagem: ${info.name}`}
        className={`fixed z-40 overflow-hidden rounded-xl border bg-night-900 text-left shadow-2xl transition-all duration-700 ease-in-out ${info.tone} ${dead ? 'grayscale' : ''}`}
        style={expanded
          ? { top: '50%', left: '50%', width: 'min(88vw, 22rem)', transform: 'translate(-50%, -50%)' }
          : { top: 'max(0.75rem, env(safe-area-inset-top))', left: '0.75rem', width: '8.5rem', transform: 'translate(0, 0)' }}>
        <div className={`flex items-center justify-center bg-gradient-to-b from-night-700 to-night-900 transition-all duration-700 ${expanded ? 'h-40 text-7xl' : 'h-14 text-3xl'}`}>
          <span aria-hidden>{info.emoji}</span>
        </div>
        <div className={expanded ? 'p-5' : 'px-3 py-2'}>
          <p className={`title-serif transition-all duration-700 ${expanded ? 'text-2xl' : 'text-sm'}`}>{info.name}</p>
          <div className={`grid transition-all duration-700 ${expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
            <div className="overflow-hidden">
              <p className="mt-3 text-sm text-silver-300">{info.description}</p>
              <p className="mt-3 text-xs uppercase tracking-wide text-silver-500">Objetivo</p>
              <p className="text-sm text-silver-200">{info.goal}</p>
            </div>
          </div>
        </div>
      </button>
    </>
  );
}
