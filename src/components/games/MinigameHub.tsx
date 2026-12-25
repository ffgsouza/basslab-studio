import React, { useState } from 'react';
import { EchoGame } from './EchoGame';
import { MinigameProps } from './GameShell';
import { InvadersGame } from './InvadersGame';
import { PitchFlightGame } from './PitchFlightGame';

type MinigameId = 'hero' | 'invaders' | 'echo' | 'flight';

const GAMES: Array<{ id: MinigameId; label: string }> = [
  { id: 'hero', label: 'Bass Hero' },
  { id: 'invaders', label: 'Invasores do braço' },
  { id: 'echo', label: 'Eco' },
  { id: 'flight', label: 'Voo do pitch' },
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
      <div className="overflow-x-auto">
        <div role="group" aria-label="Escolher minigame" className="desk-segment">
          {GAMES.map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={selected === id} onClick={() => setSelected(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {selected === 'hero' && hero}
      {selected === 'invaders' && <InvadersGame key={key} {...game} />}
      {selected === 'echo' && <EchoGame key={key} {...game} />}
      {selected === 'flight' && <PitchFlightGame key={key} {...game} />}
    </div>
  );
};
