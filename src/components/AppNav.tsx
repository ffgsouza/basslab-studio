import React from 'react';
import { AudioLines, Gamepad2, GraduationCap, Guitar, HandMetal, ListMusic, LucideIcon, SquarePlay } from 'lucide-react';

export type AppTab = 'simulator' | 'tuner' | 'importer' | 'youtube' | 'minigame' | 'techniques' | 'academy';

const TABS: { id: AppTab; label: string; icon: LucideIcon }[] = [
  { id: 'simulator', label: 'Simulador', icon: Guitar },
  { id: 'academy', label: 'Academia', icon: GraduationCap },
  { id: 'techniques', label: 'Técnicas', icon: HandMetal },
  { id: 'minigame', label: 'Minigame', icon: Gamepad2 },
  { id: 'importer', label: 'Músicas', icon: ListMusic },
  { id: 'youtube', label: 'YouTube', icon: SquarePlay },
  { id: 'tuner', label: 'Afinador', icon: AudioLines },
];

interface AppNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  /** 'rail' = trilho lateral (tablet/desktop); 'bar' = barra inferior (celular). */
  variant: 'rail' | 'bar';
}

export const AppNav: React.FC<AppNavProps> = ({ activeTab, onSelectTab, variant }) => (
  <nav
    aria-label="Seções do aplicativo"
    className={
      variant === 'rail'
        ? 'hidden w-[88px] shrink-0 flex-col gap-1 overflow-y-auto px-2 pb-2 md:flex'
        : 'grid shrink-0 grid-cols-7 border-t desk-border-subtle px-1 pb-[env(safe-area-inset-bottom)] md:hidden'
    }
  >
    {TABS.map(({ id, label, icon: Icon }) => (
      <button
        key={id}
        type="button"
        onClick={() => onSelectTab(id)}
        aria-current={activeTab === id ? 'page' : undefined}
        className="nav-item shrink-0"
      >
        <Icon className="h-[22px] w-[22px]" strokeWidth={1.9} />
        <span className={variant === 'bar' ? 'text-[11px]' : undefined}>{label}</span>
      </button>
    ))}
  </nav>
);
