// Séances de rameur : laquelle, combien de temps, et son déroulé segment par segment.
// Durées en secondes. « T » : temps ramé, pauses debout non comprises.

import { ecartJours } from './dates.js';
import { infosSemaine } from './programme.js';
import { enDebut, estAllegee, testsDus } from './progression.js';

const PAS_S = 300;                 // les durées sont des multiples de 5 min
const COURTES_S = [1800, 1200];    // durées de repli quand le temps manque
const MINIMUM_S = COURTES_S.at(-1);
const FENETRE_JOURS = 28;
const BONUS_REFAIRE_JOURS = 21;
const ENTRETIEN_S = { echauffement: 240, retour: 180 };   // autour du bloc rapide
const TEST_S = { avant: 600, test: 600 };                 // test des semaines 5 et 13

const fiche = (contenu, id) => contenu.rameur.seances.find(s => s.id === id);
const deplier = segs => segs.flatMap(s => (s.repeter ? Array.from({ length: s.repeter }, () => deplier(s.segments)).flat() : [s]));
const dureeRamee = segs => deplier(segs).reduce((t, s) => t + (s.type === 'pause' ? 0 : s.duree_s), 0);

/** Met à jour l'état après une séance de rameur. */
export function apresRameur(e, seance, valide) {
  const r = e.rameur;
  r.seances.push({ jour: seance.jour, modele: seance.modele, famille: seance.famille, duree_s: seance.faite_s ?? 0, dos: seance.dos ?? null, valide });
  if (seance.avis) r.avis[seance.modele] = seance.avis;
  if (seance.cran_retenu != null) {
    r.cran = seance.cran_retenu;
    r.cranFixe = r.seances.length;
  }
  if (seance.test_m != null) e.tests.push({ jour: seance.jour, type: 'rameur_10min_m', valeur: seance.test_m });
  const testRegle = seance.test_m != null || !!seance.test_refuse;
  if (testRegle) r.testDu = false;
  // Sans cran retenu, « Trouver son cran » reste à faire ; sans mesure ni refus, le test aussi.
  if (valide && seance.premiere != null && (seance.modele !== 'test' || testRegle) && (seance.premiere !== 0 || seance.cran_retenu != null)) r.faites = Math.max(r.faites, seance.premiere + 1);
}

const arrondir = s => Math.round(s / PAS_S) * PAS_S;

/** Endurance prévue par la semaine. Hors programme, la durée haute de l'entretien. */
function dureeSemaine({ programme }, semaine) {
  if (!['programme', 'reprise'].includes(semaine.mode) || !semaine.numero) return programme.entretien.rameur_min[1] * 60;
  return programme.rameur.endurance.duree_min.find(d => semaine.numero >= d.semaines[0] && semaine.numero <= d.semaines[1]).min * 60;
}

function plafond({ programme }, etat, jour) {
  const recentes = etat.rameur.seances.filter(s => ecartJours(s.jour, jour) < FENETRE_JOURS).map(s => s.duree_s);
  const haut = Math.max(0, ...recentes) + programme.rameur.endurance.hausse_max_min * 60;
  return Math.max(MINIMUM_S, Math.floor(haut / PAS_S) * PAS_S);
}

const numeroDe = semaine => (['programme', 'reprise'].includes(semaine.mode) && semaine.numero ? semaine.numero : Infinity);
const estAbsent = (etat, jour) => etat.rameur.seances.length > 0 && ecartJours(etat.rameur.seances.at(-1).jour, jour) >= FENETRE_JOURS;

/** Gêne au dos aux dernières séances notées. */
export function dosSensible({ programme: { rameur: { dos } } }, etat) {
  const notes = etat.rameur.seances.filter(s => s.dos != null).slice(-dos.seances);
  return notes.length === dos.seances && notes.every(s => s.dos >= dos.gene);
}

/** La séance à découvrir, sinon la plus ancienne ; null si aucune ne convient. */
function choisirModele(contenu, etat, genre, semaine, jour) {
  const { avis } = etat.rameur;
  const faites = etat.rameur.seances.filter(s => s.valide);
  const numero = numeroDe(semaine);
  const teste = etat.tests.some(t => t.type === 'rameur_10min_m');
  const possibles = contenu.rameur.ordre[genre].map(id => fiche(contenu, id)).filter(s =>
    avis[s.id] !== 'eviter' && (s.des_semaine ?? 1) <= numero && (!s.avec_test || teste) && s.famille !== faites.at(-1)?.famille);
  const jamais = possibles.find(s => !faites.some(f => f.modele === s.id));
  if (jamais || !possibles.length) return jamais ?? null;
  const attente = s => ecartJours(faites.findLast(f => f.modele === s.id).jour, jour) + (avis[s.id] === 'refaire' ? BONUS_REFAIRE_JOURS : 0);
  return possibles.reduce((a, b) => (attente(b) > attente(a) ? b : a));
}

