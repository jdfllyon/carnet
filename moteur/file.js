// Quelle séance proposer un jour donné : la première place vide de la semaine qui soit permise et tienne dans le temps.

import { ajouterJours, ecartJours } from './dates.js';
import { construireCindy } from './cindy.js';
import { nouvelleSemaine, peutOuvrir, seancesOuvertes } from './etat.js';
import { construireMuscu } from './muscu.js';
import { enDebut } from './progression.js';
import { choisirRameur } from './rameur.js';

const JOURS_AVANT_ENCHAINEMENT = 5;
const PAS_LE_TEMPS = { permise: false, raison: 'pas assez de temps' };

/** Muscu ou Cindy : un jour de repos entre deux, sauf si A ou B risque de manquer en fin de semaine. */
function permission(etat, semaine, place, jour) {
  const ecart = etat.derniereMuscu ? ecartJours(etat.derniereMuscu, jour) : Infinity;
  if (ecart > 1) return { permise: true };
  if (ecart <= 0) return { permise: false, raison: semaine.mode === 'cindy' ? 'déjà une Cindy ou une muscu aujourd’hui' : 'déjà une muscu aujourd’hui' };
  const enchainer = semaine.mode === 'programme' && !enDebut(semaine) && place.obligatoire && ecartJours(semaine.ouverte, jour) >= JOURS_AVANT_ENCHAINEMENT;
  if (enchainer) return { permise: true, lendemain: true };
  return { permise: false, raison: semaine.mode === 'cindy' ? 'un jour de repos entre Cindy et une muscu' : 'un jour de repos entre deux muscus' };
}

const candidats = {
  muscu(contenu, etat, place, o) {
    const p = permission(etat, o.semaine, place, o.jour);
    const base = { genre: 'muscu', modele: etat.modele, nom: `Muscu ${etat.modele}`, lendemain: !!p.lendemain };
    if (!p.permise) return { ...base, ...p };
    const m = construireMuscu(contenu, etat, { ...o, lendemain: base.lendemain });
    if (!m) return { ...base, ...PAS_LE_TEMPS };
    if (!m.prevues) return { ...base, permise: false, raison: 'aucun exercice possible' };
    return { ...base, permise: true, raison: null, version: m.version, duree_min: m.duree_min, tests: m.tests.map(t => t.type) };
  },
  cindy(contenu, etat, place, o) {
    const p = permission(etat, o.semaine, place, o.jour);
    const base = { genre: 'cindy', nom: contenu.cindy.nom };
    if (!p.permise) return { ...base, ...p };
    const c = construireCindy(contenu, etat, o);
    if (!c) return { ...base, ...PAS_LE_TEMPS };
    return { ...base, permise: true, raison: null, duree_min: (c.echauffement_s + c.duree_s) / 60, tours: c.tours, avertir_intense: !etat.intenseVu };
  },
  rameur(contenu, etat, place, o) {
    const base = { genre: 'rameur', nom: place.genre === 'fractionne' ? 'Rameur fractionné' : 'Rameur' };
    if (etat.rameur.seances.some(s => s.valide && s.jour === o.jour)) return { ...base, permise: false, raison: 'déjà un rameur aujourd’hui' };
    const c = choisirRameur(contenu, etat, { ...o, place: place.genre });
    if (!c) return { ...base, ...PAS_LE_TEMPS };
    const intense = contenu.rameur.seances.some(s => s.id === c.modele && s.genre !== 'endurance');
    return { ...base, permise: true, ...c, duree_min: c.duree_s / 60, avertir_intense: intense && !etat.intenseVu };
  },
};

/** etat : déjà avancé au jour demandé (rejouer ou avancer). minutes : null si le temps n'est pas limité. */
export function proposer(contenu, etat, jour, { minutes = null, materiel = {} } = {}) {
  if (!seancesOuvertes(etat, jour)) return { ferme: 'questionnaire', semaine: null, faites: 0, total: 0, choix: null, autres: [] };
  const semaine = etat.semaine ?? (peutOuvrir(etat, jour) ? nouvelleSemaine(contenu, etat, jour) : null);
  const vides = (semaine?.places ?? []).filter(p => !p.seance);
  // Une seule ligne par genre : la première place vide, qui est aussi la prioritaire.
  const liste = vides.filter((p, i) => vides.findIndex(q => q.genre === p.genre) === i)
    .map(p => ({ place: p.genre, ...(candidats[p.genre] ?? candidats.rameur)(contenu, etat, p, { semaine, minutes, jour, materiel }) }));
  const choisie = minutes === 0 ? null : liste.find(c => c.permise);
  const ouverture = semaine ? null : ajouterJours(etat.derniereOuverture, 7);
  const repli = minutes === 0
    ? { genre: 'repos', place: null, nom: 'Repos', ouverture }
    : { genre: 'libre', place: null, nom: 'Marche rapide, vélo tranquille ou repos', ouverture };
  return {
    ferme: null, semaine, faites: semaine ? semaine.places.length - vides.length : 0, total: semaine?.places.length ?? 0,
    choix: choisie ?? repli, autres: liste.filter(c => c !== choisie),
  };
}

/** Course : 110 % de la plus longue sortie des 30 derniers jours, en mètres ; null sans sortie récente. */
export function limiteCourse(seances, jour) {
  const sorties = seances
    .filter(s => s.fin && s.genre === 'libre' && s.activite === 'course' && s.distance_m > 0)
    .filter(s => { const n = ecartJours(s.jour, jour); return n >= 0 && n <= 30; })
    .map(s => s.distance_m);
  return sorties.length ? Math.floor(Math.max(...sorties) * 11 / 10) : null;
}
