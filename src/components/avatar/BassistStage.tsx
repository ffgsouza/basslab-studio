import React, { useContext, useEffect, useRef, useState } from 'react';
import { BassTuning } from '../../music/types';
import { DEFAULT_TEACHER_AVATAR, TeacherAvatarId } from '../../profile/teacherAvatars';
import { TeacherAvatarContext } from '../../profile/TeacherNameContext';
import { AVATAR_ART } from '../teacher/avatarArt';
import { BassistCue, BassistScene, Pane } from './BassistScene';

const modelUrl = (teacher: TeacherAvatarId) => `${import.meta.env.BASE_URL}models/bassist/${teacher}.glb`;
/** Largura do contêiner (não da janela) em que cabem o baixista e os closes. */
const WIDE_PX = 640;
const PORTRAIT_PX = 480;
/** Sem nota nova, a cena assenta e para de desenhar, para poupar bateria. */
const SETTLE_MS = 1500;
/**
 * Aparelho que não acompanha desce um degrau por vez: primeiro a resolução, depois
 * as sombras. O movimento dos dedos é o que importa, então o ritmo vem antes da nitidez.
 */
const QUALITY = [
  { ratio: 2, shadows: true },
  { ratio: 1.5, shadows: true },
  { ratio: 1.25, shadows: false },
  { ratio: 1, shadows: false },
];
const SLOW_FRAME_MS = 24;
/** Tela de 120 Hz não precisa de 120 quadros: 60 bastam e poupam bateria. */
const MIN_FRAME_MS = 14;
const SLOW_FRAMES = 30;

interface BassistStageProps {
  tuning: BassTuning;
  cue: BassistCue;
  isPlaying: boolean;
  /** Câmera do ponto de vista de quem toca */
  playerView: boolean;
  /** false = técnica sem pose para a mão do ataque: o close dela sai */
  showPlucking: boolean;
  /** Altura definida por quem chama, em pixels. Sem ela, a altura segue a largura. */
  fitHeight?: number;
  /** Sem WebGL ou sem o modelo: quem chama volta para o desenho 2D */
  onUnavailable: () => void;
}

interface Layout {
  height: number;
  panes: (Pane & { label: string })[];
}

/** Larga: baixista inteiro e closes. Média: retrato e closes. Estreita: só as mãos. */
export function stageLayout(width: number, viewportHeight: number, showPlucking: boolean): Layout {
  const fretting = { shot: 'fretting' as const, label: 'Mão da escala' };
  const plucking = { shot: 'plucking' as const, label: 'Mão do ataque' };
  if (width >= WIDE_PX) {
    const height = Math.round(Math.max(280, Math.min(width * 0.46, 560, viewportHeight * 0.5)));
    const main = 0.62;
    const side = { x: main, width: 1 - main };
    return {
      height,
      panes: [
        { shot: 'wide', label: '', x: 0, y: 0, width: main, height: 1 },
        { ...fretting, ...side, y: 0, height: showPlucking ? 0.5 : 1 },
        ...(showPlucking ? [{ ...plucking, ...side, y: 0.5, height: 0.5 }] : []),
      ],
    };
  }
  if (width >= PORTRAIT_PX) {
    // Entre os painéis abertos: retrato de quem toca ao lado das duas mãos
    const main = 0.3;
    const side = { x: main, width: 1 - main };
    return {
      height: Math.round(Math.max(270, Math.min(width * 0.56, viewportHeight * 0.5))),
      panes: [
        { shot: 'portrait', label: '', x: 0, y: 0, width: main, height: 1 },
        { ...fretting, ...side, y: 0, height: showPlucking ? 0.5 : 1 },
        ...(showPlucking ? [{ ...plucking, ...side, y: 0.5, height: 0.5 }] : []),
      ],
    };
  }
  if (!showPlucking) {
    return { height: Math.round(width * 0.56), panes: [{ ...fretting, x: 0, y: 0, width: 1, height: 1 }] };
  }
  return {
    height: Math.round(width * 0.96),
    panes: [
      { ...fretting, x: 0, y: 0, width: 1, height: 0.5 },
      { ...plucking, x: 0, y: 0.5, width: 1, height: 0.5 },
    ],
  };
}

