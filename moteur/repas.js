// Les repas d'un jour : la semaine type, le choix fait la veille, les remplacements.
// Chaque soir, le moteur joue quelques jours d'avance et ne garde que le lendemain : le reste n'est jamais fixé.

import { ajouterJours, ecartJours, lundiDe, rangDansSemaine } from './dates.js';
import {
  additionner, alimentDuMois, besoins as calculerBesoins, CRANS_FICHE, estOleagineux, LAITAGE, NOIX, PAIN, PRINCIPAUX, quantites, regler,
  sportMoyen, TOLERANCE as TOLERANCE_KCAL, trouver, valeurs,
} from './energie.js';
import { A_CONGELER, cuisiner, manger, peutCongeler } from './stock.js';

export const SAISONS = ['hiver', 'printemps', 'ete', 'automne'];
export const MOMENTS = ['petit_dejeuner', 'dejeuner', 'collation', 'diner'];
const SEMAINES_PAR_SAISON = 13;
const MOIS = { hiver: [12, 1, 2, 3, 4], printemps: [4, 5, 6, 7], ete: [7, 8, 9, 10], automne: [10, 11, 12, 1] };
const PORTION_FROMAGE_G = 30;
const RAPIDE_MIN = 20;                // minutes actives d'un dîner rapide
export const CONGELATEUR_VISE = 4;    // parts au congélateur en fin de semaine

/* ---------- le calendrier ---------- */

/** Dimanche de Pâques, calendrier grégorien. */
export function paques(annee) {
  const a = annee % 19, b = Math.floor(annee / 100), c = annee % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return `${annee}-${String(Math.floor(n / 31)).padStart(2, '0')}-${String((n % 31) + 1).padStart(2, '0')}`;
}

/** La recette de fête du jour, ou null. Elle se propose, elle ne s'impose pas. */
export function feteDu(contenu, jour) {
  const dimanche = paques(Number(jour.slice(0, 4)));
  return contenu.annee.fetes.find(f => ('paques' in f ? ajouterJours(dimanche, f.paques) === jour : f.jour === jour.slice(5)))?.recette ?? null;
}

/**
 * La semaine type d'un jour. Les semaines sont celles du calendrier, du lundi au dimanche : 1 à 13 en hiver,
 * 14 à 26 au printemps… La treizième de chaque saison et la 53e de l'année sont des semaines tampons.
 * mois : le même toute la semaine, pour que les courses du lundi servent encore le dimanche.
 */
export function semaineRepas(contenu, jour) {
  const lundi = lundiDe(jour), jeudi = ajouterJours(lundi, 3);
  let saison = 'hiver', numero = SEMAINES_PAR_SAISON;
  if (jour >= contenu.annee.debut) {
    const semaine = Math.floor(ecartJours(`${jeudi.slice(0, 4)}-01-01`, jeudi) / 7);      // 0 pour la première
    if (semaine < SAISONS.length * SEMAINES_PAR_SAISON) {
      saison = SAISONS[Math.floor(semaine / SEMAINES_PAR_SAISON)];
      numero = semaine % SEMAINES_PAR_SAISON + 1;
    }
  }
  const tampon = numero === SEMAINES_PAR_SAISON;
  const du = Number(jeudi.slice(5, 7));
  return {
    saison, numero, tampon, lundi, mois: MOIS[saison].includes(du) ? du : MOIS[saison][0],
    paquet: tampon ? contenu.annee[saison].tampon : contenu.annee[saison].semaines[(numero - 1) % 4],
  };
}

/* ---------- ce qu'une recette compte et demande ---------- */

/** Pour une part : œufs, portions de soja et de légumes secs, portions de fromage de 30 g. */
export function apports(contenu, recette, sans = []) {
  const g = famille => recette.ingredients.filter(i => !sans.includes(i.aliment) && contenu.aliments[i.aliment].famille === famille);
  return {
    legumes_secs: recette.base === 'legumes_secs' && recette.type !== 'collation' ? 1 : 0,
    oeufs: g('oeuf').reduce((t, i) => t + i.g / (contenu.aliments[i.aliment].piece_g ?? 55), 0),
    soja: g('soja').length ? 1 : 0,
    fromage: g('fromage').reduce((t, i) => t + i.g, 0) / PORTION_FROMAGE_G,
  };
}
const COMPTES = ['legumes_secs', 'oeufs', 'soja', 'fromage'];
const zero = () => ({ legumes_secs: 0, oeufs: 0, soja: 0, fromage: 0 });
const ajouter = (comptes, a) => { for (const k of COMPTES) comptes[k] += a[k]; return comptes; };

/** Les réglages, complétés par ceux du profil. */
export function reglagesRepas(contenu, reglages = {}) {
  const p = contenu.profil;
  return {
    oeufs_max: reglages.oeufs_max ?? p.oeufs_max_semaine ?? 4,
    soja_max: reglages.soja_max ?? p.soja_max_semaine ?? 3,
    fromage_max: reglages.fromage_max ?? 5,
    legumes_doux: reglages.legumes_doux ?? true,
    sans: reglages.sans ?? [],        // aliments à ne jamais proposer
    cuisine: { congelateur: true, four: true, mixeur: true, froid_au_travail: true, micro_ondes_au_travail: true, ...p.cuisine, ...reglages.cuisine },
  };
}

