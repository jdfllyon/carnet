// Les courses : tout ce que demandent les repas prévus, et rien d'autre.
// Un lot s'achète en entier le jour où il se cuisine ; une part déjà cuite ne demande plus que son accompagnement.

import { quantites, regler, trouver } from './energie.js';

const FRAIS = ['frais_3j', 'frais_5j'], PRIMEUR = ['legume', 'fruit'];
export const BLOCS = [
  { id: 'primeur', nom: 'Fruits et légumes', contient: a => FRAIS.includes(a.rayon) && PRIMEUR.includes(a.famille) },
  { id: 'frais', nom: 'Frais et pain', contient: a => FRAIS.includes(a.rayon) && !PRIMEUR.includes(a.famille) },
  { id: 'surgele', nom: 'Surgelés', contient: a => a.rayon === 'surgele' },
  { id: 'placard', nom: 'Placard', contient: a => a.rayon === 'placard' },
];
const ARRONDI_G = 50;

// Sans poids dans les fiches : ils ne sont que dans les étapes.
const ASSAISONNEMENTS = [
  ['ail', 'Ail', 'ail'], ['aneth', 'Aneth', 'aneth'], ['basilic', 'Basilic', 'basilic'], ['cannelle', 'Cannelle', 'cannelle'], ['ciboulette', 'Ciboulette', 'ciboulette'],
  ['coriandre', 'Coriandre', 'coriandre'], ['cumin', 'Cumin', 'cumin'], ['curry', 'Curry doux', 'curry'], ['herbes', 'Herbes de ton choix', 'herbes'], ['laurier', 'Laurier', 'laurier'],
  ['menthe', 'Menthe', 'menthe'], ['muscade', 'Muscade', 'muscade'], ['origan', 'Origan', 'origan'], ['paprika', 'Paprika doux', 'paprika(?! fumé)'], ['paprika_fume', 'Paprika fumé doux', 'paprika fumé'],
  ['persil', 'Persil', 'persil'], ['romarin', 'Romarin', 'romarin'], ['thym', 'Thym', 'thym'], ['vinaigre', 'Vinaigre', 'vinaigre'],
].map(([id, nom, mot]) => ({ aliment: `epice_${id}`, nom, motif: new RegExp(`(?<!\\p{L})${mot}(?!\\p{L})`, 'iu') }));
const SEL = { aliment: 'epice_sel', nom: 'Sel et poivre' };

/** Les journées types d'une semaine, réglées sur la cible : deux parts de chaque lot, les dîners rapides, le plat libre. Elles servent à l'année. */
export function journeesTypes(contenu, { mois, paquet }, besoin) {
  const PARTS = 14, de = (id, n) => Array.from({ length: n }, () => trouver(contenu, id));
  const liste = [...de(paquet.lot_a, 2), ...de(paquet.lot_b, 2), ...paquet.rapides.flatMap(id => de(id, 1)), ...de(paquet.libre, 2)];
  // deux dîners rapides en double, puis une troisième part de chaque lot
  const doubles = paquet.rapides.filter(id => trouver(contenu, id).type === 'plat').slice(0, 2);
  for (const id of [...doubles, paquet.lot_a, paquet.lot_b]) if (liste.length < PARTS) liste.push(...de(id, 1));
  // une base de légumes secs face à une autre
  const secs = liste.filter(x => x.base === 'legumes_secs'), reste = liste.filter(x => x.base !== 'legumes_secs');
  const paires = [];
  while (secs.length || reste.length) paires.push([secs.shift() ?? reste.shift(), reste.shift() ?? secs.shift()].filter(Boolean));
  const { petits_dejeuners: p, collations: c } = paquet;
  return paires.map((paire, i) => regler(contenu, [
    { moment: 'petit_dejeuner', recette: p[i % p.length] }, { moment: 'collation', recette: c[i % c.length] },
    ...paire.map((x, k) => ({ moment: k ? 'diner' : 'dejeuner', recette: x.id })),
  ], besoin, mois));
}

