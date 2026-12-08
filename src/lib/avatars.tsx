import {
  Axe, Bird, Bell, Castle, Crown, Feather, Flame, Gem, Ghost, Hammer, Key, Landmark, Scroll, Shield, Skull, Swords, Wand, type LucideIcon,
} from 'lucide-react';

export interface AvatarDef { id: string; label: string; Icon: LucideIcon; color: string }

export const AVATARS: AvatarDef[] = [
  { id: 'crown', label: 'Coroa', Icon: Crown, color: '#e6c15a' },
  { id: 'sword', label: 'Espadas', Icon: Swords, color: '#8fb4ff' },
  { id: 'shield', label: 'Escudo', Icon: Shield, color: '#5fd0c0' },
  { id: 'castle', label: 'Castelo', Icon: Castle, color: '#b79cff' },
  { id: 'axe', label: 'Machado', Icon: Axe, color: '#ff9f6b' },
  { id: 'wand', label: 'Mago', Icon: Wand, color: '#d98cff' },
  { id: 'flame', label: 'Tocha', Icon: Flame, color: '#ff7a59' },
  { id: 'raven', label: 'Corvo', Icon: Bird, color: '#9fb0d6' },
  { id: 'ghost', label: 'Fantasma', Icon: Ghost, color: '#c8d4ee' },
  { id: 'skull', label: 'Caveira', Icon: Skull, color: '#e0e0e0' },
  { id: 'key', label: 'Chave', Icon: Key, color: '#f0d27a' },
  { id: 'scroll', label: 'Pergaminho', Icon: Scroll, color: '#e8c9a0' },
  { id: 'bell', label: 'Sino', Icon: Bell, color: '#ffd166' },
  { id: 'feather', label: 'Pena', Icon: Feather, color: '#7ee0a8' },
  { id: 'hammer', label: 'Martelo', Icon: Hammer, color: '#ff8fa3' },
  { id: 'gem', label: 'Gema', Icon: Gem, color: '#6fd3ff' },
  { id: 'church', label: 'Igreja', Icon: Landmark, color: '#a7b6d9' },
];

export function randomAvatarId(): string {
  return AVATARS[Math.floor(Math.random() * AVATARS.length)].id;
}

export function Avatar({ id, alive = true, size = 44, className = '' }: { id: string; alive?: boolean; size?: number; className?: string }) {
  const def = AVATARS.find((a) => a.id === id) ?? AVATARS[0];
  const color = alive ? def.color : '#7b8296';
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full border transition-all duration-500 ${className}`}
      style={{
        width: size,
        height: size,
        borderColor: `${color}66`,
        background: alive ? `radial-gradient(circle at 30% 25%, ${color}33, #0e1630 70%)` : '#161a26',
        filter: alive ? 'none' : 'grayscale(1)',
      }}
      aria-label={def.label}
    >
      <def.Icon size={Math.round(size * 0.5)} color={color} strokeWidth={1.7} />
    </span>
  );
}
