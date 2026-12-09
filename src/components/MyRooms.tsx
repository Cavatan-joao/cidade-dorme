import { useEffect, useState } from 'react';
import { DoorOpen, Trash2 } from 'lucide-react';
import { api, type MyRoom } from '../lib/api';
import { Btn, ConfirmDialog, Modal, Spinner, useAction } from './ui';

const STATUS: Record<string, string> = { lobby: 'Aguardando jogadores', active: 'Em andamento', closed: 'Encerrada' };

export function MyRoomsModal({ open, onClose, onEnter, onChanged }: {
  open: boolean; onClose: () => void; onEnter: (id: string) => void; onChanged: (n: number) => void;
}) {
  const [rooms, setRooms] = useState<MyRoom[] | null>(null);
  const [del, setDel] = useState<MyRoom | null>(null);
  const { run } = useAction();

  const load = async () => {
    const r = await run('my', () => api.myRooms());
    if (r) { setRooms(r); onChanged(r.length); }
  };
  useEffect(() => { if (open) { setRooms(null); void load(); } /* eslint-disable-next-line */ }, [open]);

  return (
    <>
      <Modal open={open} onClose={onClose} title="Minhas salas">
        {!rooms ? <div className="flex justify-center py-6"><Spinner /></div> : rooms.length === 0 ? (
          <p className="text-sm text-silver-400">Você não tem salas criadas neste navegador.</p>
        ) : (
          <ul className="space-y-3">
            {rooms.map((r) => (
              <li key={r.id} className="rounded-lg border border-silver-400/20 bg-night-950/50 p-3">
                <p className="font-medium text-silver-100">{r.name}</p>
                <p className="text-xs text-silver-400">
                  Código <span className="font-serif tracking-widest text-silver-200">{r.room_code}</span> · {r.players} participante(s) · {STATUS[r.status] ?? r.status}
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Btn variant="ghost" onClick={() => { onEnter(r.id); onClose(); }}><DoorOpen size={16} />Entrar</Btn>
                  <Btn variant="danger" onClick={() => setDel(r)}><Trash2 size={16} />Apagar</Btn>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-xs text-silver-500">
          As salas ficam ligadas a este navegador. Salas sem atividade há mais de 24 horas são apagadas automaticamente.
        </p>
      </Modal>
      <ConfirmDialog open={!!del} title="Apagar sala?" confirmLabel="Apagar sala"
        text={`A sala "${del?.name ?? ''}" e todos os dados dela serão apagados, e quem estiver nela será removido.`}
        onClose={() => setDel(null)}
        onConfirm={async () => { if (del) { await run('del', () => api.deleteRoom(del.id), 'Sala apagada.'); await load(); } }} />
    </>
  );
}
