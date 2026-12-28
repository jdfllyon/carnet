// Lecture du programme d'entraînement : semaines, exercices, échelles de niveaux.

export const DERNIERE_SEMAINE_DEBUT = 4;   // les semaines 1 à 4 ont leurs propres règles
export const MODELES = ['A', 'B'];
export const autreModele = m => (m === 'A' ? 'B' : 'A');

export function infosSemaine(programme, numero) {
  const s = programme.semaines.find(x => numero >= x.de && numero <= x.a);
  if (!s) throw new RangeError(`semaine ${numero} absente du programme`);
  return { numero, phase: s.phase, muscus: s.muscus, reserve: s.reserve_reps, series: s.series ?? null, rameur: s.rameur, tests: !!s.tests };
}

/** Semaine du programme dont une semaine reprend les séances : la dernière de travail, hors programme. */
export const numeroContenu = (programme, semaine) =>
  ['programme', 'reprise'].includes(semaine.mode) && semaine.numero ? semaine.numero : programme.duree_semaines - 1;

/** Toutes les étapes d'un exercice, de la plus facile à la plus dure. */
export function echelle(programme, ex) {
  return Object.entries(programme.exercices[ex].niveaux)
    .sort(([a], [b]) => a - b)
    .flatMap(([niveau, etapes]) => etapes.map((texte, i) => ({ niveau: Number(niveau), etape: i + 1, texte })));
}

export const niveauDe = (programme, ex, position) => echelle(programme, ex)[position]?.niveau;

/** Position d'un niveau et d'une étape ; le niveau le plus proche en dessous s'il n'existe pas. */
export function positionDe(programme, ex, niveau, etape = 1) {
  const e = echelle(programme, ex);
  const exacte = e.findIndex(x => x.niveau === niveau && x.etape === etape);
  if (exacte >= 0) return exacte;
  return Math.max(0, e.findLastIndex(x => x.niveau <= niveau));
}

/** La position donnée, ou la première en dessous qui se passe d'élastique ; null s'il en faut toujours un. */
export function sansElastique(programme, ex, position) {
  for (let p = position; p >= 0; p--) if (chargeDe(programme, ex, p) !== 'elastique') return p;
  return null;
}

export function positionMax(programme, ex, materiel = {}) {
  const e = echelle(programme, ex);
  const limites = Object.entries(programme.exercices[ex].niveau_max_sans ?? {})
    .filter(([objet]) => !materiel[objet]).map(([, niveau]) => niveau);
  const plafond = limites.length ? Math.min(...limites) : Infinity;
  const max = e.findLastIndex(x => x.niveau <= plafond);
  return materiel.elastiques === false ? sansElastique(programme, ex, max) ?? max : max;
}

/** Ce qui se règle en plus du niveau : 'elastique', 'sac' ou null. */
export function chargeDe(programme, ex, position) {
  const c = programme.exercices[ex].charge;
  if (!c) return null;
  return typeof c === 'string' ? c : c[niveauDe(programme, ex, position)] ?? null;
}

/** Séries réglées semaine par semaine : {1: 1, 3: 2} vaut 1 dès la semaine 1, 2 dès la semaine 3. */
const seriesDes = (des, numero) => Object.entries(des ?? {}).filter(([n]) => numero >= n).sort(([a], [b]) => a - b).at(-1)?.[1];

/**
 * Exercices d'une séance A ou B pour une semaine donnée, matériel pris en compte.
 * positions : { exercice: position }, pour les exercices qui en remplacent un autre à partir d'un niveau.
 * connus : si présent, aucun exercice absent de cette liste.
 */
export function exercicesSeance(programme, modele, numero, { materiel = {}, positions = {}, connus = null } = {}) {
  const section = programme.muscu[numero <= DERNIERE_SEMAINE_DEBUT ? 'semaines_1_4' : 'semaines_5_13'];
  const { series } = infosSemaine(programme, numero);
  const manque = ex => materiel.elastiques === false && sansElastique(programme, ex, positions[ex] ?? 0) === null;
  return section[modele]
    .filter(({ semaines: [de, a] = [1, Infinity] }) => numero >= de && numero <= a)
    .map(ligne => {
      let e = ligne;
      const alt = ligne.alternative;
      if (alt && materiel[alt.materiel] && !manque(alt.ex) && (!connus || connus.includes(alt.ex)) && (!alt.des_niveau || niveauDe(programme, ligne.ex, positions[ligne.ex] ?? 0) >= alt.des_niveau)) {
        const { materiel: _, des_niveau: __, ...remplace } = alt;
        e = { repos_s: ligne.repos_s, ...remplace };
      }
      const { remplacant: autre, sans_elastique } = programme.exercices[e.ex];
      const remplacant = manque(e.ex) ? sans_elastique ?? autre : materiel.elastique_tour_de_pied === false ? autre : null;
      if (remplacant) {
        const modeleDe = MODELES.map(m => section[m].find(x => x.ex === remplacant)).find(Boolean);
        e = { ...modeleDe, series: e.series, series_des: e.series_des };
      }
      if (manque(e.ex)) return null;
      const niveau = niveauDe(programme, e.ex, positions[e.ex] ?? 0);
      const parCote = ['bras', 'jambe', 'cote'].includes(e.par) && niveau >= (e.par_des_niveau ?? 1);
      return {
        ex: e.ex,
        nom: programme.exercices[e.ex].nom,
        groupe: programme.exercices[e.ex].groupe,
        series: seriesDes(e.series_des, numero) ?? series ?? e.series,
        min: (e.reps ?? e.tenue_s)[0],
        max: (e.reps ?? e.tenue_s)[1],
        tenue: !e.reps,
        par: parCote ? e.par : null,
        repos_s: e.repos_s,
      };
    })
    .filter(e => e && (!connus || connus.includes(e.ex)));
}
