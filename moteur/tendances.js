// Ce que disent les mesures : pente du poids, tour de taille sur 8 semaines, dépense réelle, apports notés.
// Trop peu de mesures : la raison, jamais un chiffre. Formules et seuils : note « nutrition », sections 4 et 7.
// Une mesure : {jour, type: 'poids' | 'taille', valeur}.

import { ajouterJours, ecartJours } from './dates.js';
import { additionner, NUTRIMENTS } from './energie.js';
import { MOMENTS } from './repas.js';
import { totalJour } from './saisie.js';

export const KCAL_PAR_KG = 7700;
export const FENETRE = 56;            // jours : assez long pour une pesée par semaine
const MINIMUM = 42, PESEES_MIN = 6, COMPLETES_MIN = 0.8;
const TAILLES_MIN = 12;
const PLAUSIBLE = { poids: [30, 250], taille: [40, 200], kcal: [500, 7000] };
const LOIN = 0.1;                     // à plus de 10 % de la médiane de la fenêtre : faute de frappe
const DOUTE_DEPART = 0.12;            // erreur de la formule de départ
const DOUTE_APPORT = 100;             // kcal : erreur sur ce qui est noté

const moyenne = v => v.reduce((t, x) => t + x, 0) / v.length;
export function mediane(v) {
  const t = [...v].sort((a, b) => a - b), m = t.length >> 1;
  return t.length % 2 ? t[m] : (t[m - 1] + t[m]) / 2;
}
const plausible = (genre, v) => typeof v === 'number' && v >= PLAUSIBLE[genre][0] && v <= PLAUSIBLE[genre][1];
const pluriel = (n, nom) => `${n} ${nom}${n > 1 ? 's' : ''}`;

export const duGenre = (mesures, type) => (mesures ?? []).filter(m => m.type === type && /^\d{4}-\d\d-\d\d$/.test(m.jour));

/** Une valeur par jour, dans l'ordre : la médiane si le jour en a plusieurs. */
export function parJour(mesures, type) {
  const jours = new Map();
  for (const m of duGenre(mesures, type)) {
    if (plausible(type, m.valeur)) jours.set(m.jour, [...(jours.get(m.jour) ?? []), m.valeur]);
  }
  return [...jours].map(([jour, v]) => ({ jour, valeur: mediane(v) })).sort((a, b) => a.jour.localeCompare(b.jour));
}

/** Les valeurs des derniers jours, sans celles qui sont trop loin des autres. */
export function fenetre(mesures, type, jour, jours) {
  const debut = ajouterJours(jour, -jours);
  const points = parJour((mesures ?? []).filter(m => m.jour >= debut && m.jour <= jour), type);
  if (!points.length) return { points, ecartees: 0 };
  const m = mediane(points.map(p => p.valeur)), gardes = points.filter(p => Math.abs(p.valeur - m) <= LOIN * m);
  return { points: gardes, ecartees: points.length - gardes.length };
}

const etendue = points => (points.length ? ecartJours(points[0].jour, points.at(-1).jour) : 0);

/** Droite des moindres carrés : pente par jour, son erreur-type, valeur au dernier point. */
function droite(points) {
  const x = points.map(p => ecartJours(points[0].jour, p.jour)), y = points.map(p => p.valeur);
  const mx = moyenne(x), my = moyenne(y), sxx = x.reduce((t, a) => t + (a - mx) ** 2, 0);
  const pente = x.reduce((t, a, i) => t + (a - mx) * (y[i] - my), 0) / sxx;
  const residus = y.reduce((t, b, i) => t + (b - my - pente * (x[i] - mx)) ** 2, 0);
  return { pente, erreur: Math.sqrt(residus / (x.length - 2) / sxx), fin: my + pente * (x.at(-1) - mx) };
}

/** Pente du poids sur les derniers jours, ou null : il faut 4 pesées jusqu'à 28 jours, 6 au-delà, sur les trois quarts de la durée. */
export function tendancePoids(pesees, jour, jours) {
  const { points, ecartees } = fenetre(pesees, 'poids', jour, jours);
  if (points.length < (jours <= 28 ? 4 : PESEES_MIN) || etendue(points) < jours * 0.75) return null;
  const { pente, erreur, fin } = droite(points);
  return { kg_par_semaine: pente * 7, erreur: erreur * 7, valeur: fin, pct_par_semaine: pente * 700 / moyenne(points.map(p => p.valeur)), pesees: points.length, ecartees };
}

/** La courbe à tracer : poids lissé, un dixième du chemin par jour écoulé. */
export function courbePoids(pesees) {
  const points = parJour(pesees, 'poids');
  if (!points.length) return [];
  const debut = points.filter(p => ecartJours(points[0].jour, p.jour) < 7);
  let t = moyenne(debut.map(p => p.valeur)), avant = points[0].jour;
  return points.map(p => {
    if (!debut.includes(p)) t += (1 - 0.9 ** ecartJours(avant, p.jour)) * (p.valeur - t);
    avant = p.jour;
    return { jour: p.jour, valeur: t };
  });
}

