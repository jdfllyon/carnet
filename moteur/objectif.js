// L'objectif et ses garde-fous : limites de la cible, objectif accepté, point de la semaine.
// Les limites s'appliquent toujours, quoi qu'il y ait dans la base. Tout le reste n'est qu'une proposition.
// Seuils : conception, section 8 ; note « nutrition », sections 6, 7 et 12.
//
// Table `mesures`, en plus des poids et des tailles :
//   {jour, type: 'signes', signes: ['fatigue', …]}             réponse de la semaine, liste vide si tout va bien
//   {jour, type: 'objectif', ecart, correction, garde?: true}  donné par accepter() ou garder()

import { ajouterJours, ecartJours } from './dates.js';
import { besoins, lipides, repos } from './energie.js';
import { compte } from './etat.js';
import { apportMoyen, apportsDe, depenseReelle, duGenre, fenetre, FENETRE, KCAL_PAR_KG, mediane, parJour, tendancePoids, tourDeTaille } from './tendances.js';

export const SIGNES = [
  { id: 'fatigue', nom: 'Fatigue inhabituelle' }, { id: 'sommeil', nom: 'Mauvais sommeil' },
  { id: 'faim', nom: 'Faim obsédante' }, { id: 'vertiges', nom: 'Vertiges' },
];

const RAPPORT_DEFICIT = 0.45, RAPPORT_SANTE = 0.5, RAPPORT_MINCE = 0.4;
const IMC_DEFICIT = 20, IMC_MAIGREUR = 18.5;
const DEFICIT_MAX = 0.1, DEFICIT_MAX_KCAL = 300;
const KCAL_MIN = 1500, KCAL_PAR_KG_MAIGRE = 30;
const PAS_MAX = 150;                  // kcal par jour, une fois par semaine
const PAS_MIN = 50;                   // en dessous, la cible ne vaut pas la peine de changer
const PERTE_MAX = 0.5;                // % du poids par semaine
const STABLE = 0.25;
const RECENT = 28;                    // jours : au-delà, une mesure ne dit plus rien du présent
const PALIERS = [0, -0.05, -0.1];
const DUREE = { palier1: 56, palier2: 28, total: 84, maintien: 56, pause: 28, maintien_variable: 84 };
const MUSCUS_MIN = 13;                // 80 % de deux par semaine

export const plafonner = kcal => Math.max(-PAS_MAX, Math.min(PAS_MAX, kcal));
const imc = p => p.poids_kg / (p.taille_cm / 100) ** 2;
const nombre = (n, signe = '') => `${signe}${String(Math.round(n * 100) / 100).replace('.', ',')}`;

export const seuilsTaille = profil => ({ deficit: Math.round(RAPPORT_DEFICIT * profil.taille_cm), sante: Math.round(RAPPORT_SANTE * profil.taille_cm) });

/** Pourquoi un déficit est fermé, ou null. Le profil porte ses mesures : voir profilMesure(). */
function fermeture(profil) {
  const t = profil.tour_de_taille_cm, seuil = seuilsTaille(profil).deficit;
  if (t == null) return 'Sans mesure récente du tour de taille, la cible reste au maintien.';
  if (!(t >= seuil)) return `Tour de taille sous ${seuil} cm : pas de baisse des calories, la cible reste au maintien.`;
  if (profil.poids_mesure === false) return 'Sans pesée récente, la cible reste au maintien.';
  if (!(imc(profil) >= IMC_DEFICIT)) return 'Le poids est déjà bas pour la taille : la cible reste au maintien.';
  return null;
}

/** Le point de départ selon le tour de taille. confirmee : deux jours de mesure de suite au-dessus du seuil de santé. */
export function depart(profil, taille, { confirmee = false } = {}) {
  const { deficit, sante } = seuilsTaille(profil);
  const ferme = fermeture({ ...profil, tour_de_taille_cm: taille ?? null });
  const rendre = (cas, raison, reste = {}) => ({ cas, ecart: 0, deficit_possible: !ferme, bilan: false, marche: false, raison, ...reste });
  if (taille == null) return rendre('non_mesure', 'Tour de taille pas encore mesuré : maintien.');
  if (!(taille >= deficit)) return rendre('sans_deficit', ferme);
  if (taille < sante) return rendre('maintien', ferme ?? `Entre ${deficit} et ${sante - 1} cm : maintien pendant 8 semaines, avec 3 fois 30 min de marche par semaine.`, { marche: true });
  if (!confirmee) return rendre('refaire', `${sante} cm ou plus : refaire la mesure un autre matin avant de décider.`, { deficit_possible: false });
  return rendre('confirme', ferme ?? `${sante} cm ou plus, mesuré deux fois : 10 % de moins, et un bilan médical conseillé.`, { ecart: ferme ? 0 : -DEFICIT_MAX, bilan: true });
}

