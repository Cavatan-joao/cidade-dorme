import { useEffect, useState } from 'react';
import { Minus, Plus, RotateCcw, Settings2 } from 'lucide-react';
import { api } from '../lib/api';
import { BANDS, countMessage, customCounts, roleCounts } from '../lib/utils';
import type { Room } from '../types';
import { Btn, Modal, useToast } from './ui';

function Stepper({ label, value, min, max, onChange, note }: {
  label: string; value: number; min: number; max: number; onChange: (v: number) => void; note?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-silver-400/15 bg-night-950/50 px-3 py-2">
      <div>
        <p className="text-sm text-silver-100">{label}</p>
        <p className="text-xs text-silver-500">{note ?? `de ${min} a ${max}`}</p>
      </div>
      <div className="flex items-center gap-1">
        <button className="btn-ghost !p-2" disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`Diminuir ${label}`}><Minus size={16} /></button>
        <span className="w-9 text-center font-serif text-xl tabular-nums">{value}</span>
        <button className="btn-ghost !p-2" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`Aumentar ${label}`}><Plus size={16} /></button>
      </div>
    </div>
  );
}

/** Configuração de classes do Host: tabela por faixa + ajuste manual (máx. = tabela, mín. = 1). Detetives e médicos andam juntos. */
export function RoleConfigPanel({ room, playersCount }: { room: Room; playersCount: number }) {
  const { push } = useToast();
  const actualEff = playersCount - 1; // o Narrador não conta
  const defaultExpected = Math.min(24, Math.max(6, actualEff));
  const [local, setLocal] = useState<{ e: number; a: number | null; s: number | null } | null>(null);
  useEffect(() => { setLocal(null); }, [room.config_expected, room.config_assassins, room.config_specials]);

  const e = local?.e ?? room.config_expected ?? defaultExpected;
  const table = roleCounts(e)!;
  const a = local ? local.a ?? table.assassins : room.config_assassins ?? table.assassins;
  const s = local ? local.s ?? table.detectives : room.config_specials ?? table.detectives;
  const customized = a !== table.assassins || s !== table.detectives;

  const save = (ne: number, na: number | null, ns: number | null) => {
    setLocal({ e: ne, a: na, s: ns });
    api.setRoleConfig(room.id, ne, na, ns).catch((err) => { push('error', (err as Error).message); setLocal(null); });
  };
  const setExpected = (ne: number) => save(ne, null, null);                // nova faixa: volta ao padrão da tabela
  const setA = (v: number) => save(e, v === table.assassins ? null : v, s === table.detectives ? null : s);
  const setS = (v: number) => save(e, a === table.assassins ? null : a, v === table.detectives ? null : v);

  const real = actualEff >= 6 && actualEff <= 24 ? customCounts(actualEff, room.config_assassins, room.config_specials) : null;
  const sameBand = BANDS.findIndex(([x, y]) => e >= x && e <= y) === BANDS.findIndex(([x, y]) => actualEff >= x && actualEff <= y);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-silver-100">Jogadores efetivos esperados</p>
          <p className="text-xs text-silver-500">Sem contar o Narrador. A tabela abaixo define os máximos.</p>
        </div>
        <div className="flex items-center gap-1">
          <button className="btn-ghost !p-2" disabled={e <= 6} onClick={() => setExpected(e - 1)} aria-label="Diminuir jogadores esperados"><Minus size={16} /></button>
          <span className="w-10 text-center font-serif text-2xl tabular-nums">{e}</span>
          <button className="btn-ghost !p-2" disabled={e >= 24} onClick={() => setExpected(e + 1)} aria-label="Aumentar jogadores esperados"><Plus size={16} /></button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[19rem] border-collapse text-center text-xs">
          <thead>
            <tr className="text-silver-400">
              <th className="px-1 py-1.5 text-left font-medium">Jogadores</th><th>Assassinos</th><th>Detetives</th><th>Médicos</th><th>Cidadãos</th>
            </tr>
          </thead>
          <tbody>
            {BANDS.map(([lo, hi]) => {
              const t = roleCounts(lo)!;
              const on = e >= lo && e <= hi;
              return (
                <tr key={lo} onClick={() => setExpected(lo)} className={`cursor-pointer border-t border-silver-400/10 ${on ? 'bg-silver-100/10 text-white' : 'text-silver-300 hover:bg-night-800/60'}`}>
                  <td className="px-1 py-1.5 text-left">{lo === hi ? lo : `${lo} a ${hi}`}</td>
                  <td>{t.assassins}</td><td>{t.detectives}</td><td>{t.doctors}</td><td>restante</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="space-y-2">
        <Stepper label="Assassinos" value={a} min={1} max={table.assassins} onChange={setA} />
        <Stepper label="Detetives" value={s} min={1} max={table.detectives} onChange={setS} note="Médicos acompanham: sempre o mesmo número" />
        <Stepper label="Médicos" value={s} min={1} max={table.detectives} onChange={setS} note="Detetives acompanham: sempre o mesmo número" />
        <div className="flex items-center justify-between rounded-lg border border-silver-400/15 bg-night-950/50 px-3 py-2 text-sm">
          <span className="text-silver-100">Cidadãos</span>
          <span className="font-serif text-xl tabular-nums text-silver-100">{e - a - 2 * s}</span>
        </div>
      </div>

      {customized && (
        <button className="inline-flex items-center gap-1 text-xs text-silver-400 hover:text-white" onClick={() => save(e, null, null)}>
          <RotateCcw size={12} />Voltar ao padrão da tabela
        </button>
      )}

      <p className="rounded-lg border border-silver-400/15 p-3 text-xs text-silver-400">
        {real
          ? <>Com os <b className="text-silver-200">{actualEff}</b> jogadores efetivos atuais, o sorteio usará <b className="text-silver-200">{real.assassins} assassino(s), {real.detectives} detetive(s), {real.doctors} médico(s) e {real.citizens} cidadão(s)</b>.{!sameBand && ' O número atual está em outra faixa: valores acima do máximo dela são reduzidos automaticamente.'}</>
          : (countMessage(actualEff) ?? '')}
        {' '}O ajuste vale para o próximo sorteio (inclusive Novo jogo).
      </p>
    </div>
  );
}

export function RoleConfigButton({ room, playersCount, className = '' }: { room: Room; playersCount: number; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Btn variant="ghost" className={className} onClick={() => setOpen(true)}><Settings2 size={16} />Configurar classes</Btn>
      <Modal open={open} onClose={() => setOpen(false)} title="Configurar classes" wide>
        <RoleConfigPanel room={room} playersCount={playersCount} />
      </Modal>
    </>
  );
}
