// Les repas vus de la base : la situation d'un jour, le menu prévu, ce qui est noté, le stock.

import * as base from './base.js';
import { aujourdhui } from './carnet.js';
import { contenuActuel } from './contenu.js';
import { ajouterJours, lundiDe } from '../moteur/dates.js';
import { sportMoyen, trouver } from '../moteur/energie.js';
import { rejouer } from '../moteur/etat.js';
import { besoinsSuivis } from '../moteur/objectif.js';
import { apresJournee, avecRepas, prevoirJournee, remplacer, semaineRepas } from '../moteur/repas.js';
import { cuisiner, sortir } from '../moteur/stock.js';
import { annuler, noterEntree, partsManquantes } from '../moteur/saisie.js';

/** sans_fromage : réglage de présure le plus strict. */
export const reglagesDe = async () => ({ sans_chiffres: false, sans_fromage: false, legumes_doux: true, ...await base.reglage('repas') });
export const garderReglages = async champs => base.regler('repas', { ...await reglagesDe(), ...champs });

/** Les réglages que lit le moteur. Les valeurs absentes viennent du profil. */
function pourMoteur(contenu, r) {
  const sans = r.sans_fromage ? Object.entries(contenu.aliments).filter(([, a]) => a.famille === 'fromage').map(([c]) => c) : [];
  return { oeufs_max: r.oeufs_max, soja_max: r.soja_max, legumes_doux: r.legumes_doux, cuisine: r.cuisine, sans };
}

/** null : le contenu n'a pas de recettes. */
export async function situationRepas() {
  const contenu = await contenuActuel();
  if (!contenu?.recettes?.length) return null;
  const jour = aujourdhui();
  const reglages = await reglagesDe();
  const journal = await base.lireJournal();
  const { semaine } = rejouer(contenu, journal, jour);
  const journees = await base.tout('journees');
  return {
    contenu, reglages, jour, journees,
    moteur: pourMoteur(contenu, reglages),
    // l'objectif accepté et les limites viennent des mesures, jamais d'un réglage
    besoins: besoinsSuivis(contenu.profil, sportMoyen(contenu, contenu.profil, semaine), { mesures: await base.tout('mesures'), jour }),
    stock: await base.tout('stock'),
    placard: await base.tout('placard'),
    mange: journees.filter(j => j.id >= ajouterJours(lundiDe(jour), -7)).flatMap(j => Object.values(j.mange ?? {})),
  };
}

export const entreesDe = (s, jour) => s.journees.find(j => j.id === jour)?.mange ?? {};
const journeeDe = (s, jour) => s.journees.find(j => j.id === jour);

/** Écrit sur la journée sans effacer ce qu'un autre geste y a posé. */
export async function majJournee(jour, champs) {
  const actuelle = await base.lire('journees', jour);
  return base.ecrire('journees', { ...actuelle, ...champs, id: jour, jour });
}

const cle = (s, type) => JSON.stringify([type, s.contenu.version, s.moteur, Math.round(s.besoins.cible)]);

/**
 * Le menu d'un jour : celui qui est gardé s'il tient encore, sinon un nouveau. Il n'est pas enregistré ici.
 * type : sans réponse, une journée travaillée.
 */
export async function menuDe(s, jour, type = journeeDe(s, jour)?.type ?? 'travail') {
  const gardee = journeeDe(s, jour)?.menu, notes = Object.values(entreesDe(s, jour));
  const situation = await avantDe(s, jour);
  if (gardee && (notes.length || (gardee.cle === cle(s, type) && !partsManquantes(gardee, situation.stock, notes)))) return gardee;
  const menu = prevoirJournee(s.contenu, { jour, type, stock: situation.stock, mange: situation.mange, reglages: s.moteur, besoins: s.besoins });
  return { ...menu, cle: cle(s, type) };
}

/** Le stock et ce qui est mangé à l'aube d'un jour : pour demain, la journée en cours est finie comme prévu. */
async function avantDe(s, jour) {
  let situation = { stock: s.stock, mange: s.mange.filter(m => m.jour !== jour) };
  if (jour > s.jour) situation = apresJournee(s.contenu, situation, await menuDe(s, s.jour));
  return situation;
}

/** Le menu du jour, enregistré : ce qui est affiché ne change plus d'une ouverture à l'autre. */
export async function menuDuJour(s) {
  const menu = await menuDe(s, s.jour);
  if (journeeDe(s, s.jour)?.menu !== menu) {
    const j = await majJournee(s.jour, { menu });
    s.journees = [...s.journees.filter(x => x.id !== s.jour), j];
  }
  return menu;
}

/** Les repas qui peuvent prendre la place d'un autre. */
export async function propositions(s, menu, moment) {
  const situation = await avantDe(s, menu.jour);
  return remplacer(s.contenu, menu, moment, { ...situation, reglages: s.moteur, placard: s.placard });
}
export const remplacerDans = (s, menu, proposition) => ({ ...avecRepas(s.contenu, menu, proposition), cle: menu.cle });

async function ecrireStock(ancien, nouveau) {
  const avant = new Map(ancien.map(p => [p.id, p])), ids = new Set(nouveau.map(p => p.id));
  for (const id of avant.keys()) if (!ids.has(id)) await base.supprimer('stock', id);
  for (const p of nouveau) if (avant.get(p.id) !== p) await base.ecrire('stock', p);
}

/** Note un repas (prévu ou non). Une saisie déjà là est d'abord défaite. */
export async function noterRepas(jour, repas) {
  const s = await situationRepas();
  const actuel = entreesDe(s, jour)[repas.moment];
  const stock = actuel ? annuler(s.stock, actuel) : s.stock;
  const { avant: _, jour: __, ...propre } = repas;
  const n = noterEntree(s.contenu, { stock, mange: s.mange.filter(m => m.jour !== jour || m.moment !== repas.moment) }, jour, propre);
  await ecrireStock(s.stock, n.stock);
  await majJournee(jour, { mange: { ...entreesDe(s, jour), [repas.moment]: n.entree } });
}

export async function annulerRepas(jour, moment) {
  const s = await situationRepas();
  const entree = entreesDe(s, jour)[moment];
  if (!entree) return;
  await ecrireStock(s.stock, annuler(s.stock, entree));
  const { [moment]: _, ...reste } = entreesDe(s, jour);
  await majJournee(jour, { mange: reste });
}

/** Un lot cuisiné hors du menu. */
export async function cuisinerLot(s, id) {
  const recette = trouver(s.contenu, id);
  await ecrireStock(s.stock, cuisiner(s.stock, recette, s.jour, { mois: semaineRepas(s.contenu, s.jour).mois }));
}

export async function sortirParts(jour, parts) {
  const stock = await base.tout('stock');
  await ecrireStock(stock, parts.reduce((t, p) => sortir(t, p, jour), stock));
}

export const retirerPart = id => base.supprimer('stock', id);
