import { bouton, carte, choix, el, feuille } from '../modules/elements.js';
import * as base from '../modules/base.js';
import { aujourdhui, copier, proposition, situation } from '../modules/carnet.js';
import { ajouterJours, ecrireJour } from '../moteur/dates.js';
import { apercu, majuscule, nomChoix } from './commun.js';
import { listeAutres, TEMPS } from './changer.js';

export default async function demain({ racine, aller, signaler, suite: [demande] }) {
  const s = await situation(ajouterJours(aujourdhui(), 1));
  let type = ['travail', 'libre'].includes(demande) ? demande : s.journee?.type ?? 'travail';
  const journees = (await base.tout('journees')).filter(j => j.type).sort((a, b) => a.jour.localeCompare(b.jour));
  // Le temps de la dernière journée du même genre sert de point de départ.
  const habitude = t => (s.journee?.type === t ? s.journee : journees.findLast(j => j.type === t))?.minutes;
  let minutes = habitude(type), place = s.journee?.type === type ? s.journee.place ?? null : null;

  const dessiner = () => {
    const p = minutes === undefined ? null : proposition(s, minutes, place);
    racine.replaceChildren(
      el('header', { class: 'entete' }, el('h1', {}, majuscule(ecrireJour(s.jour)))),
      choix('Journée', [['travail', 'Je travaille'], ['libre', 'Je suis libre']], type, t => { type = t; minutes = habitude(t); place = null; dessiner(); }, 'large'),
      carte('Temps pour bouger, en minutes', choix('Temps pour bouger', TEMPS, minutes, m => { minutes = m; place = null; dessiner(); })),
      p && carteSeance(p),
      bouton('C’est bon', async () => {
        await base.ecrire('journees', { ...s.journee, id: s.jour, jour: s.jour, type, minutes, place });
        copier(signaler);
        aller('aujourdhui');
      }, { classe: 'principal large', disabled: !p, 'data-action': 'valider' }));
  };

  function carteSeance(p) {
    if (p.ferme) return carte('Séance', el('p', {}, 'Les séances sont fermées pour le moment.'));
    const c = p.choix;
    return el('section', { class: 'carte forte' },
      el('h2', { class: 'etiquette' }, 'Séance'),
      el('div', { class: 'ligne-titre' }, el('p', { class: 'titre' }, nomChoix(c)), c.duree_min && el('span', { class: 'duree' }, `${Math.round(c.duree_min)} min`)),
      apercu(s, p.semaine, c, minutes),
      minutes !== 0 && p.autres.length > 0 && bouton('Changer', () => feuille('Autres séances', fermer => listeAutres(p, x => { fermer(); place = x; dessiner(); })), { classe: 'lien' }));
  }
  dessiner();
}