/** La recette va-t-elle avec le mois, le matériel et les réglages ? */
export function convient(contenu, recette, mois, r) {
  if (!recette.mois.includes(mois)) return false;
  if (recette.materiel?.some(m => r.cuisine[m] === false)) return false;
  const a = apports(contenu, recette);
  if ((a.oeufs && !r.oeufs_max) || (a.soja && !r.soja_max) || (a.fromage && !r.fromage_max)) return false;
  const codes = quantites(recette, { mois }).map(l => l.aliment);
  return !codes.some(c => r.sans.includes(c)) && (r.legumes_doux || !codes.some(c => contenu.aliments[c].doux));
}

/** Les recettes d'une semaine type, dans l'ordre du plan. */
export const recettesDe = paquet => [paquet.lot_a, paquet.lot_b, ...paquet.rapides, paquet.libre, ...paquet.petits_dejeuners, ...paquet.collations];

/**
 * La semaine type avec les seules recettes permises par les réglages : une recette refusée laisse sa place à une autre
 * du même genre, de préférence de la même base. Le menu, les courses et l'année lisent la même.
 * Faute de remplaçante, un dîner rapide disparaît de la semaine ; les autres plats se font alors en plus de parts.
 */
export function semainePermise(contenu, semaine, reglages = {}) {
  const r = reglagesRepas(contenu, reglages), va = recette => convient(contenu, recette, semaine.mois, r);
  const prises = new Set(recettesDe(semaine.paquet));
  if ([...prises].every(id => va(trouver(contenu, id)))) return semaine;
  const bases = [...prises].map(id => trouver(contenu, id)).filter(x => x.type === 'plat' && va(x)).map(x => x.base);
  const place = genre => id => {
    const actuelle = trouver(contenu, id);
    if (va(actuelle)) return id;
    const rang = x => (x.base === actuelle.base ? -1 : bases.filter(b => b === x.base).length);
    const possibles = contenu.recettes.filter(x => x.type === actuelle.type && ['permanent', semaine.saison].includes(x.saison) && !prises.has(x.id) && genre(x) && va(x));
    const mieux = Math.min(...possibles.map(rang)), meilleures = possibles.filter(x => rang(x) === mieux);
    if (!meilleures.length) return null;
    const choisie = meilleures[semaine.numero % meilleures.length];
    prises.add(choisie.id);
    bases.push(choisie.base);
    return choisie.id;
  };
  const seule = (f, id) => f(id) ?? id, liste = (f, ids) => { const l = ids.map(f).filter(Boolean); return l.length ? l : ids; };
  const p = semaine.paquet, tout = place(() => true), lot = place(x => x.lot), rapide = place(x => x.file === 'travail' && x.actif_min <= RAPIDE_MIN);
  return { ...semaine, paquet: {
    ...p, lot_a: seule(lot, p.lot_a), lot_b: seule(lot, p.lot_b), libre: seule(tout, p.libre), rapides: liste(rapide, p.rapides),
    petits_dejeuners: liste(tout, p.petits_dejeuners), collations: liste(tout, p.collations),
  } };
}

/** Un aliment refusé cuit dans la recette ; ce qui s'ajoute au service peut rester dans le placard. */
const refusee = (recette, mois, r) => recette.ingredients.some(i => !i.au_service && r.sans.includes(alimentDuMois(i, mois)));

/** Se mange au travail : transportable, et froid s'il n'y a pas de micro-ondes. */
export const emportable = (recette, r) => recette.emporter && (recette.froid || r.cuisine.micro_ondes_au_travail);

/* ---------- le choix des deux repas principaux ---------- */

// Ce que coûte chaque écart, pour comparer les choix. L'ordre de grandeur fait la règle : un plafond de la semaine
// passe avant « jamais deux fois la même base », qui passe avant une part perdue, puis avant le confort.
const PRIX = {
  meme_base: 200, quota: 300, perdue: 30,
  hors_paquet: 9, placard: 4, froid_la_veille: 8, cuisson: 1, second_lot: 4, longue_un_soir: 3, double: 3,
  hier: 2, encore: 3, sobre: 1, manquera: 60, trop_riche: 40, legumes_secs: 60, lot_oublie: 20, congelateur: 5, congelateur_plein: 6, fragile: 0.4, avance: 1.5,
};
const HORIZON = 3, LARGEUR = 14;
const LS_SEMAINE = [5, 8];

/** La même assiette sans le fromage râpé au service, quand la semaine en a déjà assez ; null si le plat n'en a pas. */
function sobre(contenu, recette) {
  const sans = recette.ingredients.filter(i => i.au_service).map(i => i.aliment);
  return sans.length ? { sans, apports: apports(contenu, recette, sans) } : null;
}

/** Tout ce qui ne change pas d'un jour à l'autre pour un contenu : une table par recette, gardée en mémoire. */
const memoire = new WeakMap();
function fiches(contenu) {
  if (!memoire.has(contenu)) {
    memoire.set(contenu, new Map(contenu.recettes.map(recette => [recette.id, {
      recette, apports: apports(contenu, recette), rapide: recette.file === 'travail' && recette.actif_min <= RAPIDE_MIN,
      sobre: sobre(contenu, recette), plancher: plancher(contenu, recette),
    }])));
  }
  return memoire.get(contenu);
}

