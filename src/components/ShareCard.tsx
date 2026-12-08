import { Check, Copy, Share2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import { copyText, roomLink } from '../lib/utils';
import { Btn, useToast } from './ui';

export function ShareCard({ code, token, roomName, onPanel }: { code: string; token: string; roomName: string; onPanel?: () => void }) {
  const link = roomLink(code, token);
  const { push } = useToast();
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);

  const doCopy = async (what: 'code' | 'link') => {
    const ok = await copyText(what === 'code' ? code : link);
    if (ok) { setCopied(what); push('success', what === 'code' ? 'Código copiado.' : 'Link copiado.'); setTimeout(() => setCopied(null), 1800); }
    else push('error', 'Não foi possível copiar. Copie manualmente.');
  };

  const share = async () => {
    const data = { title: 'Cidade Dorme', text: `Entre na sala "${roomName}" do Cidade Dorme. Código: ${code}`, url: link };
    if (navigator.share) {
      try { await navigator.share(data); } catch { /* usuário cancelou */ }
    } else {
      await doCopy('link');
    }
  };

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="rounded-xl bg-white p-3 shadow-[0_0_40px_rgba(180,200,255,.15)]">
        <QRCodeSVG value={link} size={176} level="M" bgColor="#ffffff" fgColor="#04060d" />
      </div>
      <div className="text-center">
        <p className="text-sm text-silver-400">Código da sala</p>
        <p className="font-serif text-4xl tracking-[.3em] text-moon" aria-label={`Código ${code.split('').join(' ')}`}>{code}</p>
      </div>
      <div className="grid w-full grid-cols-2 gap-3">
        <Btn variant="ghost" onClick={() => doCopy('code')}>{copied === 'code' ? <Check size={16} /> : <Copy size={16} />}Copiar código</Btn>
        <Btn variant="ghost" onClick={() => doCopy('link')}>{copied === 'link' ? <Check size={16} /> : <Copy size={16} />}Copiar link</Btn>
      </div>
      <Btn variant="ghost" className="w-full" onClick={share}><Share2 size={16} />Compartilhar</Btn>
      {onPanel && <Btn className="w-full !py-4" onClick={onPanel}>Acessar painel</Btn>}
    </div>
  );
}
