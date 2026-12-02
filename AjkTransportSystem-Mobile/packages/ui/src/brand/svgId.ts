import { useId } from 'react';

/**
 * An SVG gradient id unique to this drawing. On the web every SVG shares one
 * document, so two mounted copies with the same id (a screen kept in the stack
 * and the one on top, or several vehicle tiles) make the later fills point at
 * the first gradient, which draws nothing when that copy is hidden.
 */
export function useSvgId(prefix: string) {
  return prefix + useId().replace(/[^a-zA-Z0-9]/g, '');
}
