// Les parts déjà cuites : où elles sont, jusqu'à quand elles se mangent. Une ligne par part.
// Règles : 3 jours au réfrigérateur, comptés depuis la cuisson ; 2 mois au congélateur ; jamais recongelé.

import { ajouterJours, ecartJours } from './dates.js';

export const FRIGO_MAX = 3;
const JOURS_PAR_MOIS = 30;
const APRES_DECONGELATION = 2;        // sortie la veille, mangée le lendemain ou le jour d'après
const BIENTOT = { frigo: 1, congelateur: 7 };
export const A_CONGELER = 2;          // parts d'un lot mises au congélateur le jour même

export const peutCongeler = recette => recette.lot && recette.congelateur_mois > 0;
export const limiteFrigo = (recette, jour) => ajouterJours(jour, Math.min(recette.frigo_j, FRIGO_MAX));

/**
 * Ajoute les parts d'une cuisson. congeler : parts mises au congélateur ; mois : celui des légumes utilisés.
 * Rend un nouveau stock ; la part mangée tout de suite s'enlève ensuite avec `manger`.
 */
export function cuisiner(stock, recette, jour, { parts = recette.parts, congeler = peutCongeler(recette) ? A_CONGELER : 0, mois = Number(jour.slice(5, 7)) } = {}) {
  const gelees = peutCongeler(recette) ? Math.min(congeler, parts) : 0;
  const pris = new Set(stock.map(p => p.id));
  const nouvelles = [];
  for (let i = 0, n = 1; i < parts; n++) {
    const id = `${recette.id}_${jour}_${n}`;
    if (pris.has(id)) continue;
    const gelee = i >= parts - gelees;
    nouvelles.push({
      id, recette: recette.id, cuisine_le: jour, mois,
      lieu: gelee ? 'congelateur' : 'frigo',
      limite: gelee ? ajouterJours(jour, JOURS_PAR_MOIS * recette.congelateur_mois) : limiteFrigo(recette, jour),
    });
    i++;
  }
  return [...stock, ...nouvelles];
}

const identifiant = portion => (typeof portion === 'string' ? portion : portion.id);

export function manger(stock, portion) {
  const id = identifiant(portion);
  if (!stock.some(p => p.id === id)) throw new RangeError('cette part n’est plus dans le stock');
  return stock.filter(p => p.id !== id);
}

/** La veille : du congélateur au réfrigérateur. */
export function sortir(stock, portion, jour) {
  const id = identifiant(portion);
  return stock.map(p => {
    if (p.id !== id || p.lieu !== 'congelateur') return p;
    const limite = ajouterJours(jour, APRES_DECONGELATION);
    return { ...p, lieu: 'frigo', decongele_le: jour, limite: limite < p.limite ? limite : p.limite };
  });
}

/** Les parts à jeter, puis celles dont la limite approche : [{portion, jours, verdict: 'a_jeter' | 'dernier_jour' | 'bientot'}]. */
export function aSurveiller(stock, jour) {
  return stock
    .map(portion => ({ portion, jours: ecartJours(jour, portion.limite) }))
    .filter(({ portion, jours }) => jours <= BIENTOT[portion.lieu])
    .map(x => ({ ...x, verdict: x.jours < 0 ? 'a_jeter' : x.jours === 0 ? 'dernier_jour' : 'bientot' }))
    .sort((a, b) => a.jours - b.jours);
}
