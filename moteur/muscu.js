// Construit une muscu : exercices, séries, réserve, tests, version selon le temps.
// Quand plusieurs réductions s'appliquent, la plus forte l'emporte ; elles ne se multiplient jamais.

import { ecartJours } from './dates.js';
import { chargeDe, exercicesSeance, infosSemaine, numeroContenu, sansElastique } from './programme.js';
import { arrete, effetCourbatures, enDebut, estAllegee, niveauxApresTest, positionsDe, preparer, testRecent, testsDus } from './progression.js';

// Même calcul de durée que le tableau « Vue d'ensemble » du programme.
const ECHAUFFEMENT_S = 385;
const TEST_S = 90;
const secondesParRep = ex => (estPompes(ex) ? 2 : 3);
const estPompes = ex => ex === 'pompes' || ex === 'pompes_pieds_sureleves';

// Cindy a ses propres pompes : les séances à côté gardent les écartés, sans rien pousser.
const pousse = x => x.groupe === 'pectoraux' && x.ex !== 'ecartes';

const TESTS = {
  gainage_creux_s: { ex: 'gainage_creux', tenue: true },
  pompes_sol: { ex: 'pompes', tenue: false },
  tractions: { ex: 'tractions', tenue: false },
};

/** Les tests du moment fixent-ils les niveaux ? Ceux du départ ne changent rien. */
export const testsComplets = (contenu, e, semaine, jour) =>
  (e.semaine ? e.testMuscuDu : testsDus(contenu, e, semaine, jour).muscu) === 'complet';

/** Tests à faire dans cette séance, si elle est complète. */
function testsDeSeance(contenu, e, semaine, jour, materiel, reduite) {
  const { exercices, tests: T } = contenu.programme;
  const du = e.semaine ? e.testMuscuDu : testsDus(contenu, e, semaine, jour).muscu;
  if (!du || reduite) return [];
  const types = du === 'depart' ? ['gainage_creux_s'] : du === 'pompes' ? ['pompes_sol'] : ['gainage_creux_s', 'pompes_sol', ...(materiel.barre ? ['tractions'] : [])];
  return types
    .filter(type => {
      const x = e.exercices[TESTS[type].ex];
      return !testRecent(e, type, jour, T.delai_min_jours) && !arrete(x, jour) && !x?.mur;
    })
    .map(type => ({ type, ...TESTS[type], nom: exercices[TESTS[type].ex].nom, reserve: TESTS[type].tenue ? null : T.reserve_reps }));
}

/** Choix et ordre des exercices d'une version courte : { ex, limite, duo }. */
function exercicesCourts(versions, liste, version) {
  const V = versions[version], { duo } = versions;
  const duGroupe = g => liste.filter(x => x.groupe === g);
  const tours = duo.groupes.map(g => duGroupe(g)[0]).filter(Boolean).map(x => ({ x, limite: duo.tours, duo: true }));
  const seconde = V.seconde_pectoraux ? duGroupe('pectoraux').slice(1, 2).map(x => ({ x, limite: V.seconde_pectoraux })) : [];
  return [...tours, ...seconde, ...['jambes', 'abdos'].flatMap(g => duGroupe(g).slice(0, 1).map(x => ({ x, limite: V[g] })))];
}

/** Séries à la suite, sauf celles du duo, alternées tour par tour. */
function ranger(blocs) {
  const duo = blocs.filter(b => b.duo), tours = Math.max(0, ...duo.map(b => b.etapes.length));
  return [
    ...Array.from({ length: tours }, (_, i) => duo.flatMap(b => b.etapes.slice(i, i + 1))).flat(),
    ...blocs.filter(b => !b.duo).flatMap(b => b.etapes),
  ];
}

/**
 * tests : les résultats, pour poursuivre aux nouveaux niveaux ; false si les tests sont remis ou refusés.
 * Rend null si aucune version ne tient dans le temps donné.
 */