/** Sans tour de taille, la personne est supposée mince : la masse maigre est comptée haute, donc le minimum aussi. */
function masseMaigre(p) {
  const rapport = p.tour_de_taille_cm > 0 ? p.tour_de_taille_cm / p.taille_cm : RAPPORT_MINCE;
  return p.poids_kg * (1 - ((p.sexe === 'femme' ? 76 : 64) - 20 / rapport) / 100);
}

/** La cible ne descend jamais sous cette valeur. sportDuJour : dépense nette des séances du jour, en kcal. */
export function plancher(profil, sportDuJour = 0) {
  const sport = sportDuJour > 0 ? sportDuJour : 0;
  return Math.max(...[repos(profil), KCAL_PAR_KG_MAIGRE * masseMaigre(profil) + sport, KCAL_MIN].filter(Number.isFinite));
}

/** Ramène une cible dans les limites. raison : null si rien n'a changé. */
export function limiter(cible, profil, sportDuJour = 0, maintien = besoins(profil, 0).maintien) {
  const min = plancher(profil, sportDuJour), m = Number.isFinite(maintien) ? maintien : min;
  let c = Number.isFinite(cible) ? cible : m, raison = null;
  const ferme = fermeture(profil), plusBas = ferme ? m : m - Math.min(m * DEFICIT_MAX, DEFICIT_MAX_KCAL);
  if (c < plusBas) { c = plusBas; raison = ferme ?? 'La baisse est limitée à 10 % et 300 kcal par jour.'; }
  if (c < min) { c = min; raison = `La cible ne descend pas sous le minimum de ${arrondir(min, true)} kcal.`; }
  return { cible: c, raison, plancher: min };
}

const arrondir = (kcal, auDessus) => (auDessus ? Math.ceil(kcal / 10 - 1e-9) : Math.round(kcal / 10)) * 10;

/** Le profil avec le poids et le tour de taille des 4 dernières semaines. */
export function profilMesure(profil, mesures, jour) {
  const recente = type => {
    const { points } = fenetre(mesures, type, jour, RECENT);
    return points.length ? mediane(points.map(p => p.valeur)) : null;
  };
  const poids = tendancePoids(mesures, jour, RECENT)?.valeur ?? recente('poids');
  return { ...profil, poids_kg: poids ?? profil.poids_kg, poids_mesure: poids != null, tour_de_taille_cm: recente('taille') };
}

const fini = (x, defaut = 0) => (Number.isFinite(x) ? x : defaut);

/** L'objectif accepté au jour donné, et depuis quand. */
export function objectifDe(mesures, jour) {
  const o = { ecart: 0, correction: 0, derniere: null, garde: false, deficit_depuis: null, palier_depuis: null, fin_deficit: null };
  const suite = duGenre(mesures, 'objectif').filter(m => m.jour <= jour)
    .sort((a, b) => a.jour.localeCompare(b.jour) || (a.modifie ?? '').localeCompare(b.modifie ?? ''));
  for (const m of suite) {
    const ecart = fini(m.ecart);
    if (ecart < 0 && !(o.ecart < 0)) { o.deficit_depuis = m.jour; o.fin_deficit = null; }
    if (!(ecart < 0) && o.ecart < 0) { o.deficit_depuis = null; o.fin_deficit = m.jour; }
    if (ecart !== o.ecart) o.palier_depuis = ecart < 0 ? m.jour : null;
    Object.assign(o, { ecart, correction: fini(m.correction), derniere: m.jour, garde: !!m.garde });
  }
  return o;
}

export const accepter = ({ ecart, correction }, jour) => ({ jour, type: 'objectif', ecart, correction });
export const garder = ({ ecart, correction }, jour) => ({ ...accepter({ ecart, correction }, jour), garde: true });

/** Les besoins à donner au moteur des repas : objectif accepté, dépense corrigée, limites. À utiliser à la place de besoins(). sport_du_jour : sportDuJour(). */
export function besoinsSuivis(profil, sport, { mesures, jour, sport_du_jour = 0 }, objectif = objectifDe(mesures, jour)) {
  const b = besoins(profil, sport, objectif.ecart, objectif.correction);
  const { cible, raison, plancher: min } = limiter(b.cible, profilMesure(profil, mesures, jour), sport_du_jour, b.maintien);
  return { ...b, cible, lipides: lipides(profil, cible), raison, plancher: min };
}