/** Les calories et protéines les plus basses d'une assiette : un cran, sans fruits à coque pour les petits repas. */
function plancher(contenu, recette) {
  const petit = !['plat', 'placard', 'fete'].includes(recette.type);
  const crans = !recette.feculent ? 0 : recette.feculent.dans_le_plat ? CRANS_FICHE : 1;
  const sans = petit ? recette.ingredients.map(i => i.aliment).filter(c => estOleagineux(contenu, c)) : [];
  const { kcal, proteines } = valeurs(contenu, recette, { crans, sans });
  return { kcal, proteines };
}
const LAITAGE_KCAL = 105, LAITAGE_PROTEINES = 17.5;

/** Ces deux plats permettent-ils encore de tenir la cible, protéines comprises ? */
function tropRiche(f, g, leger, b) {
  const manque = b.proteines_min - f.plancher.proteines - g.plancher.proteines - leger.proteines;
  return f.plancher.kcal + g.plancher.kcal + leger.kcal + LAITAGE_KCAL * Math.max(0, Math.ceil(manque / LAITAGE_PROTEINES)) > b.cible + TOLERANCE_KCAL;
}

/** Ce que la semaine offre à cuisiner, une fois les réglages appliqués. */
function vivier(contenu, semaine, r) {
  const F = fiches(contenu), { paquet, mois, saison } = semaine;
  const bonnes = ids => ids.map(id => F.get(id)).filter(f => f && convient(contenu, f.recette, mois, r));
  const prevues = new Set([paquet.lot_a, paquet.lot_b, paquet.libre, ...paquet.rapides]);
  const bonnesPour = regles => [...F.values()].filter(f => ['permanent', saison].includes(f.recette.saison) && convient(contenu, f.recette, mois, regles));
  const toutes = bonnesPour(r), placards = toutes.filter(f => f.recette.type === 'placard');
  const leger = [paquet.petits_dejeuners, paquet.collations].map(ids => bonnes(ids).map(f => f.plancher).sort((a, b) => a.kcal - b.kcal)[0] ?? { kcal: 0, proteines: 0 })
    .reduce((t, x) => ({ kcal: t.kcal + x.kcal, proteines: t.proteines + x.proteines }));
  return {
    leger,
    lots: bonnes([paquet.lot_a, paquet.lot_b]), rapides: bonnes(paquet.rapides), libre: bonnes([paquet.libre]),
    // les trois repas de placard ont un légume doux : mieux vaut en proposer un que rien
    placard: placards.length ? placards : bonnesPour({ ...r, legumes_doux: true }).filter(f => f.recette.type === 'placard'),
    secours: toutes.filter(f => f.recette.type === 'plat' && !prevues.has(f.recette.id)),
    prevues,
  };
}

/** Une part à prendre par recette et par lieu : la plus proche de sa limite. */
function partsPretes(stock, jour) {
  const vues = new Map();
  for (const p of stock) {
    if (p.limite < jour) continue;
    const cle = `${p.recette} ${p.lieu}`, q = vues.get(cle);
    if (!q || p.limite < q.limite) vues.set(cle, p);
  }
  return [...vues.values()];
}

