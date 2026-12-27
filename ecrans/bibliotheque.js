// Les séances de rameur : « à refaire », « à éviter », ou en faire une à la place de la prévue.

import { bouton, carte, choix, el } from '../modules/elements.js';
import { evenement, minutesDe, proposition, situation } from '../modules/carnet.js';
import { seancesOuvertes } from '../moteur/etat.js';
import { imposerRameur, segments } from '../moteur/rameur.js';
import { profil } from './commun.js';

const GENRES = { endurance: 'Endurance', fractionne_court: 'Fractionné court', fractionne_long: 'Fractionné long' };

/** Entre deux semaines : celle qui vient de finir, ou la reprise qui attend. */
export const semaineCourante = (etat, p) => p.semaine ?? (etat.reprise
  ? { mode: 'reprise', numero: etat.reprise.base, rang: etat.reprise.rang, genre: etat.reprise.genre, places: [] }
  : { mode: etat.mode, numero: etat.suivant - 1 || 1, places: [] });

export default async function bibliotheque({ racine, aller, rafraichir }) {
  const s = await situation();
  const ouvert = seancesOuvertes(s.etat, s.jour) && !s.enCours;
  const p = proposition(s);
  racine.append(el('header', { class: 'entete' }, bouton('Retour', () => aller('seances'), { classe: 'lien' }), el('h1', {}, 'Rameur')));
  for (const [genre, titre] of Object.entries(GENRES)) {
    racine.append(el('h2', { class: 'etiquette' }, titre), ...s.contenu.rameur.seances.filter(x => x.genre === genre).map(x => {
      const c = ouvert && imposerRameur(s.contenu, s.etat, { modele: x.id, semaine: semaineCourante(s.etat, p), minutes: minutesDe(s.journee), jour: s.jour });
      const avis = s.etat.rameur.avis[x.id];
      return el('section', { class: 'carte', 'data-modele': x.id }, el('p', { class: 'titre petit' }, x.nom), c && !c.impossible && profil(segments(s.contenu, s.etat, c)), el('p', { class: 'doux' }, x.consigne),
        choix(`Avis, ${x.nom}`, [['refaire', 'À refaire'], ['eviter', 'À éviter']], avis, async v => {
          await evenement('avis', { modele: x.id, avis: avis === v ? null : v });
          await rafraichir();
        }),
        c && (c.impossible ? el('p', { class: 'doux' }, `Pas maintenant : ${c.impossible}.`)
          : bouton(`Faire, ${c.duree_s / 60} min`, () => aller(`avant/${c.place}/${x.id}`), { 'data-action': 'faire' })));
    }));
  }
}
