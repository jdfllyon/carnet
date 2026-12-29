// Choisir ses repas jour par jour : des tuiles à toucher, et l'avis sur la journée qui suit chaque choix.

import { bouton, choix, el } from '../modules/elements.js';
import { assiette } from '../modules/assiette.js';
import { icone } from '../modules/icones.js';
import { avisDe, corrigerMenu, entreesDe, garderChoix, menuDe, menuDuJour, optionsDe, refaireJour, situationRepas, typeDe } from '../modules/table.js';
import { ajouterJours, ecrireJour } from '../moteur/dates.js';
import { MOMENTS } from '../moteur/repas.js';
import { majuscule } from './commun.js';
import { feuilleDehors } from './dehors.js';
import { feuilleChanger, grammes, milliers, nomAliment, NOMS_MOMENTS, nomRepas, platDe, texteValeurs } from './repas-commun.js';
import { phrase, tuilePlat } from './tuile-plat.js';

const JOURS = 7, TUILES = 10;
const TITRES = { bon: 'Journée cohérente', moyen: 'Presque cohérente', non: 'Pas cohérente' };

/** `s` : la situation des repas. Rend la zone, qui se redessine seule. */
export function choisirRepas(s, jourDemande, { apresSaisie } = {}) {
  const jours = Array.from({ length: JOURS }, (_, i) => ajouterJours(s.jour, i));
  let jour = jours.includes(jourDemande) ? jourDemande : s.jour, tour = 0;
  const zone = el('div', { class: 'choisir pile' });
  const nomJour = j => (j === s.jour ? 'Auj.' : majuscule(ecrireJour(j)).slice(0, 3));

  async function dessiner() {
    const moi = ++tour;
    let menu, avis, rangees;
    try {
      menu = jour === s.jour ? await menuDuJour(s) : await menuDe(s, jour);
      avis = await avisDe(s, menu);
      rangees = [];
      for (const m of MOMENTS) rangees.push(entreesDe(s, jour)[m] ? null : await optionsDe(s, menu, m));
    } catch (e) {
      if (moi === tour) zone.replaceChildren(barre(), el('p', { class: 'carte' }, `${e.message}. Vérifie les réglages des repas.`));
      return;
    }
    const correction = avis.niveau === 'bon' || avis.estime ? null : await corrigerMenu(s, menu);
    if (moi !== tour) return;                       // un autre jour a été touché entre-temps
    const places = new Map([...zone.querySelectorAll('[data-rangee]')].filter(x => zone.dataset.jour === jour).map(x => [x.dataset.rangee, x.querySelector('.rang-plats')?.scrollLeft ?? 0]));
    zone.dataset.jour = jour;
    zone.replaceChildren(barre(), verdict(menu, avis, correction), ...MOMENTS.map((m, i) => rangee(menu, m, rangees[i])), pied());
    for (const x of zone.querySelectorAll('[data-rangee]')) { const r = x.querySelector('.rang-plats'); if (r) r.scrollLeft = places.get(x.dataset.rangee) ?? 0; }
  }

  const prendre = async option => { await garderChoix(s, option); await dessiner(); };

  const manger = moment => feuilleDehors(s, jour, moment, async () => {
    Object.assign(s, await situationRepas(), { aubes: null });
    apresSaisie?.();
    await dessiner();
  });

  function barre() {
    return el('div', { class: 'sept-jours', role: 'group', 'aria-label': 'Jour' }, jours.map(j => el('button', { type: 'button', 'data-jour-repas': j, 'aria-pressed': String(j === jour), 'aria-label': ecrireJour(j), onclick: () => { jour = j; dessiner(); } },
      el('small', {}, nomJour(j)), el('strong', {}, String(Number(j.slice(8)))), el('i', { class: s.journees.find(x => x.id === j)?.choix ? 'point' : '' }))));
  }

  function besoin(nom, valeur, cible, plancher, unite, partiel = false) {
    const max = cible * 1.35, pc = x => `${Math.min(100, Math.max(0, x / max * 100))}%`;
    const bon = unite === 'g' ? valeur >= plancher - 0.5 : Math.abs(valeur - cible) <= cible - plancher + 1;
    return el('div', { class: `besoin ${bon ? 'bon' : 'ecart'}` },
      el('p', {}, el('span', {}, nom), el('strong', {}, s.reglages.sans_chiffres ? (bon ? 'bien' : valeur < plancher ? 'trop peu' : 'trop') : `${partiel ? 'au moins ' : ''}${milliers(Math.round(valeur))} ${unite} sur ${milliers(Math.round(cible))}`)),
      el('div', { class: 'rail' }, el('span', { style: { width: pc(valeur) } }), el('i', { style: { left: pc(plancher) } })));
  }

  function verdict(menu, avis, correction) {
    const b = menu.besoins;
    return el('section', { class: `carte avis ${avis.niveau}`, 'data-avis': avis.niveau, 'aria-live': 'polite' },
      el('p', { class: 'titre-avis' }, icone(avis.estime ? 'assiette' : avis.niveau === 'bon' ? 'oui' : 'alerte', 26), avis.estime ? 'Journée estimée' : TITRES[avis.niveau]),
      besoin('Énergie', avis.total.kcal, b.cible, b.cible - 60, 'kcal'),
      besoin('Protéines', avis.total.proteines, b.proteines, b.proteines_min, 'g', avis.total.au_moins.includes('proteines')),
      avis.raisons.length ? el('ul', { class: 'raisons' }, avis.raisons.map(x => el('li', { class: x.niveau }, phrase(x, s.reglages.sans_chiffres))))
        : !avis.estime && el('p', {}, 'Assez d’énergie, assez de protéines, et des plats variés.'),
      correction && el('div', { class: 'pile' },
        bouton(`Corriger : ${correction.recette.nom.replace(/^./, c => c.toLowerCase())} ${{ petit_dejeuner: 'au petit-déjeuner', dejeuner: 'au déjeuner', collation: 'en collation', diner: 'au dîner' }[correction.repas.moment]}`, () => prendre(correction), { classe: 'principal large', seul: true, 'data-action': 'corriger' })),
      avis.estime && el('p', { class: 'doux' }, 'Un repas dehors est une estimation. Ne saute pas un autre repas pour compenser.'),
      el('p', { class: 'doux' }, 'Les quantités se règlent seules quand tu changes de plat.'),
      choix('Journée', [['travail', 'Je travaille'], ['libre', 'Je suis libre']], typeDe(s, jour), async t => {
        if (t === typeDe(s, jour)) return;
        const repondu = s.journees.find(x => x.id === jour)?.type;
        await refaireJour(s, jour, repondu ? { type: t } : { type_prevu: t });
        await dessiner();
      }, 'large'));
  }

  function rangee(menu, moment, liste) {
    const prevu = menu.repas.find(x => x.moment === moment), note = entreesDe(s, jour)[moment];
    if (!liste) return el('section', { class: 'pile', 'data-rangee': moment }, el('h2', { class: 'etiquette' }, NOMS_MOMENTS[moment]),
      note.dehors ? el('button', { type: 'button', class: 'autre dehors-prevu', 'data-dehors-note': moment, onclick: () => manger(moment) }, assiette(platDe(s.contenu, note)), el('span', {}, el('strong', {}, nomRepas(s.contenu, note)), el('small', {}, jour > s.jour ? 'Prévu dehors, touche pour changer' : 'Dehors, touche pour changer')))
        : el('p', { class: 'info' }, icone('oui'), `Déjà noté : ${nomRepas(s.contenu, note)}.`));
    const choisie = liste.find(o => o.choisie), autres = liste.filter(o => o !== choisie);
    const visibles = [choisie, ...autres.slice(0, TUILES - 1)].filter(Boolean);
    return el('section', { class: 'pile', 'data-rangee': moment },
      el('div', { class: 'tete-carte' }, el('h2', { class: 'etiquette' }, NOMS_MOMENTS[moment]), el('span', { class: 'doux' }, texteValeurs(prevu.valeurs, s.reglages))),
      el('ul', { class: 'rang-plats' }, visibles.map(o => el('li', {}, tuilePlat(s, o, () => !o.choisie && prendre(o)))),
        liste.length > visibles.length && el('li', {}, bouton([icone('livre', 34), el('strong', {}, `Voir les ${liste.length} plats`)], () => feuilleChanger(s, menu, moment, prendre), { classe: 'tuile tout-voir', 'data-tout': moment }))),
      choisie?.a_racheter.length > 0 && el('p', { class: 'doux' }, `À acheter : ${choisie.a_racheter.map(l => `${nomAliment(s.contenu, l.aliment).toLowerCase()} ${grammes(l.g * (choisie.repas.cuisson?.parts ?? 1))}`).join(', ')}.`),
      el('div', { class: 'rangee' }, el('a', { class: 'bouton lien', href: `#/recette/${prevu.recette}` }, 'Voir la recette'),
        bouton(jour > s.jour ? 'Je mange dehors' : 'J’ai mangé dehors', () => manger(moment), { classe: 'lien', 'data-manger-dehors': moment })));
  }

  const pied = () => (s.journees.find(x => x.id === jour)?.choix
    ? bouton('Laisser l’app composer ce jour', async () => { await refaireJour(s, jour); await dessiner(); }, { classe: 'large', seul: true, 'data-action': 'recomposer' }) : '');

  return { zone, pret: dessiner() };
}
