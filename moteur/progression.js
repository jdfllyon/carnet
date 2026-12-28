// Courbatures, passages réussis, changements d'étape, tests, douleurs.

import { ajouterJours, ecartJours } from './dates.js';
import { chargeDe, DERNIERE_SEMAINE_DEBUT, echelle, exercicesSeance, infosSemaine, niveauDe, numeroContenu, positionDe, positionMax } from './programme.js';

export const exercice = (e, ex) =>
  (e.exercices[ex] ??= { position: 0, reussis: 0, sous: 0, attente: null, derniers: null, fait: 0, bloque: false, douleur: null, douleurs: 0 });

/** Change l'étape d'un exercice ; la charge de l'ancienne étape ne vaut plus pour une autre. */
export function placer(x, position, reste = {}) {
  if (x.position !== position) x.charge = null;
  Object.assign(x, { position, reussis: 0, derniers: null, ...reste });
}

export const testRecent = (e, type, jour, delai) =>
  e.tests.some(t => t.type === type && ecartJours(t.jour, jour) < delai);

/** Tests que l'ouverture d'une semaine rend dus. */
export function testsDus(contenu, e, semaine, jour) {
  const avecTests = semaine.mode === 'reprise' ? semaine.genre === 'longue' && semaine.rang === 2
    : semaine.mode === 'programme' && infosSemaine(contenu.programme, semaine.numero).tests;
  const delai = contenu.programme.tests.delai_min_jours;
  return {
    muscu: avecTests && !testRecent(e, 'pompes_sol', jour, delai) ? 'complet' : e.testMuscuDu,
    rameur: avecTests && !testRecent(e, 'rameur_10min_m', jour, delai) ? true : e.rameur.testDu,
  };
}

/** Semaines 1 à 4 : règles plus prudentes. */
export const enDebut = semaine => semaine?.mode === 'programme' && semaine.numero <= DERNIERE_SEMAINE_DEBUT;

/**
 * Effet d'une réponse sur un groupe.
 * Semaines 1 à 4 : finies_tot, finies_tard, encore. Ensuite : legeres, genantes, fortes.
 */
export function effetCourbatures(valeur, jours) {
  const presentes = valeur === 'encore' || valeur === 'genantes' || valeur === 'fortes';
  if (presentes && jours > 7) return { facteur: 0, consulter: true };
  switch (valeur) {
    case 'finies_tard': return { facteur: 0.5 };
    case 'encore': return { facteur: 0, attente: true };
    case 'genantes': return { facteur: 0.5, reserve: 2 };
    case 'fortes': return { facteur: 0 };
    default: return { facteur: 1 };
  }
}

const correctes = v => v == null || v === 'finies_tot' || v === 'legeres';

/** Les courbatures qui suivent une séance disent si ses passages comptent. */
export function finaliserPassages(e, courbatures, contenu) {
  for (const [ex, x] of Object.entries(e.exercices)) {
    if (!x.attente) continue;
    const groupe = contenu.programme.exercices[ex].groupe;
    if (x.attente === 'reussi') { x.reussis = correctes(courbatures?.[groupe]) ? x.reussis + 1 : 0; x.sous = 0; }
    else if (x.attente === 'sous') { x.sous += 1; x.reussis = 0; }
    else { x.reussis = 0; x.sous = 0; }
    x.attente = null;
  }
}

/** Réponses données au début d'une muscu : courbatures, douleurs, changements d'étape. */
export function appliquerReponses(contenu, e, { jour, courbatures, reponses_douleur = {}, changements = [] }) {
  finaliserPassages(e, courbatures, contenu);
  for (const [ex, reponse] of Object.entries(reponses_douleur)) {
    const x = exercice(e, ex);
    x.douleur = null;
    if (reponse === 'presente') x.bloque = true;
    else if (x.position > 0) placer(x, x.position - 1);
    else if (ex === 'pompes') x.mur = true;
    else x.retire = ajouterJours(jour, 7);
  }
  for (const c of changements) {
    const x = exercice(e, c.ex);
    if (c.accepte) placer(x, c.vers, { sous: 0 });
    else Object.assign(x, { reussis: Math.min(x.reussis, 1), sous: Math.min(x.sous, 1) });
  }
}

