// Les repas pris dehors : restaurant, cantine, amis. On choisit ce qui ressemble le plus à l'assiette ; tout est estimé.
// Valeurs : assiettes types composées avec la table Ciqual 2025 (Anses). Les portions sont des ordres de grandeur.

import { NUTRIMENTS } from './energie.js';
import { libre } from './saisie.js';

const CONNUS = ['kcal', 'proteines', 'glucides', 'lipides', 'fibres'];
const v = (...n) => Object.fromEntries(CONNUS.map((c, i) => [c, n[i]]));

export const PLATS_DEHORS = [
  { id: 'pizza', nom: 'Pizza', detail: 'une entière', valeurs: v(900, 34, 118, 30, 9) },
  { id: 'burger', nom: 'Burger végétarien et frites', detail: 'avec du fromage', valeurs: v(960, 24, 111, 42, 13) },
  { id: 'pates', nom: 'Pâtes en sauce', detail: 'une grande assiette', valeurs: v(650, 29, 64, 30, 7) },
  { id: 'salade', nom: 'Salade composée', detail: 'un grand saladier', valeurs: v(590, 13, 61, 29, 12) },
  { id: 'sandwich', nom: 'Sandwich', detail: 'crudités, en baguette', valeurs: v(560, 16, 76, 20, 5) },
  { id: 'falafel', nom: 'Falafels en galette', detail: 'crudités et houmous', valeurs: v(640, 20, 71, 27, 15) },
  { id: 'curry', nom: 'Curry de légumes et riz', detail: 'indien ou thaï', valeurs: v(780, 18, 93, 34, 15) },
  { id: 'couscous', nom: 'Couscous de légumes', detail: 'une grande assiette', valeurs: v(590, 24, 90, 12, 12) },
  { id: 'nouilles', nom: 'Nouilles sautées', detail: 'légumes et tofu', valeurs: v(710, 28, 78, 29, 9) },
  { id: 'sushis', nom: 'Sushis végétariens', detail: 'une douzaine', valeurs: v(630, 16, 86, 22, 7) },
  { id: 'galettes', nom: 'Galettes de sarrasin', detail: 'deux, œuf et fromage', valeurs: v(690, 35, 65, 32, 1) },
  { id: 'lasagnes', nom: 'Lasagnes ou gratin', detail: 'une bonne part', valeurs: v(530, 24, 46, 26, 7) },
  { id: 'tarte', nom: 'Tarte aux légumes', detail: 'une part et de la salade', valeurs: v(450, 10, 40, 27, 4) },
];

export const EXTRAS_DEHORS = [
  { id: 'frites', nom: 'Frites', dit: 'frites', valeurs: v(390, 5, 49, 18, 6) },
  { id: 'pain', nom: 'Pain', dit: 'pain', valeurs: v(140, 4, 29, 1, 1) },
  { id: 'salade_verte', nom: 'Salade verte', dit: 'salade verte', valeurs: v(70, 1, 1, 6, 1) },
  { id: 'dessert', nom: 'Dessert', dit: 'dessert', valeurs: v(290, 5, 36, 12, 1) },
  { id: 'glace', nom: 'Glace', dit: 'glace', valeurs: v(190, 3, 26, 8, 0) },
  { id: 'vin', nom: 'Verre de vin', dit: 'verre de vin', valeurs: v(90, 0, 0, 0, 0) },
  { id: 'biere', nom: 'Bière', dit: 'bière', valeurs: v(100, 1, 8, 0, 0) },
  { id: 'soda', nom: 'Soda', dit: 'soda', valeurs: v(130, 0, 33, 0, 0) },
];

/** part : du plat choisi. kcal : quand on ne sait dire que « léger, normal ou copieux ». */
export const TAILLES_DEHORS = [
  { id: 'petite', nom: 'Petite', part: 0.7, kcal: 500 }, { id: 'normale', nom: 'Normale', part: 1, kcal: 750 }, { id: 'grosse', nom: 'Grosse', part: 1.3, kcal: 1000 },
];

const platDe = id => PLATS_DEHORS.find(p => p.id === id);
export const imageDehors = id => (platDe(id) ? `plats/${id}.webp` : null);

/** plat : un identifiant de PLATS_DEHORS, sinon « autre ». extras : {id: nombre}. precision : un mot à soi, lieu ou plat. */
export function repasDehors(moment, { plat = 'autre', taille = 'normale', extras = {}, precision = '' } = {}) {
  const p = platDe(plat), t = TAILLES_DEHORS.find(x => x.id === taille), dit = precision.trim();
  const pris = EXTRAS_DEHORS.filter(x => extras[x.id] > 0).map(x => ({ ...x, n: extras[x.id] }));
  const valeurs = Object.fromEntries(NUTRIMENTS.map(n => {
    const du_plat = p ? (CONNUS.includes(n) ? p.valeurs[n] * t.part : null) : n === 'kcal' ? t.kcal : null;
    return [n, du_plat == null ? null : du_plat + pris.reduce((s, x) => s + x.n * x.valeurs[n], 0)];
  }));
  const nom = [p ? p.nom + (dit && ` (${dit})`) : dit || 'Repas dehors', ...pris.map(x => x.dit + (x.n > 1 ? ` × ${x.n}` : ''))].join(', ');
  return libre(moment, {
    nom, dehors: p ? plat : 'autre', taille, extras: Object.fromEntries(pris.map(x => [x.id, x.n])), precision: dit,
    valeurs: { ...valeurs, ingredients: [], au_moins: NUTRIMENTS.filter(n => valeurs[n] == null) },
  });
}

/** Ce qui a reçu un nom à soi, le plus récent d'abord : à reprendre d'un seul toucher. */
export function dejaDehors(journees, max = 4) {
  const vus = new Map();
  for (const j of [...journees].sort((a, b) => b.jour.localeCompare(a.jour))) for (const e of Object.values(j.mange ?? {})) {
    if (!e.dehors || !e.precision) continue;
    const cle = `${e.dehors} ${e.precision.toLowerCase()}`;
    if (!vus.has(cle)) vus.set(cle, { plat: e.dehors, taille: e.taille, extras: e.extras, precision: e.precision });
  }
  return [...vus.values()].slice(0, max);
}
