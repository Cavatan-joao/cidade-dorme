import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, Loader2, TriangleAlert, X } from 'lucide-react';
import { errorMessage } from '../lib/api';

/* ---------- Toasts ---------- */
interface Toast { id: number; kind: 'error' | 'success'; text: string }
const ToastCtx = createContext<{ push: (kind: Toast['kind'], text: string) => void }>({ push: () => {} });
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((kind: Toast['kind'], text: string) => {
    const id = Date.now() + Math.random();
    setItems((cur) => [...cur.slice(-2), { id, kind, text }]);
    setTimeout(() => setItems((cur) => cur.filter((t) => t.id !== id)), kind === 'error' ? 6000 : 2800);
  }, []);
  return (
    <ToastCtx.Provider value={{ push }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[100] flex flex-col items-center gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`pointer-events-auto flex max-w-md items-start gap-2 rounded-lg border px-4 py-3 text-sm shadow-xl animate-rise ${
            t.kind === 'error' ? 'border-blood-500/70 bg-night-900 text-red-100' : 'border-emerald-400/50 bg-night-900 text-emerald-100'}`}>
            {t.kind === 'error' ? <TriangleAlert size={18} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={18} className="mt-0.5 shrink-0" />}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/** Executa uma ação assíncrona com estado de carregamento e tratamento de erro. */
export function useAction() {
  const { push } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const lock = useRef(false);
  const run = useCallback(async <T,>(key: string, fn: () => Promise<T>, success?: string): Promise<T | undefined> => {
    if (lock.current) return undefined; // impede cliques simultâneos
    lock.current = true;
    setBusy(key);
    try {
      const r = await fn();
      if (success) push('success', success);
      window.dispatchEvent(new Event('cd:refresh')); // atualiza a tela de quem agiu sem esperar o Realtime
      return r;
    } catch (e) {
      push('error', errorMessage(e));
      return undefined;
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }, [push]);
  return { run, busy };
}

export function Spinner({ className = '' }: { className?: string }) {
  return <Loader2 className={`animate-spin ${className}`} size={18} aria-hidden />;
}

export function Btn({
  children, onClick, loading, disabled, variant = 'primary', className = '', type = 'button',
}: {
  children: ReactNode; onClick?: () => void; loading?: boolean; disabled?: boolean;
  variant?: 'primary' | 'ghost' | 'danger'; className?: string; type?: 'button' | 'submit';
}) {
  const cls = variant === 'primary' ? 'btn-primary' : variant === 'danger' ? 'btn-danger' : 'btn-ghost';
  return (
    <button type={type} className={`${cls} ${className}`} onClick={onClick} disabled={disabled || loading}>
      {loading && <Spinner />}
      {children}
    </button>
  );
}

/* ---------- Modal ---------- */
export function Modal({ open, onClose, title, children, wide = false }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title}
        className={`panel flex max-h-[92dvh] w-full flex-col animate-rise rounded-b-none sm:rounded-b-xl ${wide ? 'max-w-2xl' : 'max-w-md'}`}>
        <div className="flex items-center justify-between border-b border-silver-400/15 px-5 py-4">
          <h2 className="title-serif text-lg">{title}</h2>
          <button onClick={onClose} aria-label="Fechar" className="rounded p-1 text-silver-300 hover:bg-night-700"><X size={20} /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, title, text, confirmLabel, onConfirm, onClose, danger = true }: {
  open: boolean; title: string; text: string; confirmLabel: string;
  onConfirm: () => Promise<unknown> | void; onClose: () => void; danger?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <p className="text-silver-300">{text}</p>
      <div className="mt-6 flex gap-3">
        <Btn variant="ghost" className="flex-1" onClick={onClose} disabled={busy}>Voltar</Btn>
        <Btn variant={danger ? 'danger' : 'primary'} className="flex-1" loading={busy} onClick={async () => {
          setBusy(true);
          try { await onConfirm(); } finally { setBusy(false); onClose(); }
        }}>{confirmLabel}</Btn>
      </div>
    </Modal>
  );
}

/* ---------- Botão de dúvidas (ícone fornecido) ---------- */
export function HelpButton({ onClick, className = '' }: { onClick: () => void; className?: string }) {
  return (
    <button onClick={onClick} aria-label="Dúvidas e regras do jogo" title="Dúvidas"
      className={`h-10 w-10 shrink-0 overflow-hidden rounded-full opacity-90 transition hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-silver-300 ${className}`}>
      {/* ícone original é preto sobre branco: invertido + "screen" fica prata sobre transparente */}
      <img src="/duvidas.png" alt="" className="h-full w-full scale-[1.04] object-cover mix-blend-screen" style={{ filter: 'invert(1)' }} draggable={false} />
    </button>
  );
}

/* ---------- Fundo com a capa oficial ---------- */
export function Cover({ children, strong = false }: { children: ReactNode; strong?: boolean }) {
  return (
    <div className="relative min-h-dvh overflow-hidden bg-night-950">
      {/* mobile: capa inteira no topo (o título faz parte da arte); desktop: capa como fundo */}
      <img src="/capa.png" alt="Cidade Dorme" draggable={false}
        className="absolute inset-x-0 top-0 aspect-video w-full object-cover md:aspect-auto md:h-full" />
      <div className={`absolute inset-0 ${strong
        ? 'bg-gradient-to-b from-night-950/30 via-night-950/85 to-night-950'
        : 'bg-gradient-to-b from-transparent via-night-950/10 to-night-950'}`}
        style={{ backgroundSize: '100% 100%' }} />
      <div className="absolute inset-x-0 top-[calc(100vw*0.5625*0.7)] bottom-0 bg-gradient-to-b from-transparent to-night-950 md:hidden" />
      <div className="relative z-10 min-h-dvh">{children}</div>
    </div>
  );
}
