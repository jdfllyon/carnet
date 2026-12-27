// Ce que les écrans demandent à la base : la situation du jour, les événements, la séance en cours.

import * as base from './base.js';
import { contenuActuel } from './contenu.js';
import { creerCopie } from './copie.js';
import { jourLocal } from '../moteur/dates.js';
import { rejouer } from '../moteur/etat.js';
import { proposer } from '../moteur/file.js';
import { dateLocale, heureLocale } from '../moteur/horloge.js';
import { clore } from '../moteur/suivi.js';

export const copie = creerCopie({ fetch: (...a) => fetch(...a), base, adresse: location.href });

export const aujourdhui = () => jourLocal(new Date(Date.now()));

/** Les noms des élastiques, du plus léger au plus fort. Il en faut toujours un pour régler une charge. */
export async function nomsElastiques() {
  const noms = await base.reglage('elastiques');
  return noms?.length ? noms : ['léger', 'moyen', 'fort'];
}

/** Après plus de 14 jours sans muscu, il faut dire si une blessure ou une maladie en est la cause. */
export const arretAExpliquer = ({ arret, arretVu, questionnaire, derniereMuscu }) =>
  !!arret && !!questionnaire && arretVu !== arret.depuis && derniereMuscu === arret.depuis;

/** Tout ce qu'il faut pour dessiner un écran, à un jour donné. */
export async function situation(jour = aujourdhui()) {
  const contenu = await contenuActuel();
  const journal = await base.lireJournal();
  const materiel = { ...contenu.profil.materiel, elastique_tour_de_pied: contenu.profil.elastique_tour_de_pied ?? null, ...await base.reglage('materiel') };
  const journee = await base.lire('journees', jour) ?? null;
  return {
    contenu, journal, materiel, jour, journee,
    etat: rejouer(contenu, journal, jour),
    elastiques: await nomsElastiques(),
    explications: await base.reglage('explications') ?? 'auto',
    enCours: journal.seances.find(s => !s.fin) ?? null,
    faites: journal.seances.filter(s => s.fin && s.jour === jour),
  };
}

export const minutesDe = journee => journee?.minutes ?? null;

/** La séance du jour, en tenant compte de celle choisie la veille si elle est encore permise. */
export function proposition(s, minutes = minutesDe(s.journee), place = s.journee?.place) {
  const p = proposer(s.contenu, s.etat, s.jour, { minutes, materiel: s.materiel });
  const voulue = place && minutes !== 0 && p.autres.find(c => c.place === place && c.permise);
  return voulue ? { ...p, choix: voulue, autres: [p.choix, ...p.autres.filter(c => c !== voulue)].filter(c => c.place) } : p;
}

export function evenement(type, champs = {}) {
  const t = Date.now();
  return base.ecrire('evenements', { jour: jourLocal(new Date(t)), heure: heureLocale(t), instant: t, type, ...champs });
}

export function nouvelleSeance(champs) {
  const t = Date.now();
  return base.ecrire('seances', { jour: jourLocal(new Date(t)), heure: heureLocale(t), instant: t, debut: dateLocale(t), ...champs, en_cours: { ...champs.en_cours, vu: t } });
}

export async function terminer(seance, maintenant = Date.now()) {
  const finie = clore(seance, maintenant);
  if (finie) await base.ecrire('seances', finie);
  else await base.supprimer('seances', seance.id);
  return finie;
}

/** Copie en arrière-plan : la séance est déjà en sécurité sur le téléphone. */
export async function copier(signaler) {
  try {
    const r = await copie.envoyer();
    if (r.etat === 'jeton_refuse') signaler('Enregistré sur le téléphone. La copie est refusée : le jeton GitHub est à renouveler.');
    else if (r.etat === 'copie_existante') signaler('Enregistré sur le téléphone. Une autre copie est dans le dépôt : dans les Réglages, choisis de la restaurer ou de la remplacer.');
    else if (r.etat === 'sans_jeton' && !await base.secret('sans_jeton_dit')) {
      await base.garderSecret('sans_jeton_dit', true);
      signaler('Enregistré sur le téléphone seulement : sans jeton GitHub, il n’y a pas de copie. Il se colle dans les Réglages.');
    } else if (r.etat === 'erreur') signaler(`Enregistré sur le téléphone. La copie a échoué : ${r.message}`);
  } catch (e) { signaler(`La copie a échoué : ${e.message}`); }
}

/** Séance en cours : chaque geste passe par `changer`, qui enregistre avant de montrer. */
export function suivre(seance, { afficher, signaler }) {
  let file = Promise.resolve(), close = false;
  const session = {
    seance,
    changer(f, { montrer = true } = {}) {
      const tache = file.then(async () => {
        if (close) return;   // un geste tardif ne rouvre pas une séance finie
        const suivante = structuredClone(session.seance);
        if (f(suivante) === false) return;
        if (suivante.en_cours) suivante.en_cours.vu = Date.now();
        session.seance = await base.ecrire('seances', suivante);
        if (montrer) afficher();
      });
      file = tache.catch(e => signaler(`Pas enregistré : ${e.message}`));
      return file;
    },
    async finir() {
      await file;
      close = true;
      try { return await terminer(session.seance); } catch (e) { close = false; throw e; }
    },
  };
  return session;
}
