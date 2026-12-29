import { bouton, carte, el } from '../modules/elements.js';
import { demo } from '../modules/demo.js';
import { gesteDe } from '../modules/gestes.js';
import { icone } from '../modules/icones.js';
import { construireMuscu } from '../moteur/muscu.js';
import { arretAExpliquer, evenement, minutesDe, proposition, situation, terminer, copier } from '../modules/carnet.js';
import * as base from '../modules/base.js';
import { ajouterJours, ecrireJour } from '../moteur/dates.js';
import { dansLOrdre, seancesOuvertes } from '../moteur/etat.js';
import { apercu, majuscule, nomChoix, nomSeance, nomSemaine } from './commun.js';
import { choisirAutre } from './changer.js';
import { carteRepas, preparation } from './menu.js';
import { sansNotes } from './repas-commun.js';
import { achetes, garderChoix, majJournee, situationRepas } from '../modules/table.js';

// Le caractère « roue dentée » dépend des polices du téléphone : on la dessine.
function roue() {
  return el('span', { class: 'coins' }, el('a', { class: 'aide', href: '#/guide', 'aria-label': 'Comment ça marche' }, icone('question', 28)),
    el('a', { class: 'roue', href: '#/reglages', 'aria-label': 'Réglages' }, icone('roue', 28)));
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
    changer: async option => { await garderChoix(r, option); rafraichir(); },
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
    const geste = dejaFait ? null : gesteDuJour(p.semaine, c, minutes);
    const nouvelle = s.explications !== 'jamais' && !s.journal.seances.some(x => x.fin && x.genre === c.genre);
    return el('section', { class: dejaFait ? 'carte' : 'carte forte' }, geste && el('div', { class: 'scene' }, demo(geste)), tete,
      el('div', { class: 'ligne-titre' }, el('p', { class: 'titre' }, nomChoix(c)), el('span', { class: 'duree' }, `${Math.round(c.duree_min)} min`)),
      apercu(s, p.semaine, c, minutes),
      minutes && el('p', { class: 'doux' }, `Temps prévu : ${minutes} min.`),
      nouvelle && ['muscu', 'rameur'].includes(c.genre) && el('p', { class: 'info' }, icone('livre'), 'Première fois : chaque geste est expliqué pas à pas.'),
      bouton('Commencer', () => aller(`avant/${c.place}`), { classe: dejaFait ? 'large' : 'principal large', 'data-action': 'commencer' }), changer);
  }

  function gesteDuJour(semaine, c, minutes) {
    if (c.genre === 'rameur') return 'rameur';
    if (c.genre !== 'muscu') return gesteDe('pompes', 3);
    const e = construireMuscu(s.contenu, s.etat, { semaine, modele: c.modele, minutes, jour: s.jour, materiel: s.materiel, lendemain: c.lendemain }).etapes[0];
    return e && gesteDe(e.ex, e.position, e.mur);
  }

  async function carteDemain() {
    const jour = ajouterJours(s.jour, 1), prevue = await base.lire('journees', jour);
    if (!prevue?.type) {
      return carte('Demain', el('p', {}, 'Prépare ta journée : séance et repas.'), el('div', { class: 'rangee egale' },
        bouton('Je travaille', () => aller('demain/travail'), { 'data-action': 'travail' }), bouton('Je suis libre', () => aller('demain/libre'), { 'data-action': 'libre' })));
    }
    const d = await situation(jour), p = proposition(d);
    const c = carte('Demain', el('p', { class: 'titre petit' }, p.ferme ? 'Séances fermées' : nomChoix(p.choix)),
      el('div', { class: 'rangee' }, el('span', { class: 'doux' }, prevue.type === 'travail' ? 'journée travaillée' : 'journée libre'),
        bouton('Changer', () => aller(`demain/${prevue.type}`), { classe: 'lien' })),
      r && prevue.menu && preparation(r.contenu, sansNotes(prevue.menu, prevue.mange), achetes(r, jour)));
    c.dataset.demain = '';
    return c;
  }
}