/**
 * Dépense réelle, en kcal par jour : apport noté − 7 700 × pente du poids, rapprochée de l'estimation de départ
 * selon la précision des mesures. apports : [{jour, kcal, complet}] ; depart : le maintien calculé.
 */
export function depenseReelle({ apports, pesees, depart, jour }, { fenetre: jours = FENETRE, minimum = MINIMUM, pesees_min = PESEES_MIN } = {}) {
  if (!plausible('kcal', depart)) return { manque: 'Le profil est incomplet : pas d’estimation de départ.' };
  const { points } = fenetre(pesees, 'poids', jour, jours);
  if (points.length < pesees_min) return { manque: `${pluriel(points.length, 'pesée')} en ${jours} jours : le calcul se fait à partir de ${pesees_min}.` };
  const duree = etendue(points);
  if (duree < minimum) return { manque: `Les pesées couvrent ${pluriel(duree, 'jour')} : le calcul se fait à partir de ${minimum} jours.` };

  // De la première à la dernière pesée, faite le matin : ce jour-là n'est pas encore mangé.
  const [de, a] = [points[0].jour, points.at(-1).jour];
  const notes = new Map((apports ?? []).filter(x => x.complet && plausible('kcal', x.kcal) && x.jour >= de && x.jour < a).map(x => [x.jour, x.kcal]));
  if (notes.size < duree * COMPLETES_MIN) return { manque: `${notes.size} journées complètes sur ${duree} : le calcul attend d’en avoir ${Math.ceil(duree * COMPLETES_MIN)}.` };

  const { pente, erreur } = droite(points);
  const observee = moyenne([...notes.values()]) - KCAL_PAR_KG * pente;
  const s0 = DOUTE_DEPART * depart, sobs = Math.hypot(KCAL_PAR_KG * erreur, DOUTE_APPORT);
  if (Math.abs(observee - depart) > 3 * Math.hypot(s0, sobs)) return { manque: 'Le résultat est trop loin de l’estimation : des repas ou des pesées sont sans doute inexacts.' };
  const confiance = s0 ** 2 / (s0 ** 2 + sobs ** 2);
  return { kcal: Math.round(depart + confiance * (observee - depart)), erreur: Math.round(Math.sqrt(confiance) * sobs), observee: Math.round(observee) };
}

/**
 * Changement du tour de taille en 8 semaines. poids : tendancePoids() sur la même durée, pour reconnaître une hausse.
 * verdict : baisse_confirmee, trop_variable, baisse_probable, hausse ou pas_de_baisse.
 */
export function tourDeTaille(mesures, jour, poids = null) {
  const { points, ecartees } = fenetre(mesures, 'taille', jour, FENETRE);
  if (points.length < TAILLES_MIN) return { manque: `${pluriel(points.length, 'mesure')} en 8 semaines : la tendance se juge à partir de ${TAILLES_MIN}.` };
  if (etendue(points) < MINIMUM) return { manque: `Les mesures couvrent ${pluriel(etendue(points), 'jour')} : la tendance se juge à partir de ${MINIMUM} jours.` };
  const d = droite(points), delta_cm = FENETRE * d.pente, erreur = FENETRE * d.erreur;
  const verdict = delta_cm <= -1 && -delta_cm >= 2 * erreur ? 'baisse_confirmee'
    : erreur > 1 ? 'trop_variable'
    : delta_cm <= -1 ? 'baisse_probable'
    : delta_cm >= 1 && poids?.pct_par_semaine > 0.25 ? 'hausse' : 'pas_de_baisse';
  return { delta_cm, erreur, verdict, valeur: d.fin, mesures: points.length, ecartees };
}

const complete = j => MOMENTS.every(m => j.mange?.[m]);

/** Ce qui est noté dans la table `journees`, pour depenseReelle. Une journée sans réponse est absente. */
export const apportsDe = journees => (journees ?? []).flatMap(j => {
  const t = totalJour(Object.values(j.mange ?? {}));
  return t ? [{ jour: j.jour ?? j.id, kcal: t.kcal, complet: complete(j) }] : [];
});

/** Moyenne par jour des 7 derniers jours finis, sur les journées complètes : tous les nutriments, `au_moins` compris. */
export function apportMoyen(journees, jour) {
  const debut = ajouterJours(jour, -7);
  const totaux = (journees ?? []).filter(j => j.id >= debut && j.id < jour && complete(j)).map(j => totalJour(Object.values(j.mange)));
  if (totaux.length < 4) return { manque: `${pluriel(totaux.length, 'jour')} ${totaux.length > 1 ? 'complets' : 'complet'} sur 7 : la moyenne se fait à partir de 4.`, jours: totaux.length };
  const somme = additionner(totaux);
  return { ...somme, ...Object.fromEntries(NUTRIMENTS.map(n => [n, somme[n] / totaux.length])), jours: totaux.length, estimes: totaux.filter(t => t.estimee).length };
}
