// Choisir soi-même un repas : ce qui peut se manger ce jour-là, et ce que devient la journée avec chaque plat.
// Le plat se choisit ; les quantités de la journée se règlent toutes seules pour rester sur la cible.

import { additionner, alimentDuMois, PRINCIPAUX, quantites, regler, TOLERANCE, trouver } from './energie.js';
import { ajouter, apports, complet, convient, dejaAchete, depart, emportable, fiches, partsPretes, reglagesRepas, semainePermise, semaineRepas } from './repas.js';
import { A_CONGELER } from './stock.js';

export const NIVEAUX = ['bon', 'moyen', 'non'];
const LONGUE_MIN = 30;                 // minutes actives, un soir de travail
const ECART_FORT = 200;                // kcal
const SOUVENT = 3;                     // fois dans la semaine

const pire = raisons => NIVEAUX[Math.max(0, ...raisons.map(r => NIVEAUX.indexOf(r.niveau)))];
const situer = (contenu, journee, reglages) => {
  const r = reglagesRepas(contenu, reglages);
  return { r, semaine: semainePermise(contenu, semaineRepas(contenu, journee.jour), r), F: fiches(contenu) };
};
/** Un repas noté compte pour ce qui a été mangé ; les autres pour ce qui est prévu. */
const manges = (journee, notes) => journee.repas.map(x => notes[x.moment] ?? x);

/**
 * La journée est-elle cohérente ? Rend {niveau, raisons: [{quoi, niveau, moments?, …}], total, semaine: {oeufs, soja, fromage}, limites}.
 * notes : les repas déjà notés ce jour-là, par moment. mange : les repas des jours d'avant.
 */
export function avisJournee(contenu, journee, { stock = [], mange = [], reglages = {}, notes = {} } = {}) {
  const { r, semaine, F } = situer(contenu, journee, reglages), b = journee.besoins, raisons = [];
  const dire = (quoi, niveau, plus = {}) => raisons.push({ quoi, niveau, ...plus });
  const vrais = manges(journee, notes), total = additionner(vrais.map(x => x.valeurs));

  // un repas dehors est estimé : l'avis reste mesuré, et des protéines inconnues ne sont pas des protéines qui manquent
  const estime = vrais.some(x => x.dehors), fort = estime ? 'moyen' : 'non';
  const ecart = total.kcal - b.cible;
  if (Math.abs(ecart) > TOLERANCE + 1e-6) dire(ecart > 0 ? 'trop' : 'peu', Math.abs(ecart) > ECART_FORT ? fort : 'moyen', { kcal: Math.round(ecart) });
  if (total.proteines < b.proteines_min - 1e-6 && !vrais.some(x => x.dehors && x.valeurs.proteines == null)) dire('proteines', total.proteines < 0.9 * b.proteines_min ? fort : 'moyen', { g: Math.ceil(b.proteines_min - total.proteines) });

  const avant = depart(contenu, stock, mange, journee.jour, semaine.lundi);
  const du_jour = vrais.reduce((c, x) => (F.has(x.recette) ? ajouter(c, apports(contenu, F.get(x.recette).recette, x.sans)) : c), { legumes_secs: 0, oeufs: 0, soja: 0, fromage: 0 });
  const comptes = ajouter({ ...avant.comptes }, du_jour), limites = { oeufs: r.oeufs_max, soja: r.soja_max, fromage: r.fromage_max };
  for (const [quoi, max] of Object.entries(limites)) {
    if (!du_jour[quoi] || comptes[quoi] <= max + 0.01) continue;
    const moments = vrais.filter(x => F.has(x.recette) && apports(contenu, F.get(x.recette).recette, x.sans)[quoi]).map(x => x.moment);
    dire(quoi, quoi === 'fromage' ? 'moyen' : 'non', { moments, compte: comptes[quoi], max });
  }

  const de = m => vrais.find(x => x.moment === m), fiche = x => F.get(x?.recette)?.recette;
  const [midi, soir] = PRINCIPAUX.map(m => fiche(de(m)));
  if (midi && soir && midi.id === soir.id) dire('meme_plat', 'moyen', { moments: PRINCIPAUX });
  else if (midi && soir && midi.base === soir.base) dire('meme_base', 'moyen', { moments: PRINCIPAUX, base: midi.base });
  for (const m of PRINCIPAUX) {
    const x = de(m), recette = fiche(x);
    if (!recette || notes[m]) continue;
    if (!x.portion && avant.hier.has(recette.id)) dire('hier', 'moyen', { moments: [m] });
    else if (!x.portion && (avant.fois.get(recette.id) ?? 0) >= SOUVENT) dire('souvent', 'moyen', { moments: [m] });
    if (journee.type !== 'travail') continue;
    if (m === 'dejeuner' && !emportable(recette, r)) dire('emporter', 'non', { moments: [m] });
    if (m === 'diner' && !x.portion && recette.actif_min > LONGUE_MIN) dire('longue', 'moyen', { moments: [m], min: recette.actif_min });
  }
  return { niveau: pire(raisons), raisons, total, estime, semaine: { oeufs: comptes.oeufs, soja: comptes.soja, fromage: comptes.fromage }, limites };
}

