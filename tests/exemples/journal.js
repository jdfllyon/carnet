// Fabrique des enregistrements du journal pour les tests, à la forme décrite par le moteur.

let compteur = 0;
const identifiant = () => `s${++compteur}`;

const base = (jour, genre, place, reste) => ({
  id: identifiant(), jour, heure: '18:00:00', debut: `${jour}T18:00:00`, fin: `${jour}T18:40:00`, genre, place, ...reste,
});

/** Muscu écrite à la main : par défaut, deux séries de pompes et deux de fentes, toutes faites. */
export function muscu(jour, modele, { exercices = { pompes: [8, 8], fentes: [8, 8] }, min = 8, max = 10, reduite = false, prevues, ...reste } = {}) {
  const entrees = Object.entries(exercices);
  return base(jour, 'muscu', 'muscu', {
    modele, version: 'complete',
    prevues: prevues ?? entrees.reduce((t, [, faits]) => t + faits.length, 0),
    plan: Object.fromEntries(entrees.map(([ex, faits]) => [ex, { series: faits.length, reduite }])),
    series: entrees.flatMap(([ex, faits]) => faits.map((fait, i) => ({
      ex, serie: i + 1, sur: faits.length, min, max, tenue: false, cible: min, fait, charge: null, position: 0, heure: '18:10:00',
    }))),
    ressentis: {}, ...reste,
  });
}

/** Rameur écrit à la main. */
export const rameur = (jour, modele, famille, { duree_s = 1800, place = 'endurance', ...reste } = {}) =>
  base(jour, 'rameur', place, { modele, famille, premiere: null, prevue_s: duree_s, faite_s: duree_s, ...reste });

export const libre = (jour, reste) => base(jour, 'libre', null, { activite: 'marche', duree_s: 1800, ...reste });

/** Muscu construite par le moteur, faite en entier. fait(etape) : le nombre réalisé, la cible par défaut. */
export const faireMuscu = (jour, m, { fait = e => e.cible, ...reste } = {}) => base(jour, 'muscu', 'muscu', {
  modele: m.modele, version: m.version, prevues: m.prevues, plan: m.plan,
  series: m.etapes.map(({ ex, serie, sur, min, max, tenue, cible, position, ...e }) => ({
    ex, serie, sur, min, max, tenue, cible, position, charge: null, fait: fait({ ex, serie, sur, min, max, cible, ...e }), heure: '18:10:00',
  })),
  ressentis: {}, ...reste,
});

/** Rameur choisi par le moteur, fait en entier. */
export const faireRameur = (jour, c, reste = {}) => base(jour, 'rameur', c.place, {
  modele: c.modele, famille: c.famille, premiere: c.premiere, prevue_s: c.duree_s, faite_s: c.duree_s,
  ...(c.premiere === 0 ? { cran_retenu: 8 } : {}), ...(c.test ? { test_m: 2000 } : {}), dos: 0, ...reste,
});

export const faireCindy = (jour, c, reste = {}) =>
  base(jour, 'cindy', 'cindy', { prevue_s: c.duree_s, faite_s: c.duree_s, tours: c.tours[0], ...reste });