/**
 * Répétitions des trois dernières semaines, exercice par exercice, à étape et charge égales.
 * baisse : la moitié au moins des exercices comparables baissent deux semaines de suite, de 10 % ou plus. null : rien à comparer.
 */
export function repetitions(seances, jour) {
  const suivis = new Map();
  for (const s of seances ?? []) {
    const semaine = Math.floor(ecartJours(s.jour, jour) / 7);
    if (s.genre !== 'muscu' || !s.fin || semaine < 0 || semaine > 2) continue;
    for (const x of s.series ?? []) {
      if (!Number.isFinite(x.fait) || s.plan?.[x.ex]?.reduite) continue;
      const cle = JSON.stringify([x.ex, x.position, x.charge ?? null]);
      if (!suivis.has(cle)) suivis.set(cle, { ex: x.ex, faits: [[], [], []] });
      suivis.get(cle).faits[semaine].push(x.fait);
    }
  }
  const comparables = [...suivis.values()].filter(x => x.faits.every(f => f.length))
    .map(x => ({ ex: x.ex, m: x.faits.map(f => f.reduce((t, v) => t + v, 0) / f.length) }));
  if (!comparables.length) return null;
  const baissent = comparables.filter(({ m: [cette, avant, encore] }) => cette < avant && avant < encore && cette <= 0.9 * encore);
  return { baisse: baissent.length * 2 >= comparables.length, exercices: baissent.map(x => x.ex) };
}

/** Un signe à chaque réponse depuis une semaine au moins. */
function signesDurent(mesures, jour) {
  const jours = new Map(duGenre(mesures, 'signes').filter(m => m.jour <= jour && ecartJours(m.jour, jour) <= 15).map(m => [m.jour, m.signes ?? []]));
  const suite = [...jours].sort(([a], [b]) => b.localeCompare(a)), propre = suite.findIndex(([, s]) => !s.length);
  const avec = propre < 0 ? suite : suite.slice(0, propre);
  return avec.length > 1 && ecartJours(avec.at(-1)[0], avec[0][0]) >= 6;
}

/** Au moins deux jours de mesure, les deux derniers au-dessus du seuil de santé. */
function confirmee(profil, mesures, jour) {
  const deux = fenetre(mesures, 'taille', jour, RECENT).points.slice(-2);
  return deux.length === 2 && deux.every(p => p.valeur >= seuilsTaille(profil).sante);
}

function conseils({ mesure, point, signes }) {
  const c = [];
  if (point.depart.cas === 'refaire') c.push({ id: 'refaire_taille', texte: point.depart.raison });
  if (point.depart.bilan) c.push({ id: 'bilan_medical', texte: 'Un tour de taille d’au moins la moitié de la taille mérite un bilan : tension, glycémie, lipides. Parles-en à ton médecin.' });
  if (point.depart.marche && !(point.objectif.ecart < 0)) c.push({ id: 'marche', texte: '3 fois 30 min de marche par semaine, en plus des séances.' });
  if (point.taille.verdict === 'trop_variable') c.push({ id: 'geste', texte: 'Les mesures varient beaucoup d’un jour à l’autre : reprends le geste, toujours à la même hauteur, en fin d’expiration normale.' });
  if (mesure.poids_mesure && imc(mesure) < IMC_MAIGREUR) c.push({ id: 'maigreur', texte: 'Le poids est bas pour la taille : parles-en à ton médecin.' });
  if (signes.includes('vertiges')) c.push({ id: 'vertiges', texte: 'Des vertiges demandent un avis médical.' });
  return c;
}

/**
 * Le point de la semaine. sport : sportMoyen() ; sport_du_jour : sportDuJour() ; seances et mesures : les tables entières.
 * Rend séances, apport, tendances (ou `manque` : la raison), cible, conseils et une proposition au plus :
 * {type: 'maintien' | 'hausse' | 'baisse' | 'deficit', ecart, correction, cible, raison}.
 */
