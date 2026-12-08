import { AVATARS, Avatar } from '../lib/avatars';

export function AvatarPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  return (
    <div role="radiogroup" aria-label="Escolha seu avatar" className="grid grid-cols-6 gap-2 sm:grid-cols-9">
      {AVATARS.map((a) => (
        <button key={a.id} type="button" role="radio" aria-checked={value === a.id} aria-label={a.label} title={a.label}
          onClick={() => onChange(a.id)}
          className={`flex items-center justify-center rounded-full p-0.5 transition ${value === a.id ? 'bg-silver-100/90 ring-2 ring-silver-100' : 'opacity-70 hover:opacity-100'}`}>
          <Avatar id={a.id} size={44} />
        </button>
      ))}
    </div>
  );
}
