import React, { useEffect, useId, useRef } from 'react';
import { findTeacherAvatar, TeacherAvatarId } from '../../profile/teacherAvatars';
import { AVATAR_ART } from './avatarArt';

export type TeacherMood = 'idle' | 'thinking' | 'speaking';

interface TeacherAvatarProps {
  id: TeacherAvatarId;
  /** "rosto" aproxima a câmera, para tamanhos de ícone. */
  crop?: 'busto' | 'rosto';
  /** Sem valor, o retrato fica parado. */
  mood?: TeacherMood;
  className?: string;
}

const FACE = {
  homem:
    'M86 92 C86 60 100 50 120 50 C140 50 154 60 154 92 C154 112 151 126 143 137 C136 146 128 150 120 150 C112 150 104 146 97 137 C89 126 86 112 86 92 Z',
  mulher:
    'M88 92 C88 62 101 52 120 52 C139 52 152 62 152 92 C152 110 148 122 140 133 C133 142 127 147 120 147 C113 147 107 142 100 133 C92 122 88 110 88 92 Z',
};

/** Encaixa a cabeça, desenhada mais alta, sobre o pescoço. */
const HEAD_OFFSET = 'translate(0 13)';

const random = (min: number, max: number) => min + Math.random() * (max - min);

/**
 * Pisca, respira, muda a cabeça de posição e mexe a boca. Cada gesto é uma transição curta disparada por
 * temporizador: entre um e outro o navegador não redesenha nada, ao contrário de uma animação CSS infinita.
 */
function useLiveliness(ref: React.RefObject<SVGSVGElement | null>, mood: TeacherMood | undefined) {
  useEffect(() => {
    const svg = ref.current;
    if (!svg || !mood || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const timers = new Set<number>();
    const after = (ms: number, run: () => void) => {
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        run();
      }, ms);
      timers.add(timer);
    };

    const blink = () => {
      svg.dataset.blink = '';
      after(130, () => {
        delete svg.dataset.blink;
        after(Math.random() < 0.15 ? 160 : random(2200, 5600), blink);
      });
    };

    const moveHead = () => {
      const thinking = mood === 'thinking';
      svg.style.setProperty('--head-tilt', `${thinking ? random(3, 6) : random(-3, 3)}deg`);
      svg.style.setProperty('--head-x', `${random(-2, 2)}px`);
      svg.style.setProperty('--head-y', `${random(-1, 1.5)}px`);
      svg.style.setProperty('--gaze-x', `${thinking ? 2.4 : random(-1.2, 1.2)}px`);
      svg.style.setProperty('--gaze-y', `${thinking ? -2 : 0}px`);
      after(mood === 'speaking' ? random(700, 1500) : random(2600, 5200), moveHead);
    };

    const talk = () => {
      const shapes = ['fechada', 'meia', 'aberta', 'redonda'].filter((s) => s !== svg.dataset.mouth);
      svg.dataset.mouth = shapes[Math.floor(Math.random() * shapes.length)];
      after(random(80, 160), talk);
    };

    const stop = () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
      delete svg.dataset.blink;
      delete svg.dataset.mouth;
    };

    // O painel existe em duas versões (tela grande e celular): só a visível se mexe
    const observer = new IntersectionObserver(([entry]) => {
      stop();
      if (!entry.isIntersecting) return;
      after(random(600, 2000), blink);
      moveHead();
      if (mood === 'speaking') talk();
    });
    observer.observe(svg);
    return () => {
      observer.disconnect();
      stop();
    };
  }, [ref, mood]);
}