const nombreBlocs = T => (T >= 2700 ? 3 : 2);
const nomDe = (s, T) => {
  if (s.id !== 'E7' || T === 1800) return s.nom;
  return (nombreBlocs(T) === 3 ? s.nom_trois : s.nom_court) ?? s.nom;
};

/** Quelle séance de rameur pour cette place ; null si le temps manque. */
export function choisirRameur(contenu, etat, { place = 'endurance', semaine, minutes = null, jour }) {
  const { programme, rameur } = contenu, R = programme.rameur;
  const { faites } = etat.rameur;
  const tient = s => minutes == null || s <= minutes * 60;
  const choix = (s, duree_s, reste = {}) => ({
    modele: s.id, nom: nomDe(s, duree_s), famille: s.famille, duree_s, place,
    premiere: null, test: false, facile: false, ecart_cran: 0, raison: null, ...reste,
  });
  const raccourcir = s => [s, ...(enDebut(semaine) ? [] : COURTES_S)].find(d => d <= s && tient(d)) ?? null;
  const endurance = (duree_s, reste) =>
    duree_s && choix(choisirModele(contenu, etat, 'endurance', semaine, jour) ?? fiche(contenu, 'E7'), duree_s, reste);

  if (dosSensible(contenu, etat)) {
    return tient(MINIMUM_S) ? choix(fiche(contenu, rameur.technique_courte), MINIMUM_S, { ecart_cran: R.dos.cran, raison: 'dos sensible les deux dernières fois' }) : null;
  }

  const enReprise = semaine.mode === 'reprise';
  const max = plafond(contenu, etat, jour);
  const prevue = enReprise ? arrondir(dureeSemaine(contenu, semaine) * programme.reprise.deux_semaines.rameur_facteur) : dureeSemaine(contenu, semaine);
  const absent = estAbsent(etat, jour);

  const du = etat.semaine ? etat.rameur.testDu : testsDus(contenu, etat, semaine, jour).rameur;
  const dureeTest = Math.max(prevue, programme.entretien.rameur_min[1] * 60);   // toujours un retour au calme
  const rameurDansLaSemaine = semaine.places.some(p => p.seance && p.genre === 'endurance');
  const testPossible = du && !absent && faites >= rameur.premieres.length && dureeTest <= max && tient(dureeTest)
    && (!enReprise || (semaine.genre === 'longue' && semaine.rang === 2 && rameurDansLaSemaine));

  if (absent || (enReprise && !testPossible)) {
    const T = absent ? R.endurance.sans_rameur_28_jours_min * 60 : Math.min(prevue, max);
    return endurance(raccourcir(T), { facile: true, ecart_cran: R.dos.cran, raison: absent ? 'pas de rameur depuis 4 semaines' : 'semaine de reprise' });
  }
  if (faites < rameur.premieres.length) {
    const p = rameur.premieres[faites], s = p.segments ? p : fiche(contenu, p.id);
    const duree_s = p.segments ? dureeRamee(p.segments) : COURTES_S[0];
    return tient(duree_s) ? choix(s, duree_s, { premiere: faites, test: s.id === 'test' }) : null;
  }
  if (testPossible) return choix(rameur.premieres.find(p => p.id === 'test'), dureeTest, { test: true });

  let raison = null;
  if (place === 'fractionne') {
    const genre = semaine.mode === 'programme' ? infosSemaine(programme, semaine.numero).rameur.find(g => g !== 'endurance') : 'fractionne_court';
    const s = choisirModele(contenu, etat, genre, semaine, jour);
    if (s) {
      const duree_s = dureeFractionne(contenu, s, semaine);
      if (!tient(duree_s)) return tient(MINIMUM_S) ? endurance(MINIMUM_S, { raison: 'pas assez de temps pour le fractionné' }) : null;
      if (duree_s > max) raison = 'fractionné trop long après les dernières séances';
      else if (estAllegee(contenu, etat, jour)) raison = 'pas de fractionné avant la prochaine muscu';
      else return choix(s, duree_s);
    }
  }
  return endurance(raccourcir(Math.min(prevue, max)), { raison });
}

/** Durée d'un fractionné : le bloc rapide, avec son échauffement et son retour au calme. */
const dureeFractionne = (contenu, s, semaine) => dureeRamee(s.bloc) + (semaine.mode === 'programme'
  ? dureeRamee(echauffements(contenu)[0]) + dureeRamee(contenu.rameur.retour) : ENTRETIEN_S.echauffement + ENTRETIEN_S.retour);