export function pointSemaine({ profil, sport, sport_du_jour = 0, etat, seances = [], journees = [], mesures = [], jour }) {
  const objectif = objectifDe(mesures, jour), mesure = profilMesure(profil, mesures, jour);
  const depuis = jours => { const debut = ajouterJours(jour, 1 - jours); return x => x.jour >= debut && x.jour <= jour; };
  const poids8 = tendancePoids(mesures, jour, FENETRE), poids4 = tendancePoids(mesures, jour, RECENT);
  const faites = seances.filter(depuis(FENETRE)).filter(s => s.fin && compte(s)), semaine = faites.filter(depuis(7));
  const besoin = besoinsSuivis(profil, sport, { mesures, jour, sport_du_jour }, objectif);
  const point = {
    objectif, cible: { kcal: arrondir(besoin.cible, !!besoin.raison), maintien: besoin.maintien, raison: besoin.raison, plancher: besoin.plancher },
    seances: semaine.reduce((t, s) => ({ ...t, [s.genre]: (t[s.genre] ?? 0) + 1 }), { total: semaine.length }),
    places: etat?.semaine?.places ? { faites: etat.semaine.places.filter(p => p.seance).length, prevues: etat.semaine.places.length } : null,
    apport: apportMoyen(journees, jour),
    poids: poids8 ?? poids4 ?? { manque: 'Pas encore assez de pesées pour une tendance : une par semaine suffit.' },
    taille: tourDeTaille(mesures, jour, poids8),
    depense: depenseReelle({ apports: apportsDe(journees.filter(depuis(FENETRE + 1))), pesees: mesures, depart: besoins(profil, sport).maintien, jour }),
    repetitions: repetitions(seances, jour),
    depart: depart(mesure, mesure.tour_de_taille_cm, { confirmee: confirmee(profil, mesures, jour) }),
  };
  const signes = duGenre(mesures, 'signes').filter(depuis(7)).flatMap(m => m.signes ?? []);
  point.conseils = conseils({ mesure, point, signes });

  const s = {
    profil, sport, sport_du_jour, mesures, jour, mesure, objectif, point, poids8, poids4, besoin,
    signes: signesDurent(mesures, jour),
    muscus: faites.filter(x => ['muscu', 'cindy'].includes(x.genre)).length,
  };
  point.proposition = chiffrer(s, choisir(s));
  return point;
}

/** Le changement à proposer : {type, ecart, correction, raison}, ou null. */
function choisir(s) {
  const { objectif: o, jour } = s;
  const recent = o.derniere && ecartJours(o.derniere, jour) < 7;
  if (recent && o.garde) return null;
  if (o.ecart < 0) {
    const raison = finDuDeficit(s);
    if (raison) return { type: 'maintien', ecart: 0, correction: o.correction, raison };
  }
  if (recent) return null;
  return relever(s) ?? (o.ecart < 0 ? deuxiemePalier(s) : ouvrirDeficit(s) ?? abaisser(s));
}

/** Pourquoi revenir au maintien, ou null. */
function finDuDeficit({ objectif: o, jour, mesure, point, poids8, poids4, signes }) {
  const ferme = fermeture(mesure);
  if (ferme) return ferme;
  if (poids4?.pct_par_semaine < -PERTE_MAX) return `Le poids baisse de ${nombre(-poids4.pct_par_semaine)} % par semaine : plus de 0,5 % coûte du muscle.`;
  if (point.repetitions?.baisse) return 'Les répétitions baissent depuis deux semaines : il faut plus d’énergie pour progresser.';
  if (signes) return 'Fatigue, mauvais sommeil ou faim depuis deux semaines : le maintien passe d’abord.';
  if (ecartJours(o.deficit_depuis, jour) >= DUREE.total) return '12 semaines de déficit : 4 semaines au moins au maintien.';
  const palier = ecartJours(o.palier_depuis, jour);
  if (o.ecart < PALIERS[1] && palier >= DUREE.palier2) return '4 semaines à 10 % de moins : 4 semaines au moins au maintien.';
  if (palier >= DUREE.palier1 && (!poids8 || point.taille.manque)) return '8 semaines sont passées, sans assez de mesures pour juger : retour au maintien.';
  return null;
}

/** La cible est trop basse : la dépense mesurée est plus haute, ou le poids descend trop vite deux semaines de suite. */
function relever(s) {
  const { objectif: o, jour, mesures, point, besoin, poids4 } = s;
  let kcal = 0, raison = null;
  const d = point.depense, ecart = d.kcal - besoin.maintien;
  if (ecart >= Math.max(PAS_MIN, d.erreur)) {
    kcal = ecart;
    raison = `La dépense mesurée est d’environ ${arrondir(d.kcal)} kcal, plus que les ${arrondir(besoin.maintien)} prévues.`;
  }
  const avant = tendancePoids(mesures, ajouterJours(jour, -7), RECENT);
  if (!(o.ecart < 0) && poids4?.pct_par_semaine < -PERTE_MAX && avant?.pct_par_semaine < -PERTE_MAX) {
    // Ce qui a déjà été rendu en 4 semaines ne se voit pas encore tout à fait dans la pente.
    const passe = objectifDe(mesures, ajouterJours(jour, -RECENT));
    const rendu = besoin.maintien - besoins(s.profil, s.sport, 0, passe.correction).maintien * (1 + passe.ecart);
    const reste = -poids4.kg_par_semaine / 7 * KCAL_PAR_KG - Math.max(0, rendu);
    if (reste >= PAS_MIN && reste > kcal) {
      kcal = reste;
      raison = `Le poids baisse de ${nombre(-poids4.pct_par_semaine)} % par semaine alors que l’objectif est de le garder.`;
    }
  }
  return raison && { type: 'hausse', ecart: o.ecart, correction: corriger(o.correction, kcal), raison };
}

