// Le suivi vu de la base : les mesures, le point de la semaine, les réponses à la proposition.

import * as base from './base.js';
import { aujourdhui } from './carnet.js';
import { contenuActuel } from './contenu.js';
import { reglagesDe } from './table.js';
import { sportDuJour, sportMoyen } from '../moteur/energie.js';
import { rejouer } from '../moteur/etat.js';
import { accepter, garder, pointSemaine } from '../moteur/objectif.js';

export async function situationSuivi() {
  const contenu = await contenuActuel();
  const jour = aujourdhui();
  const journal = await base.lireJournal();
  const profil = contenu.profil;
  return {
    contenu, jour, profil, seances: journal.seances, etat: rejouer(contenu, journal, jour),
    mesures: await base.tout('mesures'), journees: await base.tout('journees'), reglages: await reglagesDe(),
    complet: ['taille_cm', 'poids_kg', 'age', 'activite'].every(c => profil[c] > 0),
  };
}

export const pointDe = s => pointSemaine({
  ...s,
  sport: s.contenu.sport ? sportMoyen(s.contenu, s.profil, s.etat.semaine) : 0,
  sport_du_jour: s.contenu.sport ? sportDuJour(s.contenu, s.profil, s.etat.semaine) : 0,
});

/** Une pesée et un tour de taille par jour : le second du même jour corrige le premier. */
export const noterMesure = (type, jour, champs) => base.ecrire('mesures', { id: `${type}-${jour}`, jour, type, ...champs });
export const retirerMesure = id => base.supprimer('mesures', id);

export const accepterProposition = (proposition, jour) => base.ecrire('mesures', accepter(proposition, jour));
export const garderObjectif = (objectif, jour) => base.ecrire('mesures', garder(objectif, jour));
