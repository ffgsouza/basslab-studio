import React from 'react';
import { HelpButton } from './HelpButton';

interface IsolatedInputToggleProps {
  isolated: boolean;
  onChange: (isolated: boolean) => void;
}

/** Sem fone, o microfone ouviria o próprio app e contaria a guia como nota tocada. */
export const IsolatedInputToggle: React.FC<IsolatedInputToggleProps> = ({ isolated, onChange }) => (
  <div className="flex items-center gap-1 text-[13px] desk-muted">
    <label className="flex cursor-pointer items-center gap-2">
      <input
        type="checkbox"
        checked={isolated}
        onChange={(e) => onChange(e.target.checked)}
        className="shrink-0"
        style={{ accentColor: 'var(--accent)' }}
      />
      <span>Estou de fone ou com cabo (P10){!isolated && ': guia e bateria mudos'}</span>
    </label>
    <HelpButton title="Fone ou cabo P10">
      <p>
        Marque se você ouve o app no fone ou se o baixo entra por cabo. Assim o som guia e a bateria podem tocar
        durante a avaliação.
      </p>
      <p>
        Sem isso, som guia e bateria ficam mudos para o microfone não ouvir o app e contar esse som como nota sua.
      </p>
    </HelpButton>
  </div>
);
