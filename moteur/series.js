// Ce que tracent les graphiques du suivi : une valeur par jour, et la place des points dans le cadre.

import { ecartJours } from './dates.js';
import { dansLOrdre } from './etat.js';

const moyenne = v => v.reduce((t, x) => t + x, 0) / v.length;
const finies = (seances, genre) => (seances ?? []).filter(s => s.fin && s.genre === genre).sort((a, b) => a.jour.localeCompare(b.jour) || dansLOrdre(a, b));

/** Par exercice : la moyenne des séries de chaque muscu, avec l'étape et la charge de ce jour-là. */
export function seriesExercices(seances) {
  const suite = {};
  for (const s of finies(seances, 'muscu')) {
    const parEx = new Map();
    for (const x of s.series ?? []) if (Number.isFinite(x.fait)) parEx.set(x.ex, [...(parEx.get(x.ex) ?? []), x]);
    for (const [ex, series] of parEx) {
      const { position, charge, tenue } = series.at(-1);
      (suite[ex] ??= []).push({ jour: s.jour, valeur: moyenne(series.map(x => x.fait)), series: series.map(x => x.fait), position, charge, tenue: !!tenue });
    }
  }
  return suite;
}

export function seriesRameur(seances) {
  const liste = finies(seances, 'rameur');
  const de = cle => liste.filter(s => s[cle] > 0).map(s => ({ jour: s.jour, valeur: s[cle], duree_s: s.faite_s ?? 0 }));
  return { distance: de('distance_m'), watts: de('watts'), test: de('test_m') };
}

export const troisiemeLecture = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) > 1 + 1e-9;

/** Des nombres ronds autour des valeurs, sur une étendue d'au moins `etendueMin`. */
export function graduations(min, max, etendueMin = 0) {
  const manque = Math.max(0, etendueMin - (max - min)) / 2;
  const bas = min - manque, haut = max + manque || 1;
  const brut = (haut - bas) / 3 || 1, ordre = 10 ** Math.floor(Math.log10(brut));
  const pas = [1, 2, 5, 10].map(f => f * ordre).find(p => p >= brut);
  const de = Math.floor(bas / pas + 1e-9), a = Math.ceil(haut / pas - 1e-9);
  return Array.from({ length: a - de + 1 }, (_, i) => Math.round((de + i) * pas * 1000) / 1000);
}

export function placer(points, { debut, fin, bas, haut, x0, x1, y0, y1 }) {
  const jours = ecartJours(debut, fin) || 1;
  return points.map(p => ({ ...p, x: x0 + (x1 - x0) * ecartJours(debut, p.jour) / jours, y: y0 + (y1 - y0) * (p.valeur - bas) / (haut - bas || 1) }));
}