/** Ce qu'on achète pour un besoin : des paquets entiers, des pièces entières, ou 50 g près. */
function achat(aliment, g) {
  const paquet = aliment.conditionnement_g, piece = aliment.piece_g, net = Math.round(g * 1000) / 1000;
  if (paquet) return { achat_g: Math.ceil(net / paquet) * paquet, paquets: Math.ceil(net / paquet), pieces: piece ? Math.ceil(net / piece) : null };
  if (piece) return { achat_g: Math.ceil(net / piece) * piece, paquets: null, pieces: Math.ceil(net / piece) };
  return { achat_g: Math.ceil(net / ARRONDI_G) * ARRONDI_G, paquets: null, pieces: null };
}

/** Ce qu'un repas prévu fait acheter : [{aliment, g}]. */
function besoinsDe(contenu, repas) {
  const recette = trouver(contenu, repas.recette), lignes = repas.valeurs?.ingredients ?? [];
  if (!recette) return lignes;
  const service = recette.ingredients.filter(i => i.au_service).map(i => i.aliment);
  const dansLePlat = l => (l.role === 'ingredient' ? !service.includes(l.aliment) : l.role === 'feculent' && !!recette.feculent?.dans_le_plat && l.aliment === recette.feculent.aliment);
  if (repas.portion) return lignes.filter(l => !dansLePlat(l));
  const autres = (repas.cuisson?.parts ?? 1) - 1;
  if (!autres) return lignes;
  return [...lignes, ...quantites(recette, { mois: repas.mois, sans: service }).filter(dansLePlat).map(l => ({ ...l, g: l.g * autres }))];
}

/**
 * journees : les menus prévus, [{jour, repas}], tels que les rend prevoirJournee, sans les repas déjà mangés.
 * placard : [{id: aliment, en_stock}] ; ce qui est en stock ne s'achète pas.
 * Rend les rayons : [{id, nom, articles: [{aliment, nom, besoin_g, achat_g, paquets, pieces, fragile, a_verifier, produits, recettes}]}].
 */
export function listeCourses(contenu, journees, placard = []) {
  const chez = new Set(placard.filter(p => p.en_stock).map(p => p.id)), total = new Map();
  for (const repas of journees.flatMap(j => j.repas)) {
    for (const { aliment, g } of besoinsDe(contenu, repas)) {
      const t = total.get(aliment) ?? { g: 0, recettes: new Set() };
      t.g += g;
      t.recettes.add(repas.recette);
      total.set(aliment, t);
    }
  }
  const articles = [...total].filter(([code]) => !chez.has(code)).map(([code, t]) => {
    const a = contenu.aliments[code];
    return {
      aliment: code, nom: a.nom, besoin_g: Math.round(t.g), ...achat(a, t.g), fragile: a.rayon === 'frais_3j',
      a_verifier: a.presure === 'a_verifier', produits: a.produits ?? [], recettes: [...t.recettes],
    };
  }).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  return BLOCS.map(({ id, nom, contient }) => ({ id, nom, articles: articles.filter(x => contient(contenu.aliments[x.aliment])) }));
}

/** Les épices et les herbes des plats à cuisiner, lues dans leurs étapes : [{aliment, nom}]. */
export function assaisonnements(contenu, journees) {
  const plats = journees.flatMap(j => j.repas).filter(x => !x.portion).map(x => trouver(contenu, x.recette)).filter(Boolean);
  const etapes = plats.flatMap(r => r.etapes).join(' ');
  const cuisine = plats.some(r => ['plat', 'placard', 'fete'].includes(r.type));
  return [...ASSAISONNEMENTS.filter(a => a.motif.test(etapes)).map(({ aliment, nom }) => ({ aliment, nom })), ...(cuisine ? [SEL] : [])];
}