/** Les façons de faire un repas : prendre une part, ou cuisiner. `prix` : ce que coûte le choix, à part l'équilibre. */
function facons(contenu, e, { jour, moment, type, semaine, offre, r }) {
  const F = fiches(contenu), travail = type === 'travail', aEmporter = travail && moment === 'dejeuner';
  const liste = [];
  for (const p of partsPretes(e.stock, jour)) {
    const f = F.get(p.recette);
    if (!f || (aEmporter && !emportable(f.recette, r))) continue;
    if ((f.apports.oeufs && !r.oeufs_max) || (f.apports.soja && !r.soja_max) || refusee(f.recette, p.mois, r)) continue;
    // une part qui approche de sa limite passe devant
    const reste = ecartJours(jour, p.limite);
    liste.push({ f, portion: p, prix: p.lieu === 'frigo' ? -Math.max(0, 3 - reste) : -Math.max(0, 14 - reste) / 7 });
  }
  const tot = rangDansSemaine(jour);
  const cuire = (f, parts, congeler, prix) => {
    const fragile = !e.cuisines.has(f.recette.id) && f.recette.ingredients.some(i => contenu.aliments[alimentDuMois(i, semaine.mois)].rayon === 'frais_3j');
    liste.push({ f, parts, congeler, prix: prix + (fragile ? PRIX.fragile * tot : 0) });
  };
  if (!aEmporter) {
    const congelateur = r.cuisine.congelateur ? e.stock.filter(p => p.lieu === 'congelateur').length : Infinity;
    for (const f of offre.lots) {
      if (e.cuisines.has(f.recette.id)) continue;
      const prix = PRIX.cuisson + (travail ? PRIX.avance : 0);
      if (!r.cuisine.congelateur) { cuire(f, 3, 0, prix); continue; }
      cuire(f, 4, A_CONGELER, prix);
      if (congelateur < CONGELATEUR_VISE) cuire(f, 4, 1, prix);
    }
    for (const f of offre.rapides) {
      if (e.cuisines.has(f.recette.id)) continue;
      cuire(f, 1, 0, PRIX.cuisson);
      if (f.recette.type === 'plat' && f.recette.frigo_j) cuire(f, 2, 0, PRIX.cuisson + PRIX.double);
    }
    for (const f of offre.libre) if (!e.cuisines.has(f.recette.id)) cuire(f, 2, 0, PRIX.cuisson + (travail ? PRIX.longue_un_soir + f.recette.actif_min / 10 : 0));
    for (const f of offre.secours) if (!e.cuisines.has(f.recette.id)) {
      const prix = PRIX.hors_paquet + (travail && !f.rapide ? PRIX.longue_un_soir : 0);
      cuire(f, 1, 0, prix);
      if (f.recette.frigo_j) cuire(f, 2, 0, prix + PRIX.double);
    }
  }
  // sans part cuite, un plat froid se prépare la veille au soir
  if (aEmporter) for (const f of [...offre.rapides, ...offre.secours]) if (f.recette.type === 'plat' && f.recette.froid && f.recette.frigo_j && f.recette.emporter && !e.cuisines.has(f.recette.id)) cuire(f, 1, 0, PRIX.froid_la_veille + (offre.prevues.has(f.recette.id) ? 0 : PRIX.hors_paquet));
  for (const f of offre.placard) if (!offre.prevues.has(f.recette.id) || aEmporter) cuire(f, 1, 0, PRIX.placard);
  return liste.flatMap(x => {
    const plein = { ...x, apports: x.f.apports, sans: [] };
    if (!x.f.sobre) return [plein];
    const sansService = { ...plein, ...x.f.sobre, prix: x.prix + PRIX.sobre };
    return x.f.sobre.sans.some(c => r.sans.includes(c)) ? [sansService] : [plein, sansService];
  });
}

// Un dépassement coûte dès le premier gramme, puis à proportion.
const trop = (valeur, max) => (valeur > max + 0.01 ? 0.3 + valeur - max : 0);
const total3 = (r, oeufs, soja, fromage) => trop(oeufs, r.oeufs_max) + trop(soja, r.soja_max) + trop(fromage, r.fromage_max);
const depasse = (c, r) => total3(r, c.oeufs, c.soja, c.fromage);

/** Prix d'une façon, seule. */
function prixSeul(e, x) {
  const id = x.f.recette.id, deja = e.fois.get(id) ?? 0;
  return x.prix + (e.hier.has(id) ? PRIX.hier : 0) + PRIX.encore * Math.max(0, deja - 1);
}

/** Le stock et les comptes après une journée. */
function apres(e, choix, jour, mois, r, cout) {
  let { stock } = e;
  const comptes = { ...e.comptes }, cuisines = new Set(e.cuisines), fois = new Map(e.fois), hier = new Set();
  for (const x of choix) {
    const { recette } = x.f;
    if (x.portion) stock = manger(stock, x.portion);
    else {
      cuisines.add(recette.id);
      if (x.parts > 1) { stock = cuisiner(stock, recette, jour, { parts: x.parts, congeler: x.congeler, mois }); stock = manger(stock, stock.at(-x.parts)); }
    }
    ajouter(comptes, x.apports);
    fois.set(recette.id, (fois.get(recette.id) ?? 0) + 1);
    hier.add(recette.id);
  }
  const perdues = stock.filter(p => p.limite <= jour).length;
  if (perdues) { cout += PRIX.perdue * perdues; stock = stock.filter(p => p.limite > jour); }
  return { stock, comptes, cuisines, fois, hier, cout, premier: e.premier };
}

/**
 * Chaque jour demande un repas sans légumes secs : reste-t-il assez de soja, d'œufs et de fromage jusqu'à dimanche ?
 * Un plat aux œufs en compte près de 2, un plat au fromage 35 g environ.
 */
function manquera(c, r, joursRestants) {
  const reste = (max, fait, part) => Math.max(0, Math.floor((max - fait) / part + 0.05));
  const possibles = reste(r.soja_max, c.soja, 1) + reste(r.oeufs_max, c.oeufs, 1.9) + reste(r.fromage_max, c.fromage, 1.17);
  return PRIX.manquera * Math.max(0, joursRestants - possibles);
}

/** Prix de fin de semaine : l'équilibre, les lots oubliés, le congélateur à regarnir. */
function finDeSemaine(e, offre, r) {
  const ls = e.comptes.legumes_secs, legumesSecs = PRIX.legumes_secs * (Math.max(0, LS_SEMAINE[0] - ls) + Math.max(0, ls - LS_SEMAINE[1]));
  const oublies = offre.lots.filter(f => !e.cuisines.has(f.recette.id)).length;
  const gelees = e.stock.filter(p => p.lieu === 'congelateur').length;
  const manque = r.cuisine.congelateur ? Math.max(0, CONGELATEUR_VISE - gelees) : 0;
  // au double des parts voulues, un lot de moins vaut mieux qu'un lot de plus
  if (gelees >= 2 * CONGELATEUR_VISE) return PRIX.congelateur_plein * (gelees - CONGELATEUR_VISE) + legumesSecs;
  return legumesSecs + PRIX.lot_oublie * oublies + PRIX.congelateur * manque;
}