/** État à utiliser pour construire la séance, une fois les réponses données. */
export function preparer(contenu, etat, reponses) {
  const e = structuredClone(etat);
  appliquerReponses(contenu, e, reponses);
  return e;
}

function evaluer(series, prevues, ressenti) {
  if (ressenti !== 'moins' && series.length >= prevues && series.every(s => s.fait >= s.max)) return 'reussi';
  if (ressenti === 'moins' || series.filter(s => s.fait < s.min).length > prevues / 2) return 'sous';
  return 'moyen';
}

/**
 * Met à jour l'état après une muscu.
 * seance.plan : {ex: {series, reduite}} ; seance.ressentis : {ex: 'moins' | 'prevu' | 'plus'}
 */
export function apresMuscu(contenu, e, seance, semaine) {
  appliquerReponses(contenu, e, seance);
  const tests = Object.entries(seance.tests ?? {}).filter(([, v]) => v != null);
  for (const [type, valeur] of tests) e.tests.push({ jour: seance.jour, type, valeur });
  if (tests.length || seance.tests_refuses) {
    if (e.testMuscuDu === 'complet') {
      const niveaux = niveauxApresTest(contenu.programme, seance.tests ?? {}, seance.materiel);
      for (const [ex, position] of Object.entries(niveaux)) placer(exercice(e, ex), position, { sous: 0 });
    }
    e.testMuscuDu = null;
  }

  const faites = seance.series.filter(s => s.fait != null);
  // Une douleur dès la première série compte, même si rien d'autre n'est fait.
  if (!faites.length && !tests.length) return noterDouleurs(e, seance);
  e.derniereMuscu = seance.jour;
  if (faites.length) e.groupes = [...new Set(faites.map(s => contenu.programme.exercices[s.ex].groupe))];
  const compteProgression = semaine && semaine.mode !== 'reprise' && !enDebut(semaine);
  for (const [ex, plan] of Object.entries(seance.plan)) {
    const series = faites.filter(s => s.ex === ex);
    if (!series.length) continue;
    const x = exercice(e, ex);
    x.fait += 1;
    x.jour = seance.jour;
    x.derniers = series.map(s => s.fait);
    x.charge = series.at(-1).charge ?? x.charge;
    x.mur = false;
    x.attente = compteProgression && !plan.reduite ? evaluer(series, plan.series, seance.ressentis?.[ex]) : null;
  }
  noterDouleurs(e, seance);
}

export function noterDouleurs(e, { jour, douleurs = [] }) {
  for (const ex of douleurs) {
    const x = exercice(e, ex);
    x.douleurs += 1;
    x.attente = null;
    if (x.douleurs > 1) x.bloque = true;      // elle revient : on arrête l'exercice
    else x.douleur = jour;
  }
}

/** Exercice bloqué, ou retiré quelques jours après une douleur. */
export const arrete = (x, jour) => !!x && (x.bloque || (!!x.retire && ecartJours(jour, x.retire) > 0));

/** Ce qu'il faut demander avant une muscu ou Cindy. */
export function questionsAvant(contenu, etat, semaine, jour) {
  const jours = etat.derniereMuscu ? ecartJours(etat.derniereMuscu, jour) : null;
  return {
    jours,
    echelle: enDebut(semaine) ? 'debut' : 'suite',
    groupes: jours == null || jours > contenu.programme.reprise.allegee.jusqua ? [] : etat.groupes,
    douleurs: Object.entries(etat.exercices).filter(([, x]) => x.douleur && !x.bloque).map(([ex]) => ex),
  };
}

export const estAllegee = (contenu, etat, jour) => {
  const R = contenu.programme.reprise;
  const jours = etat.derniereMuscu ? ecartJours(etat.derniereMuscu, jour) : 0;
  return jours > R.sans_effet_jusqua && jours <= R.allegee.jusqua;
};

