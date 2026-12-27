// Cindy : le temps restant, les trois mouvements et un gros bouton « Tour fini ».

import { bouton, carte, chaque, compteur, el } from '../modules/elements.js';
import { scene } from '../modules/demo.js';
import { gesteDe } from '../modules/gestes.js';
import { ouvrirGeste } from './expliquer.js';
import { debloquer, programmer, taire } from '../modules/alarme.js';
import { arretee, arreter, ecoule, ecrireDuree, instant, repartir } from '../moteur/horloge.js';
import { nomExercice } from './commun.js';
import { boutonDouleur, ouvrirDouleur } from './douleur.js';

const SIGNE_DE_VIE_MS = 5000;

export default function conduireCindy({ racine, s, session, finir, signaler }) {
  let battre = null, vie = null;
  const c = () => session.seance.en_cours;
  const temps = () => ecoule(c().horloge, Date.now());
  const arrete = () => c().horloge.arret != null;
  const duree = () => (c().phase === 'echauffement' ? c().echauffement_s : session.seance.prevue_s);
  if (c().phase !== 'fin' && !arrete() && Date.now() - c().vu > 2 * SIGNE_DE_VIE_MS) {
    c().horloge = arreter(c().horloge, c().vu);
    session.changer(() => {}, { montrer: false });
  }

  const pauser = () => session.changer(x => { x.en_cours.horloge = arreter(x.en_cours.horloge, Date.now()); });
  const relancer = () => { debloquer(); return session.changer(x => { x.en_cours.horloge = repartir(x.en_cours.horloge, Date.now()); }); };
  const terminerIci = () => session.changer(x => {
    if (x.en_cours.phase === 'echauffement') x.en_cours.sans_boucle = true;
    x.en_cours.phase = 'fin';
    x.en_cours.horloge = arreter(x.en_cours.horloge, Date.now());
  });
  const douleur = () => boutonDouleur(async () => {
    await pauser();
    ouvrirDouleur(s.contenu, {
      exercices: c().mouvements.filter(m => m.ex).map(m => m.ex), terminer: terminerIci,
      arreterExercice: ex => session.changer(x => {
        x.douleurs = [...new Set([...x.douleurs, ex])];
        x.en_cours.mouvements = x.en_cours.mouvements.filter(m => m.ex !== ex);
      }),
    });
  });

  function afficher() {
    battre?.(); vie?.();
    battre = vie = null;
    if (c().phase === 'fin') { taire(); return fiche(); }
    if (c().phase === 'boucle' && temps() >= duree()) return void terminerIci();
    if (c().phase === 'echauffement') echauffement(); else boucle();
    if (arrete()) taire();
    else {
      programmer([{ a: Math.round(instant(c().horloge, duree())), son: 'fin' }]);
      vie = chaque(SIGNE_DE_VIE_MS, () => session.changer(() => {}, { montrer: false }));
    }
    const vue = racine.querySelector('.geant-temps');
    const tic = () => {
      if (c().phase === 'boucle' && temps() >= duree()) return afficher();
      vue.textContent = ecrireDuree(Math.ceil(duree() - temps()));
    };
    tic();
    if (battre === null && racine.contains(vue)) battre = chaque(200, tic);
  }

  const commandes = () => el('div', { class: 'rangee egale' },
    arrete() ? bouton('Terminer', terminerIci, { 'data-action': 'terminer' }) : bouton('Pause', pauser, { 'data-action': 'pause' }), douleur());

  function echauffement() {
    racine.replaceChildren(el('div', { class: 'seance' }, el('h1', {}, 'Échauffement'), el('p', { class: 'geant-temps' }),
      el('p', { class: 'centre' }, 'Rameur facile ou marche, puis un tour lent des trois mouvements.'),
      el('div', { class: 'bas' },
        arrete() && bouton('Lancer le chronomètre', relancer, { 'data-action': 'relancer' }),
        bouton('Commencer Cindy', () => { debloquer(); session.changer(x => { x.en_cours.phase = 'boucle'; x.en_cours.horloge = repartir(arretee(Date.now()), Date.now()); }); }, { classe: 'principal large', 'data-action': 'boucle' }),
        commandes())));
  }

  function boucle() {
    const { passages, mouvements, vises } = c(), n = passages.length;
    const rythme = n ? passages.at(-1) / n : null;
    racine.replaceChildren(el('div', { class: `seance rame calme${arrete() ? ' arret' : ''}` },
      el('header', { class: 'ligne-titre' }, el('h1', {}, 'Cindy'), el('span', {}, `visé : ${vises[0]} à ${vises[1]} tours`)),
      el('div', { class: 'coeur' }, el('p', { class: 'geant-temps' }),
        el('p', { class: 'cadence' }, el('b', { class: 'tours' }, String(n)), n > 1 ? ' tours' : ' tour'),
        rythme && el('p', { class: 'reglage' }, `${ecrireDuree(rythme)} par tour, le dernier en ${ecrireDuree(passages[n - 1] - (passages[n - 2] ?? 0))}`)),
      el('ul', { class: 'mouvements' }, mouvements.map(m => el('li', {}, scene(s.contenu, m.ex ?? 'squats', m.position ?? 0, gesteDe(m.ex ?? 'squats', m.position ?? 0), { auToucher: () => ouvrirGeste(gesteDe(m.ex ?? 'squats', m.position ?? 0), m.nom) }), el('b', {}, String(m.reps)), el('span', {}, m.nom.toLowerCase()), el('small', {}, m.texte ?? '')))),
      el('div', { class: 'bas' },
        arrete() ? bouton('Reprendre', relancer, { classe: 'principal large', 'data-action': 'relancer' })
          : bouton('Tour fini', () => { const t = temps(); session.changer(x => (x.en_cours.passages.length === n ? void (x.en_cours.passages.push(t), x.tours = n + 1) : false)); }, { classe: 'principal large enorme', 'data-action': 'tour' }),
        commandes())));
  }

  function fiche() {
    const x = session.seance;
    racine.replaceChildren(el('div', { class: 'seance' }, el('h1', {}, 'Cindy finie'),
      !c().sans_boucle && carte('Tours complets', compteur('Tours', x.tours, n => session.changer(y => { y.tours = n; }, { montrer: false }), { classe: 'geant' }),
        el('p', { class: 'doux centre' }, `Visé : ${c().vises[0]} à ${c().vises[1]}`)),
      x.douleurs.length > 0 && el('p', {}, `Arrêté après une douleur : ${x.douleurs.map(ex => nomExercice(s.contenu, ex)).join(', ')}.`),
      el('div', { class: 'bas' }, bouton('Enregistrer', async () => {
        try { await finir('aujourdhui'); } catch (e) { signaler(`Pas enregistré : ${e.message}`); }
      }, { classe: 'principal large', 'data-action': 'enregistrer' }))));
  }

  return { afficher, nettoyer: () => { battre?.(); vie?.(); } };
}