/** Ce qui a été mangé et cuisiné depuis lundi. */
function depart(contenu, stock, mange, jour, lundi) {
  const F = fiches(contenu), comptes = zero(), cuisines = new Set(), fois = new Map(), hier = new Set();
  for (const m of mange) {
    const f = F.get(m.recette);
    if (!f || m.jour < lundi || m.jour >= jour) continue;
    if (m.jour === ajouterJours(jour, -1)) hier.add(m.recette);
    if ((m.cuisine_le ?? m.jour) >= lundi) cuisines.add(m.recette);
    const a = m.sans?.length ? apports(contenu, f.recette, m.sans) : f.apports, part = m.part ?? 1;
    ajouter(comptes, { legumes_secs: a.legumes_secs, soja: a.soja, oeufs: a.oeufs * part, fromage: a.fromage * part });
    fois.set(m.recette, (fois.get(m.recette) ?? 0) + 1);
  }
  for (const p of stock) if (p.cuisine_le >= lundi && p.cuisine_le < jour) cuisines.add(p.recette);
  return { stock: stock.filter(p => p.limite >= jour), comptes, cuisines, fois, hier, cout: 0, premier: null };
}

/** Joue les jours à venir et rend les façons possibles de faire le premier, de la moins chère à la plus chère. */
function prevoir(contenu, { jour, type, stock, mange, r, b: besoin }) {
  const jours = Math.max(HORIZON, 7 - rangDansSemaine(jour));
  let semaine = semainePermise(contenu, semaineRepas(contenu, jour), r), offre = vivier(contenu, semaine, r);
  let etats = [depart(contenu, stock, mange, jour, semaine.lundi)];
  for (let n = 0; n < jours; n++) {
    const d = ajouterJours(jour, n), t = n ? 'travail' : type;
    if (n && rangDansSemaine(d) === 0) {
      semaine = semainePermise(contenu, semaineRepas(contenu, d), r);
      offre = vivier(contenu, semaine, r);
      etats = etats.map(e => ({ ...e, comptes: zero(), cuisines: new Set(), fois: new Map() }));
    }
    const suivants = [];
    for (const e of etats) {
      const o = { jour: d, type: t, semaine, offre, r };
      const midi = facons(contenu, e, { ...o, moment: 'dejeuner' }).map(x => ({ x, prix: prixSeul(e, x) }));
      const soir = facons(contenu, e, { ...o, moment: 'diner' }).map(x => ({ x, prix: prixSeul(e, x) }));
      const c = e.comptes, deja = depasse(c, r);
      for (const a of midi) for (const b of soir) {
        const f = a.x.f, g = b.x.f;
        if (f === g) continue;
        const p = a.x.apports, q = b.x.apports;
        let cout = e.cout + a.prix + b.prix + PRIX.quota * (total3(r, c.oeufs + p.oeufs + q.oeufs, c.soja + p.soja + q.soja, c.fromage + p.fromage + q.fromage) - deja);
        if (f.recette.base === g.recette.base || (p.soja && q.soja)) cout += PRIX.meme_base;
        if (tropRiche(f, g, offre.leger, besoin)) cout += PRIX.trop_riche;
        if (a.x.parts >= 3 && b.x.parts >= 3) cout += PRIX.second_lot;
        const suite = manquera({ oeufs: c.oeufs + p.oeufs + q.oeufs, soja: c.soja + p.soja + q.soja, fromage: c.fromage + p.fromage + q.fromage }, r, 6 - rangDansSemaine(d));
        suivants.push({ e, choix: [a.x, b.x], cout, estime: cout + suite });
      }
    }
    suivants.sort((a, b) => a.estime - b.estime);
    // au premier jour, garder plus de choix : ils sont départagés par la suite et par les calories
    const gardes = n ? suivants.slice(0, LARGEUR * 3) : suivants.slice(0, LARGEUR * 4);
    etats = gardes.map(({ e, choix, cout, estime }) => {
      const s = apres(e, choix, d, semaine.mois, r, cout);
      s.suite = estime - cout;
      if (!n) s.premier = choix;
      if (rangDansSemaine(d) === 6) s.cout += finDeSemaine(s, offre, r);
      return s;
    });
    etats.sort((a, b) => a.cout + a.suite - b.cout - b.suite);
    if (n) {
      // deux chemins qui mènent au même point n'en font qu'un
      const vus = new Set();
      etats = etats.filter(s => {
        const cle = [...s.stock.map(p => `${p.recette}${p.limite}`).sort(), '|', ...[...s.cuisines].sort(), COMPTES.map(k => s.comptes[k].toFixed(1))].join();
        return !vus.has(cle) && vus.add(cle);
      }).slice(0, LARGEUR);
    }
  }
  const vus = new Map();
  for (const e of etats) if (e.premier && !vus.has(e.premier)) vus.set(e.premier, e);
  return [...vus.values()].map(e => ({ choix: e.premier, cout: e.cout }));
}