const corriger = (correction, kcal) => correction + Math.trunc(plafonner(kcal) / 10) * 10;

/**
 * La cible ne descend sous le calcul de départ que si le poids ET le tour de taille montent :
 * des repas mal notés, du muscle ou de l'eau ne suffisent pas. Une hausse passée, elle, peut s'annuler si le poids ne baisse pas.
 */
function abaisser({ objectif: o, point, besoin, poids8 }) {
  const d = point.depense, trop = besoin.maintien - d.kcal;
  if (!(trop >= Math.max(PAS_MIN, d.erreur))) return null;
  const hausse = point.taille.verdict === 'hausse';
  if (!hausse && !(o.correction > 0 && poids8?.kg_par_semaine >= 0)) return null;
  const correction = corriger(o.correction, -trop);
  return {
    type: 'baisse', ecart: o.ecart, correction: hausse ? correction : Math.max(0, correction),
    raison: `La dépense mesurée est d’environ ${arrondir(d.kcal)} kcal, moins que les ${arrondir(besoin.maintien)} prévues${hausse ? ' ; le poids et le tour de taille montent' : ''}.`,
  };
}

/** Un déficit ne s'ouvre jamais sur un signe de fatigue, des répétitions en baisse ou un poids qui descend déjà trop vite. */
function ouvrirDeficit({ objectif: o, jour, mesures, mesure, point, poids8, poids4, signes, muscus }) {
  if (fermeture(mesure) || signes || point.repetitions?.baisse || poids4?.pct_par_semaine < -PERTE_MAX) return null;
  const pause = o.fin_deficit ? ecartJours(o.fin_deficit, jour) : Infinity;
  if (point.depart.ecart < 0) return pause >= DUREE.pause ? { type: 'deficit', ecart: point.depart.ecart, correction: o.correction, raison: point.depart.raison } : null;

  const premiere = parJour(mesures, 'taille').find(p => p.jour <= jour)?.jour;
  const maintien = Math.min(pause, premiere ? ecartJours(premiere, jour) : 0);
  if (maintien < DUREE.maintien || muscus < MUSCUS_MIN) return null;
  if (!poids8 || Math.abs(poids8.pct_par_semaine) > STABLE) return null;
  const { verdict, delta_cm } = point.taille;
  const sansBaisse = verdict === 'pas_de_baisse' || (verdict === 'trop_variable' && maintien >= DUREE.maintien_variable && delta_cm > -1);
  if (!sansBaisse) return null;
  return { type: 'deficit', ecart: PALIERS[1], correction: o.correction, raison: 'Le tour de taille n’a pas baissé de 1 cm en 8 semaines, à poids stable et avec les séances faites : 5 % de moins pendant 8 semaines.' };
}

/** Au bout de 8 semaines à −5 %, si ni le poids ni le tour de taille n'ont bougé. */
function deuxiemePalier({ objectif: o, jour, point, poids8 }) {
  if (o.ecart < PALIERS[1] || ecartJours(o.palier_depuis, jour) < DUREE.palier1) return null;
  if (poids8.kg_par_semaine * 8 <= -0.5 || point.taille.delta_cm <= -0.5) return null;
  return { type: 'deficit', ecart: PALIERS[2], correction: o.correction, raison: 'Ni le poids ni le tour de taille n’ont baissé en 8 semaines : 10 % de moins pendant 4 semaines, puis retour au maintien.' };
}

/** La cible que donnerait la proposition, limites comprises. Une baisse que les limites annulent n'est pas proposée. */
function chiffrer({ profil, sport, sport_du_jour, mesures, jour, besoin }, p) {
  if (!p) return null;
  const b = besoinsSuivis(profil, sport, { mesures, jour, sport_du_jour }, p);
  if (['deficit', 'baisse'].includes(p.type) && besoin.cible - b.cible < 10) return null;
  return { ...p, cible: arrondir(b.cible, !!b.raison) };
}