/** La séance prise dans la bibliothèque : même forme que choisirRameur, ou {impossible: raison}. */
export function imposerRameur(contenu, etat, { modele, semaine, minutes = null, jour }) {
  const s = fiche(contenu, modele);
  if (s.avec_test && !etat.tests.some(t => t.type === 'rameur_10min_m')) return { impossible: 'après un test de 10 minutes' };
  if ((s.des_semaine ?? 1) > numeroDe(semaine)) return { impossible: `à partir de la semaine ${s.des_semaine}` };
  const tient = d => minutes == null || d <= minutes * 60;
  if (etat.rameur.seances.some(x => x.valide && x.jour === jour)) return { impossible: 'déjà un rameur aujourd’hui' };
  const endurance = s.genre === 'endurance';
  const enReprise = semaine.mode === 'reprise', dos = dosSensible(contenu, etat), absent = estAbsent(etat, jour);
  if (!endurance) {
    if (etat.rameur.faites < contenu.rameur.premieres.length) return { impossible: 'après les quatre premières séances' };
    if (enReprise) return { impossible: 'pas de fractionné pendant la reprise' };
    if (dos) return { impossible: 'dos sensible les deux dernières fois' };
    if (estAllegee(contenu, etat, jour)) return { impossible: 'pas de fractionné avant la prochaine muscu' };
  }
  const { reprise, rameur: R } = contenu.programme;
  const max = plafond(contenu, etat, jour);
  const prevue = dureeSemaine(contenu, semaine) * (enReprise ? reprise.deux_semaines.rameur_facteur : 1);
  const duree_s = endurance
    ? [Math.min(arrondir(prevue), max), ...COURTES_S].find(tient)
    : dureeFractionne(contenu, s, semaine);
  if (!duree_s || !tient(duree_s)) return { impossible: 'pas assez de temps' };
  if (!endurance && duree_s > max) return { impossible: 'trop long après les dernières séances' };
  return {
    modele: s.id, nom: nomDe(s, duree_s), famille: s.famille, duree_s, place: endurance ? 'endurance' : 'fractionne',
    premiere: null, test: false, facile: enReprise || absent, ecart_cran: enReprise || absent || dos ? R.dos.cran : 0,
    raison: enReprise ? 'semaine de reprise' : absent ? 'pas de rameur depuis 4 semaines' : dos ? 'dos sensible les deux dernières fois' : null,
  };
}

const echauffements = contenu => Object.values(contenu.rameur.echauffements);
const a18 = duree_s => ({ type: 'facile', duree_s, cadence: 18 });

/** Même suite de segments, ramenée à une autre durée. */
function ajuster(segs, duree_s) {
  const facteur = duree_s / dureeRamee(segs);
  return deplier(segs).map(s => ({ ...s, duree_s: s.duree_s * facteur }));
}

function segmentsEndurance(contenu, etat, s, T) {
  const pause = duree_s => ({ type: 'pause', duree_s });
  switch (s.id) {
    case 'E7': {
      const n = nombreBlocs(T), tiers = T / n / s.cadences.length;
      return Array.from({ length: n }, (_, i) => [...(i ? [pause(s.pause_debout_s)] : []), ...s.cadences.map(cadence => ({ duree_s: tiers, cadence }))]).flat();
    }
    case 'E8': {
      const somme = paliers => paliers.reduce((t, [d]) => t + d, 0);
      const paliers = Object.values(s.paliers).filter(p => somme(p) <= T - 120).reduce((a, b) => (somme(b) > somme(a) ? b : a));
      const depart = Math.min(PAS_S, T - somme(paliers));
      return [a18(depart), ...paliers.map(([duree_s, cadence]) => ({ duree_s, cadence })), a18(T - depart - somme(paliers))];
    }
    case 'E11': return s.crans[T].map(cran => ({ duree_s: s.palier_s, cadence: s.cadence, cran }));
    case 'E12': {
      const n = T / PAS_S - 1, test_m = etat.tests.findLast(t => t.type === 'rameur_10min_m')?.valeur;
      return [...Array.from({ length: n }, (_, i) => ({
        type: 'etape', duree_s: PAS_S, cadence: s.cadences[i % s.cadences.length], geste: true,
        ...(test_m ? { distance_m: Math.round((i + 1) * test_m / 2) } : {}),
      })), a18(T - n * PAS_S)];
    }
    case 'E13': {
      // k coups appuyés puis k légers, à la cadence donnée
      const barreaux = Array.from({ length: s.echelle_coups[T] }, (_, i) => ({ type: 'echelle', duree_s: 2 * (i + 1) * 60 / s.cadence, cadence: s.cadence, coups: i + 1 }));
      return [a18(s.debut_s), ...barreaux, a18(T - s.debut_s - dureeRamee(barreaux))];
    }
    default: {
      const n = Math.floor((T - s.debut_s) / dureeRamee(s.tour));
      const tours = Array.from({ length: n }, () => deplier(s.tour)).flat();
      return [a18(s.debut_s), ...tours, a18(T - s.debut_s - dureeRamee(tours))];
    }
  }
}