/* ---------- la journée ---------- */

const DEUX = [0, 1];

/** Les paires petit-déjeuner et collation de la semaine, les moins servies d'abord. */
function petitsRepas(contenu, semaine, mange, type, jour, r) {
  const F = fiches(contenu);
  const recents = mange.filter(m => m.jour >= semaine.lundi && m.jour < jour);
  const prixDe = id => {
    const n = recents.filter(m => m.recette === id).length, hier = recents.some(m => m.recette === id && m.jour === ajouterJours(jour, -1));
    return n + (hier ? 0.5 : 0) + (type === 'travail' && F.get(id).recette.file === 'libre' ? 4 : 0);
  };
  const choix = (cles, genre) => {
    const bons = ids => ids.filter(id => F.has(id) && convient(contenu, F.get(id).recette, semaine.mois, r));
    const prevus = bons(cles), autres = bons(contenu.recettes.filter(x => x.type === genre).map(x => x.id)).filter(id => !cles.includes(id));
    return [...prevus.map(id => ({ id, prix: prixDe(id) })), ...autres.map(id => ({ id, prix: prixDe(id) + PRIX.hors_paquet }))];
  };
  const matin = choix(semaine.paquet.petits_dejeuners, 'petit_dejeuner'), gouter = choix(semaine.paquet.collations, 'collation');
  return matin.flatMap(a => gouter.map(b => ({ matin: a.id, gouter: b.id, prix: a.prix + b.prix }))).sort((a, b) => a.prix - b.prix);
}

const enRepas = (x, moment, jour, mois) => {
  const base = { moment, recette: x.f.recette.id, sans: x.sans };
  if (x.portion) return { ...base, mois: x.portion.mois, portion: x.portion.id, cuisine_le: x.portion.cuisine_le, cuisson: null };
  return { ...base, mois, portion: null, cuisine_le: jour, cuisson: { parts: x.parts, congeler: x.congeler } };
};

const VEILLE = /^La veille/;

/** Les aliments que la semaine type fait déjà acheter. */
function dejaAchete(contenu, semaine) {
  return new Set(recettesDe(semaine.paquet).flatMap(id => quantites(trouver(contenu, id), { mois: semaine.mois }).map(l => l.aliment)));
}

/** Ce soir : les parts à sortir, la boîte du lendemain, les étapes qui demandent une nuit, ce qui manque aux courses. */
function ceSoir(contenu, semaine, type, repas) {
  const prevues = new Set(recettesDe(semaine.paquet)), achete = dejaAchete(contenu, semaine);
  const a_sortir = repas.filter(x => x.portion && x.lieu === 'congelateur').map(x => ({ portion: x.portion, recette: x.recette }));
  const a_preparer = [];
  for (const x of repas) {
    const recette = trouver(contenu, x.recette);
    const etape = x.portion ? null : recette.etapes.find(t => VEILLE.test(t));
    if (etape) a_preparer.push({ quoi: 'veille', moment: x.moment, recette: x.recette, etape });
    if (!x.portion && !prevues.has(x.recette)) {
      const parts = x.cuisson?.parts ?? 1;
      const aliments = quantites(recette, { crans: x.crans ?? 0, mois: x.mois, sans: x.sans }).filter(l => !achete.has(l.aliment)).map(l => ({ aliment: l.aliment, g: l.g * parts }));
      if (aliments.length) a_preparer.push({ quoi: 'acheter', moment: x.moment, recette: x.recette, aliments });
    }
    if (type === 'travail' && x.moment === 'dejeuner') {
      const f = x.crans && recette.feculent;
      if (!x.portion && recette.type === 'plat') a_preparer.push({ quoi: 'cuisiner', moment: x.moment, recette: x.recette });
      a_preparer.push({ quoi: 'boite', moment: x.moment, recette: x.recette, feculent: f ? { aliment: f.aliment, g: f.g_par_cran * x.crans } : null });
    }
  }
  return { a_sortir, a_preparer };
}

const complet = (contenu, journee, repas, semaine) => {
  const total = additionner(repas.map(x => x.valeurs));
  return { ...journee, repas, total, ecart_kcal: total.kcal - journee.besoins.cible, ...ceSoir(contenu, semaine, journee.type, repas) };
};

/**
 * Les 4 repas d'un jour, décidés la veille.
 * type : 'travail' ou 'libre' ; sans réponse, une journée travaillée.
 * stock : les parts cuites (stock.js). mange : les repas notés depuis lundi au moins, `{jour, ...repas}`.
 * Chaque repas : {moment, recette, mois, portion, lieu, cuisine_le, cuisson: {parts, congeler} | null, crans, ajouts, sans, valeurs}.
 */
