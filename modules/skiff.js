// Ouvrir Skiff, l'app du rameur, avec la séance prévue. Elle n'existe que sous Android.

import { el } from './elements.js';
import { lienSkiff } from '../moteur/skiff.js';

export const surAndroid = () => /Android/i.test(navigator.userAgent);

/** À appeler dans la foulée d'un appui : Chrome n'ouvre pas une autre app sans geste. */
export function ouvrirSkiff(seance) {
  const lien = el('a', { href: lienSkiff(seance, location.href), hidden: true });
  document.body.append(lien);
  lien.click();
  lien.remove();
}
