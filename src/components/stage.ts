/** Aparência comum dos palcos dos jogos (canvas sempre escuro, em qualquer tema). */
export const STAGE_BACKGROUND = '#0a0b0e';
export const CANVAS_FONT = '"Figtree Variable", system-ui, sans-serif';
/** Acerto e erro sobre o palco. As variáveis do tema claro ficariam escuras demais aqui. */
export const STAGE_SUCCESS = '#45d99a';
export const STAGE_DANGER = '#ff7b7b';

let stageColorsCache: { theme: string | undefined; accent: string; neckTop: string; neckBottom: string } | null = null;

/** Cores do tema ativo para o canvas; relê o CSS só quando o tema muda. */
export function getStageColors() {
  const theme = document.documentElement.dataset.theme;
  if (!stageColorsCache || stageColorsCache.theme !== theme) {
    const css = getComputedStyle(document.documentElement);
    const read = (name: string) => css.getPropertyValue(name).trim();
    stageColorsCache = {
      theme,
      accent: read('--accent'),
      neckTop: read('--neck-top'),
      neckBottom: read('--neck-bottom'),
    };
  }
  return stageColorsCache;
}
