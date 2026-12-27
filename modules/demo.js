// Les vidéos de démonstration : en boucle, muettes, gardées hors ligne à part du reste de l'app.

import { el, dessin } from './elements.js';
import { EXPLICATIONS } from './gestes.js';

const calme = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const decrire = geste => `Démonstration : ${EXPLICATIONS[geste]?.cle ?? geste}`;

/** `fige` : arrêtée sur la position de départ. Un toucher l'arrête ou la relance, sauf si `auToucher` dit autre chose. */
export function demo(geste, { vitesse = 1, fige = false, auToucher } = {}) {
  const v = el('video', { class: 'demo', src: `demos/${geste}.webm`, poster: fige ? null : `demos/${geste}.webp`, loop: true, playsinline: true, preload: 'auto', 'aria-label': decrire(geste), 'data-geste': geste });
  v.muted = true;
  v.defaultMuted = true;
  v.defaultPlaybackRate = v.playbackRate = vitesse;
  if (!fige && !calme()) v.autoplay = true;
  v.addEventListener('click', auToucher ?? (() => { if (fige) return; if (v.paused) v.play().catch(() => {}); else v.pause(); }));
  return v;
}

export const vignette = geste => el('img', { class: 'vignette', src: `demos/${geste}.webp`, alt: '', loading: 'lazy', decoding: 'async' });

/** La vidéo du geste ; à défaut, le dessin du paquet de contenu. */
export const scene = (contenu, ex, position, geste, options) => (geste ? demo(geste, options) : dessin(contenu, ex, position));
