// Les repas vus de la base : la situation d'un jour, le menu prévu, ce qui est noté, le stock.

import * as base from './base.js';
import { aujourdhui } from './carnet.js';
import { contenuActuel } from './contenu.js';
import { ajouterJours, lundiDe } from '../moteur/dates.js';
import { sportDuJour, sportMoyen, TOLERANCE, trouver } from '../moteur/energie.js';
import { rejouer } from '../moteur/etat.js';
import { besoinsSuivis } from '../moteur/objectif.js';
import { avisJournee, corriger, options } from '../moteur/choix.js';
import { apresJournee, prevoirJournee, semaineRepas } from '../moteur/repas.js';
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

/** Un contenu d'avant les repas, ou d'avant le plan de l'année, laisse marcher les séances. */
export const aDesRepas = contenu => !!(contenu?.recettes?.length && contenu.aliments && contenu.annee && contenu.sport);

/** null : le contenu n'a pas de quoi prévoir les repas. */
export async function situationRepas() {
  const contenu = await contenuActuel();
  if (!aDesRepas(contenu)) return null;
  const jour = aujourdhui();
  const reglages = await reglagesDe();
  const journal = await base.lireJournal();
  const { semaine } = rejouer(contenu, journal, jour);
  const journees = await base.tout('journees');
  return {
    contenu, reglages, jour, journees,
    moteur: pourMoteur(contenu, reglages),
    // l'objectif accepté et les limites viennent des mesures, jamais d'un réglage
    besoins: besoinsSuivis(contenu.profil, sportMoyen(contenu, contenu.profil, semaine), {
      mesures: await base.tout('mesures'), jour, sport_du_jour: sportDuJour(contenu, contenu.profil, semaine),
    }),
    stock: await base.tout('stock'),
    placard: await base.tout('placard'),
    courses: await base.tout('courses'),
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

const cle = (s, type) => JSON.stringify([type, s.contenu.version, s.moteur]);
/** Quelques kcal de différence, quand la phase de sport change, ne défont pas ce qui a été préparé la veille. */
const memeCible = (s, menu) => Math.abs(menu.besoins.cible - s.besoins.cible) <= TOLERANCE;

/**
 * Le menu d'un jour : celui qui est gardé s'il tient encore, sinon un nouveau, avec les plats choisis pour ce jour.
 * Il n'est pas enregistré ici. type : sans réponse, une journée travaillée.
 */
export async function menuDe(s, jour, type = typeDe(s, jour)) {
  const gardee = journeeDe(s, jour)?.menu, notes = Object.values(entreesDe(s, jour));
  const situation = await avantDe(s, jour);
  if (gardee && (notes.length || (gardee.cle === cle(s, type) && memeCible(s, gardee) && !partsManquantes(gardee, situation.stock, notes)))) return gardee;
  let menu = prevoirJournee(s.contenu, { jour, type, stock: situation.stock, mange: situation.mange, reglages: s.moteur, besoins: s.besoins });
  for (const [moment, recette] of Object.entries(journeeDe(s, jour)?.choix ?? {})) {
    const o = options(s.contenu, menu, moment, { ...await pourChoisir(s, jour), seule: recette })[0];
    if (o) menu = o.journee;
  }
  return { ...menu, cle: cle(s, type) };
}
/** Travaillée ou libre : la réponse du soir, sinon ce qui a été dit d'avance dans les repas. */
export const typeDe = (s, jour) => journeeDe(s, jour)?.type ?? journeeDe(s, jour)?.type_prevu ?? 'travail';

/** Le stock et ce qui est mangé à l'aube d'un jour : les jours d'ici là sont finis comme prévu. */
function avantDe(s, jour) {
  if (jour <= s.jour) return { stock: s.stock, mange: s.mange.filter(m => m.jour !== jour) };
  s.aubes ??= new Map();
  if (!s.aubes.has(jour)) {
    s.aubes.set(jour, (async () => {
      const veille = ajouterJours(jour, -1);
      const situation = veille === s.jour ? { stock: s.stock, mange: s.mange } : await avantDe(s, veille);
      return apresJournee(s.contenu, situation, await menuDe(s, veille));
    })());
  }
  return s.aubes.get(jour);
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

const pourChoisir = async (s, jour) => ({ ...await avantDe(s, jour), reglages: s.moteur, placard: [...[...achetes(s, jour)].map(id => ({ id, en_stock: true })), ...s.placard], notes: entreesDe(s, jour) });

/** Les plats possibles à un moment, l'avis sur la journée, et le changement qui la rend cohérente. */
export const optionsDe = async (s, menu, moment) => options(s.contenu, menu, moment, await pourChoisir(s, menu.jour));
export const avisDe = async (s, menu) => avisJournee(s.contenu, menu, await pourChoisir(s, menu.jour));
export const corrigerMenu = async (s, menu) => corriger(s.contenu, menu, await pourChoisir(s, menu.jour));

/** Garde le plat choisi pour un jour : il reste choisi même si le reste du menu est refait. */
export async function garderChoix(s, option) {
  const { jour, cle: _, ...menu } = option.journee, { moment, recette } = option.repas;
  const avant = journeeDe(s, jour) ?? await base.lire('journees', jour);
  return garderJour(s, jour, { menu: { ...menu, jour, cle: cle(s, menu.type) }, choix: { ...avant?.choix, [moment]: recette } });
}
/** Les repas encore à manger de plusieurs jours, tels qu'ils sont prévus ou choisis : la matière des courses. */
export async function repasPrevus(s, jours) {
  const liste = [];
  for (const jour of jours) {
    const menu = await (jour === s.jour ? menuDuJour(s) : menuDe(s, jour)), notes = entreesDe(s, jour);
    liste.push({ jour, repas: menu.repas.filter(x => !notes[x.moment]) });
  }
  return liste;
}

export const cleCourse = (lundi, aliment) => `${lundi}_${aliment}`;
/** Coché, et en quantité suffisante : un plat ajouté après les courses fait revenir l'article. */
export function estAchete(s, lundi, aliment, besoin_g = 0) {
  const x = s.courses.find(c => c.id === cleCourse(lundi, aliment));
  return !!x?.coche && (x.g == null || besoin_g <= x.g + 1);
}
/** Les aliments cochés dans les courses de la semaine d'un jour. */
export const achetes = (s, jour) => new Set(s.courses.filter(x => x.coche && x.id.startsWith(`${lundiDe(jour)}_`)).map(x => x.id.slice(11)));

/** Laisse à nouveau l'app composer ce jour, ou change son genre (travaillé ou libre). */
export const refaireJour = (s, jour, champs = { choix: null }) => garderJour(s, jour, { menu: null, ...champs });

async function garderJour(s, jour, champs) {
  const j = await majJournee(jour, champs);
  s.journees = [...s.journees.filter(x => x.id !== jour), j];
  s.aubes = null;                      // les jours suivants en dépendent
}

/** Ce qui change dans le stock, à écrire d'un bloc avec le reste du geste. */
function gestesStock(ancien, nouveau) {
  const avant = new Map(ancien.map(p => [p.id, p])), ids = new Set(nouveau.map(p => p.id));
  return [...[...avant.keys()].filter(id => !ids.has(id)).map(id => ['stock', null, id]), ...nouveau.filter(p => avant.get(p.id) !== p).map(p => ['stock', p])];
}

// Chaque geste lit puis écrit : ils passent l'un après l'autre, même si deux appuis se suivent de près.
let file = Promise.resolve();
const aLaSuite = tache => (...args) => {
  const resultat = file.then(() => tache(...args));
  file = resultat.catch(() => {});
  return resultat;
};

const ecrireMange = async (s, jour, stock, mange) =>
  base.ecrireEnsemble([...gestesStock(s.stock, stock), ['journees', { ...await base.lire('journees', jour), id: jour, jour, mange }]]);

/** Note un repas (prévu ou non). Une saisie déjà là est d'abord défaite. */
export const noterRepas = aLaSuite(async (jour, repas) => {
  const s = await situationRepas();
  const actuel = entreesDe(s, jour)[repas.moment];
  const stock = actuel ? annuler(s.stock, actuel) : s.stock;
  const { avant: _, jour: __, ...propre } = repas;
  const n = noterEntree(s.contenu, { stock, mange: s.mange.filter(m => m.jour !== jour || m.moment !== repas.moment) }, jour, propre);
  await ecrireMange(s, jour, n.stock, { ...entreesDe(s, jour), [repas.moment]: n.entree });
});

export const annulerRepas = aLaSuite(async (jour, moment) => {
  const s = await situationRepas();
  const { [moment]: entree, ...reste } = entreesDe(s, jour);
  if (entree) await ecrireMange(s, jour, annuler(s.stock, entree), reste);
});

/** Un lot cuisiné hors du menu. */
export const cuisinerLot = aLaSuite(async id => {
  const s = await situationRepas();
  const nouveau = cuisiner(s.stock, trouver(s.contenu, id), s.jour, { mois: semaineRepas(s.contenu, s.jour).mois });
  await base.ecrireEnsemble(gestesStock(s.stock, nouveau));
});

export const sortirParts = aLaSuite(async (jour, parts) => {
  const stock = await base.tout('stock');
  await base.ecrireEnsemble(gestesStock(stock, parts.reduce((t, p) => sortir(t, p, jour), stock)));
});

export const retirerPart = aLaSuite(id => base.supprimer('stock', id));
