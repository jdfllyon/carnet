// L'état du programme se déduit du journal : on rejoue les séances et les événements dans l'ordre.
// Rien de calculé n'est stocké, donc corriger ou supprimer une séance suffit à tout remettre d'aplomb.

import { ecartJours } from './dates.js';
import { autreModele, DERNIERE_SEMAINE_DEBUT, infosSemaine, niveauDe, positionDe } from './programme.js';
import { apresMuscu, appliquerReponses, exercice, finaliserPassages, noterDouleurs, placer, testsDus } from './progression.js';
import { apresRameur } from './rameur.js';

export function etatInitial() {
  return {
    mode: 'programme',          // programme, puis entretien ou cindy
    suivant: 1,                 // numéro de la prochaine semaine à ouvrir
    semaine: null,              // {mode, numero, ouverte, places: [{genre, obligatoire, seance}], rang?, genre?}
    derniereOuverture: null,
    historique: [],
    reprise: null,              // {genre: 'courte' | 'longue', rang: 1 | 2, base}
    facteur: 1,                 // séries de la première semaine après une longue reprise
    arret: null,                // dernier arrêt pris en compte : {depuis, genre}
    arretVu: null,              // arrêt dont la cause a été demandée
    modele: 'A',
    derniereMuscu: null,
    groupes: [],                // groupes travaillés à la dernière muscu
    exercices: {},
    testMuscuDu: 'depart',      // 'depart', 'complet', 'pompes' (redemandé en entretien) ou null
    tests: [],                  // {jour, type, valeur}
    rameur: { faites: 0, cran: null, cranFixe: 0, testDu: false, seances: [], avis: {} },
    cindyChoisie: false,
    cindy: [],                  // {jour, tours, minutes}
    questionnaire: null,        // {jour, ouvert}
    intenseVu: false,
  };
}

/** Numéro de la dernière semaine commencée, 0 avant la première. */
export const numeroCommence = e => (e.semaine && e.semaine.mode !== 'reprise' ? e.semaine.numero : e.suivant - 1);

export const peutOuvrir = (e, jour) => !e.semaine && (!e.derniereOuverture || ecartJours(e.derniereOuverture, jour) >= 7);

const places = liste => liste.map(g => ({ genre: g.replace('!', ''), obligatoire: g.endsWith('!'), seance: null }));

/** Emplacements d'une semaine, dans l'ordre de priorité. « ! » : obligatoire. */
function placesDe(contenu, mode, numero) {
  if (mode === 'reprise') return places(['muscu!', 'muscu!', 'endurance', 'endurance']);
  if (mode === 'entretien') return places(['muscu!', 'endurance', 'muscu', 'fractionne']);
  if (mode === 'cindy') return places(['cindy!', 'muscu!', 'endurance', 'muscu']);
  const { muscus, rameur } = infosSemaine(contenu.programme, numero);
  const fractionne = rameur.some(g => g !== 'endurance');
  return places(['muscu!', 'muscu!', ...rameur.filter(g => g === 'endurance'), ...(muscus > 2 ? ['muscu'] : []), ...(fractionne ? ['fractionne'] : [])]);
}

export function nouvelleSemaine(contenu, e, jour) {
  const mode = e.reprise ? 'reprise' : e.mode;
  const numero = e.reprise ? e.reprise.base : e.suivant;
  const s = { mode, numero, ouverte: jour, places: placesDe(contenu, mode, numero) };
  return e.reprise ? { ...s, rang: e.reprise.rang, genre: e.reprise.genre } : s;
}

function ouvrir(contenu, e, jour) {
  e.semaine = nouvelleSemaine(contenu, e, jour);
  e.derniereOuverture = jour;
  const dus = testsDus(contenu, e, e.semaine, jour);
  e.testMuscuDu = dus.muscu;
  e.rameur.testDu = dus.rameur;
}

function fermerSiFinie(contenu, e, jour) {
  const s = e.semaine;
  if (!s) return;
  const toutFait = s.places.every(p => p.seance);
  const essentielFait = s.places.every(p => p.seance || !p.obligatoire);
  if (!toutFait && !(essentielFait && ecartJours(s.ouverte, jour) >= 7)) return;
  e.historique.push(s);
  e.semaine = null;
  if (s.mode === 'reprise') {
    if (s.rang === 1) e.reprise.rang = 2;
    else {
      e.facteur = s.genre === 'longue' ? contenu.programme.reprise.longue.facteur_premiere_semaine : 1;
      e.reprise = null;
    }
    return;
  }
  e.facteur = 1;
  e.suivant = s.numero + 1;
  if (s.mode === 'programme' && s.numero === contenu.programme.duree_semaines) changerMode(contenu, e, e.cindyChoisie ? 'cindy' : 'entretien');
  if (s.mode === 'cindy' && s.numero === contenu.cindy.semaines.at(-1).a) changerMode(contenu, e, 'entretien');
}

