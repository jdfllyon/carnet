// Ce que chaque geste change dans la séance en cours. Ces fonctions modifient la séance reçue ;
// l'écran leur donne une copie et l'enregistre aussitôt.

import { situer } from './deroule.js';
import { dateLocale, ecoule, heureLocale } from './horloge.js';

const MINIMUM_S = 60;   // en dessous, un rameur ou une Cindy ne laissent pas de trace

export const debutSeries = etapes => ({
  phase: etapes.length ? 'series' : 'bilan', etapes, rang: 0, valeur: etapes[0]?.cible ?? null, repos_fin: null, repos_s: null, question: null, charges: {},
});

const reste = (c, ex) => c.etapes.slice(c.rang).some(e => e.ex === ex);

function placer(c, rang) {
  c.rang = rang;
  c.valeur = c.etapes[rang]?.cible ?? null;
  if (rang < c.etapes.length) return;
  c.repos_fin = null;
  if (!c.question) c.phase = 'bilan';
}

function demander(s, etape) {
  const c = s.en_cours;
  if (!etape.tenue && !reste(c, etape.ex) && !s.ressentis[etape.ex] && s.series.some(x => x.ex === etape.ex)) c.question = etape.ex;
}

/** `rang` : celui affiché au moment du geste ; un second appui ne fait donc rien. */
export function valider(s, rang, fait, maintenant) {
  const c = s.en_cours, e = c.etapes[rang];
  if (c.rang !== rang || !e) return false;
  const { ex, serie, sur, min, max, tenue, cible, position } = e;
  s.series.push({ ex, serie, sur, min, max, tenue, cible, fait, charge: chargeDe(s, ex), position, heure: heureLocale(maintenant) });
  c.repos_fin = maintenant + e.repos_s * 1000;
  c.repos_s = e.repos_s;
  c.rang = rang + 1;
  demander(s, e);
  placer(c, rang + 1);
  return true;
}

export function passer(s, rang) {
  const c = s.en_cours, e = c.etapes[rang];
  if (c.rang !== rang || !e) return false;
  c.rang = rang + 1;
  demander(s, e);
  placer(c, rang + 1);
  return true;
}

export function passerExercice(s, ex) {
  const c = s.en_cours, e = c.etapes.find(x => x.ex === ex);
  c.etapes = c.etapes.filter((x, i) => i < c.rang || x.ex !== ex);
  if (e && !s.douleurs.includes(ex)) demander(s, e);
  placer(c, c.rang);
}

export function douleur(s, ex) {
  s.douleurs = [...new Set([...s.douleurs, ex])];
  if (!s.en_cours?.etapes) return;
  if (s.en_cours.question === ex) s.en_cours.question = null;
  passerExercice(s, ex);
}

export function ressentir(s, ex, valeur) {
  s.ressentis[ex] = valeur;
  s.en_cours.question = null;
  if (s.en_cours.rang >= s.en_cours.etapes.length) s.en_cours.phase = 'bilan';
}

export function corriger(s, ecart) {
  const d = s.series.at(-1);
  if (d) d.fait = Math.max(0, d.fait + ecart);
}

export function reglerRepos(s, ecart_s) {
  s.en_cours.repos_fin += ecart_s * 1000;
  s.en_cours.repos_s = Math.max(1, s.en_cours.repos_s + ecart_s);
}

export const charger = (s, ex, valeur) => { s.en_cours.charges[ex] = valeur; };
export const chargeDe = (s, ex) => s.en_cours.charges[ex] ?? s.en_cours.etapes.find(e => e.ex === ex)?.charge?.derniere ?? null;

/** La séance finie, prête à enregistrer ; null s'il n'y a rien à garder. */
export function clore(seance, maintenant) {
  const { en_cours: c, ...s } = seance;
  s.fin = dateLocale(maintenant);
  if (s.genre === 'muscu') {
    return s.series.length || s.douleurs?.length || Object.values(s.tests ?? {}).some(v => v != null) ? s : null;
  }
  const temps = c.horloge ? ecoule(c.horloge, maintenant) : 0;
  if (s.genre === 'rameur') {
    s.faite_s = c.skiff?.faite_s ?? Math.round(situer(c.segs, c.appuis, temps).rame_s);
    if (c.skiff?.sid) s.skiff = c.skiff.sid;
    const { sans_test, ...saisie } = c.saisie ?? {};
    for (const [cle, v] of Object.entries(saisie)) if (v != null) s[cle] = v;
    if (sans_test === 'refuse' && s.test_m == null) s.test_refuse = true;
  }
  if (s.genre === 'cindy') s.faite_s = c.phase === 'echauffement' || c.sans_boucle ? 0 : Math.min(s.prevue_s, Math.round(temps));
  return s.faite_s >= MINIMUM_S || s.douleurs?.length ? s : null;
}
