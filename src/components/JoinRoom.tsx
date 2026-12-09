import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Camera, Hash } from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import { api, type RoomLookup } from '../lib/api';
import { randomAvatarId } from '../lib/avatars';
import { parseInvite } from '../lib/utils';
import { AvatarPicker } from './AvatarPicker';
import { Btn, Stage, useAction } from './ui';

function QrScanner({ onResult }: { onResult: (text: string) => void }) {
  const [err, setErr] = useState<string | null>(null);
  const done = useRef(false);
  useEffect(() => {
    const id = 'qr-reader';
    const scanner = new Html5Qrcode(id);
    let started = false;
    scanner
      .start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 220, height: 220 } },
        (text) => { if (!done.current) { done.current = true; onResult(text); } }, () => {})
      .then(() => { started = true; })
      .catch(() => setErr('Não foi possível abrir a câmera. Permita o acesso no navegador ou use o código da sala.'));
    return () => {
      if (started) scanner.stop().then(() => scanner.clear()).catch(() => {});
    };
  }, [onResult]);
  return (
    <div>
      <div id="qr-reader" className="overflow-hidden rounded-lg border border-silver-400/30 bg-black" />
      {err && <p className="mt-3 text-sm text-red-200">{err}</p>}
      {!err && <p className="mt-3 text-center text-sm text-silver-400">Aponte a câmera para o QR Code da sala.</p>}
    </div>
  );
}

export function JoinRoom({ initial, onBack, onEnter }: {
  initial: { code: string | null; token: string | null } | null; onBack: () => void; onEnter: (roomId: string) => void;
}) {
  const [tab, setTab] = useState<'code' | 'qr'>('code');
  const [code, setCode] = useState(initial?.code ?? '');
  const [token, setToken] = useState<string | null>(initial?.token ?? null);
  const [info, setInfo] = useState<RoomLookup | null>(null);
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState(randomAvatarId());
  const [problem, setProblem] = useState<string | null>(null);
  const { run, busy } = useAction();

  const lookup = async (c: string | null, t: string | null) => {
    setProblem(null); setInfo(null);
    if (!c && !t) { setProblem('Digite o código da sala.'); return; }
    const r = await run('lookup', () => api.lookupRoom(c, t));
    if (!r) return;
    if (!r.found) { setProblem('Sala não encontrada. Confira o código ou o QR Code.'); return; }
    if (r.already_member && r.room_id) { onEnter(r.room_id); return; }
    if (r.status !== 'lobby') { setProblem('Esta partida já começou. Não é possível entrar agora.'); return; }
    if (r.full) { setProblem('A sala está cheia.'); return; }
    setInfo(r);
  };

  // link de convite: a sala já vem identificada
  useEffect(() => { if (initial?.code || initial?.token) void lookup(initial.code, initial.token); /* eslint-disable-next-line */ }, []);

  const onScan = (text: string) => {
    const p = parseInvite(text);
    setCode(p.code ?? ''); setToken(p.token);
    setTab('code');
    void lookup(p.code, p.token);
  };

  const join = async () => {
    const id = await run('join', () => api.joinRoom(code || null, token, name.trim(), avatar));
    if (id) onEnter(id);
  };

  const back = (
    <button className="inline-flex items-center gap-1 text-sm text-silver-300 hover:text-white" onClick={onBack}><ArrowLeft size={16} />Voltar</button>
  );

  if (info) {
    return (
      <Stage
        header={<div className="flex items-center justify-between gap-3"><h1 className="title-serif text-xl sm:text-2xl">Entrar na sala</h1>{back}</div>}
        footer={<Btn className="w-full !py-3.5" loading={busy === 'join'} disabled={name.trim().length < 2} onClick={() => void join()}>Entrar na sala</Btn>}
      >
        <div className="space-y-5" onKeyDown={(e) => { if (e.key === 'Enter' && name.trim().length >= 2) void join(); }}>
          <div className="rounded-lg border border-silver-400/25 bg-night-950/60 p-3 text-center">
            <p className="text-sm text-silver-400">Você vai entrar na sala</p>
            <p className="title-serif text-xl">{info.name}</p>
            <p className="text-xs text-silver-500">{info.players} participante(s) até agora</p>
          </div>
          <label className="block">
            <span className="mb-1 block text-sm text-silver-300">Seu nome ou apelido</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} autoComplete="off" autoFocus />
          </label>
          <div>
            <span className="mb-2 block text-sm text-silver-300">Seu avatar</span>
            <AvatarPicker value={avatar} onChange={setAvatar} />
          </div>
          <button type="button" className="w-full text-center text-sm text-silver-400 hover:text-white" onClick={() => { setInfo(null); setProblem(null); }}>Usar outro código</button>
        </div>
      </Stage>
    );
  }

  return (
    <Stage
      header={<div className="flex items-center justify-between gap-3"><h1 className="title-serif text-xl sm:text-2xl">Participar de partida</h1>{back}</div>}
      footer={tab === 'code' ? (
        <Btn className="w-full !py-3.5" loading={busy === 'lookup'} disabled={code.length < 6 && !token} onClick={() => void lookup(code, token)}>Buscar sala</Btn>
      ) : undefined}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2" role="tablist">
          {([['code', 'Código da sala', Hash], ['qr', 'QR Code', Camera]] as const).map(([k, label, Icon]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setProblem(null); }}
              className={`btn ${tab === k ? 'border-silver-200 bg-night-700 text-white' : 'border-silver-400/30 text-silver-400'}`}><Icon size={16} />{label}</button>
          ))}
        </div>
        {tab === 'code' ? (
          <input className="input text-center font-serif text-2xl uppercase tracking-[.3em]" value={code} maxLength={6} autoCapitalize="characters" autoComplete="off"
            placeholder="CÓDIGO" aria-label="Código da sala"
            onKeyDown={(e) => { if (e.key === 'Enter') void lookup(code, token); }}
            onChange={(e) => { setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')); setToken(null); }} />
        ) : <QrScanner onResult={onScan} />}
        {problem && <p className="rounded-lg border border-blood-500/50 bg-blood-600/15 px-3 py-2 text-sm text-red-100" role="alert">{problem}</p>}
      </div>
    </Stage>
  );
}