export const cindyPossible = (contenu, e) =>
  e.mode !== 'programme' && (e.tests.findLast(t => t.type === 'pompes_sol')?.valeur ?? 0) >= contenu.cindy.condition.pompes_sol;

function changerMode(contenu, e, mode) {
  e.mode = 'entretien';         // le programme est fini : cindyPossible peut répondre
  if (mode === 'cindy' && cindyPossible(contenu, e)) e.mode = 'cindy';
  e.cindyChoisie = e.mode === 'cindy';
  e.suivant = 1;
}

const GRAVITE = ['courte', 'longue', 'totale'];

/** Effets d'un arrêt de plus de 14 jours depuis la dernière muscu. */
function traiterArret(contenu, e, jour) {
  if (!e.derniereMuscu) return;
  const R = contenu.programme.reprise;
  const jours = ecartJours(e.derniereMuscu, jour);
  if (jours <= R.allegee.jusqua) return;
  const genre = jours <= R.deux_semaines.jusqua ? 'courte' : jours <= R.longue.jusqua ? 'longue' : 'totale';
  if (e.arret?.depuis === e.derniereMuscu && GRAVITE.indexOf(e.arret.genre) >= GRAVITE.indexOf(genre)) return;
  e.arret = { depuis: e.derniereMuscu, genre };

  if (genre === 'totale') {
    const { historique, tests, rameur: { avis }, arret, cindy } = e;
    const bloques = Object.keys(e.exercices).filter(ex => e.exercices[ex].bloque);
    Object.assign(e, etatInitial(), { historique, tests, arret, cindy });
    e.rameur.avis = avis;
    // un exercice bloqué ne revient que si l'utilisateur le débloque
    for (const ex of bloques) exercice(e, ex).bloque = true;
    return;
  }
  const commence = numeroCommence(e);
  e.derniereOuverture = null;
  if (e.mode === 'programme' && !e.reprise && commence <= DERNIERE_SEMAINE_DEBUT) {
    e.semaine = null;
    e.suivant = 1;
    for (const x of Object.values(e.exercices)) placer(x, 0, { sous: 0, attente: null });
    return;
  }
  // e.suivant est encore le numéro de la semaine interrompue : il n'avance qu'à la clôture.
  if (!e.reprise) e.reprise = { base: e.mode === 'programme' ? commence : null };
  e.semaine = null;
  if (genre === 'longue' && e.reprise.genre !== 'longue') abaisser(contenu, e, e.reprise.base ?? commence);
  e.reprise = { base: e.reprise.base, genre: e.reprise.genre === 'longue' ? 'longue' : genre, rang: 1 };
}

/** Longue reprise : niveaux plus bas, puis retour au début de la phase quittée. */
function abaisser(contenu, e, commence) {
  const { programme } = contenu, R = programme.reprise.longue;
  for (const [ex, x] of Object.entries(e.exercices)) {
    const position = ex === 'pompes' ? Math.max(0, x.position - R.pompes_etapes_en_moins)
      : positionDe(programme, ex, Math.max(1, niveauDe(programme, ex, x.position) - R.niveaux_en_moins));
    placer(x, position, { sous: 0, attente: null });
  }
  if (e.mode !== 'programme' || commence === programme.duree_semaines) return changerMode(contenu, e, 'entretien');
  const { phase } = infosSemaine(programme, commence);
  e.suivant = Math.min(...programme.semaines.filter(s => s.phase === phase).map(s => s.de));
}

/** Une séance compte si la moitié au moins de ce qui était prévu est fait. */
export function compte(seance) {
  if (seance.genre === 'muscu') return seance.series.filter(s => s.fait != null).length >= seance.prevues / 2;
  if (seance.genre === 'libre') return true;
  return (seance.faite_s ?? 0) >= seance.prevue_s / 2;
}

function remplir(e, genre, id) {
  const p = e.semaine?.places.find(x => !x.seance && x.genre === genre);
  if (p) p.seance = id;
}

// Les trois fonctions qui suivent modifient l'état reçu ; les versions exportées travaillent sur une copie.

function faireAvancer(contenu, e, jour) {
  fermerSiFinie(contenu, e, jour);
  traiterArret(contenu, e, jour);
}

