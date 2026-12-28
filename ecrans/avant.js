// Juste avant une séance : ce qu'il faut demander, puis le départ.

import { bouton, carte, choix, el } from '../modules/elements.js';
import { demo, vignette } from '../modules/demo.js';
import { gesteDe } from '../modules/gestes.js';
import { ouvrirGeste } from './expliquer.js';
import * as base from '../modules/base.js';
import { arretAExpliquer, aujourdhui, evenement, minutesDe, nouvelleSeance, proposition, situation } from '../modules/carnet.js';
import { debloquer } from '../modules/alarme.js';
import { ouvrirSkiff, surAndroid } from '../modules/skiff.js';
import { construireCindy } from '../moteur/cindy.js';
import { arretee } from '../moteur/horloge.js';
import { construireMuscu } from '../moteur/muscu.js';
import { arrete, preparer, propositions, questionsAvant } from '../moteur/progression.js';
import { choisirRameur, dosSensible, imposerRameur, proposerCran, segments } from '../moteur/rameur.js';
import { semaineCourante } from './bibliotheque.js';
import { debutSeries } from '../moteur/suivi.js';
import { chargeProposee } from './charge.js';
import { majuscule, nomChoix, nomExercice, nomGroupe, nomSemaine, profil, texteCran, texteReps } from './commun.js';

const REPONSES = {
  debut: [['finies_tot', 'Finies en moins de 3 jours, ou aucune'], ['finies_tard', 'Finies, après 3 à 7 jours'], ['encore', 'Encore là']],
  suite: [['legeres', 'Rien, ou légères'], ['genantes', 'Gênantes'], ['fortes', 'Fortes, mouvement réduit']],
};

