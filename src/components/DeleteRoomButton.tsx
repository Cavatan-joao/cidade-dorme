import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { Btn, ConfirmDialog, useAction } from './ui';

/** Apaga a sala (somente o Host dono). Todos os participantes voltam para a tela inicial. */
export function DeleteRoomButton({ roomId, roomName, className = '' }: { roomId: string; roomName: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const { run } = useAction();
  return (
    <>
      <Btn variant="danger" className={className} onClick={() => setOpen(true)}><Trash2 size={16} />Apagar sala</Btn>
      <ConfirmDialog open={open} title="Apagar sala?" confirmLabel="Apagar sala"
        text={`A sala "${roomName}" e todos os dados dela serão apagados, e todos os participantes serão removidos. Isso não pode ser desfeito.`}
        onClose={() => setOpen(false)}
        onConfirm={async () => {
          const ok = await run('del-room', () => api.deleteRoom(roomId).then(() => true));
          if (ok) window.dispatchEvent(new Event('cd:left'));
        }} />
    </>
  );
}