/** Changements d'étape à proposer au début d'une séance, après les réponses sur les courbatures. */
export function propositions(contenu, etat, semaine, { modele, jour, courbatures, reponses_douleur, materiel = {} }) {
  if (semaine.mode === 'reprise' || estAllegee(contenu, etat, jour)) return [];
  const { programme } = contenu;
  const e = preparer(contenu, etat, { jour, courbatures, reponses_douleur });
  const texte = (ex, p) => echelle(programme, ex)[p].texte;
  const changement = (ex, vers, sens, raison) => {
    const de = e.exercices[ex].position;
    return { ex, nom: programme.exercices[ex].nom, de, vers, sens, raison, texteDe: texte(ex, de), texteVers: texte(ex, vers) };
  };

  if (enDebut(semaine)) {
    const x = exercicesSeance(programme, modele, semaine.numero, { materiel }).some(y => y.ex === 'pompes') ? e.exercices.pompes : null;
    const possible = semaine.numero >= 3 && x?.position === 0 && x.fait > 0 && !x.mur && !x.bloque && courbatures?.pectoraux === 'finies_tot';
    return possible ? [changement('pompes', 1, 'monter', 'courbatures finies en moins de 3 jours')] : [];
  }
  const positions = positionsDe(programme, e);
  return exercicesSeance(programme, modele, numeroContenu(programme, semaine), { materiel, positions }).flatMap(({ ex }) => {
    const x = e.exercices[ex];
    if (!x || x.bloque) return [];
    if (x.sous >= 2 && x.position > 0) return [changement(ex, x.position - 1, 'descendre', 'deux séances sous la fourchette')];
    if (x.reussis < 2) return [];
    if (x.position < positionMax(programme, ex, materiel)) return [changement(ex, x.position + 1, 'monter', 'deux séances réussies de suite')];
    const conseil = { elastique: 'élastique plus fort', sac: '2 kg de plus dans le sac' }[chargeDe(programme, ex, x.position)] ?? 'descente en 3 secondes';
    return [{ ...changement(ex, x.position, 'charge', 'deux séances réussies de suite'), texteVers: conseil }];
  });
}

const premier = (seuils, valeur) => seuils.find(s => s.jusqua == null || valeur <= s.jusqua);

/** Étapes de départ d'après les tests, plafonnées par le matériel. */
export function niveauxApresTest(programme, resultats, materiel = {}) {
  const S = programme.tests.niveau_selon_resultat, sortie = {};
  const poser = (ex, niveau, etape = 1) => {
    if (programme.exercices[ex]) sortie[ex] = Math.min(positionDe(programme, ex, niveau, etape), positionMax(programme, ex, materiel));
  };
  if (resultats.gainage_creux_s != null) {
    const { niveau } = premier(S.gainage_creux_s, resultats.gainage_creux_s);
    poser('gainage_creux', niveau);
    poser('releves_genoux', niveau);
  }
  if (resultats.pompes_sol != null) {
    const { niveau, etape } = premier(S.pompes_sol, resultats.pompes_sol);
    poser('pompes', niveau, etape);
    poser('pompes_pieds_sureleves', niveau);
  }
  if (resultats.tractions != null) poser('tractions', premier(S.tractions, resultats.tractions).niveau);
  return sortie;
}

/** Position de chaque exercice. Les pompes pieds surélevés suivent les pompes tant qu'elles n'ont été ni faites ni réglées à la main. */
export function positionsDe(programme, e) {
  const positions = Object.fromEntries(Object.entries(e.exercices).map(([ex, x]) => [ex, x.position]));
  if (programme.exercices.pompes_pieds_sureleves && !e.exercices.pompes_pieds_sureleves?.fait && !e.exercices.pompes_pieds_sureleves?.choisi) {
    positions.pompes_pieds_sureleves = positionDe(programme, 'pompes_pieds_sureleves', niveauDe(programme, 'pompes', positions.pompes ?? 0));
  }
  return positions;
}
