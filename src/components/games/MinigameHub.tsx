import React, { useState } from 'react';
import { Ear, Gamepad2, Music, Rocket } from 'lucide-react';
import { EchoGame } from './EchoGame';
import { MinigameProps } from './GameShell';
import { InvadersGame } from './InvadersGame';
import { PitchFlightGame } from './PitchFlightGame';

type MinigameId = 'hero' | 'invaders' | 'echo' | 'flight';

const GAMES: Array<{ id: MinigameId; label: string; trains: string; icon: typeof Music }> = [
  { id: 'hero', label: 'Bass Hero', trains: 'Tocar a música', icon: Music },
  { id: 'invaders', label: 'Invasores do braço', trains: 'Notas no braço', icon: Gamepad2 },
  { id: 'echo', label: 'Eco', trains: 'Ouvido e memória', icon: Ear },
  { id: 'flight', label: 'Voo do pitch', trains: 'Afinação, slide e bend', icon: Rocket },
];

interface MinigameHubProps extends MinigameProps {
  /** Muda quando outra música é escolhida: nesse caso volta para o Bass Hero. */
  songId: string;
  /** Bass Hero, que depende da música carregada e é montado pelo App. */
  hero: React.ReactNode;
}

export const MinigameHub: React.FC<MinigameHubProps> = ({ songId, hero, ...game }) => {
  const [selected, setSelected] = useState<MinigameId>('hero');
  const [lastSongId, setLastSongId] = useState(songId);
  if (songId !== lastSongId) {
    setLastSongId(songId);
    setSelected('hero');
  }

  // Trocar a afinação reinicia o jogo: as notas geradas valem só para a anterior
  const key = game.tuning.id;
  return (
    <div className="space-y-3">
      <div role="group" aria-label="Escolher minigame" className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {GAMES.map(({ id, label, trains, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={selected === id}
            onClick={() => setSelected(id)}
            className={`flex min-h-12 items-center gap-2.5 px-3 py-2 text-left ${
              selected === id ? 'desk-btn-soft-accent' : 'desk-btn'
            }`}
          >
            <Icon className="h-5 w-5 shrink-0" />
            <span className="min-w-0">
              <span className="block text-sm font-semibold leading-tight">{label}</span>
              <span className="block text-[11px] desk-muted">{trains}</span>
            </span>
          </button>
        ))}
      </div>

      {selected === 'hero' && hero}
      {selected === 'invaders' && <InvadersGame key={key} {...game} />}
      {selected === 'echo' && <EchoGame key={key} {...game} />}
      {selected === 'flight' && <PitchFlightGame key={key} {...game} />}
    </div>
  );
};
