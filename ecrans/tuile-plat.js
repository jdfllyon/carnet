// Une tuile de plat : l'image, le nom, ce qu'il demande, et s'il va avec la journée.

import { el } from '../modules/elements.js';
import { assiette } from '../modules/assiette.js';
import { icone } from '../modules/icones.js';

const n1 = x => (Math.round(x * 10) / 10).toLocaleString('fr-FR');
const BASES = { legumes_secs: 'des légumes secs', soja: 'du tofu', fromage: 'du fromage', oeuf: 'des œufs' };
const APPORTS = { oeufs: ['œufs', 'œufs'], soja: ['soja', 'repas au soja'], fromage: ['fromage', 'portions de fromage'] };

/** Une raison en quelques mots, pour la tuile. */
export function courte(x) {
  switch (x.quoi) {
    case 'trop': return 'trop d’énergie';
    case 'peu': return 'pas assez d’énergie';
    case 'proteines': return 'peu de protéines';
    case 'meme_plat': return 'déjà à l’autre repas';
    case 'meme_base': return `${BASES[x.base] ?? 'la même base'} midi et soir`;
    case 'hier': return 'mangé hier';
    case 'souvent': return 'déjà 3 fois cette semaine';
    case 'emporter': return 'ne s’emporte pas';
    case 'longue': return 'long un soir de travail';
    default: return `trop de ${APPORTS[x.quoi]?.[0] ?? x.quoi}`;
  }
}

/** La même, en une phrase entière, pour l'avis de la journée. */
export function phrase(x, sans_chiffres) {
  const combien = t => (sans_chiffres ? '' : t);
  switch (x.quoi) {
    case 'trop': return `Trop d’énergie sur la journée${combien(` : ${n1(x.kcal)} kcal de trop`)}.`;
    case 'peu': return `Pas assez d’énergie sur la journée${combien(` : il manque ${n1(-x.kcal)} kcal`)}.`;
    case 'proteines': return `Pas assez de protéines pour tes muscles${combien(` : il manque ${x.g} g`)}.`;
    case 'meme_plat': return 'Le même plat midi et soir.';
    case 'meme_base': return `${(BASES[x.base] ?? 'la même base').replace(/^./, c => c.toUpperCase())} midi et soir : varie si tu peux.`;
    case 'hier': return 'Un des plats a déjà été mangé hier.';
    case 'souvent': return 'Un des plats a déjà été mangé 3 fois cette semaine.';
    case 'emporter': return 'Le déjeuner ne s’emporte pas au travail.';
    case 'longue': return `Le dîner demande ${x.min} min de cuisine, un soir de travail.`;
    default: return `Avec ce plat, tu arrives à ${n1(x.compte)} ${APPORTS[x.quoi]?.[1] ?? x.quoi} cette semaine, pour ${n1(x.max)} au plus.`;
  }
}

export const VERDICTS = { bon: ['oui', 'Cohérent'], moyen: ['alerte', 'Moyen'], non: ['alerte', 'À éviter'] };

export function tuilePlat(s, o, action) {
  const [dessin, mot] = VERDICTS[o.niveau], r = o.recette;
  const pret = o.repas.portion ? (o.repas.lieu === 'congelateur' ? 'prêt, au congélateur' : 'prêt, au réfrigérateur') : r.actif_min ? `${r.actif_min} min` : '';
  return el('button', { type: 'button', class: 'bouton tuile tuile-plat autre', 'data-recette': r.id, 'data-niveau': o.niveau, 'aria-pressed': String(o.choisie), onclick: action },
    el('span', { class: 'image-plat' }, assiette(r, 120), o.choisie && el('i', { class: 'choisi' }, icone('oui', 18), 'Choisi')),
    el('span', { class: `verdict ${o.niveau}` }, icone(dessin, 16), o.raisons.length ? courte([...o.raisons].sort((a, b) => (b.niveau === 'non') - (a.niveau === 'non'))[0]) : mot),
    el('strong', {}, r.nom),
    el('small', {}, [pret, o.a_racheter.length > 0 && `${o.a_racheter.length} article${o.a_racheter.length > 1 ? 's' : ''} à acheter`].filter(Boolean).join(' · ')));
}
