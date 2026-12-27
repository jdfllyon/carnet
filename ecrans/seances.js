import { bouton, carte, el } from '../modules/elements.js';
import { proposition, situation } from '../modules/carnet.js';
import { ecrireJour } from '../moteur/dates.js';
import { numeroCommence, seancesOuvertes } from '../moteur/etat.js';
import { passees } from './historique.js';
import { NOMS_PLACES, majuscule, nomChoix, nomSeance, nomSemaine } from './commun.js';

export default async function seances({ racine, aller }) {
  const s = await situation();
  const p = seancesOuvertes(s.etat, s.jour) ? proposition(s, null, null) : null;
  const parId = Object.fromEntries(s.journal.seances.map(x => [x.id, x]));
  racine.append(el('header', { class: 'entete' }, el('h1', {}, 'Séances')));

  if (s.etat.mode === 'programme') racine.append(treize());
  if (!p) racine.append(carte('Cette semaine', el('p', {}, 'Les séances sont fermées pour le moment.')));
  else if (!p.semaine) racine.append(carte('Semaine finie', el('p', {}, `La suivante s’ouvre ${ecrireJour(p.choix.ouverture)}.`)));
  else {
    const candidats = [p.choix, ...p.autres].filter(c => c.place);
    const dits = new Set();
    racine.append(carte(majuscule(nomSemaine(p.semaine)),
      p.semaine === s.etat.semaine ? el('p', { class: 'doux' }, `Commencée ${ecrireJour(p.semaine.ouverte)}.`) : el('p', { class: 'doux' }, 'Elle commence à la première séance.'),
      el('ul', { class: 'places' }, p.semaine.places.map(place => {
        if (place.seance) return el('li', { class: 'faite' }, el('span', {}, parId[place.seance] ? nomSeance(s.contenu, parId[place.seance]) : NOMS_PLACES[place.genre]), el('small', { class: 'date' }, parId[place.seance] ? ecrireJour(parId[place.seance].jour, 'court') : ''));
        const c = !dits.has(place.genre) && candidats.find(x => x.place === place.genre);
        dits.add(place.genre);
        return el('li', {}, el('span', {}, c ? nomChoix(c) : NOMS_PLACES[place.genre]), c
          ? c.permise && !s.enCours ? bouton('Commencer', () => aller(`avant/${c.place}`), { classe: 'petit' }) : el('small', {}, c.permise ? '' : c.raison)
          : el('small', {}, place.obligatoire ? 'ensuite' : 'facultatif'));
      }))));
  }
  const recentes = passees(s.journal).slice(0, 8);
  if (recentes.length) {
    racine.append(carte('Dernières séances', el('ul', { class: 'places' }, recentes.map(x =>
      el('li', {}, el('a', { href: `#/historique/${x.id}` }, nomSeance(s.contenu, x)), el('small', { class: 'date' }, ecrireJour(x.jour, 'court'))))),
      bouton('Tout l’historique', () => aller('historique'), { classe: 'lien', 'data-action': 'historique' })));
  }
  racine.append(carte('Aussi', el('div', { class: 'pile' },
    bouton('Les séances de rameur', () => aller('bibliotheque'), { 'data-action': 'bibliotheque' }),
    bouton('Marche, vélo, course', () => aller('libre'), { 'data-action': 'libre-activite' }),
    bouton('Les exercices', () => aller('exercices'), { 'data-action': 'exercices' }))));

  function treize() {
    const n = s.contenu.programme.duree_semaines, ici = Math.max(1, numeroCommence(s.etat));
    return el('div', { class: 'treize', role: 'img', 'aria-label': `Semaine ${ici} sur ${n}` }, Array.from({ length: n }, (_, i) =>
      el('i', { class: i + 1 < ici ? 'passe' : i + 1 === ici ? 'ici' : '' }, String(i + 1))));
  }
}
