// Les séances passées. Corriger ou supprimer suffit : l'état se recalcule à partir du journal.

import { bouton, carte, compteur, el } from '../modules/elements.js';
import * as base from '../modules/base.js';
import { copier, situation } from '../modules/carnet.js';
import { ecrireJour } from '../moteur/dates.js';
import { dansLOrdre } from '../moteur/etat.js';
import { majuscule, nomExercice, nomSeance } from './commun.js';

const COPIE_APRES_MS = 3000;   // une rafale de corrections ne fait qu'une copie
const TESTS = { gainage_creux_s: 'Test, gainage creux, s', pompes_sol: 'Test, pompes au sol', tractions: 'Test, tractions' };

export const passees = journal => journal.seances.filter(x => x.fin).sort((a, b) => dansLOrdre(b, a));

export default async function historique({ racine, aller, signaler, suite: [id] }) {
  const s = await situation();
  const entete = (titre, retour) => el('header', { class: 'entete' }, bouton('Retour', () => aller(retour), { classe: 'lien' }), el('h1', {}, titre));
  const liste = passees(s.journal);
  const seance = id && liste.find(x => x.id === id);
  if (!seance) {
    racine.append(entete('Historique', 'seances'), liste.length ? carte(null, el('ul', { class: 'places' }, liste.map(x => el('li', {},
      el('button', { type: 'button', class: 'autre', 'data-seance': x.id, onclick: () => aller(`historique/${x.id}`) },
        el('span', {}, nomSeance(s.contenu, x)), el('small', {}, ecrireJour(x.jour, 'court')))))))
      : carte(null, el('p', {}, 'Aucune séance pour le moment.')));
    return;
  }

  const x = structuredClone(seance);
  let attente = null;
  const copierMaintenant = () => { clearTimeout(attente); attente = null; copier(signaler); };
  const garder = async () => {
    await base.ecrire('seances', x);
    clearTimeout(attente);
    attente = setTimeout(copierMaintenant, COPIE_APRES_MS);
  };
  const nombre = (texte, valeur, action, options) => el('div', { class: 'ligne-correction' }, el('span', {}, texte),
    compteur(texte, valeur, action, { classe: 'petit', ...options }));
  const metres = (texte, cle) => el('label', { class: 'champ' }, el('span', {}, texte),
    el('input', { type: 'number', inputmode: 'numeric', min: 0, name: cle, value: x[cle], onchange: async ev => {
      const v = ev.target.valueAsNumber;
      if (v > 0) x[cle] = Math.round(v); else delete x[cle];
      await garder();
    } }), el('small', {}, 'm'));
  const corrections = [];
  if (x.genre === 'muscu') {
    corrections.push(...x.series.map(e => nombre(`${nomExercice(s.contenu, e.ex)}, série ${e.serie}`, e.fait ?? 0, async v => { e.fait = v; await garder(); }, { max: 999 })));
    corrections.push(...Object.keys(TESTS).filter(type => x.tests?.[type] != null)
      .map(type => nombre(TESTS[type], x.tests[type], async v => { x.tests[type] = v; await garder(); })));
  } else if (x.genre === 'cindy') {
    corrections.push(nombre('Tours', x.tours ?? 0, async v => { x.tours = v; await garder(); }));
  } else {
    const cle = x.genre === 'libre' ? 'duree_s' : 'faite_s';
    corrections.push(nombre('Durée, min', Math.round((x[cle] ?? 0) / 60), async v => { x[cle] = v * 60; await garder(); }, { max: 600 }));
    corrections.push(metres('Distance', 'distance_m'));
    if (x.test_m != null) corrections.push(metres('Test de 10 minutes', 'test_m'));
  }

  const zone = el('div', { class: 'pile' });
  const depart = () => zone.replaceChildren(bouton('Supprimer cette séance', () => zone.replaceChildren(
    el('p', {}, 'Supprimer pour de bon ? La suite du programme est recalculée.'),
    bouton('Oui, supprimer', async () => { await base.supprimer('seances', x.id); copierMaintenant(); aller('historique'); }, { classe: 'principal', 'data-action': 'confirmer' }),
    bouton('Annuler', depart)), { 'data-action': 'supprimer' }));
  depart();
  racine.append(entete(nomSeance(s.contenu, x), 'historique'), el('p', { class: 'doux' }, `${majuscule(ecrireJour(x.jour))} à ${x.heure.slice(0, 5)}`),
    carte('Corriger', ...corrections), zone);
  return () => { if (attente) copierMaintenant(); };
}