function segmentsFractionne(contenu, etat, s, T) {
  const dejaFaits = etat.rameur.seances.filter(x => x.valide && (fiche(contenu, x.modele)?.genre ?? 'endurance') !== 'endurance').length;
  const tous = echauffements(contenu), { retour } = contenu.rameur;
  let rapide = 0;
  const bloc = deplier(s.bloc).map(x => (s.cadences_par_repetition && x.type !== 'lent' ? { ...x, cadence: s.cadences_par_repetition[rapide++] } : x));
  const reduit = T - dureeRamee(bloc) === ENTRETIEN_S.echauffement + ENTRETIEN_S.retour;
  return reduit
    ? [...ajuster(tous[0], ENTRETIEN_S.echauffement), ...bloc, ...ajuster(retour, ENTRETIEN_S.retour)]
    : [...deplier(tous[dejaFaits % tous.length]), ...bloc, ...deplier(retour)];
}

/** Ajoute la pause debout à la jonction la plus proche du milieu. */
function avecPauseDebout(segs, T, duree_s) {
  let ecoule = 0, meilleure = null;
  segs.slice(0, -1).forEach((s, i) => {
    ecoule += s.duree_s;
    const ecart = Math.abs(ecoule - T / 2);
    if (!meilleure || ecart < meilleure.ecart) meilleure = { apres: i + 1, ecart };
  });
  return meilleure ? segs.toSpliced(meilleure.apres, 0, { type: 'pause', duree_s, refusable: true }) : segs;
}

/** Déroulé d'une séance choisie. La somme des segments, hors pauses, vaut toujours choix.duree_s. */
export function segments(contenu, etat, choix) {
  const { par_defaut, noms, premieres } = contenu.rameur, T = choix.duree_s;
  const s = fiche(contenu, choix.modele);
  let bruts;
  if (choix.modele === 'test' && choix.premiere == null) bruts = [a18(TEST_S.avant), { type: 'test', duree_s: TEST_S.test }, a18(T - TEST_S.avant - TEST_S.test)];
  else if (!s) bruts = deplier(premieres.find(p => p.id === choix.modele).segments);
  else if (s.genre !== 'endurance') bruts = segmentsFractionne(contenu, etat, s, T);
  else {
    const debout = contenu.programme.rameur.endurance.pause_debout;
    bruts = segmentsEndurance(contenu, etat, s, T).filter(x => x.duree_s > 0);
    if (s.id !== 'E7' && T >= debout.des_min * 60) bruts = avecPauseDebout(bruts, T, debout.duree_s);
  }

  const cran = (x, defaut) => {
    if (x.cran_absolu != null) return { absolu: x.cran_absolu };
    const ecart = x.cran ?? defaut.cran;
    // un segment « facile » est déjà plus bas : on ne le baisse pas deux fois
    return { ecart: x.type === 'facile' ? Math.min(ecart, choix.ecart_cran) : ecart + choix.ecart_cran };
  };
  return bruts.map(x => {
    const type = x.type ?? 'endurance', nom = noms[type] ?? type;
    if (type === 'pause') return { type, nom, duree_s: x.duree_s, cadence: null, effort: null, cran: null, refusable: !!x.refusable };
    const defaut = par_defaut[type] ?? par_defaut.endurance;
    const effort = x.effort ?? defaut.effort, facile = par_defaut.facile.effort;
    const { duree_s, coups, distance_m, geste } = x;
    return {
      type, nom, duree_s,
      cadence: x.cadence !== undefined ? x.cadence : defaut.cadence,
      effort: choix.facile ? (typeof effort === 'number' ? Math.min(effort, facile[1]) : facile) : effort,
      cran: cran(x, defaut),
      ...(coups ? { coups } : {}), ...(distance_m ? { distance_m } : {}), ...(geste ? { geste } : {}),
    };
  });
}

/** Cran personnel à proposer après deux séances sans gêne au dos ; null sinon. */
export function proposerCran(contenu, etat, semaine) {
  const { cran, cranFixe, seances } = etat.rameur;
  if (!semaine || semaine.mode === 'reprise' || enDebut(semaine) || cran == null || cran >= contenu.rameur.cran_max) return null;
  const depuis = seances.slice(cranFixe).filter(s => s.valide).slice(-2);
  return depuis.length === 2 && depuis.every(s => s.dos != null && s.dos <= 1) ? cran + 1 : null;
}
