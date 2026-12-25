import React from 'react';

/** Marca do BassLab: as quatro cordas do baixo, da mais grossa (Mi) à mais fina (Sol). */
export const BrandMark: React.FC<{ className?: string }> = ({ className = 'h-8 w-8' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <rect x="3" y="4" width="6" height="24" rx="3" fill="#ff5d5d" />
    <rect x="12" y="9" width="4.8" height="19" rx="2.4" fill="#f7d046" />
    <rect x="19.8" y="6" width="3.6" height="22" rx="1.8" fill="#4db8ff" />
    <rect x="26.4" y="13" width="2.6" height="15" rx="1.3" fill="#3ddc97" />
  </svg>
);
