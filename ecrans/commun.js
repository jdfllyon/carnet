// Textes et morceaux partagés par les écrans.

import { el } from '../modules/elements.js';
import { vignette } from '../modules/demo.js';
import { gesteDe } from '../modules/gestes.js';
import { construireMuscu } from '../moteur/muscu.js';
import { segments } from '../moteur/rameur.js';

export const majuscule = t => t.charAt(0).toUpperCase() + t.slice(1);
export const nomGroupe = g => (g === 'epaules' ? 'épaules' : g);
export const nomSimple = ex => majuscule(ex.replaceAll('_', ' '));
export const nomExercice = (contenu, ex) => contenu.programme.exercices[ex]?.nom ?? (ex === 'squats' ? 'Squats' : nomSimple(ex));

export function nomSemaine(semaine) {
  if (!semaine) return '';
  if (semaine.mode === 'reprise') return `reprise, semaine ${semaine.rang}`;
  if (semaine.mode === 'entretien') return `entretien, semaine ${semaine.numero}`;
  if (semaine.mode === 'cindy') return `Cindy, semaine ${semaine.numero}`;
  return `semaine ${semaine.numero}`;
}

export const nomChoix = c => (c.genre === 'rameur' && c.modele ? `Rameur « ${c.nom} »` : c.nom);
export const NOMS_PLACES = { muscu: 'Muscu', endurance: 'Rameur, endurance', fractionne: 'Rameur, fractionné', cindy: 'Cindy' };

export function nomSeance(contenu, s) {
  if (s.genre === 'muscu') return `Muscu ${s.modele}`;
  if (s.genre === 'cindy') return 'Cindy';
  if (s.genre === 'libre') return majuscule(s.activite ?? 'activité libre');
  const f = [...contenu.rameur.seances, ...contenu.rameur.premieres].find(x => x.id === s.modele && x.nom);
  return `Rameur « ${s.nom ?? f?.nom ?? s.modele} »`;
}

const plage = v => (Array.isArray(v) ? `${v[0]} à ${v[1]}` : String(v));
export const texteCadence = c => (c == null ? null : plage(c));
export const texteEffort = e => (e == null ? null : `effort ${plage(e)}`);

/** Cran à régler : un nombre dès que le cran personnel est connu. */
export function texteCran(cran, personnel, max) {
  if (!cran) return null;
  if (cran.absolu != null) return `cran ${cran.absolu}`;
  if (personnel != null) return `cran ${Math.min(max, Math.max(1, personnel + cran.ecart))}`;
  if (!cran.ecart) return 'ton cran';
  return `ton cran ${cran.ecart > 0 ? '+' : '\u2212'} ${Math.abs(cran.ecart)}`;
}

export function texteDuree(s) {
  if (s < 60 || s % 60) return s < 60 ? `${Math.round(s)} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;
  return `${s / 60} min`;
}

export const texteReps = e => {
  const n = e.min === e.max ? e.min : `${e.min} à ${e.max}`;
  return `${n}${e.tenue ? ' s' : ''}${{ bras: ' par bras', jambe: ' par jambe', cote: ' par côté' }[e.par] ?? ''}`;
};

export const estRapide = s => ['vite', 'fort', 'test'].includes(s.type);
export const teinte = s => (s.type === 'pause' ? 'pause' : estRapide(s) ? 'rapide' : 'calme');

/** La séance d'un coup d'œil : une barre par segment, haute quand la cadence ou l'effort monte. */
export function profil(segs, rang = -1) {
  const niveau = s => {
    if (s.type === 'pause') return 8;
    const milieu = v => (Array.isArray(v) ? (v[0] + v[1]) / 2 : v);
    const cadence = milieu(s.cadence) ?? (s.type === 'test' ? 26 : 17);
    return Math.max(18, Math.min(100, (cadence - 13) * 6));
  };
  return el('div', { class: 'profil', 'aria-hidden': 'true' }, segs.map((s, i) =>
    el('i', { class: `${teinte(s)}${i < rang ? ' passe' : i === rang ? ' ici' : ''}`, style: { flex: `${s.duree_s} 1 0`, height: `${niveau(s)}%` } })));
}

/** Les exercices d'une séance, en images. */
export const bande = etapes => el('ul', { class: 'bande' }, [...new Map(etapes.map(e => [e.ex, e])).values()].map(e => {
  const geste = gesteDe(e.ex, e.position, e.mur);
  return el('li', {}, geste && vignette(geste), el('span', {}, e.nom));
}));

/** Ce que contient une séance proposée, en une ligne ou un dessin. */
export function apercu(s, semaine, c, minutes) {
  if (c.genre === 'muscu') {
    const m = construireMuscu(s.contenu, s.etat, { semaine, modele: c.modele, minutes, jour: s.jour, materiel: s.materiel, lendemain: c.lendemain });
    return [bande(m.etapes), c.tests?.length ? el('p', { class: 'doux' }, `Avec ${c.tests.length > 1 ? 'les tests' : 'un test'} au début.`) : null,
      m.raisons.length ? el('p', { class: 'doux' }, majuscule(m.raisons.join(', ')) + '.') : null];
  }
  if (c.genre === 'rameur') return [profil(segments(s.contenu, s.etat, c)), c.raison && el('p', { class: 'doux' }, majuscule(c.raison) + '.')];
  if (c.genre === 'cindy') return [bande([{ ex: 'tractions', position: 1, nom: 'Tirer' }, { ex: 'pompes', position: 3, nom: 'Pompes' }, { ex: 'squats', nom: 'Squats' }]), el('p', { class: 'doux' }, `${c.tours[0]} à ${c.tours[1]} tours visés`)];
  return null;
}
