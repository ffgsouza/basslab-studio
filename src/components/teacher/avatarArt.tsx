import React from 'react';
import { TeacherAvatarId } from '../../profile/teacherAvatars';

/*
 * Retratos desenhados em SVG, em uma área de 240 x 240. Rosto, olhos e boca são comuns (TeacherAvatar.tsx);
 * aqui fica o que distingue cada personagem. Personagens originais: não retratar músicos reais.
 */
export interface AvatarArt {
  skin: string;
  /** Lado do rosto na sombra, pescoço e orelhas. */
  shade: string;
  lip: string;
  iris: string;
  brow: string;
  /** Fundo do retrato: cor de cima, cor de baixo e brilho atrás da cabeça. */
  backdrop: [string, string, string];
  /** Corpo do braço do baixo: madeira e cor da mão (headstock). */
  bass: [string, string];
  /** Atrás do corpo; acompanha a cabeça. */
  hairBack?: React.ReactNode;
  outfit: React.ReactNode;
  /** Barba e sombra, por baixo da boca. */
  beard?: React.ReactNode;
  /** Cabelo da frente, chapéu, óculos e brincos. */
  front: React.ReactNode;
}

const MAN_BODY = 'M26 240 C28 202 50 188 94 176 Q120 196 146 176 C190 188 212 202 214 240 Z';
const WOMAN_BODY = 'M44 240 C46 208 64 193 102 180 Q120 194 138 180 C176 193 194 208 196 240 Z';

const line = (d: string, stroke: string, width = 2, opacity = 1) => (
  <path d={d} fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" opacity={opacity} />
);

/** Mechas grossas: contorno escuro, cor e um fio de luz. */
const locs = (paths: string[], base: string, dark: string, light: string, width = 10) =>
  paths.map((d) => (
    <React.Fragment key={d}>
      {line(d, dark, width + 2.5)}
      {line(d, base, width)}
      <path d={d} fill="none" stroke={light} strokeWidth={width * 0.55} strokeDasharray="1.6 5" opacity={0.55} />
    </React.Fragment>
  ));

/** Cachos: círculos sobrepostos em volta da cabeça. */
const curls = (points: [number, number, number][], base: string, light: string) => (
  <>
    {points.map(([x, y, r]) => (
      <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill={base} />
    ))}
    {points.map(([x, y, r]) => (
      <path
        key={`${x}-${y}`}
        d={`M${x - r * 0.55} ${y - r * 0.1} A${r * 0.55} ${r * 0.55} 0 0 1 ${x + r * 0.35} ${y - r * 0.5}`}
        fill="none"
        stroke={light}
        strokeWidth={2}
        strokeLinecap="round"
        opacity={0.6}
      />
    ))}
  </>
);

const ring = (cx: number, cy: number, r: number, color: string) => (
  <circle cx={cx} cy={cy} r={r} fill="none" stroke={color} strokeWidth={2.4} />
);

const glasses = (frame: string, lens: string, lensOpacity: number, round: boolean) => (
  <g fill={lens} fillOpacity={lensOpacity} stroke={frame} strokeWidth={2.4}>
    <rect x={91.5} y={87} width={26} height={round ? 25 : 21} rx={round ? 12.5 : 7} />
    <rect x={122.5} y={87} width={26} height={round ? 25 : 21} rx={round ? 12.5 : 7} />
    <path d="M117.5 97 Q120 94.5 122.5 97 M91.5 96 L85 94 M148.5 96 L155 94" fill="none" />
  </g>
);

