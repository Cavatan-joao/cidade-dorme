import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { Modal } from './ui';
import type { Block } from '../lib/rules';

/** Minúsculas e sem acento, preservando o comprimento (mapeia caractere a caractere). */
const fold = (s: string) => s.split('').map((c) => c.normalize('NFD')[0].toLowerCase()).join('');

function blockTexts(b: Block): string[] {
  return b.t === 'table' ? [...b.head, ...b.rows.flat()] : [b.text];
}

export function BookModal({ open, onClose, title, blocks }: { open: boolean; onClose: () => void; title: string; blocks: Block[] }) {
  const [query, setQuery] = useState('');
  const [current, setCurrent] = useState(0);
  const bodyRef = useRef<HTMLDivElement>(null);
  const q = fold(query.trim());

  const total = useMemo(() => {
    if (!q) return 0;
    let n = 0;
    for (const b of blocks) for (const t of blockTexts(b)) {
      const f = fold(t);
      let i = f.indexOf(q);
      while (i !== -1) { n++; i = f.indexOf(q, i + q.length); }
    }
    return n;
  }, [blocks, q]);

  useEffect(() => { setCurrent(0); }, [q]);
  useEffect(() => { if (!open) { setQuery(''); } }, [open]);
  useEffect(() => {
    if (!q || total === 0) return;
    bodyRef.current?.querySelector(`[data-hit="${current}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [current, q, total]);

  // contador sequencial reiniciado a cada render
  let counter = 0;
  const mark = (text: string) => {
    if (!q) return text;
    const f = fold(text);
    const out: React.ReactNode[] = [];
    let last = 0;
    let i = f.indexOf(q);
    while (i !== -1) {
      const idx = counter++;
      out.push(text.slice(last, i));
      out.push(
        <mark key={idx} data-hit={idx}
          className={`rounded px-0.5 text-night-950 ${idx === current ? 'bg-amber-300 ring-2 ring-amber-200' : 'bg-silver-300/80'}`}>
          {text.slice(i, i + q.length)}
        </mark>,
      );
      last = i + q.length;
      i = f.indexOf(q, last);
    }
    out.push(text.slice(last));
    return out;
  };

  const go = (d: 1 | -1) => total > 0 && setCurrent((c) => (c + d + total) % total);

  return (
    <Modal open={open} onClose={onClose} title={title} wide>
      <div className="sticky -top-5 z-10 -mx-5 -mt-5 mb-4 border-b border-silver-400/15 bg-night-900 px-5 py-3">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-silver-500" />
            <input
              className="input !py-2 pl-9 pr-9" placeholder="Pesquisar palavra ou frase" value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); go(e.shiftKey ? -1 : 1); } }}
              aria-label="Pesquisar no texto"
            />
            {query && (
              <button onClick={() => setQuery('')} aria-label="Limpar pesquisa" className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-silver-400 hover:text-white">
                <X size={16} />
              </button>
            )}
          </div>
          <button className="btn-ghost !p-2" onClick={() => go(-1)} disabled={!total} aria-label="Resultado anterior"><ChevronUp size={18} /></button>
          <button className="btn-ghost !p-2" onClick={() => go(1)} disabled={!total} aria-label="Próximo resultado"><ChevronDown size={18} /></button>
        </div>
        {q && (
          <p className="mt-2 text-xs text-silver-400" aria-live="polite">
            {total === 0 ? 'Nenhum resultado' : `${current + 1} de ${total} ${total === 1 ? 'resultado' : 'resultados'}`}
          </p>
        )}
      </div>

      <div ref={bodyRef} className="space-y-3 pb-4 font-serif text-[15px] leading-7 text-silver-200 [font-family:Georgia,serif]">
        {blocks.map((b, i) => {
          if (b.t === 'h') return <h3 key={i} className="title-serif pt-5 text-xl first:pt-0">{mark(b.text)}</h3>;
          if (b.t === 'p') return <p key={i}>{mark(b.text)}</p>;
          if (b.t === 'li') return <p key={i} className="border-l-2 border-silver-400/30 pl-3">{mark(b.text)}</p>;
          return (
            <div key={i} className="overflow-x-auto">
              <table className="w-full min-w-[20rem] border-collapse text-left text-sm">
                <thead><tr>{b.head.map((h, k) => <th key={k} className="border-b border-silver-400/30 px-2 py-2 font-medium text-silver-100">{mark(h)}</th>)}</tr></thead>
                <tbody>{b.rows.map((r, ri) => (
                  <tr key={ri} className="border-b border-silver-400/10">{r.map((c, ci) => <td key={ci} className="px-2 py-1.5">{mark(c)}</td>)}</tr>
                ))}</tbody>
              </table>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
