import { useState } from 'react';
import { ArrowLeft, Crown, Dices } from 'lucide-react';
import { api } from '../lib/api';
import { randomAvatarId } from '../lib/avatars';
import { AvatarPicker } from './AvatarPicker';
import { Btn, Cover, useAction } from './ui';
import { ShareCard } from './ShareCard';

export function CreateRoom({ onBack, onEnter }: { onBack: () => void; onEnter: (roomId: string) => void }) {
  const [roomName, setRoomName] = useState('');
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState(randomAvatarId());
  const [mode, setMode] = useState<'HOST' | 'RANDOM'>('HOST');
  const [created, setCreated] = useState<{ room_id: string; room_code: string; invite_token: string } | null>(null);
  const { run, busy } = useAction();

  const valid = roomName.trim().length >= 2 && name.trim().length >= 2;

  const submit = async () => {
    const r = await run('create', () => api.createRoom(roomName.trim(), name.trim(), avatar, mode));
    if (r) setCreated(r);
  };

  if (created) {
    return (
      <Cover strong>
        <main className="mx-auto max-w-md px-6 py-10 pt-[48vw] md:pt-40">
          <div className="panel p-6 animate-rise">
            <h1 className="title-serif mb-1 text-center text-2xl">Sala criada</h1>
            <p className="mb-6 text-center text-sm text-silver-400">{roomName.trim()}. Chame os jogadores.</p>
            <ShareCard code={created.room_code} token={created.invite_token} roomName={roomName.trim()} onPanel={() => onEnter(created.room_id)} />
          </div>
        </main>
      </Cover>
    );
  }

  return (
    <Cover strong>
      <main className="mx-auto max-w-md px-6 py-6 pt-[40vw] md:pt-40">
        <button className="mb-4 inline-flex items-center gap-1 text-sm text-silver-300 hover:text-white" onClick={onBack}><ArrowLeft size={16} />Voltar</button>
        <form className="panel space-y-5 p-6 animate-rise" onSubmit={(e) => { e.preventDefault(); if (valid) void submit(); }}>
          <h1 className="title-serif text-2xl">Criar nova partida</h1>
          <label className="block">
            <span className="mb-1 block text-sm text-silver-300">Nome da sala</span>
            <input className="input" value={roomName} onChange={(e) => setRoomName(e.target.value)} maxLength={40} placeholder="Ex.: Noite de sexta" autoComplete="off" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-silver-300">Seu nome ou apelido</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder="Como os outros vão ver você" autoComplete="off" />
          </label>
          <div>
            <span className="mb-2 block text-sm text-silver-300">Seu avatar</span>
            <AvatarPicker value={avatar} onChange={setAvatar} />
          </div>
          <fieldset>
            <legend className="mb-2 text-sm text-silver-300">Quem será o Narrador?</legend>
            <div className="grid gap-2">
              {([
                ['HOST', 'Serei o Narrador', 'Você conduz a primeira partida e não recebe personagem.', Crown],
                ['RANDOM', 'Sortear Narrador', 'O sistema sorteia uma pessoa da sala. Você continua administrando.', Dices],
              ] as const).map(([v, t, d, Icon]) => (
                <label key={v} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition ${mode === v ? 'border-silver-200 bg-night-700/60' : 'border-silver-400/25 hover:border-silver-400/60'}`}>
                  <input type="radio" name="mode" className="mt-1 accent-white" checked={mode === v} onChange={() => setMode(v)} />
                  <span><span className="flex items-center gap-2 font-medium text-silver-100"><Icon size={16} />{t}</span><span className="text-sm text-silver-400">{d}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          <Btn type="submit" className="w-full !py-4" loading={busy === 'create'} disabled={!valid}>Criar sala</Btn>
        </form>
      </main>
    </Cover>
  );
}
