import React from 'react';

interface IsolatedInputToggleProps {
  isolated: boolean;
  onChange: (isolated: boolean) => void;
}

/** Sem fone, o microfone ouviria o próprio app e contaria a guia como nota tocada. */
export const IsolatedInputToggle: React.FC<IsolatedInputToggleProps> = ({ isolated, onChange }) => (
  <label className="flex cursor-pointer items-center gap-2 text-[13px] desk-muted">
    <input
      type="checkbox"
      checked={isolated}
      onChange={(e) => onChange(e.target.checked)}
      className="shrink-0"
      style={{ accentColor: 'var(--accent)' }}
    />
    <span>
      Estou de fone ou com cabo (P10).
      {!isolated && ' Sem isso, som guia e bateria ficam mudos para o microfone não ouvir o app.'}
    </span>
  </label>
);