export function prevoirJournee(contenu, { jour, type = null, stock = [], mange = [], reglages = {}, besoins = null }) {
  const t = type ?? 'travail', r = reglagesRepas(contenu, reglages);
  const b = besoins ?? calculerBesoins(contenu.profil, sportMoyen(contenu, contenu.profil));
  const semaine = semainePermise(contenu, semaineRepas(contenu, jour), r), F = fiches(contenu);
  const { comptes } = depart(contenu, stock, mange, jour, semaine.lundi);
  const petits = petitsRepas(contenu, semaine, mange, t, jour, r);
  let mieux = null;
  for (const { choix, cout } of prevoir(contenu, { jour, type: t, stock, mange, r, b })) {
    if (mieux && cout >= mieux.cout) break;
    const deux = DEUX.reduce((c, i) => ajouter(c, choix[i].apports), { ...comptes });
    for (const p of petits) {
      if (mieux && cout + p.prix >= mieux.cout) break;
      const tous = ajouter(ajouter({ ...deux }, F.get(p.matin).apports), F.get(p.gouter).apports);
      const quota = PRIX.quota * (depasse(tous, r) - depasse(deux, r)) + 2 * (tous.fromage - deux.fromage);
      const liste = [
        { moment: 'petit_dejeuner', recette: p.matin, mois: semaine.mois, portion: null, cuisine_le: jour, cuisson: null },
        enRepas(choix[0], 'dejeuner', jour, semaine.mois),
        { moment: 'collation', recette: p.gouter, mois: semaine.mois, portion: null, cuisine_le: jour, cuisson: null },
        enRepas(choix[1], 'diner', jour, semaine.mois),
      ];
      const regle = regler(contenu, liste, b, semaine.mois);
      const rate = regle.atteint ? 0 : 100 + Math.abs(regle.ecart_kcal) / 10 + 5 * Math.max(0, b.proteines_min - regle.total.proteines);
      const total = cout + p.prix + quota + rate;
      if (!mieux || total < mieux.cout) mieux = { cout: total, regle };
    }
  }
  if (!mieux) throw new Error('aucun repas possible avec ces réglages');
  const lieux = new Map(stock.map(p => [p.id, p.lieu]));
  const repas = mieux.regle.repas.map(x => ({ ...x, lieu: x.portion ? lieux.get(x.portion) : null }));
  const { paquet: _, lundi: __, ...place } = semaine;
  return complet(contenu, { jour, type: t, ...place, besoins: b, atteint: mieux.regle.atteint, fete: feteDu(contenu, jour) }, repas, semaine);
}

/** La journée avec un repas remplacé. Les autres ne bougent pas. */
export const avecRepas = (contenu, journee, nouveau, reglages = {}) =>
  complet(contenu, journee, journee.repas.map(x => (x.moment === nouveau.moment ? nouveau : x)), semainePermise(contenu, semaineRepas(contenu, journee.jour), reglages));

/**
 * Un repas prévu est mangé : la part quitte le stock, ou la cuisson y entre et l'assiette en sort.
 * Rend {stock, mange}. Une cuisson déjà enregistrée ce jour-là n'est pas comptée deux fois.
 */
export function noter(contenu, { stock, mange }, jour, repas) {
  let s = stock;
  if (repas.portion) { if (s.some(p => p.id === repas.portion)) s = manger(s, repas.portion); }
  else if (repas.cuisson) {
    const faite = () => s.find(p => p.recette === repas.recette && p.cuisine_le === jour);
    if (!faite()) s = cuisiner(s, trouver(contenu, repas.recette), jour, { ...repas.cuisson, mois: repas.mois });
    s = manger(s, faite());
  }
  return { stock: s, mange: [...mange.filter(m => m.jour !== jour || m.moment !== repas.moment), { jour, ...repas }] };
}

/** La situation une fois la journée finie comme prévu : à donner à `prevoirJournee` pour le lendemain, dès l'après-midi. */
export const apresJournee = (contenu, situation, journee) => journee.repas
  .filter(x => !situation.mange.some(m => m.jour === journee.jour && m.moment === x.moment))
  .reduce((s, x) => noter(contenu, s, journee.jour, x), situation);

/* ---------- changer un repas ---------- */

const TOLERANCE = 0.1, PROPOSITIONS = 5;
const LAITAGES_G = [0, 50, 100, 150, 200], PARTS_COLLATION = [1, 0.9, 0.8, 0.7, 0.6, 1.1, 1.2];

/** Les quantités d'une recette qui s'approchent le plus des calories et des protéines du repas remplacé ; null si c'est trop loin. */
function ajuster(contenu, recette, mois, vise) {
  const essais = [];
  const parts = recette.type === 'collation' ? PARTS_COLLATION : [1];
  const crans = !recette.feculent ? [null] : recette.feculent.dans_le_plat ? [CRANS_FICHE] : [1, 2, 3, 4];
  const pains = recette.feculent?.dans_le_plat && contenu.aliments[PAIN.aliment] ? [0, 1, 2] : [0];
  const coques = recette.ingredients.map(i => alimentDuMois(i, mois)).filter(c => estOleagineux(contenu, c));
  const noix = recette.type === 'collation' && contenu.aliments[NOIX.aliment] ? [0, 1] : [0];
  for (const part of parts) for (const x of noix) for (const c of crans) for (const p of pains) for (const g of contenu.aliments[LAITAGE.aliment] ? LAITAGES_G : [0]) for (const sans of coques.length ? [[], coques] : [[]]) {
    const ajouts = [...(p ? [{ ...PAIN, g: PAIN.g * p }] : []), ...(g ? [{ ...LAITAGE, g }] : []), ...(x ? [NOIX] : [])];
    essais.push({ crans: c, part, ajouts, sans, ecarts: ajouts.length + (part !== 1) + (sans.length > 0) });
  }
  let mieux = null;
  for (const o of essais) {
    let kcal = 0, prot = 0;
    for (const l of quantites(recette, { ...o, crans: o.crans ?? 0, mois })) { const a = contenu.aliments[l.aliment]; kcal += (a.kcal ?? 0) * l.g / 100; prot += (a.proteines ?? 0) * l.g / 100; }
    const dk = Math.abs(kcal / vise.kcal - 1), dp = Math.abs(prot / vise.proteines - 1);
    if (dk > TOLERANCE || dp > TOLERANCE) continue;
    const cout = o.ecarts + 5 * (dk + dp);
    if (!mieux || cout < mieux.cout) mieux = { cout, crans: o.crans, part: o.part, ajouts: o.ajouts, sans: o.sans };
  }
  return mieux;
}

