// Marche, vélo ou course : noter ce qui a été fait, sans guidage.

import { bouton, carte, choix, compteur, el, presents } from '../modules/elements.js';
import * as base from '../modules/base.js';
import { copier, situation } from '../modules/carnet.js';
import { limiteCourse } from '../moteur/file.js';
import { jourLocal } from '../moteur/dates.js';
import { dateLocale, heureLocale } from '../moteur/horloge.js';

export default async function libre({ racine, aller, signaler }) {
  const s = await situation();
  const limite = limiteCourse(s.journal.seances, s.jour);
  let activite = 'marche', minutes = 30, distance = null, remplace = false;
  const dessiner = () => racine.replaceChildren(...presents(
    el('header', { class: 'entete' }, bouton('Retour', () => aller('seances'), { classe: 'lien' }), el('h1', {}, 'Activité libre')),
    choix('Activité', [['marche', 'Marche'], ['velo', 'Vélo'], ['course', 'Course']], activite, v => { activite = v; dessiner(); }),
    activite === 'course' && carte('Course', el('p', {}, limite
      ? `Pas plus de ${(limite / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} km : 10 % de plus que ta plus longue sortie des 30 derniers jours.`
      : 'Pour débuter : 8 fois 2 min de course et 1 min de marche.')),
    carte('Durée, en minutes', compteur('Durée', minutes, v => { minutes = v; }, { min: 5, max: 600, pas: 5, classe: 'geant' })),
    carte('Si tu veux', el('label', { class: 'champ' }, el('span', {}, 'Distance'),
      el('input', { type: 'number', inputmode: 'numeric', min: 0, name: 'distance_m', value: distance, oninput: ev => { const v = ev.target.valueAsNumber; distance = v > 0 ? Math.round(v) : null; } }),
      el('small', {}, 'm'))),
    carte('Dans le programme', choix('Remplace l’endurance', [[false, 'En plus'], [true, 'Remplace l’endurance']], remplace, v => { remplace = v; dessiner(); })),
    bouton('Enregistrer', enregistrer, { classe: 'principal large', 'data-action': 'enregistrer' })));

  let parti = false;
  async function enregistrer() {
    if (parti) return;
    parti = true;
    const t = Date.now(), debut = t - minutes * 60000;
    try {
      await base.ecrire('seances', {
        jour: jourLocal(new Date(debut)), heure: heureLocale(debut), instant: debut, debut: dateLocale(debut), fin: dateLocale(t), genre: 'libre', place: null, activite,
        duree_s: minutes * 60, ...(distance ? { distance_m: distance } : {}), ...(remplace ? { remplace_endurance: true } : {}),
      });
    } catch (e) { parti = false; return signaler(`Pas enregistré : ${e.message}`); }
    copier(signaler);
    aller('aujourdhui');
  }
  dessiner();
}