/** La journée avec un plat choisi : les quantités des repas pas encore mangés sont réglées à nouveau. */
export function choisir(contenu, journee, repas, { reglages = {}, notes = {} } = {}) {
  const { semaine } = situer(contenu, journee, reglages), b = journee.besoins;
  const nouveaux = journee.repas.map(x => (x.moment === repas.moment ? repas : x));
  const deja = additionner(nouveaux.filter(x => notes[x.moment]).map(x => notes[x.moment].valeurs));
  const libres = nouveaux.filter(x => !notes[x.moment]).map(({ part, crans, ajouts, valeurs, a_racheter, sans = [], ...x }) => ({
    // seul le fromage du service reste retiré ; le réglage décide du reste
    ...x, sans: sans.filter(c => trouver(contenu, x.recette).ingredients.some(i => i.au_service && i.aliment === c)),
  }));
  const reste = { ...b, cible: b.cible - deja.kcal, proteines: b.proteines - deja.proteines, proteines_min: b.proteines_min - deja.proteines };
  const regle = regler(contenu, libres, reste, semaine.mois);
  return { ...complet(contenu, journee, nouveaux.map(x => regle.repas.find(y => y.moment === x.moment) ?? x), semaine), atteint: regle.atteint };
}

/**
 * Tout ce qui peut se manger à ce moment, du plus cohérent au moins cohérent ; à égalité, ce qui est prêt et déjà acheté passe devant.
 * Chaque option : {recette, repas, journee, choisie, niveau, raisons, a_racheter, prevue}. seule : ne regarder qu'une recette.
 */
export function options(contenu, journee, moment, { stock = [], mange = [], reglages = {}, placard = [], notes = {}, seule = null } = {}) {
  const { r, semaine, F } = situer(contenu, journee, reglages), principal = PRINCIPAUX.includes(moment);
  const actuel = journee.repas.find(x => x.moment === moment);
  const types = principal ? ['plat', 'placard', 'fete'] : [moment];
  const prises = new Set(journee.repas.filter(x => x.moment !== moment).map(x => x.portion).filter(Boolean));
  const { cuisines, comptes } = depart(contenu, stock, mange, journee.jour, semaine.lundi);
  const achete = dejaAchete(contenu, semaine), chez = new Map(placard.map(p => [p.id, p.en_stock]));
  const p = semaine.paquet, lots = [p.lot_a, p.lot_b];
  const prevues = new Set([...lots, ...p.rapides, p.libre, ...p.petits_dejeuners, ...p.collations]);

  const parts = new Map();
  if (principal) for (const x of partsPretes(stock.filter(y => !prises.has(y.id)), journee.jour)) {
    if (!parts.has(x.recette) || x.lieu === 'frigo') parts.set(x.recette, x);
  }
  const liste = [];
  for (const { recette, sobre } of F.values()) {
    if (seule && recette.id !== seule) continue;
    if (!types.includes(recette.type)) continue;
    const portion = parts.get(recette.id) ?? null, mois = portion?.mois ?? semaine.mois;
    if (portion ? recette.ingredients.some(i => !i.au_service && r.sans.includes(alimentDuMois(i, mois))) : !convient(contenu, recette, mois, r)) continue;
    const choisie = recette.id === actuel.recette;
    const lot = lots.includes(recette.id) && !cuisines.has(recette.id);
    const congeler = lot && r.cuisine.congelateur ? A_CONGELER : 0;
    const base = { moment, recette: recette.id, mois, sans: [], portion: portion?.id ?? null, lieu: portion?.lieu ?? null, cuisine_le: portion?.cuisine_le ?? journee.jour,
      cuisson: portion || !principal ? null : { parts: lot ? (congeler ? 4 : 3) : 1, congeler } };
    // sans le fromage du service si la semaine en a déjà assez, ou s'il est refusé
    if (sobre && (sobre.sans.some(c => r.sans.includes(c)) || comptes.fromage + apports(contenu, recette).fromage > r.fromage_max + 0.01)) base.sans = sobre.sans;
    const nouvelle = choisie ? journee : choisir(contenu, journee, base, { reglages, notes });
    const repas = nouvelle.repas.find(x => x.moment === moment);
    const avis = avisJournee(contenu, nouvelle, { stock, mange, reglages, notes });
    const raisons = avis.raisons.filter(x => !x.moments || x.moments.includes(moment));
    const a_racheter = quantites(recette, { crans: repas.crans ?? 0, mois, ajouts: repas.ajouts, sans: repas.sans }).filter(l => !(repas.portion && l.role === 'ingredient'))
      .filter(l => { const la = chez.get(l.aliment); return la === undefined ? !achete.has(l.aliment) : !la; })
      .map(l => ({ aliment: l.aliment, g: l.g }));
    liste.push({ recette, repas, journee: nouvelle, choisie, niveau: pire(raisons), raisons, a_racheter, prevue: prevues.has(recette.id) });
  }
  const rang = o => NIVEAUX.indexOf(o.niveau) * 1000 - (o.repas.portion ? 100 : 0) - (o.prevue ? 30 : 0) + 5 * o.a_racheter.length + (o.repas.portion ? 0 : o.recette.actif_min / 10);
  return liste.sort((a, b) => rang(a) - rang(b) || a.recette.id.localeCompare(b.recette.id));
}

/** Le remplacement qui rend la journée cohérente, ou au moins meilleure ; null si rien ne l'améliore. */
export function corriger(contenu, journee, situation = {}) {
  const { notes = {} } = situation, actuel = avisJournee(contenu, journee, situation);
  if (actuel.niveau === 'bon') return null;
  const vises = new Set(actuel.raisons.flatMap(x => x.moments ?? []));
  const moments = journee.repas.map(x => x.moment).filter(m => !notes[m]).sort((a, b) => vises.has(b) - vises.has(a));
  const poids = a => a.raisons.reduce((t, x) => t + NIVEAUX.indexOf(x.niveau), 0);
  let mieux = null;
  for (const m of moments) for (const o of options(contenu, journee, m, situation)) {
    if (o.choisie) continue;
    const avis = avisJournee(contenu, o.journee, situation), p = poids(avis);
    if (p < (mieux?.p ?? poids(actuel))) mieux = { p, option: o };
    if (!p) return o;
  }
  return mieux?.option ?? null;
}
