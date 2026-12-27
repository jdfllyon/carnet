// La liste de courses d'une semaine type : ce qu'elle fait cuisiner, plus l'accompagnement des parts déjà cuites.
// Elle se calcule sur la semaine entière, jamais sur des jours fixés.

import { additionner, besoins as calculerBesoins, quantites, regler, sportMoyen, trouver } from './energie.js';
import { convient, reglagesRepas, semainePermise } from './repas.js';
import { A_CONGELER, peutCongeler } from './stock.js';

export const BLOCS = [
  { id: 'placard', nom: 'Placard et surgelés', rayons: ['placard', 'surgele'] },
  { id: 'frais', nom: 'Frais, tient 5 jours', rayons: ['frais_5j'] },
  { id: 'fragile', nom: 'Frais fragile, pour 3 jours', rayons: ['frais_3j'] },
];
const REPAS_PRINCIPAUX = 14, PARTS_LOT = 4;
const DEJEUNERS_D_AVANCE = 2;           // sans parts cuites, les premiers déjeuners sont des repas de placard
const ARRONDI_G = 50;

/** Les 14 assiettes de la semaine : lots, parts en stock, dîners rapides (en double si le stock manque), plat libre. */
function assiettes(contenu, { paquet }, stock) {
  const de = (id, n, portion = false) => Array.from({ length: n }, () => ({ recette: trouver(contenu, id), portion }));
  const enStock = stock.slice(0, PARTS_LOT).map(p => ({ recette: trouver(contenu, p.recette), portion: true, mois: p.mois })).filter(x => x.recette);
  const liste = [...de(paquet.lot_a, 2), ...de(paquet.lot_b, 2), ...enStock, ...paquet.rapides.flatMap(id => de(id, 1)), ...de(paquet.libre, 2)];
  // premières semaines : deux dîners rapides en double, puis une troisième part de chaque lot
  const doubles = paquet.rapides.filter(id => trouver(contenu, id).type === 'plat').slice(0, 2);
  for (const id of [...doubles, paquet.lot_a, paquet.lot_b]) if (liste.length < REPAS_PRINCIPAUX) liste.push(...de(id, 1));
  return liste;
}

/** Autant de journées que de paires, une base de légumes secs face à une autre, réglées comme les vraies. */
function journees(contenu, semaine, liste, besoin) {
  const secs = liste.filter(x => x.recette.base === 'legumes_secs'), reste = liste.filter(x => x.recette.base !== 'legumes_secs');
  const ordre = [];
  while (secs.length || reste.length) ordre.push([secs.shift() ?? reste.shift(), reste.shift() ?? secs.shift()].filter(Boolean));
  const { petits_dejeuners: p, collations: c } = semaine.paquet;
  return ordre.flatMap((paire, i) => {
    const repas = [
      { moment: 'petit_dejeuner', recette: p[i % p.length] }, { moment: 'collation', recette: c[i % c.length] },
      ...paire.map((x, k) => ({ moment: k ? 'diner' : 'dejeuner', recette: x.recette.id, mois: x.mois, portion: x.portion })),
    ];
    const r = regler(contenu, repas, besoin, semaine.mois);
    return [r];
  });
}

/** Les journées types d'une semaine (ses plats, réglés sur la cible) : {repas, total}. Elles servent à l'année. */
export const journeesTypes = (contenu, semaine, besoin, stock = []) => journees(contenu, semaine, assiettes(contenu, semaine, stock), besoin);

/** Ce qu'on achète pour un besoin : des paquets entiers, des pièces entières, ou 50 g près. */
function achat(aliment, g) {
  const paquet = aliment.conditionnement_g, piece = aliment.piece_g, net = Math.round(g * 1000) / 1000;
  if (paquet) return { achat_g: Math.ceil(net / paquet) * paquet, paquets: Math.ceil(net / paquet), pieces: null };
  if (piece) return { achat_g: Math.ceil(net / piece) * piece, paquets: null, pieces: Math.ceil(net / piece) };
  return { achat_g: Math.ceil(net / ARRONDI_G) * ARRONDI_G, paquets: null, pieces: null };
}

/**
 * semaine : ce que rend semaineRepas (saison, mois, paquet). stock : les parts déjà cuites.
 * placard : [{id: aliment, en_stock}] ; ce qui est en stock ne s'achète pas. reglages : ceux du menu.
 * Rend les trois blocs : [{id, nom, articles: [{aliment, nom, besoin_g, achat_g, paquets, pieces, a_verifier, produits, recettes}]}].
 */
export function listeCourses(contenu, semaine, stock = [], placard = [], { besoins = null, reglages = {} } = {}) {
  const r = reglagesRepas(contenu, reglages);
  semaine = semainePermise(contenu, semaine, r);
  stock = stock.filter(p => p.limite >= semaine.lundi).sort((a, b) => a.limite.localeCompare(b.limite));
  const besoin = besoins ?? calculerBesoins(contenu.profil, sportMoyen(contenu, contenu.profil));
  const chez = new Set(placard.filter(p => p.en_stock).map(p => p.id));
  const total = new Map();
  const compter = (lignes, recette) => {
    for (const { aliment, g } of lignes) {
      const t = total.get(aliment) ?? { g: 0, recettes: new Set() };
      t.g += g;
      t.recettes.add(recette);
      total.set(aliment, t);
    }
  };
  const auService = recette => recette.ingredients.filter(i => i.au_service).map(i => i.aliment);

  const liste = assiettes(contenu, semaine, stock);
  for (const x of journees(contenu, semaine, liste, besoin).flatMap(j => j.repas)) {
    const recette = trouver(contenu, x.recette);
    const lignes = quantites(recette, { crans: x.crans ?? 0, mois: x.mois, sans: x.sans, ajouts: x.ajouts });
    // une part déjà cuite ne demande plus que son accompagnement
    compter(x.portion ? lignes.filter(l => (l.role === 'ingredient' ? auService(recette).includes(l.aliment) : l.role !== 'feculent' || !recette.feculent.dans_le_plat || l.aliment !== recette.feculent.aliment)) : lignes, x.recette);
  }
  // les parts de lot qui partent au congélateur
  for (const id of [semaine.paquet.lot_a, semaine.paquet.lot_b]) {
    const recette = trouver(contenu, id), mangees = liste.filter(x => !x.portion && x.recette === recette).length;
    const parts = r.cuisine.congelateur && peutCongeler(recette) ? Math.min(A_CONGELER, Math.max(0, PARTS_LOT - mangees)) : 0;
    for (let i = 0; i < parts; i++) {
      compter(quantites(recette, { mois: semaine.mois, sans: auService(recette) })
        .filter(l => l.role === 'ingredient' || (l.role === 'feculent' && recette.feculent.dans_le_plat)), id);
    }
  }

  const secours = contenu.recettes.filter(x => x.type === 'placard' && convient(contenu, x, semaine.mois, r)).slice(0, Math.max(0, DEJEUNERS_D_AVANCE - stock.length));
  for (const recette of secours) compter(quantites(recette, { mois: semaine.mois }), recette.id);

  return BLOCS.map(({ id, nom, rayons }) => ({
    id, nom,
    articles: [...total].filter(([code]) => rayons.includes(contenu.aliments[code].rayon) && !chez.has(code)).map(([code, t]) => ({
      aliment: code, nom: contenu.aliments[code].nom, besoin_g: Math.round(t.g), ...achat(contenu.aliments[code], t.g),
      a_verifier: contenu.aliments[code].presure === 'a_verifier', produits: contenu.aliments[code].produits ?? [], recettes: [...t.recettes],
    })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
  }));
}
