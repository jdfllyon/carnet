// Un graphique d'une seule série, en SVG : des points, un trait, et la valeur lue au toucher.

import { el } from './elements.js';
import { ajouterJours, ecrireJour } from '../moteur/dates.js';
import { graduations, placer } from '../moteur/series.js';

export const MINIMUM_POINTS = 3;
const L = 360, H = 190, X0 = 46, X1 = L - 14, Y0 = H - 26, Y1 = 22;

export const nombre = (v, decimales = 1) => v.toLocaleString('fr-FR', { maximumFractionDigits: decimales });

function svg(balise, attributs = {}, texte) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', balise);
  for (const [n, v] of Object.entries(attributs)) e.setAttribute(n, v);
  if (texte != null) e.textContent = texte;
  return e;
}
const chemin = points => points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

/**
 * points : [{jour, valeur}], dans l'ordre. trait : la courbe à tracer (les points reliés par défaut ; alors les points sont pleins).
 * reperes : [{jour, texte}], des traits verticaux. etendue : hauteur minimale de l'axe. Sous 3 points, rien n'est tracé.
 */
export function graphe(nom, points, { unite, decimales = 1, trait, reperes = [], etendue = 0, detail } = {}) {
  if (points.length < MINIMUM_POINTS) {
    return el('p', { class: 'graphe-vide doux' }, `Il faut ${MINIMUM_POINTS} valeurs pour une courbe : ${points.length ? points.length : 'aucune'} pour le moment.`);
  }
  const debut = points[0].jour, fin = points.at(-1).jour === debut ? ajouterJours(debut, 1) : points.at(-1).jour;
  const valeurs = [...points, ...(trait ?? [])].map(p => p.valeur);
  const g = graduations(Math.min(...valeurs), Math.max(...valeurs), etendue);
  const cadre = { debut, fin, bas: g[0], haut: g.at(-1), x0: X0, x1: X1, y0: Y0, y1: Y1 };
  const places = placer(points, cadre);
  const dire = p => `${ecrireJour(p.jour)} : ${nombre(p.valeur, decimales)} ${unite}${detail ? `, ${detail(p)}` : ''}`;
  const lecture = el('p', { class: 'lecture doux', 'aria-live': 'polite' }, `Dernière : ${dire(points.at(-1))}`);
  const dessin = svg('svg', { class: 'graphe', viewBox: `0 0 ${L} ${H}`, role: 'img', 'aria-label': `${nom}, ${points.length} valeurs, en ${unite}` });

  for (const v of g) {
    const [{ y }] = placer([{ jour: debut, valeur: v }], cadre);
    dessin.append(svg('line', { class: 'grille', x1: X0, x2: X1, y1: y, y2: y }), svg('text', { x: X0 - 6, y: y + 4, 'text-anchor': 'end' }, nombre(v, decimales)));
  }
  dessin.append(svg('text', { x: X0, y: H - 6 }, ecrireJour(debut, 'court')), svg('text', { x: X1, y: H - 6, 'text-anchor': 'end' }, ecrireJour(points.at(-1).jour, 'court')));
  for (const r of reperes) {
    const [{ x }] = placer([{ jour: r.jour, valeur: g[0] }], cadre);
    dessin.append(svg('line', { class: 'repere', x1: x, x2: x, y1: Y0, y2: Y1 }), svg('text', { x: x + 3, y: 11 }, r.texte));
  }
  dessin.append(svg('path', { class: 'trait', d: chemin(trait ? placer(trait, cadre) : places) }));
  const rayon = places.length > 30 ? 2.5 : 4;
  places.forEach((p, i) => {
    const groupe = svg('g', { 'data-jour': p.jour });
    const largeur = Math.max(10, Math.min(28, (X1 - X0) / places.length));
    groupe.append(svg('rect', { class: 'cible', x: p.x - largeur / 2, y: Y1 - 8, width: largeur, height: Y0 - Y1 + 16 }),
      svg('circle', { class: trait ? 'point discret' : 'point', cx: p.x, cy: p.y, r: rayon }));
    groupe.addEventListener('click', () => {
      lecture.textContent = dire(points[i]);
      dessin.querySelector('.choisi')?.classList.remove('choisi');
      groupe.classList.add('choisi');
    });
    dessin.append(groupe);
  });
  const tableau = el('details', {}, el('summary', {}, 'Toutes les valeurs'),
    el('ul', { class: 'quantites' }, [...points].reverse().map(p => el('li', {}, el('span', {}, ecrireJour(p.jour, 'court')), el('strong', {}, `${nombre(p.valeur, decimales)} ${unite}`)))));
  return el('div', { class: 'pile' }, dessin, lecture, tableau);
}