/** Retrato do professor, decorativo: o nome dele sempre aparece em texto ao lado ou no botão. */
export const TeacherAvatar: React.FC<TeacherAvatarProps> = ({ id, crop = 'busto', mood, className = '' }) => {
  const ref = useRef<SVGSVGElement | null>(null);
  const uid = useId();
  useLiveliness(ref, mood);

  const art = AVATAR_ART[id];
  const woman = findTeacherAvatar(id)?.gender === 'mulher';
  const face = FACE[woman ? 'mulher' : 'homem'];
  const [top, bottom, glow] = art.backdrop;

  const eye = (x: number, side: 1 | -1) => (
    <g transform={`translate(${x} 99) scale(${side} 1)`}>
      <path d="M-9.5 0.5 Q-1 -8.5 9.5 -1 Q1 6 -9.5 0.5 Z" fill="#fbf7f2" />
      <g className="teacher-gaze">
        <circle cy={-1} r={4.3} fill={art.iris} />
        <circle cy={-1} r={2} fill="#0d0907" />
        <circle cx={side * -1.5} cy={-2.6} r={1.2} fill="#ffffff" />
      </g>
      <path
        d={woman ? 'M-9.5 0.5 Q-1 -9 9.5 -1.5 L13 -4.5' : 'M-9.5 0.5 Q-1 -9 9.5 -1'}
        fill="none"
        stroke="#1a100c"
        strokeWidth={woman ? 2.4 : 1.8}
        strokeLinecap="round"
      />
      <g className="teacher-lid">
        <path d="M-10.5 0.5 Q-1 -10.5 10.5 -1 Q1 7.5 -10.5 0.5 Z" fill={art.shade} />
        <path d="M-9.5 1 Q1 6.5 9.5 0" fill="none" stroke="#1a100c" strokeWidth={2} strokeLinecap="round" />
      </g>
      <path
        d={woman ? 'M-9 -10 Q1 -16.5 12 -10.5 Q1 -13.5 -9 -10 Z' : 'M-10 -10.5 Q1 -17 12 -10 L11.5 -8 Q1 -13 -10 -7.5 Z'}
        fill={art.brow}
        stroke={art.brow}
        strokeWidth={1}
        strokeLinejoin="round"
      />
    </g>
  );

  return (
    <svg
      ref={ref}
      viewBox={crop === 'rosto' ? '54 32 132 132' : '0 0 240 240'}
      className={`teacher-avatar ${className}`}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${uid}-bg`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
        <radialGradient id={`${uid}-glow`} cx="0.5" cy="0.4" r="0.5">
          <stop offset="0" stopColor={glow} stopOpacity="0.75" />
          <stop offset="1" stopColor={glow} stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${uid}-face`}>
          <path d={face} />
        </clipPath>
      </defs>

      <rect width="240" height="240" fill={`url(#${uid}-bg)`} />
      <rect width="240" height="240" fill={`url(#${uid}-glow)`} />

      <g transform={HEAD_OFFSET}>
        <g className="teacher-head">{art.hairBack}</g>
      </g>

      <path
        d={woman ? 'M105 134 L105 172 Q104 180 96 184 Q120 206 144 184 Q136 180 135 172 L135 134 Z' : 'M99 134 L99 168 Q98 176 90 180 Q120 206 150 180 Q142 176 141 168 L141 134 Z'}
        fill={art.shade}
      />
      {art.outfit}

      {/* Braço do baixo, com a mão do instrumento à mostra */}
      <g transform="translate(203 244) rotate(7)">
        <rect x={-7} y={-140} width={14} height={150} fill="#3a251a" />
        <rect x={-9} y={-140} width={2.5} height={150} fill={art.bass[0]} />
        <path d="M-7 -112 h14 M-7 -86 h14 M-7 -62 h14 M-7 -39 h14 M-7 -18 h14" stroke="#c9ccd4" strokeWidth={1.6} />
        <path d="M-8 -139 L-11 -152 C-13 -168 -11 -184 -4 -190 C2 -194 9 -190 10 -182 C12 -166 10 -152 7 -139 Z" fill={art.bass[1]} />
        <rect x={-8} y={-141} width={16} height={3.5} fill="#f4f1ea" />
        {[-150, -160, -170, -180].map((y) => (
          <rect key={y} x={-19} y={y - 2.5} width={9} height={5} rx={2} fill="#d5d8df" />
        ))}
        <path
          d="M-4.5 10 V-140 L-5 -150 M-1.5 10 V-140 L-2 -160 M1.5 10 V-140 L1 -170 M4.5 10 V-140 L4 -180"
          fill="none"
          stroke="#e9ebf0"
          strokeWidth={0.9}
        />
      </g>

      <g transform={HEAD_OFFSET}>
        <g className="teacher-head">
          <ellipse cx={woman ? 88 : 86} cy={101} rx={6} ry={10} fill={art.shade} />
          <ellipse cx={woman ? 152 : 154} cy={101} rx={6} ry={10} fill={art.shade} />
          <path d={face} fill={art.shade} />
          <g clipPath={`url(#${uid}-face)`}>
            <path d={face} fill={art.skin} transform="translate(-7 -3)" />
            <ellipse cx={100} cy={115} rx={10} ry={6} fill={art.lip} opacity={0.13} />
            <ellipse cx={140} cy={115} rx={10} ry={6} fill={art.lip} opacity={0.13} />
            {art.beard}
          </g>
          {eye(105, -1)}
          {eye(135, 1)}

          <path d="M121 97 C122 106 126 111 128.5 116 C129 121 124 122 120 122 C116 122 111.5 121 111.5 117 C115 120 119 119 120.5 116 C122 111 121 104 121 97 Z" fill={art.shade} />
          <path d="M112.5 119 Q115 121.5 117.5 120.5 M122.5 120.5 Q125 121.5 127.5 119" fill="none" stroke="#1a0d08" strokeWidth={1.7} strokeLinecap="round" opacity={0.55} />

          <g className="teacher-mouth" data-shape="fechada">
            <path d={woman ? 'M108 131 Q115 127.5 120 129.5 Q125 127.5 132 131 Q120 141 108 131 Z' : 'M107 131.5 Q114 129 120 130.5 Q126 129 133 131.5 Q120 139 107 131.5 Z'} fill={art.lip} />
            <path d="M106 130.5 Q120 137 134 130.5" fill="none" stroke="#3d1712" strokeWidth={1.7} strokeLinecap="round" />
          </g>
          {mood && (
            <>
              <g className="teacher-mouth" data-shape="meia">
                <path d="M108 130.5 Q120 126.5 132 130.5 Q120 142 108 130.5 Z" fill={art.lip} />
                <path d="M110.5 131 Q120 129.5 129.5 131 Q120 137.5 110.5 131 Z" fill="#3d1210" />
              </g>
              <g className="teacher-mouth" data-shape="aberta">
                <path d="M107 129.5 Q120 124.5 133 129.5 Q131 145 120 145 Q109 145 107 129.5 Z" fill={art.lip} />
                <path d="M110 130.5 Q120 127.5 130 130.5 Q128 141.5 120 141.5 Q112 141.5 110 130.5 Z" fill="#3d1210" />
                <path d="M111 130.5 Q120 128 129 130.5 L128 133.5 Q120 132 112 133.5 Z" fill="#fbf7f2" />
              </g>
              <g className="teacher-mouth" data-shape="redonda">
                <ellipse cx={120} cy={134} rx={7.5} ry={7} fill={art.lip} />
                <ellipse cx={120} cy={134} rx={4.4} ry={4.2} fill="#3d1210" />
              </g>
            </>
          )}
          {art.front}
        </g>
      </g>
    </svg>
  );
};