function noter(contenu, e, seance) {
  faireAvancer(contenu, e, seance.jour);
  const ouvre = seance.genre !== 'libre' || seance.remplace_endurance;
  if (ouvre && peutOuvrir(e, seance.jour)) ouvrir(contenu, e, seance.jour);
  if (seance.genre === 'libre') {
    if (seance.remplace_endurance) remplir(e, 'endurance', seance.id);
  } else {
    const semaine = e.semaine, valide = compte(seance);
    if (valide) remplir(e, seance.place, seance.id);
    if (seance.genre === 'muscu') {
      apresMuscu(contenu, e, seance, semaine);
      if (valide) e.modele = autreModele(seance.modele);
    } else if (seance.genre === 'rameur') {
      apresRameur(e, seance, valide);
    } else if (!seance.faite_s) {   // arrêtée à l'échauffement : seules les réponses et la douleur comptent
      appliquerReponses(contenu, e, seance);
      noterDouleurs(e, seance);
    } else {
      appliquerReponses(contenu, e, seance);
      if (e.exercices.pompes) e.exercices.pompes.mur = false;
      noterDouleurs(e, seance);
      e.derniereMuscu = seance.jour;
      e.groupes = ['pectoraux', 'dos', 'jambes'];
      e.cindy.push({ jour: seance.jour, tours: seance.tours, minutes: seance.prevue_s / 60 });
    }
  }
  fermerSiFinie(contenu, e, seance.jour);
}

const effets = {
  questionnaire: (c, e, v) => { e.questionnaire = { jour: v.jour, ouvert: v.resultat === 'non' || !!v.accord }; },
  arret: (c, e, v) => {
    e.arretVu = e.arret?.depuis ?? null;
    if (v.cause === 'sante' && e.questionnaire) e.questionnaire = { ...e.questionnaire, ouvert: !!v.accord };
  },
  courbatures: (c, e, v) => finaliserPassages(e, v.valeurs, c),
  position: (c, e, v) => placer(exercice(e, v.ex), v.position, { sous: 0, attente: null, choisi: true }),
  elastique: (c, e, v) => { for (const x of Object.values(e.exercices)) if (x.charge === v.de) x.charge = v.vers; },
  test_pompes: (c, e) => { if (e.mode === 'entretien') e.testMuscuDu ??= 'pompes'; },
  blocage: (c, e, v) => { exercice(e, v.ex).bloque = true; },
  deblocage: (c, e, v) => Object.assign(exercice(e, v.ex), { bloque: false, douleur: null, douleurs: 0, retire: null }),
  avis: (c, e, v) => { e.rameur.avis[v.modele] = v.avis; },
  cran: (c, e, v) => { e.rameur.cran = v.valeur; e.rameur.cranFixe = e.rameur.seances.length; },
  intense: (c, e) => { e.intenseVu = true; },
  suite: (c, e, v) => {
    if (e.mode === 'programme') { e.cindyChoisie = v.mode === 'cindy'; return; }
    if (v.mode === e.mode) return;
    e.semaine = null;
    e.derniereOuverture = null;
    changerMode(c, e, v.mode);
  },
};

function faireEffet(contenu, e, evenement) {
  faireAvancer(contenu, e, evenement.jour);
  effets[evenement.type]?.(contenu, e, evenement);
}

const surCopie = f => (contenu, etat, x) => {
  const e = structuredClone(etat);
  f(contenu, e, x);
  return e;
};

/** L'état tel qu'il sera au jour donné : clôture de semaine, effet d'un arrêt. */
export const avancer = surCopie(faireAvancer);
export const enregistrer = surCopie(noter);
export const appliquer = surCopie(faireEffet);

// `instant` (en ms) départage deux gestes de la même seconde et l'heure répétée du passage à l'heure d'hiver.
const instantDe = x => x.instant ?? Date.parse(`${x.jour}T${x.heure ?? '00:00:00'}`);
export const dansLOrdre = (a, b) => instantDe(a) - instantDe(b);

/** État au jour donné, à partir de tout le journal. Les séances en cours ne comptent pas encore. */
export function rejouer(contenu, { seances = [], evenements = [] }, jour) {
  const fil = [...seances.filter(s => s.fin), ...evenements].sort(dansLOrdre);
  const e = etatInitial();
  for (const x of fil) (x.genre ? noter : faireEffet)(contenu, e, x);
  if (jour) faireAvancer(contenu, e, jour);
  return e;
}

/** Les séances s'ouvrent avec un questionnaire favorable de moins d'un an. */
export const seancesOuvertes = (e, jour) => !!e.questionnaire?.ouvert && ecartJours(e.questionnaire.jour, jour) < 365;