export function construireMuscu(contenu, etat, {
  semaine, modele = etat.modele, minutes = null, jour, materiel = {}, courbatures, reponses_douleur, changements, tests = null, lendemain = false,
}) {
  const { programme } = contenu, R = programme.reprise, V = programme.versions_courtes;
  const e = preparer(contenu, etat, { jour, courbatures, reponses_douleur, changements });
  const debut = enDebut(semaine), enReprise = semaine.mode === 'reprise', numero = numeroContenu(programme, semaine);
  const allegee = estAllegee(contenu, etat, jour);
  const jours = etat.derniereMuscu ? ecartJours(etat.derniereMuscu, jour) : 0;
  const effets = Object.fromEntries(Object.entries(courbatures ?? {}).map(([g, v]) => [g, effetCourbatures(v, jours)]));

  const raisons = [];
  const vide = { modele, version: null, consulter: [], echauffement: [], tests: [], etapes: [], plan: {}, prevues: 0, duree_min: 0, raisons };
  if (Object.values(effets).some(x => x.attente) || (lendemain && Object.values(courbatures ?? {}).some(v => v !== 'legeres'))) {
    raisons.push('courbatures encore présentes');
    return { ...vide, attente: true };
  }
  const consulter = Object.keys(effets).filter(g => effets[g].consulter);

  const facteurSemaine = Math.min(e.facteur, enReprise ? R.deux_semaines.facteurs[semaine.rang - 1] : 1);
  const tousReduits = allegee || facteurSemaine < 1;
  if (allegee) raisons.push('plus d’une semaine sans muscu : une série de moins');
  if (enReprise) raisons.push('semaine de reprise');
  else if (facteurSemaine < 1) raisons.push('première semaine après une longue reprise');

  // Tests : jamais avec une réduction, sauf à la dernière muscu d'une longue reprise.
  const courbaturesReduisent = Object.values(effets).some(x => x.facteur < 1);
  const finLongueReprise = enReprise && semaine.genre === 'longue' && semaine.rang === 2
    && semaine.places.filter(p => p.genre === 'muscu' && p.seance).length === 1;
  const testsPrevus = tests === false ? [] : testsDeSeance(contenu, e, semaine, jour, materiel, allegee || courbaturesReduisent || (facteurSemaine < 1 && !finLongueReprise));
  const nouveaux = tests && testsComplets(contenu, e, semaine, jour) ? niveauxApresTest(programme, tests, materiel) : {};

  const positions = { ...positionsDe(programme, e), ...nouveaux };
  if (materiel.elastiques === false) for (const ex of Object.keys(positions)) positions[ex] = sansElastique(programme, ex, positions[ex]) ?? positions[ex];
  const lister = court => exercicesSeance(programme, modele, numero, {
    materiel, positions,
    connus: !debut && (allegee || enReprise || court) ? Object.keys(e.exercices).filter(ex => e.exercices[ex].fait > 0) : null,
  }).filter(x => !arrete(e.exercices[x.ex], jour) && effets[x.groupe]?.facteur !== 0 && !(semaine.mode === 'cindy' && pousse(x)));

  const reserveSemaine = ['programme', 'reprise'].includes(semaine.mode) && semaine.numero ? infosSemaine(programme, semaine.numero).reserve : programme.entretien.reserve_reps;
  const reserveDe = x => Math.max(
    reserveSemaine,
    enReprise ? R.deux_semaines.reserve_min : 0,
    allegee && !debut ? reserveSemaine + R.allegee.reserve_en_plus : 0,
    reserveSemaine + (effets[x.groupe]?.reserve ?? 0),
  );
  const seriesDe = (x, limite) => Math.max(1, Math.min(
    x.series, limite,
    allegee ? x.series - R.allegee.series_en_moins : Infinity,
    Math.round(x.series * Math.min(facteurSemaine, effets[x.groupe]?.facteur ?? 1)),
  ));

  // Une réduction vaut pour le muscle entier : deux exercices d'une série ne l'annulent pas. Le dernier cède le premier.
  const repartir = (choisis, part) => {
    const n = Object.fromEntries(choisis.map(({ x, limite = Infinity }) => [x.ex, seriesDe(x, limite)]));
    for (const [groupe, liste] of Map.groupBy(choisis, c => c.x.groupe)) {
      const total = liste.reduce((t, { x, limite = Infinity }) => t + Math.min(x.series, limite), 0);
      const permis = Math.max(1, Math.min(total - (allegee ? R.allegee.series_en_moins : 0), Math.round(total * Math.min(facteurSemaine, effets[groupe]?.facteur ?? 1)), Math.round(liste.reduce((t, { x }) => t + x.series, 0) * part)));
      let trop = liste.reduce((t, { x }) => t + n[x.ex], 0) - permis;
      for (const { x } of [...liste].reverse()) { const retire = Math.min(n[x.ex], Math.max(0, trop)); n[x.ex] -= retire; trop -= retire; }
    }
    return n;
  };

  const composer = (version, choisis, aTester, echauffement, echauffement_s, part = 1) => {
    const plan = {};
    // un test remplace une série de son exercice ; s'il n'est pas dans la séance, une série du même groupe
    const cede = new Set(aTester.map(t => choisis.find(({ x }) => x.ex === t.ex) ?? (t.tenue ? null : choisis.find(({ x }) => x.groupe === programme.exercices[t.ex].groupe && x.series > 1) ?? choisis.findLast(({ x }) => x.groupe === programme.exercices[t.ex].groupe))).map(c => c?.x.ex));
    const series = repartir(choisis, part);
    const blocs = choisis.map(({ x, duo = false }) => {
      const connu = e.exercices[x.ex], mur = x.ex === 'pompes' && !!connu?.mur;
      const n = Math.max(0, series[x.ex] - (cede.has(x.ex) ? 1 : 0));
      if (n > 0) plan[x.ex] = { series: n, reduite: mur || tousReduits || (effets[x.groupe]?.facteur ?? 1) < 1 || n < x.series };
      const derniers = x.ex in nouveaux ? null : connu?.derniers;
      const position = positions[x.ex] ?? 0, charge = chargeDe(programme, x.ex, position);
      return { duo, etapes: Array.from({ length: n }, (_, i) => ({
        ex: x.ex, nom: mur ? 'Pompes contre un mur' : x.nom, serie: i + 1, sur: n, min: x.min, max: x.max,
        cible: Math.min(x.max, derniers?.[i] ?? derniers?.at(-1) ?? x.min),
        tenue: x.tenue, par: x.par, repos_s: duo ? V.duo.repos_s : x.repos_s, reserve: reserveDe(x), position,
        charge: charge && { type: charge, derniere: (x.ex in nouveaux && nouveaux[x.ex] !== connu?.position ? null : connu?.charge) ?? null }, ...(mur ? { mur } : {}),
      })) };
    });
    const etapes = ranger(blocs);
    const effort = x => (x.min + x.max) / 2 * (x.tenue ? 1 : secondesParRep(x.ex)) * (x.par ? 2 : 1);
    const duree_s = echauffement_s + aTester.length * TEST_S + etapes.reduce((t, x) => t + effort(x) + x.repos_s, 0);
    return { ...vide, version, attente: false, consulter, echauffement, tests: aTester, etapes, plan, prevues: etapes.length, duree_min: Math.round(duree_s / 60) };
  };
  const tient = m => minutes == null || m.duree_min <= minutes;

  const normale = lister(false).map(x => ({ x }));
  const complete = composer('complete', normale, testsPrevus, programme.echauffement_muscu, ECHAUFFEMENT_S);
  if (tient(complete)) return complete;
  if (debut) {
    if (numero < 3) return null;
    const legere = composer('26', normale.map(c => ({ ...c, limite: V.semaines_3_4.series })), [], programme.echauffement_muscu, ECHAUFFEMENT_S, V.semaines_3_4.series / infosSemaine(programme, numero).series);
    return tient(legere) ? legere : null;
  }
  if (numero === programme.duree_semaines) return null;
  const version = ['30', '20'].find(v => minutes >= Number(v));
  if (!version) return null;
  const echauffement = [{ ex: programme.echauffement_muscu[0].ex, duree_s: V.echauffement_s }];
  return composer(version, exercicesCourts(V, lister(true), version), [], echauffement, V.echauffement_s);
}