/**
 * De 3 à 5 repas à la place d'un autre, à 10 % près en calories et en protéines, du plus simple au plus loin du plan.
 * repas : le moment, ou le repas. placard : [{id: aliment, en_stock}].
 * Chaque proposition a la forme d'un repas, avec en plus `a_racheter: [{aliment, g}]` ; `avecRepas` la met dans la journée.
 */
export function remplacer(contenu, journee, repas, { stock = [], mange = [], reglages = {}, placard = [] } = {}) {
  const moment = typeof repas === 'string' ? repas : repas.moment;
  const actuel = journee.repas.find(x => x.moment === moment);
  const r = reglagesRepas(contenu, reglages), F = fiches(contenu);
  const semaine = semainePermise(contenu, semaineRepas(contenu, journee.jour), r), principal = PRINCIPAUX.includes(moment);
  const autres = journee.repas.filter(x => x.moment !== moment);
  const bases = new Set(principal ? autres.filter(x => PRINCIPAUX.includes(x.moment)).map(x => F.get(x.recette)?.recette.base) : []);
  const comptes = autres.reduce((c, x) => (F.has(x.recette) ? ajouter(c, apports(contenu, F.get(x.recette).recette, x.sans)) : c), depart(contenu, stock, mange, journee.jour, semaine.lundi).comptes);
  const avant = depasse(comptes, r);
  const aEmporter = journee.type === 'travail' && moment === 'dejeuner', soirDeTravail = journee.type === 'travail' && moment === 'diner';
  const achete = dejaAchete(contenu, semaine), chez = new Map(placard.map(p => [p.id, p.en_stock]));

  const candidats = [];
  const examiner = (f, portion) => {
    const { recette } = f, mois = portion?.mois ?? semaine.mois;
    if (recette.id === actuel.recette || autres.some(x => x.recette === recette.id) || bases.has(recette.base)) return;
    if (aEmporter && !emportable(recette, r)) return;
    if (portion && recette.ingredients.some(i => r.sans.includes(alimentDuMois(i, mois)))) return;
    if (soirDeTravail && !portion && recette.actif_min > 30) return;
    if (depasse(ajouter({ ...comptes }, f.apports), r) > avant + 1e-9) return;
    const o = ajuster(contenu, recette, mois, actuel.valeurs);
    if (!o) return;
    const { cout, ...reglage } = o;
    const lignes = quantites(recette, { ...reglage, crans: reglage.crans ?? 0, mois });
    const a_racheter = lignes.filter(l => !(portion && l.role === 'ingredient'))
      .filter(l => { const la = chez.get(l.aliment); return la === undefined ? !achete.has(l.aliment) : !la; })
      .map(l => ({ aliment: l.aliment, g: l.g }));
    const longueur = portion ? 0 : recette.actif_min / 10 + (soirDeTravail ? recette.total_min / 60 : 0);
    candidats.push({
      prix: cout + a_racheter.length + longueur - (portion ? 5 : 0),
      proposition: {
        moment, recette: recette.id, mois, portion: portion?.id ?? null, lieu: portion?.lieu ?? null, cuisine_le: portion?.cuisine_le ?? journee.jour,
        cuisson: portion || !principal ? null : { parts: 1, congeler: 0 }, ...reglage,
        valeurs: { ...valeurs(contenu, recette, { ...reglage, crans: reglage.crans ?? 0, mois }) }, a_racheter,
      },
    });
  };
  const types = principal ? ['plat', 'placard', 'fete'] : [moment];
  const prises = new Set(autres.map(x => x.portion).filter(Boolean));
  if (principal) for (const p of partsPretes(stock.filter(x => !prises.has(x.id)), journee.jour)) if (F.has(p.recette)) examiner(F.get(p.recette), p);
  for (const f of F.values()) if (types.includes(f.recette.type) && (!principal || f.recette.feculent) && convient(contenu, f.recette, semaine.mois, r)) examiner(f, null);

  candidats.sort((a, b) => a.prix - b.prix);
  const vues = new Set(), propositions = [];
  for (const { proposition } of candidats) {
    if (vues.has(proposition.recette)) continue;
    vues.add(proposition.recette);
    propositions.push(proposition);
    if (propositions.length === PROPOSITIONS) break;
  }
  return propositions;
}
