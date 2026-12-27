// Cindy : une boucle de trois mouvements pendant un temps donné.

import { ecartJours } from './dates.js';
import { echelle, positionDe, sansElastique } from './programme.js';
import { arrete, effetCourbatures, estAllegee } from './progression.js';

const PAS_S = 300;

/** Pompes de Cindy : jamais plus dures qu'au sol. */
function positionPompes(programme, position, reglage) {
  const base = Math.min(position, positionDe(programme, 'pompes', 2, 1));
  return reglage === 'plus_facile' ? Math.max(0, base - 1) : base;
}

/** Rend null si le temps manque. */
export function construireCindy(contenu, etat, { semaine, courbatures, materiel = {}, minutes = null, jour }) {
  const { programme, cindy } = contenu;
  const s = cindy.semaines.find(x => semaine.numero >= x.de && semaine.numero <= x.a);
  const jours = etat.derniereMuscu ? ecartJours(etat.derniereMuscu, jour) : 0;
  const effets = Object.entries(courbatures ?? {}).map(([groupe, v]) => ({ groupe, ...effetCourbatures(v, jours) }));

  const pleine_s = s.minutes * 60;
  const reduite = estAllegee(contenu, etat, jour) || effets.some(x => x.facteur < 1);
  const duree_s = reduite ? Math.ceil(pleine_s / 2 / PAS_S) * PAS_S : pleine_s;
  if (minutes != null && cindy.echauffement_s + duree_s > minutes * 60) return null;

  const { sans_barre, avec_barre } = cindy.mouvements.tirage;
  const manque = ex => materiel.elastiques === false && sansElastique(programme, ex, etat.exercices[ex]?.position ?? 0) === null;
  let tirage = materiel.barre && !manque(avec_barre.ex) ? avec_barre : sans_barre;
  const { remplacant } = programme.exercices[tirage.ex];
  if (remplacant && (materiel.elastique_tour_de_pied === false || manque(tirage.ex))) tirage = { ...tirage, ex: remplacant, nom: programme.exercices[remplacant].nom, par: 'bras' };
  const mouvements = [tirage, cindy.mouvements.pompes, cindy.mouvements.squats]
    .filter(m => !arrete(etat.exercices[m.ex], jour))
    .map(m => {
      if (!m.ex) return { ...m };
      const actuelle = etat.exercices[m.ex]?.position ?? 0;
      const position = m.ex === 'pompes' ? positionPompes(programme, actuelle, s.pompes) : actuelle;
      if (m.ex === 'pompes' && etat.exercices.pompes?.mur) return { ...m, position, mur: true, texte: 'contre un mur' };
      return { ...m, position, texte: echelle(programme, m.ex)[position].texte };
    });
  return {
    duree_s, echauffement_s: cindy.echauffement_s, tours: s.tours.map(n => Math.max(1, Math.round(n * duree_s / pleine_s))),
    reserve: cindy.reserve_reps, mouvements,
    attente: effets.some(x => x.facteur === 0), consulter: effets.filter(x => x.consulter).map(x => x.groupe),
  };
}
