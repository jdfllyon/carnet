import { bouton, carte, el } from '../modules/elements.js';
import { arretAExpliquer, evenement, minutesDe, proposition, situation, terminer, copier } from '../modules/carnet.js';
import * as base from '../modules/base.js';
import { ajouterJours, ecrireJour } from '../moteur/dates.js';
import { dansLOrdre, seancesOuvertes } from '../moteur/etat.js';
import { apercu, majuscule, nomChoix, nomSeance, nomSemaine } from './commun.js';
import { choisirAutre } from './changer.js';
import { carteRepas, preparation } from './menu.js';
import { majJournee, remplacerDans, situationRepas } from '../modules/table.js';

// Le caractère « roue dentée » dépend des polices du téléphone : on la dessine.
function roue() {
  const lien = el('a', { class: 'roue', href: '#/reglages', 'aria-label': 'Réglages' });
  lien.innerHTML = '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" stroke-width="3"/></svg>';
  return lien;
}

export default async function aujourdhui({ racine, aller, signaler, rafraichir }) {
  const s = await situation();
  racine.append(el('header', { class: 'entete' }, el('div', { class: 'tete-carte' }, el('h1', {}, majuscule(ecrireJour(s.jour))),
    roue())));
  racine.append(s.enCours ? carteEnCours() : arretAExpliquer(s.etat) ? carteArret() : !seancesOuvertes(s.etat, s.jour) ? carteFermee() : carteSeance());
  if (s.faites.length) racine.append(carte('Fait aujourd’hui', el('ul', { class: 'faites' }, s.faites.map(x => el('li', {}, nomSeance(s.contenu, x))))));
  const r = await situationRepas();
  if (r) racine.append(await carteRepas(r, {
    apres: rafraichir, copie: () => copier(signaler),
    changer: async (menu, proposition) => { await majJournee(menu.jour, { menu: remplacerDans(r, menu, proposition) }); rafraichir(); },
  }));
  racine.append(await carteDemain());

  function carteEnCours() {
    const x = s.enCours;
    return el('section', { class: 'carte forte' }, el('h2', { class: 'etiquette' }, 'Séance en cours'),
      el('p', { class: 'titre' }, nomSeance(s.contenu, x)),
      el('p', {}, `Commencée ${x.jour === s.jour ? 'aujourd’hui' : ecrireJour(x.jour)} à ${x.heure.slice(0, 5)}. ${x.en_cours.phase === 'skiff' ? 'Skiff la conduit.' : 'Tout est enregistré.'}`),
      el('div', { class: 'rangee' },
        bouton('Reprendre', () => aller('seance'), { classe: 'principal', 'data-action': 'reprendre' }),
        x.en_cours.phase !== 'skiff' && bouton('Terminer ici', async () => {
          const finie = await terminer(x, x.en_cours.vu);
          if (finie) copier(signaler);
          rafraichir();
        }, { 'data-action': 'terminer-ici' })));
  }

  function carteArret() {
    const repondre = async champs => { await evenement('arret', champs); rafraichir(); };
    const zone = el('div', { class: 'pile' },
      bouton('Non, une simple pause', () => repondre({ cause: 'autre' }), { classe: 'principal', 'data-action': 'pause-simple' }),
      bouton('Oui', () => zone.replaceChildren(
        el('p', {}, 'Avant de reprendre, il faut l’accord d’un médecin ou d’un kiné.'),
        bouton('J’ai cet accord', () => repondre({ cause: 'sante', accord: true }), { classe: 'principal' }),
        bouton('Pas encore', () => repondre({ cause: 'sante', accord: false }))), { 'data-action': 'arret-sante' }));
    return carte('Te revoilà', el('p', {}, 'Plus de deux semaines sans muscu. Une blessure ou une maladie en est-elle la cause ?'), zone);
  }

  function carteFermee() {
    const q = s.etat.questionnaire;
    if (!q || q.ouvert) return carte('Séances', el('p', {}, 'Les séances s’ouvrent après le questionnaire de santé.'),
      bouton('Répondre au questionnaire', () => aller('questionnaire'), { classe: 'principal', 'data-action': 'questionnaire' }));
    const derniere = s.journal.evenements.filter(e => e.type === 'questionnaire' || (e.type === 'arret' && e.cause === 'sante')).sort(dansLOrdre).at(-1);
    return carte('Séances', el('p', {}, 'Les séances restent fermées jusqu’à l’accord d’un médecin.'),
      bouton('J’ai l’accord d’un médecin', async () => {
        await (derniere?.type === 'arret' ? evenement('arret', { cause: 'sante', accord: true }) : evenement('questionnaire', { resultat: 'oui', accord: true }));
        rafraichir();
      }, { 'data-action': 'accord' }));
  }

  function carteSeance() {
    const p = proposition(s), c = p.choix, minutes = minutesDe(s.journee);
    const dejaFait = s.faites.some(x => x.genre !== 'libre');
    const changer = bouton('Changer', () => choisirAutre(s, {
      minutes,
      choisir: async champs => { await majJournee(s.jour, champs); rafraichir(); },
    }), { classe: 'lien', 'data-action': 'changer' });
    const tete = el('div', { class: 'tete-carte' }, el('h2', { class: 'etiquette' }, dejaFait ? 'Pour enchaîner' : 'Séance'),
      p.semaine && el('span', { class: 'doux' }, `${nomSemaine(p.semaine)}, ${p.faites} / ${p.total}`));
    if (!c.place) {
      return el('section', { class: 'carte' }, dejaFait ? el('h2', { class: 'etiquette' }, 'Séance') : tete,
        el('p', { class: 'titre' }, dejaFait ? 'C’est fait pour aujourd’hui' : c.nom),
        c.ouverture && c.ouverture > s.jour && el('p', { class: 'doux' }, `La semaine suivante s’ouvre ${ecrireJour(c.ouverture)}.`),
        !dejaFait && el('div', { class: 'rangee fin' }, changer));
    }
    return el('section', { class: dejaFait ? 'carte' : 'carte forte' }, tete,
      el('div', { class: 'ligne-titre' }, el('p', { class: 'titre' }, nomChoix(c)), el('span', { class: 'duree' }, `${Math.round(c.duree_min)} min`)),
      apercu(s, p.semaine, c, minutes),
      minutes && el('p', { class: 'doux' }, `Temps prévu : ${minutes} min.`),
      el('div', { class: 'rangee' }, bouton('Commencer', () => aller(`avant/${c.place}`), { classe: dejaFait ? '' : 'principal', 'data-action': 'commencer' }), changer));
  }

  async function carteDemain() {
    const jour = ajouterJours(s.jour, 1), prevue = await base.lire('journees', jour);
    if (!prevue?.type) {
      return carte('Demain', el('div', { class: 'rangee egale' },
        bouton('Je travaille', () => aller('demain/travail'), { 'data-action': 'travail' }), bouton('Je suis libre', () => aller('demain/libre'), { 'data-action': 'libre' })));
    }
    const d = await situation(jour), p = proposition(d);
    const c = carte('Demain', el('p', { class: 'titre petit' }, p.ferme ? 'Séances fermées' : nomChoix(p.choix)),
      el('div', { class: 'rangee' }, el('span', { class: 'doux' }, prevue.type === 'travail' ? 'journée travaillée' : 'journée libre'),
        bouton('Changer', () => aller(`demain/${prevue.type}`), { classe: 'lien' })),
      r && prevue.menu && preparation(r.contenu, prevue.menu));
    c.dataset.demain = '';
    return c;
  }
}