export default async function avant({ racine, aller, signaler, suite: [place, modele], rafraichir }) {
  let s = await situation();
  let minutes = minutesDe(s.journee), p = proposition(s, minutes, place);
  // Séance choisie malgré un temps prévu trop court : c'est ce choix qui compte.
  if (!modele && p.choix?.place !== place) { minutes = null; p = proposition(s, null, place); }
  const { contenu, etat, jour } = s;
  let c = p.choix, { semaine } = p;
  if (modele && !p.ferme) {   // séance prise dans la bibliothèque, à la place de la prévue
    semaine = semaineCourante(etat, p);
    const x = imposerRameur(contenu, etat, { modele, semaine, minutes, jour });
    const intense = contenu.rameur.seances.find(y => y.id === modele)?.genre !== 'endurance';
    c = x.impossible ? null : { genre: 'rameur', ...x, avertir_intense: intense && !etat.intenseVu };
  }
  if (s.enCours || p.ferme || arretAExpliquer(etat) || !c || c.place !== place) { aller('aujourdhui'); return; }

  const entete = () => el('header', { class: 'entete' },
    bouton('Retour', () => aller('aujourdhui'), { classe: 'lien' }), el('h1', {}, nomChoix(c)), el('p', { class: 'doux' }, majuscule(nomSemaine(semaine))));
  let parti = false;
  const partir = async (f, ensuite) => {
    if (parti) return;
    if (aujourdhui() !== jour) return rafraichir();   // écran resté ouvert depuis la veille : les réponses ne valent plus
    parti = true;
    debloquer();
    try {
      const seance = await nouvelleSeance(f());
      ensuite?.(seance);
      aller('seance');
    } catch (e) { parti = false; signaler(`Pas enregistré : ${e.message}`); }
  };
  const depart = (possible, f, texte = 'Commencer', classe = 'principal large') => bouton(texte, () => partir(f), { classe, disabled: !possible, 'data-action': 'partir' });

  // ——— Questions communes à la muscu et à Cindy ———
  const q = questionsAvant(contenu, etat, semaine, jour);
  const courbatures = {}, douleurs = {};
  let parGroupe = false;
  const options = REPONSES[q.echelle].filter(([v]) => v !== 'finies_tard' || q.jours >= 3);
  const repondu = () => q.groupes.every(g => courbatures[g]) && q.douleurs.every(ex => douleurs[ex]);
  const donnees = () => ({ jour, courbatures: q.groupes.length ? courbatures : undefined, reponses_douleur: douleurs });

  function questions(dessiner) {
    const poser = (groupes, v) => { groupes.forEach(g => { courbatures[g] = v; }); dessiner(); };
    const commune = q.groupes.every(g => courbatures[g] === courbatures[q.groupes[0]]) ? courbatures[q.groupes[0]] : null;
    return [
      q.groupes.length > 0 && carte('Courbatures depuis la dernière fois',
        parGroupe ? q.groupes.map(g => [el('h3', {}, majuscule(nomGroupe(g))), choix(nomGroupe(g), options, courbatures[g], v => poser([g], v), 'liste')])
          : [choix('Courbatures', options, commune, v => poser(q.groupes, v), 'liste'),
            q.groupes.length > 1 && bouton('Répondre muscle par muscle', () => { parGroupe = true; dessiner(); }, { classe: 'lien' })]),
      q.douleurs.map(ex => carte(`${nomExercice(contenu, ex)} : douleur la dernière fois`, el('p', {}, 'A-t-elle disparu ?'),
        choix(`Douleur, ${nomExercice(contenu, ex)}`, [['absente', 'Oui, disparue'], ['presente', 'Non']], douleurs[ex], v => { douleurs[ex] = v; dessiner(); }),
        douleurs[ex] === 'presente' && el('p', {}, 'Cet exercice est arrêté. Vois un médecin ou un kiné.'))),
    ];
  }
  const consulter = groupes => groupes?.length > 0 && carte('À voir', el('p', {}, `Courbatures depuis plus de 7 jours (${groupes.map(nomGroupe).join(', ')}) : ces muscles ne travaillent pas. Vois un médecin ou un kiné.`));

  function attente() {
    const autre = p.autres.find(x => x.permise && x.genre === 'rameur');
    return carte('Encore des courbatures', el('p', {}, 'Cette séance attend, elle reste la prochaine.'),
      autre ? bouton(`Faire plutôt : ${nomChoix(autre)}`, () => aller(`avant/${autre.place}`), { classe: 'principal', 'data-action': 'plutot' })
        : el('p', {}, 'Marche rapide, vélo tranquille ou repos.'));
  }

  const avertissement = (facile, dessiner) => carte('Avant un effort intense', el('p', {}, contenu.securite.effort_intense),
    el('div', { class: 'rangee' },
      bouton('J’ai compris', async () => { await evenement('intense'); c.avertir_intense = false; dessiner(); }, { classe: 'principal', 'data-action': 'intense' }),
      facile && bouton('Plutôt une séance facile', async () => { await evenement('intense'); facile(); }, { 'data-action': 'facile' })));

  let elastiqueVu = false;
  const verification = dessiner => carte('Élastique', el('p', {}, contenu.securite.elastique),
    s.materiel.elastique_tour_de_pied == null && [el('p', {}, 'Le tien fait-il un tour complet autour de chaque pied, pour le rowing assis ?'),
      choix('Tour de pied', [[true, 'Oui'], [false, 'Non']], null, async v => {
        await base.regler('materiel', { ...s.materiel, elastique_tour_de_pied: v });
        s = await situation();
        dessiner();
      })],
    choix('Élastique vérifié', [[true, 'Vérifié, en bon état']], elastiqueVu, () => { elastiqueVu = !elastiqueVu; dessiner(); }));
  const elastiquePret = utile => !utile || (elastiqueVu && s.materiel.elastique_tour_de_pied != null);

  // ——— Muscu ———
  function muscu() {
    const acceptes = {};
    const dessiner = () => {
      const fin = [];
      if (repondu()) {
        const commun = { semaine, modele: c.modele, jour, materiel: s.materiel, ...donnees() };
        // seulement pour ce qui se fait aujourd'hui : une version courte ou des courbatures peuvent retirer un exercice
        const sansChangement = construireMuscu(contenu, etat, { ...commun, minutes, changements: [], lendemain: c.lendemain });
        const offres = propositions(contenu, etat, semaine, commun).filter(o => sansChangement?.etapes.some(e => e.ex === o.ex));
        const changements = offres.filter(o => o.ex in acceptes).map(({ ex, de, vers, sens }) => ({ ex, de, vers, sens, accepte: acceptes[ex] }));
        const args = { ...commun, minutes, changements, lendemain: c.lendemain };
        const m = construireMuscu(contenu, etat, args);
        if (m?.attente) fin.push(attente());
        else if (!m?.prevues) fin.push(consulter(m?.consulter), carte('Rien de possible aujourd’hui', el('p', {}, 'Marche rapide, vélo tranquille ou repos.')));
        else {
          const elastique = m.etapes.some(e => e.charge?.type === 'elastique');
          fin.push(
            offres.map(o => carte(o.nom, el('p', { class: 'doux' }, majuscule(o.raison) + '.'),
              el('p', { class: 'changement' }, el('span', {}, o.sens === 'charge' ? 'comme avant' : o.texteDe), el('strong', {}, o.texteVers)),
              choix(o.nom, [[true, 'Je change'], [false, 'Je garde']], acceptes[o.ex], v => { acceptes[o.ex] = v; dessiner(); }))),
            consulter(m.consulter),
            carte(`${m.prevues} séries, ${m.duree_min} min`, el('p', { class: 'doux' }, 'Touche un exercice pour voir comment le faire.'), liste(m), m.raisons.length > 0 && el('p', { class: 'doux' }, majuscule(m.raisons.join(', ')) + '.'), arretes()),
            elastique && verification(dessiner),
            depart(offres.every(o => o.ex in acceptes) && elastiquePret(elastique), () => demarrer(m, args)));
        }
      }
      racine.replaceChildren(entete(), ...questions(dessiner).concat(fin).flat(Infinity).filter(Boolean));
    };
    dessiner();
  }

  function liste(m) {
    const vus = [...new Map(m.etapes.map(e => [e.ex, e])).values()];
    return el('ul', { class: 'vignettes' }, vus.map(e => {
      const geste = gesteDe(e.ex, e.position, e.mur), dedans = [geste && vignette(geste), el('strong', {}, e.nom), el('small', {}, `${e.sur} série${e.sur > 1 ? 's' : ''} de ${texteReps(e)}`)];
      return el('li', {}, geste ? bouton(dedans, () => ouvrirGeste(geste, e.nom), { classe: 'tuile', 'data-geste': geste }) : dedans);
    }));
  }
  function arretes() {
    const noms = Object.entries(preparer(contenu, etat, donnees()).exercices).filter(([, x]) => arrete(x, jour)).map(([ex]) => nomExercice(contenu, ex));
    return noms.length > 0 && el('p', { class: 'doux' }, `À l’arrêt après une douleur : ${noms.join(', ')}.`);
  }

  function demarrer(m, args) {
    const e = preparer(contenu, etat, args);
    const suivi = debutSeries(m.etapes);
    for (const o of args.changements.filter(x => x.accepte)) {
      const etape = m.etapes.find(x => x.ex === o.ex);
      if (!etape?.charge) continue;
      // nouvelle étape : la charge qu'elle indique, pas celle de l'ancienne
      suivi.charges[o.ex] = o.sens === 'charge' ? chargeProposee(contenu, etape, s.elastiques, { plus: true })
        : chargeProposee(contenu, { ...etape, charge: { ...etape.charge, derniere: null } }, s.elastiques);
    }
    return {
      genre: 'muscu', place, modele: m.modele, version: m.version, prevues: m.prevues, plan: m.plan, series: [], ressentis: {},
      courbatures: args.courbatures, reponses_douleur: douleurs, changements: args.changements, douleurs: [],
      materiel: { elastiques: s.materiel.elastiques !== false, barre: !!s.materiel.barre, roue: !!s.materiel.roue, elastique_tour_de_pied: s.materiel.elastique_tour_de_pied },
      en_cours: {
        ...suivi, phase: 'echauffement', echauffement: m.echauffement, tests: m.tests, minutes, lendemain: !!c.lendemain, semaine,
        avant: Object.fromEntries(Object.entries(e.exercices).filter(([, x]) => x.derniers).map(([ex, x]) => [ex, x.derniers])),
      },
    };
  }

  // ——— Cindy ———
  function cindy() {
    const dessiner = () => {
      const fin = [];
      if (repondu()) {
        const e = preparer(contenu, etat, donnees());
        const m = construireCindy(contenu, e, { semaine, courbatures: donnees().courbatures, materiel: s.materiel, minutes, jour });
        if (!m) fin.push(carte('Pas assez de temps', el('p', {}, 'Cindy reste la prochaine.')));
        else if (m.attente) fin.push(consulter(m.consulter), attente());
        else if (c.avertir_intense) fin.push(avertissement(null, dessiner));
        else {
          const elastique = m.mouvements.some(x => contenu.programme.exercices[x.ex]?.charge === 'elastique');
          fin.push(
            carte(`${m.duree_s / 60} min, ${m.tours[0]} à ${m.tours[1]} tours`,
              el('ul', { class: 'vignettes' }, m.mouvements.map(x => {
                const geste = gesteDe(x.ex ?? 'squats', x.position ?? 0), dedans = [geste && vignette(geste), el('strong', {}, `${x.reps} ${x.nom.toLowerCase()}`), el('small', {}, x.texte ?? '')];
                return el('li', {}, geste ? bouton(dedans, () => ouvrirGeste(geste, x.nom), { classe: 'tuile' }) : dedans);
              })),
              el('p', {}, `Garde ${m.reserve} répétitions en réserve : coupe avant de peiner.`),
              el('ul', { class: 'conseils' }, contenu.cindy.conseils.map(x => el('li', {}, x)))),
            elastique && verification(dessiner),
            depart(elastiquePret(elastique), () => ({
              genre: 'cindy', place, prevue_s: m.duree_s, faite_s: 0, tours: 0, courbatures: donnees().courbatures, reponses_douleur: douleurs, douleurs: [],
              en_cours: { phase: 'echauffement', echauffement_s: m.echauffement_s, mouvements: m.mouvements, vises: m.tours, passages: [], horloge: arretee(Date.now()) },
            })));
        }
      }
      racine.replaceChildren(entete(), ...questions(dessiner).concat(fin).flat(Infinity).filter(Boolean));
    };
    dessiner();
  }

  // ——— Rameur ———
  async function rameur() {
    let retenu = c, avecPause = true, voix = !!await base.reglage('voix'), crans = etat.rameur.cran;
    const cranOffert = proposerCran(contenu, etat, semaine);
    let cranRepondu = cranOffert == null;
    // Skiff règle le cran et mesure tout ; sur le PC, elle n'existe pas.
    const departs = f => (!surAndroid() ? [depart(cranRepondu, f)] : [
      bouton('Ramer avec Skiff', () => partir(() => { const x = f(); return { ...x, en_cours: { ...x.en_cours, phase: 'skiff' } }; }, ouvrirSkiff),
        { classe: 'principal large', disabled: !cranRepondu, 'data-action': 'skiff' }),
      depart(cranRepondu, f, 'Commencer sans Skiff', 'large'),
    ]);
    const dessiner = () => {
      if (retenu.avertir_intense) {
        racine.replaceChildren(entete(), avertissement(() => {
          // la séance facile remplit quand même la place du fractionné
          retenu = { ...choisirRameur(contenu, etat, { place: 'endurance', semaine, minutes, jour }), place };
          dessiner();
        }, dessiner));
        return;
      }
      const tous = segments(contenu, etat, retenu);
      const segs = avecPause ? tous : tous.filter(x => !x.refusable);
      const fiche = [...contenu.rameur.premieres, ...contenu.rameur.seances].find(x => x.id === retenu.modele && x.consigne);
      const max = contenu.rameur.cran_max;
      racine.replaceChildren(...[
        entete(),
        el('div', { class: 'scene' }, demo('rameur'), bouton('Le geste', () => ouvrirGeste('rameur', 'Bien ramer'), { classe: 'sur-scene', 'data-action': 'geste' })),
        carte(`${retenu.duree_s / 60} min`, retenu !== c && el('p', { class: 'titre' }, `« ${retenu.nom} »`), profil(segs), el('p', {}, fiche?.consigne),
          retenu.raison && el('p', { class: 'doux' }, majuscule(retenu.raison) + '.'),
          retenu.facile && el('p', { class: 'doux' }, 'Séance facile : effort 2 à 3 sur 10.')),
        !cranRepondu && carte('Cran', el('p', {}, 'Deux séances sans gêne au dos. Un cran de plus ?'),
          el('p', { class: 'changement' }, el('span', {}, `cran ${crans}`), el('strong', {}, `cran ${cranOffert}`)),
          choix('Cran', [[cranOffert, 'Je change'], [crans, 'Je garde']], null, async v => {
            await evenement('cran', { valeur: v });
            crans = v; cranRepondu = true; dessiner();
          })),
        carte('Réglages', crans != null && cranRepondu && el('p', {}, `Sur la console : ${texteCran(segs.find(x => x.cran)?.cran, crans, max)} pour commencer.`),
          tous.some(x => x.refusable) && choix('Pause debout', [[true, 'Pause debout de 2 min'], [false, 'Sans pause']], avecPause, v => { avecPause = v; dessiner(); }),
          choix('Voix', [[false, 'Bips seuls'], [true, 'Bips et voix']], voix, async v => { voix = v; dessiner(); await base.regler('voix', v); })),
        ...departs(() => ({
          genre: 'rameur', place, modele: retenu.modele, nom: retenu.nom, famille: retenu.famille, premiere: retenu.premiere,
          prevue_s: retenu.duree_s, faite_s: 0, cran: crans,
          en_cours: { phase: 'rame', segs, appuis: [], horloge: arretee(Date.now()), test: retenu.test, voix, cran_max: max, dos_a_noter: dosSensible(contenu, etat) },
        })),
      ].filter(Boolean));
    };
    dessiner();
  }

  await ({ muscu, cindy }[c.genre] ?? rameur)();
}