/** Baixista 3D tocando a nota atual, com closes das duas mãos. */
const TeacherStage: React.FC<BassistStageProps & { teacher: TeacherAvatarId }> = ({
  tuning,
  cue,
  isPlaying,
  playerView,
  showPlucking,
  fitHeight,
  onUnavailable,
  teacher,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  const [ready, setReady] = useState(false);
  const natural = width > 0 ? stageLayout(width, window.innerHeight, showPlucking) : null;
  const layout = natural && fitHeight ? { ...natural, height: Math.round(fitHeight) } : natural;

  // O laço de desenho lê sempre a última versão, sem reiniciar a cena
  const live = useRef({ tuning, cue, isPlaying, playerView, layout, width, onUnavailable });
  live.current = { tuning, cue, isPlaying, playerView, layout, width, onUnavailable };
  const wake = useRef<() => void>(() => {});

  useEffect(() => {
    const host = hostRef.current!;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const host = hostRef.current!;
    const canvas = document.createElement('canvas');
    canvas.className = 'absolute inset-0 h-full w-full';
    canvas.setAttribute('aria-hidden', 'true');
    let scene: BassistScene;
    try {
      scene = new BassistScene(canvas, AVATAR_ART[teacher].bass[1]);
    } catch {
      live.current.onUnavailable();
      return;
    }
    host.prepend(canvas);

    let raf = 0;
    let loaded = false;
    let visible = true;
    let disposed = false;
    let last = 0;
    let awakeUntil = 0;
    let slow = 0;
    let quality = 0;
    let size = '';
    const accent = () => getComputedStyle(host).getPropertyValue('--accent').trim() || '#ff9142';
    let currentAccent = '';

    const draw = (now: number) => {
      raf = 0;
      if (!loaded || !visible) return;
      if (last && now - last < MIN_FRAME_MS) {
        raf = requestAnimationFrame(draw);
        return;
      }
      const { layout: l, width: w, isPlaying: playing, ...state } = live.current;
      if (l && w > 0) {
        const elapsed = last ? now - last : 16;
        slow = Math.max(0, slow + (elapsed > SLOW_FRAME_MS && elapsed < 400 ? 1 : -1));
        if (slow > SLOW_FRAMES && quality < QUALITY.length - 1) {
          quality++;
          slow = 0;
        }
        const ratio = Math.min(window.devicePixelRatio || 1, QUALITY[quality].ratio);
        scene.setShadows(QUALITY[quality].shadows);
        const nextSize = `${w}x${l.height}@${ratio}`;
        if (nextSize !== size) {
          size = nextSize;
          scene.resize(w, l.height, ratio);
        }
        scene.setTuning(state.tuning);
        scene.playerView = state.playerView;
        scene.render(now, Math.min(0.1, elapsed / 1000), l.panes, w, l.height);
        last = now;
      }
      if (playing || now < awakeUntil) raf = requestAnimationFrame(draw);
      else last = 0;
    };
    wake.current = () => {
      awakeUntil = performance.now() + SETTLE_MS;
      const color = accent();
      if (loaded && color !== currentAccent) {
        currentAccent = color;
        scene.setAccent(color);
      }
      scene.setCue(live.current.cue);
      if (!raf) raf = requestAnimationFrame(draw);
    };

    const onLost = () => {
      if (!disposed) live.current.onUnavailable();
    };
    canvas.addEventListener('webglcontextlost', onLost);
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) wake.current();
    });
    seen.observe(host);
    // Troca de tema muda a cor de destaque
    const theme = new MutationObserver(() => wake.current());
    theme.observe(document.documentElement, { attributes: true });

    // Sem internet, só o professor padrão e os já usados estão guardados no aparelho
    const load = scene.load(modelUrl(teacher)).catch(() => scene.load(modelUrl(DEFAULT_TEACHER_AVATAR)));
    load.then(
      () => {
        if (disposed) return;
        loaded = true;
        wake.current();
        setReady(true);
      },
      () => {
        if (!disposed) live.current.onUnavailable();
      }
    );

    return () => {
      disposed = true;
      wake.current = () => {};
      cancelAnimationFrame(raf);
      seen.disconnect();
      theme.disconnect();
      canvas.removeEventListener('webglcontextlost', onLost);
      scene.dispose();
      canvas.remove();
    };
  }, [teacher]);

  useEffect(() => wake.current(), [cue, isPlaying, playerView, tuning, width, showPlucking, fitHeight]);

  return (
    <div
      ref={hostRef}
      role="img"
      aria-label="Baixista tocando a nota atual, com foco nas duas mãos"
      className="bassist-stage relative w-full overflow-hidden rounded-2xl"
      style={{ height: layout?.height ?? fitHeight ?? 280 }}
    >
      {!ready && (
        <div className="absolute inset-0 grid place-items-center text-sm text-white/80">Carregando o baixista...</div>
      )}
      {ready &&
        layout?.panes.map((p) => (
          <div
            key={p.shot}
            className="pointer-events-none absolute"
            style={{
              left: `${p.x * 100}%`,
              top: `${p.y * 100}%`,
              width: `${p.width * 100}%`,
              height: `${p.height * 100}%`,
              borderLeft: p.x > 0 ? '1px solid rgba(255,255,255,0.14)' : undefined,
              borderTop: p.y > 0 ? '1px solid rgba(255,255,255,0.14)' : undefined,
            }}
          >
            {p.label && (
              <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white">
                {p.label}
              </span>
            )}
          </div>
        ))}
    </div>
  );
};

/** Quem toca é o professor escolhido na galeria. Trocar de professor monta uma cena nova. */
const BassistStage: React.FC<BassistStageProps> = (props) => {
  const teacher = useContext(TeacherAvatarContext);
  return <TeacherStage key={teacher} teacher={teacher} {...props} />;
};

export default BassistStage;