export const AVATAR_ART: Record<TeacherAvatarId, AvatarArt> = {
  'reggae-homem': {
    skin: '#8a5636',
    shade: '#6b3f27',
    lip: '#7a3f34',
    iris: '#3a2114',
    brow: '#1d1411',
    backdrop: ['#1f7a4d', '#0f3d2b', '#f2c230'],
    bass: ['#c98a4b', '#7a4322'],
    hairBack: locs(
      [
        'M90 74 C68 96 66 140 60 184',
        'M88 84 C76 112 78 150 74 198',
        'M150 74 C172 96 174 140 180 184',
        'M152 84 C164 112 162 150 166 198',
        'M94 90 C88 130 92 160 88 202',
        'M146 90 C152 130 148 160 152 202',
      ],
      '#3a2318',
      '#1d110c',
      '#7a5138'
    ),
    outfit: (
      <>
        <path d={MAN_BODY} fill="#5d6b3a" />
        <path d="M94 176 L120 214 L146 176 L156 180 L130 240 L110 240 L84 180 Z" fill="#46522b" />
        <path d="M97 176 Q120 200 143 176 L120 214 Z" fill="#f3ead6" />
        {line('M50 204 L52 240 M190 204 L188 240', '#46522b', 2.5)}
        <path d="M66 214 h26 v20 h-26 Z" fill="none" stroke="#46522b" strokeWidth={2.5} />
      </>
    ),
    beard: (
      <path
        d="M87 108 C89 124 92 134 99 142 C106 151 113 156 120 156 C127 156 134 151 141 142 C148 134 151 124 153 108 C149 120 143 125 133 124 Q120 120 107 124 C97 125 91 120 87 108 Z"
        fill="#1d1411"
      />
    ),
    front: (
      <>
        {locs(['M88 78 C82 92 81 104 82 120', 'M152 78 C158 92 159 104 158 120'], '#3a2318', '#1d110c', '#7a5138', 8)}
        <path d="M82 78 C74 34 98 18 122 18 C148 18 166 36 158 70 C134 54 106 54 82 70 Z" fill="#c8362b" />
        <path d="M79 64 C80 54 84 46 89 39 C108 32 134 32 152 39 C157 46 160 54 161 64 C134 54 106 54 79 64 Z" fill="#f2c230" />
        <path d="M80 78 C80 72 79 68 79 64 C106 54 134 54 161 64 C161 68 160 72 160 78 C134 66 106 66 80 78 Z" fill="#2f9e5b" />
        <path d="M80 80 C106 67 134 67 160 80 L160 71 C134 58 106 58 80 71 Z" fill="#1c2a22" />
        {line('M98 38 L94 58 M110 34 L109 54 M122 33 L122 54 M134 34 L136 55 M145 38 L149 58', '#1c2a22', 1.4, 0.3)}
      </>
    ),
  },
  'reggae-mulher': {
    skin: '#a9693f',
    shade: '#874e2d',
    lip: '#a5433f',
    iris: '#4a2a16',
    brow: '#24150f',
    backdrop: ['#f0a92e', '#b8541f', '#ffe08a'],
    bass: ['#d9a566', '#1f7a4d'],
    hairBack: (
      <>
        <ellipse cx={120} cy={76} rx={43} ry={42} fill="#2b1810" />
        {locs(
          ['M86 88 C72 120 76 160 68 206', 'M90 96 C84 130 88 166 84 212', 'M154 88 C168 120 164 160 172 206', 'M150 96 C156 130 152 166 156 212'],
          '#4a2b1b',
          '#24130c',
          '#9a6a45',
          9
        )}
      </>
    ),
    outfit: (
      <>
        <path d={WOMAN_BODY} fill="#a9693f" />
        <path d="M46 226 C50 214 62 204 78 198 L84 186 L92 183 C98 208 142 208 148 183 L156 186 L162 198 C178 204 190 214 194 226 L196 240 L44 240 Z" fill="#fff4df" />
        <path d="M82 206 C100 222 140 222 158 206 L161 213 C140 230 100 230 79 213 Z" fill="#2f9e5b" />
        <path d="M79 213 C100 230 140 230 161 213 L163 220 C140 238 100 238 77 220 Z" fill="#c8362b" />
      </>
    ),
    front: (
      <>
        {locs(
          ['M116 44 C98 28 84 30 84 14', 'M121 44 C116 26 108 18 112 6', 'M124 44 C134 26 134 16 142 8', 'M126 46 C146 32 156 30 160 18', 'M118 46 C104 38 90 42 80 34'],
          '#4a2b1b',
          '#24130c',
          '#9a6a45',
          9
        )}
        <path d="M86 88 C84 56 102 40 120 40 C138 40 156 56 154 88 C146 72 134 66 120 66 C106 66 94 72 86 88 Z" fill="#3a2115" />
        <path d="M86 78 C92 56 106 47 120 47 C134 47 148 56 154 78 L153 86 C146 69 134 62 120 62 C106 62 94 69 87 86 Z" fill="#f2c230" />
        <path d="M87 82 C94 62 107 55 120 55 C133 55 146 62 153 82 L153 86 C146 69 134 62 120 62 C106 62 94 69 87 86 Z" fill="#2f9e5b" />
        {ring(85, 121, 9, '#f2c230')}
        {ring(155, 121, 9, '#f2c230')}
      </>
    ),
  },
  'rock-homem': {
    skin: '#edbf9b',
    shade: '#d19a75',
    lip: '#b8695a',
    iris: '#4f7d8c',
    brow: '#4a2f20',
    backdrop: ['#7d1f2b', '#22090f', '#ff6a4d'],
    bass: ['#e0b070', '#16161a'],
    hairBack: (
      <path
        d="M120 36 C84 34 72 62 74 96 C75 128 60 156 64 196 C76 206 94 204 98 190 L142 190 C146 204 164 206 176 196 C180 156 165 128 166 96 C168 62 156 34 120 36 Z"
        fill="#4a2c1c"
      />
    ),
    outfit: (
      <>
        <path d={MAN_BODY} fill="#1b1c21" />
        <path d="M95 177 Q120 198 145 177 L152 240 L88 240 Z" fill="#d9d6cf" />
        <path d="M94 176 L78 182 L70 206 L88 204 L98 240 L106 240 Z" fill="#2b2d34" />
        <path d="M146 176 L162 182 L170 206 L152 204 L142 240 L134 240 Z" fill="#2b2d34" />
        {line('M107 240 L95 180 M133 240 L145 180', '#b9bcc6', 1.6, 0.8)}
        {line('M42 206 C48 218 50 230 50 240 M198 206 C192 218 190 230 190 240', '#3b3e48', 2.5)}
        <circle cx={82} cy={196} r={2} fill="#c9ccd4" />
        <circle cx={158} cy={196} r={2} fill="#c9ccd4" />
      </>
    ),
    beard: (
      <path
        d="M88 110 C90 124 93 132 99 139 C106 147 113 151 120 151 C127 151 134 147 141 139 C147 132 150 124 152 110 C148 122 142 126 132 124 Q120 121 108 124 C98 126 92 122 88 110 Z"
        fill="#6b4530"
        opacity={0.42}
      />
    ),
    front: (
      <>
        <path
          d="M122 38 C96 36 78 54 78 90 C77 112 72 126 70 142 C84 134 90 112 91 92 C98 82 110 72 117 56 C124 74 142 80 149 94 C150 114 156 134 170 142 C168 126 163 112 162 90 C162 54 146 38 122 38 Z"
          fill="#5d3a26"
        />
        {line('M112 46 C98 54 88 68 85 92 M128 46 C144 54 153 68 156 92 M82 104 C81 116 79 124 77 130 M158 104 C159 116 161 124 163 130', '#8a5c3f', 2, 0.7)}
      </>
    ),
  },
  'rock-mulher': {
    skin: '#f3d0b3',
    shade: '#d9a888',
    lip: '#b02f45',
    iris: '#3a2a22',
    brow: '#17151b',
    backdrop: ['#473a8c', '#15112e', '#ff5c8a'],
    bass: ['#d8a868', '#c22b45'],
    hairBack: (
      <path d="M120 38 C84 38 74 64 75 98 C75 124 72 142 78 154 C92 162 104 156 106 148 L134 148 C136 156 148 162 162 154 C168 142 165 124 165 98 C166 64 156 38 120 38 Z" fill="#121118" />
    ),
    outfit: (
      <>
        <path d={WOMAN_BODY} fill="#2f4668" />
        <path d="M101 181 Q120 200 139 181 L148 240 L92 240 Z" fill="#17171c" />
        <path d="M102 180 L86 186 L78 206 L94 206 L100 240 L108 240 Z" fill="#3d5a84" />
        <path d="M138 180 L154 186 L162 206 L146 206 L140 240 L132 240 Z" fill="#3d5a84" />
        {line('M62 212 L64 240 M178 212 L176 240', '#223450', 2.5)}
        <circle cx={74} cy={222} r={5} fill="#f2c230" />
        <circle cx={86} cy={229} r={3.5} fill="#ff5c8a" />
        <path d="M106 163 Q120 171 134 163 L134 169 Q120 177 106 169 Z" fill="#121118" />
        <circle cx={120} cy={173} r={2.6} fill="#c9ccd4" />
      </>
    ),
    front: (
      <>
        <path
          d="M120 40 C90 40 80 62 80 94 C80 116 78 134 82 148 C90 144 93 126 92 98 C93 92 94 88 96 84 C108 88 132 88 144 84 C146 88 147 92 148 98 C147 126 150 144 158 148 C162 134 160 116 160 94 C160 62 150 40 120 40 Z"
          fill="#1d1b26"
        />
        <path d="M148 84 C154 100 151 130 156 147 C162 136 161 112 160 92 C159 72 153 58 144 50 C147 60 147 74 148 84 Z" fill="#e0325a" />
        {line('M106 50 C96 58 92 70 92 80 M120 46 C117 58 116 70 116 82 M132 49 C136 60 137 70 136 80', '#4a4660', 2, 0.7)}
      </>
    ),
  },
  'jazz-homem': {
    skin: '#6f4530',
    shade: '#533020',
    lip: '#6d3a33',
    iris: '#2a1810',
    brow: '#6f6a68',
    backdrop: ['#2b4a73', '#0f1b30', '#e8b45a'],
    bass: ['#b8743c', '#5a2f18'],
    outfit: (
      <>
        <path d={MAN_BODY} fill="#2a2f45" />
        <path d="M96 176 L120 206 L144 176 L150 240 L90 240 Z" fill="#f4f1ea" />
        <path d="M113 200 L127 200 L124 210 L130 240 L110 240 L116 210 Z" fill="#a8323a" />
        <path d="M95 175 L120 203 L108 212 L90 181 Z M145 175 L120 203 L132 212 L150 181 Z" fill="#ffffff" />
        <path d="M92 177 L74 184 L70 204 L84 208 L78 214 L108 240 L112 240 Z" fill="#3a4162" />
        <path d="M148 177 L166 184 L170 204 L156 208 L162 214 L132 240 L128 240 Z" fill="#3a4162" />
        <path d="M172 214 l14 -3 l2 7 l-15 2 Z" fill="#e8b45a" />
      </>
    ),
    beard: (
      <>
        <path
          d="M87 106 C89 122 92 132 99 140 C106 149 113 154 120 154 C127 154 134 149 141 140 C148 132 151 122 153 106 C149 121 143 127 134 125 Q120 120 106 125 C97 127 91 121 87 106 Z"
          fill="#aaa5a2"
        />
        <path d="M106 125 Q120 118 134 125 Q127 129 120 127 Q113 129 106 125 Z" fill="#c9c5c2" />
      </>
    ),
    front: (
      <>
        <path d="M85 98 L85 78 L91 78 C90 86 89 92 88 100 Z M155 98 L155 78 L149 78 C150 86 151 92 152 100 Z" fill="#8f8a87" />
        <path d="M88 70 C88 42 92 30 104 30 C112 30 114 33 120 33 C126 33 128 30 136 30 C148 30 152 42 152 70 Z" fill="#262a38" />
        <path d="M87 58 Q120 66 153 58 L153 72 Q120 80 87 72 Z" fill="#a8323a" />
        <path d="M70 72 C82 68 100 72 120 72 C140 72 158 68 170 72 C168 84 146 85 120 85 C94 85 72 84 70 72 Z" fill="#363c52" />
        {glasses('#1a1a1f', '#ffffff', 0.08, false)}
      </>
    ),
  },
  'jazz-mulher': {
    skin: '#e7b48e',
    shade: '#c98e68',
    lip: '#a83a3a',
    iris: '#5a7a4a',
    brow: '#6b3320',
    backdrop: ['#5a2f4f', '#1f0f22', '#f0a860'],
    bass: ['#c98a4b', '#e8dcc0'],
    hairBack: (
      <path
        d="M118 34 C82 34 68 62 72 92 C62 108 66 126 74 136 C72 150 86 160 98 154 L142 154 C154 160 168 150 166 136 C174 126 178 108 168 92 C172 60 154 34 118 34 Z"
        fill="#7a2f1c"
      />
    ),
    outfit: (
      <>
        <path d={WOMAN_BODY} fill="#1c1c24" />
        <path d="M102 160 Q120 170 138 160 L141 186 Q120 200 99 186 Z" fill="#2a2a35" />
        {line('M100 180 Q120 193 140 180', '#3c3c4a', 1.8)}
        {line('M94 188 C98 216 112 224 120 224 C128 224 142 216 146 188', '#e8b45a', 1.8)}
        <circle cx={120} cy={226} r={5} fill="#e8b45a" />
        {line('M66 212 C70 222 71 232 70 240 M174 212 C170 222 169 232 170 240', '#30303c', 2.5)}
      </>
    ),
    front: (
      <>
        <path
          d="M104 42 C82 48 76 72 79 92 C70 106 74 118 80 126 C77 138 84 146 92 148 C88 136 94 128 90 116 C94 106 90 98 93 90 C110 86 126 74 132 58 C136 74 148 82 149 94 C152 104 146 110 151 120 C147 130 152 138 149 148 C158 144 163 136 160 126 C166 116 168 104 161 92 C164 66 150 38 122 38 C116 38 110 39 104 42 Z"
          fill="#a3452a"
        />
        {line('M124 46 C112 62 98 70 87 78 M134 48 C146 58 154 70 155 88 M84 98 C80 106 82 114 86 120 M156 98 C161 106 159 114 155 120', '#d67a50', 2.2, 0.7)}
        {glasses('#e8b45a', '#ffffff', 0.1, true)}
      </>
    ),
  },
  'samba-homem': {
    skin: '#b9794c',
    shade: '#955a34',
    lip: '#944a3c',
    iris: '#3f2413',
    brow: '#20140e',
    backdrop: ['#2f8fc0', '#114a74', '#ffd45e'],
    bass: ['#d9a05c', '#8a2f1e'],
    outfit: (
      <>
        <path d={MAN_BODY} fill="#f7f4ec" />
        <path d="M96 176 Q120 196 144 176 L122 228 Z" fill="#b9794c" />
        <path d="M94 175 L80 182 L92 208 L121 230 L104 196 Z M146 175 L160 182 L148 208 L121 230 L136 196 Z" fill="#ffffff" stroke="#d5cfbf" strokeWidth={1.5} />
        {line('M121 230 L121 240', '#d5cfbf', 2)}
        {line('M46 208 C50 220 52 230 52 240 M194 208 C190 220 188 230 188 240', '#d5cfbf', 2.5)}
        {line('M101 184 C106 206 114 214 120 214 C126 214 134 206 139 184', '#f2c230', 2)}
      </>
    ),
    beard: <path d="M103 126 C108 119 116 119 120 122 C124 119 132 119 137 126 C130 127 125 126 120 126 C115 126 110 127 103 126 Z" fill="#20140e" />,
    front: (
      <>
        <path d="M85 100 L85 76 L92 76 C91 86 90 94 88 104 Z M155 100 L155 76 L148 76 C149 86 150 94 152 104 Z" fill="#20140e" />
        <path d="M87 70 C86 42 94 26 108 27 C114 28 116 32 121 32 C126 32 130 26 137 27 C149 29 154 44 153 70 Z" fill="#f6efdc" />
        <path d="M86 56 Q120 65 154 56 L154 70 Q120 79 86 70 Z" fill="#1d1d22" />
        <path d="M62 78 C74 66 98 70 120 70 C144 70 168 60 180 68 C174 82 148 84 120 84 C92 84 70 88 62 78 Z" fill="#fffaf0" />
        {line('M66 79 C80 83 98 80 120 80 C146 80 166 77 176 70', '#d9cfb4', 1.8)}
        {line('M108 30 C110 40 110 46 109 54 M136 30 C133 40 133 46 134 54', '#d9cfb4', 1.8)}
      </>
    ),
  },
  'samba-mulher': {
    skin: '#7a4a30',
    shade: '#5c3420',
    lip: '#a8323f',
    iris: '#2e1a10',
    brow: '#1a100c',
    backdrop: ['#1f9e86', '#0b4b48', '#ffd45e'],
    bass: ['#d9a566', '#f2c230'],
    hairBack: curls(
      [[120, 70, 50], [84, 58, 22], [104, 38, 22], [132, 36, 22], [156, 56, 22], [72, 84, 22], [168, 84, 22], [68, 112, 22], [172, 112, 22], [76, 138, 20], [164, 138, 20], [90, 154, 15], [150, 154, 15]],
      '#21130e',
      '#6b4532'
    ),
    outfit: (
      <>
        <path d={WOMAN_BODY} fill="#7a4a30" />
        <path d="M44 240 C46 214 54 206 66 201 C86 220 154 220 174 201 C186 206 194 214 196 240 Z" fill="#f7b52c" />
        <path d="M54 209 C60 203 62 202 66 201 C86 220 154 220 174 201 C178 202 182 205 186 209 C160 236 80 236 54 209 Z" fill="#ffd061" />
        {line('M70 214 L66 222 M88 222 L85 231 M106 226 L105 235 M134 226 L135 235 M152 222 L155 231 M170 214 L174 222', '#e09a18', 2)}
        {line('M100 187 C108 203 132 203 140 187', '#f7f4ec', 4)}
      </>
    ),
    front: (
      <>
        {curls([[92, 66, 13], [106, 54, 14], [122, 50, 14], [138, 55, 14], [150, 68, 13], [85, 82, 10], [155, 82, 10]], '#2b1912', '#7a5240')}
        {[0, 72, 144, 216, 288].map((a) => (
          <ellipse key={a} cx={156} cy={50} rx={7} ry={10} fill="#ff5470" transform={`rotate(${a} 156 60)`} />
        ))}
        <circle cx={156} cy={60} r={5} fill="#ffd45e" />
        <circle cx={86} cy={118} r={4} fill="#ffd45e" />
        <path d="M86 122 l5 12 h-10 Z" fill="#ffd45e" />
        <circle cx={154} cy={118} r={4} fill="#ffd45e" />
        <path d="M154 122 l5 12 h-10 Z" fill="#ffd45e" />
      </>
    ),
  },
  'funk-homem': {
    skin: '#7d4c31',
    shade: '#5e3621',
    lip: '#7a3d35',
    iris: '#2b180f',
    brow: '#17100d',
    backdrop: ['#e0662a', '#7a1f3d', '#ffd05a'],
    bass: ['#e6bd84', '#3d6fb8'],
    hairBack: (
      <>
        {curls(
          [[120, 68, 56], [70, 74, 18], [76, 50, 18], [94, 30, 18], [120, 22, 18], [146, 30, 18], [164, 50, 18], [170, 74, 18], [72, 98, 15], [168, 98, 15]],
          '#1c1210',
          '#54382c'
        )}
      </>
    ),
    outfit: (
      <>
        <path d={MAN_BODY} fill="#7b3aa0" />
        {[[58, 216], [78, 230], [92, 210], [150, 212], [166, 230], [184, 214], [44, 234], [198, 234]].map(([x, y]) => (
          <g key={`${x}-${y}`}>
            <circle cx={x} cy={y} r={7} fill="#ff9142" />
            <circle cx={x} cy={y} r={3.2} fill="#ffe08a" />
          </g>
        ))}
        <path d="M97 176 Q120 196 143 176 L122 232 Z" fill="#7d4c31" />
        <path d="M95 175 L70 184 L78 216 L122 236 L102 196 Z M145 175 L170 184 L162 216 L122 236 L138 196 Z" fill="#ffb347" />
        {line('M102 188 C108 208 114 216 120 216 C126 216 132 208 138 188', '#ffe08a', 2.2)}
        <circle cx={120} cy={219} r={5} fill="#ffe08a" />
      </>
    ),
    beard: (
      <>
        <path d="M86 100 L92 100 C93 112 96 120 100 126 L96 132 C89 122 86 112 86 100 Z M154 100 L148 100 C147 112 144 120 140 126 L144 132 C151 122 154 112 154 100 Z" fill="#17100d" />
        <path d="M104 126 C110 119 130 119 136 126 C130 126 125 125 120 125 C115 125 110 126 104 126 Z" fill="#17100d" />
      </>
    ),
    front: (
      <>
        {curls([[90, 70, 10], [100, 60, 11], [113, 55, 11], [127, 55, 11], [140, 60, 11], [150, 70, 10], [86, 84, 7], [154, 84, 7]], '#1c1210', '#54382c')}
        {glasses('#e8b45a', '#ff8a2b', 0.34, true)}
      </>
    ),
  },
  'funk-mulher': {
    skin: '#c4865a',
    shade: '#a06540',
    lip: '#b8325a',
    iris: '#4a2c18',
    brow: '#2a1812',
    backdrop: ['#8a3ab8', '#2c1259', '#ff77ae'],
    bass: ['#e0b070', '#e86aa0'],
    hairBack: (
      <>
        {curls([[70, 52, 27], [52, 40, 14], [66, 28, 14], [86, 32, 13], [50, 60, 13], [170, 52, 27], [188, 40, 14], [174, 28, 14], [154, 32, 13], [190, 60, 13]], '#3a1f16', '#8a5640')}
        <ellipse cx={120} cy={78} rx={39} ry={38} fill="#2c1710" />
      </>
    ),
    outfit: (
      <>
        <path d={WOMAN_BODY} fill="#c4865a" />
        <path d="M84 188 C92 216 148 216 156 188 L170 240 L70 240 Z" fill="#ffd05a" />
        <path d="M86 187 C62 196 46 210 44 240 L92 240 C88 222 86 204 86 187 Z M154 187 C178 196 194 210 196 240 L148 240 C152 222 154 204 154 187 Z" fill="#e0457f" />
        {line('M86 188 C86 206 88 224 92 240 M154 188 C154 206 152 224 148 240', '#ff8fb8', 3)}
        {line('M102 186 C108 200 132 200 138 186', '#e8b45a', 2.4)}
      </>
    ),
    front: (
      <>
        <path d="M86 92 C82 58 100 42 120 42 C140 42 158 58 154 92 C150 76 138 64 121 62 C104 64 90 76 86 92 Z" fill="#3a1f16" />
        {line('M120 44 L120 62 M110 46 C100 54 92 64 89 78 M130 46 C140 54 148 64 151 78', '#7a4a36', 1.8, 0.8)}
        <path d="M84 60 q6 -9 12 -5 M156 60 q-6 -9 -12 -5" stroke="#ffd05a" strokeWidth={5} fill="none" strokeLinecap="round" />
        {ring(85, 124, 12, '#ffd05a')}
        {ring(155, 124, 12, '#ffd05a')}
      </>
    ),
  },
  'worship-homem': {
    skin: '#dba67c',
    shade: '#bb825a',
    lip: '#a85f50',
    iris: '#4a3020',
    brow: '#1f1713',
    backdrop: ['#4f7fd0', '#1a2c5e', '#dff0ff'],
    bass: ['#d8b07a', '#ecebe4'],
    outfit: (
      <>
        <path d={MAN_BODY} fill="#5f87a8" />
        <path d="M95 177 Q120 200 145 177 L142 240 L98 240 Z" fill="#fbfbf8" />
        {line('M100 182 Q120 203 140 182', '#dcdcd4', 2.4)}
        <path d="M94 175 L78 183 L88 208 L98 240 L108 240 C102 220 98 198 96 176 Z M146 175 L162 183 L152 208 L142 240 L132 240 C138 220 142 198 144 176 Z" fill="#7ba2c2" />
        <path d="M58 212 h22 v22 h-22 Z" fill="none" stroke="#47698a" strokeWidth={2} />
        {line('M46 206 C50 218 51 230 50 240 M194 206 C190 218 189 230 190 240', '#47698a', 2.5)}
      </>
    ),
    beard: (
      <path
        d="M87 108 C89 122 92 132 99 139 C106 147 113 151 120 151 C127 151 134 147 141 139 C148 132 151 122 153 108 C150 120 144 125 134 123 Q120 119 106 123 C96 125 90 120 87 108 Z"
        fill="#2a1e18"
        opacity={0.72}
      />
    ),
    front: (
      <>
        <path
          d="M85 98 C78 70 82 48 100 42 C114 30 146 32 154 50 C162 60 160 82 155 98 C154 86 152 78 148 72 C130 74 112 70 102 62 C98 72 90 78 88 86 Z"
          fill="#221a17"
        />
        {line('M104 48 C116 60 134 64 148 62 M112 42 C124 50 138 54 150 54 M94 54 C91 62 88 70 87 78', '#5b473c', 2, 0.8)}
        <circle cx={155} cy={105} r={4.5} fill="#e9eef5" stroke="#8fa3ba" strokeWidth={1.4} />
        {line('M156 109 C160 122 160 140 154 160', '#cfd9e6', 1.8)}
      </>
    ),
  },
  'worship-mulher': {
    skin: '#f0c6a2',
    shade: '#d49c76',
    lip: '#c25d5d',
    iris: '#5b7f9c',
    brow: '#7a5230',
    backdrop: ['#e8a07c', '#7a4a7d', '#fff0cf'],
    bass: ['#d8a868', '#5fa8a0'],
    hairBack: (
      <path
        d="M120 38 C86 36 74 62 76 96 C76 130 64 160 72 206 C84 214 98 208 100 190 L140 190 C142 208 156 214 168 206 C176 160 164 130 164 96 C166 62 154 36 120 38 Z"
        fill="#a5723e"
      />
    ),
    outfit: (
      <>
        <path d={WOMAN_BODY} fill="#2f7f78" />
        <path d="M100 181 Q120 200 140 181 L144 240 L96 240 Z" fill="#fdf6ea" />
        <path d="M101 180 L84 187 L80 210 L96 214 L104 240 L112 240 Z M139 180 L156 187 L160 210 L144 214 L136 240 L128 240 Z" fill="#3d9a91" />
        {line('M106 184 C110 202 116 208 120 208 C124 208 130 202 134 184', '#e8b45a', 1.6)}
        <path d="M120 206 v10 M116.5 209.5 h7" stroke="#e8b45a" strokeWidth={2.2} strokeLinecap="round" />
        {line('M64 212 C68 222 69 232 68 240 M176 212 C172 222 171 232 172 240', '#256660', 2.5)}
      </>
    ),
    front: (
      <>
        <path
          d="M124 40 C94 38 80 58 80 92 C80 124 74 150 78 180 C88 168 90 130 91 98 C94 86 112 78 128 58 C134 76 148 84 149 98 C150 130 152 168 162 180 C166 150 160 124 160 92 C160 60 148 42 124 40 Z"
          fill="#c48d50"
        />
        {line('M122 48 C108 62 94 70 87 86 M134 50 C146 60 153 72 155 88 M84 104 C84 126 81 144 81 160 M156 104 C156 126 159 144 159 160', '#ecc285', 2.2, 0.75)}
      </>
    ),
  },
};
