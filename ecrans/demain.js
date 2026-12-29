import { bouton, carte, choix, el, feuille, presents } from '../modules/elements.js';
import * as base from '../modules/base.js';
import { aujourdhui, copier, proposition, situation } from '../modules/carnet.js';
import { ajouterJours, ecrireJour } from '../moteur/dates.js';
import { apercu, majuscule, nomChoix } from './commun.js';
import { listeAutres, TEMPS } from './changer.js';
import { detailQuantites, feuilleChanger, NOMS_MOMENTS, nomRepas, platDe, resume, sansNotes, texteValeurs } from './repas-commun.js';
import { assiette } from '../modules/assiette.js';
import { preparation } from './menu.js';
import { achetes, entreesDe, majJournee, menuDe, situationRepas, sortirParts, typeDe } from '../modules/table.js';

export default async function demain({ racine, aller, signaler, suite: [demande] }) {
  const s = await situation(ajouterJours(aujourdhui(), 1));
  let type = ['travail', 'libre'].includes(demande) ? demande : s.journee?.type ?? 'travail';
  const journees = (await base.tout('journees')).filter(j => j.type).sort((a, b) => a.jour.localeCompare(b.jour));
  // Le temps de la dernière journée du même genre sert de point de départ.
  const habitude = t => (s.journee?.type === t ? s.journee : journees.findLast(j => j.type === t))?.minutes;
  let minutes = habitude(type), place = s.journee?.type === type ? s.journee.place ?? null : null;
  const r = await situationRepas();
  let plats = r?.journees.find(j => j.id === s.jour)?.choix ?? null;
  if (r && !demande && !s.journee?.type) type = typeDe(r, s.jour);
  let menu = null, pourType = null, erreur = null;

  const dessiner = () => {
    const p = minutes === undefined ? null : proposition(s, minutes, place);
    racine.replaceChildren(...presents(
      el('header', { class: 'entete' }, el('h1', {}, majuscule(ecrireJour(s.jour)))),
      choix('Journée', [['travail', 'Je travaille'], ['libre', 'Je suis libre']], type, t => { type = t; minutes = habitude(t); place = null; dessiner(); }, 'large'),
      carte('Temps pour bouger, en minutes', choix('Temps pour bouger', TEMPS, minutes, m => { minutes = m; place = null; dessiner(); })),
      p && carteSeance(p),
      r && carteMenu(),
      bouton('C’est bon', async () => {
        await majJournee(s.jour, { type, minutes, place, ...(menu && { menu, choix: plats }) });
        const sortir = menu ? sansNotes(menu, entreesDe(r, s.jour)).a_sortir : [];
        if (sortir.length) await sortirParts(aujourdhui(), sortir.map(x => x.portion));
        copier(signaler);
        aller('aujourdhui');
      }, { classe: 'principal large', disabled: !p || (r && !menu && !erreur), seul: true, 'data-action': 'valider' })));
  };

  async function calculer() {
    const t = type;
    try { const m = await menuDe(r, s.jour, t); if (t !== type) return; menu = m; erreur = null; } catch (e) { if (t !== type) return; menu = null; erreur = e.message; }
    pourType = t;
    dessiner();
  }

  function carteMenu() {
    if (pourType !== type) { menu = null; erreur = null; calculer(); return carte('Repas', el('p', { class: 'doux' }, 'Calcul des repas…')); }
    if (erreur) return carte('Repas', el('p', {}, `${erreur}. Vérifie les réglages des repas.`));
    const c = r.contenu, notes = entreesDe(r, s.jour);
    return el('section', { class: 'carte repas' },
      el('div', { class: 'tete-carte' }, el('h2', { class: 'etiquette' }, 'Repas'), el('span', { class: 'doux' }, texteValeurs(menu.total, r.reglages))),
      el('ul', { class: 'menu' }, menu.repas.map(x => (notes[x.moment] ? el('li', { 'data-moment': x.moment }, el('div', { class: 'ligne-repas' }, el('span', { class: 'marque' }, assiette(platDe(c, notes[x.moment]))), el('span', {}, el('small', {}, NOMS_MOMENTS[x.moment]), el('strong', {}, nomRepas(c, notes[x.moment])), el('small', {}, 'dehors')))) : el('li', { 'data-moment': x.moment },
        el('div', { class: 'ligne-repas' }, el('span', { class: 'marque' }, assiette(platDe(c, x))), el('span', {}, el('small', {}, NOMS_MOMENTS[x.moment]), el('strong', {}, nomRepas(c, x)), el('small', {}, resume(c, x))),
          bouton('Changer', () => feuilleChanger(r, menu, x.moment, o => { menu = { ...o.journee, cle: menu.cle }; plats = { ...plats, [x.moment]: o.repas.recette }; dessiner(); }), { classe: 'lien petit', 'data-changer': x.moment })),
        el('details', {}, el('summary', {}, 'Quantités'), detailQuantites(c, x)))))),
      preparation(c, sansNotes(menu, notes), achetes(r, s.jour)));
  }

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
