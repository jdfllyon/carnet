// Les 52 semaines : les plats, et les calories et protéines d'une journée type.

import { bouton, el } from '../modules/elements.js';
import { situationRepas } from '../modules/table.js';
import { ecrireJour } from '../moteur/dates.js';
import { journeesTypes } from '../moteur/courses.js';
import { semainePermise, semaineRepas } from '../moteur/repas.js';
import { lundisDeLAnnee } from '../moteur/saisie.js';
import { lien, NOMS_SAISONS } from './repas.js';
import { texteValeurs } from './repas-commun.js';

export default async function annee({ racine, aller }) {
  const s = await situationRepas();
  if (!s) return void aller('repas');
  const c = s.contenu, memo = new Map(), ici = semaineRepas(c, s.jour).lundi;
  const moyenne = semaine => {
    const k = `${JSON.stringify(semaine.paquet)}${semaine.mois}`;
    if (!memo.has(k)) {
      const j = journeesTypes(c, semaine, s.besoins);
      memo.set(k, { kcal: j.reduce((t, x) => t + x.total.kcal, 0) / j.length, proteines: j.reduce((t, x) => t + x.total.proteines, 0) / j.length, au_moins: [] });
    }
    return memo.get(k);
  };
  racine.append(el('header', { class: 'entete' }, bouton('Retour', () => aller('repas'), { classe: 'lien' }), el('h1', {}, 'Année'),
    el('p', { class: 'doux' }, 'Les plats et la moyenne d’une journée type. Les jours ne sont fixés que la veille.')),
    ...lundisDeLAnnee(c, s.jour).map(lundi => {
      const semaine = semainePermise(c, semaineRepas(c, lundi), s.moteur), p = semaine.paquet;
      return el('details', { class: 'signe semaine', 'data-lundi': lundi, open: lundi === ici },
        el('summary', {}, el('span', {}, `${NOMS_SAISONS[semaine.saison]} ${semaine.numero}, ${ecrireJour(lundi).replace(/^\S+ /, '')}`)),
        el('p', { class: 'doux' }, texteValeurs(moyenne(semaine), s.reglages)),
        el('ul', { class: 'liens' }, [p.lot_a, p.lot_b, p.libre, ...p.rapides].map(id => el('li', {}, lien(c, id)))));
    }));
}
