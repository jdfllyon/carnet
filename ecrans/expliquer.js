// Le mode explication : un geste ou une idée par page, avec la vidéo, avant de se lancer.

import { bouton, el, feuille } from '../modules/elements.js';
import { demo } from '../modules/demo.js';
import { icone } from '../modules/icones.js';
import { EXPLICATIONS } from '../modules/gestes.js';
import { dire } from '../modules/alarme.js';
import * as base from '../modules/base.js';

const etapes = lignes => el('ol', { class: 'pas' }, lignes.map(t => el('li', {}, t)));
const signe = (nom, classe, texte) => el('li', { class: classe }, icone(nom), el('span', {}, texte));

const controles = x => [
  el('h3', {}, 'Tu dois sentir'), el('ul', { class: 'signes' }, signe('oui', 'oui', x.sentir)),
  el('h3', {}, 'À éviter'), el('ul', { class: 'signes' }, x.eviter.map(t => signe('non', 'non', t))),
  el('h3', {}, 'Trop dur ?'), el('ul', { class: 'signes' }, signe('main', 'aide', x.facile))];

/** Les pages d'un geste : regarder, se placer, bouger, vérifier. `note` : ce qui change à cette étape. */
export function pagesGeste(geste, nom, note = null) {
  const x = EXPLICATIONS[geste];
  return [
    { titre: nom, mot: 'Regarde', media: () => demo(geste), contenu: () => [note && el('p', { class: 'gros' }, note), el('p', { class: 'muscles' }, el('i', {}), `En orange, ce qui travaille : ${x.muscles.toLowerCase()}.`), el('p', { class: 'cle' }, x.cle)],
      dire: `${nom}. ${note ?? ''} Ce qui travaille : ${x.muscles}. Le plus important : ${x.cle}.` },
    { titre: 'Place-toi', mot: 'Position de départ', media: () => demo(geste, { fige: true }), contenu: () => etapes(x.depart), dire: `Place-toi. ${x.depart.join(' ')}` },
    { titre: x.tenue ? 'Monte et tiens' : 'Fais le geste', mot: 'Au ralenti', media: () => demo(geste, { vitesse: 0.5 }), contenu: () => [etapes(x.geste), el('ul', { class: 'signes' }, signe('souffle', '', x.souffle))], dire: `${x.geste.join(' ')} ${x.souffle}` },
    { titre: 'Vérifie', mot: 'Bien fait ?', media: () => demo(geste), contenu: () => controles(x),
      dire: `Tu dois sentir : ${x.sentir} À éviter : ${x.eviter.join(' ')} Trop dur ? ${x.facile}` },
  ];
}

const points = (faits, restants) => el('p', { class: 'reserve', 'aria-hidden': 'true' }, Array.from({ length: faits + restants }, (_, i) => el('i', { class: i < faits ? 'fait' : '' }, i < faits ? String(i + 1) : '')));

/** Les mots de la première séance de muscu. */
export function pagesMots({ geste, reps = 8, reserve = 3, repos_s = 90 }) {
  const n = Math.max(3, Math.min(8, reps));
  return [
    { titre: 'Une série, des répétitions', mot: 'Comment ça marche', media: () => demo(geste),
      contenu: () => el('p', { class: 'gros' }, 'Un geste complet, aller et retour, c’est une répétition. Plusieurs à la suite, c’est une série. L’app te dit combien en faire.'),
      dire: 'Un geste complet, aller et retour, c’est une répétition. Plusieurs à la suite, c’est une série. L’app te dit combien en faire.' },
    { titre: 'Garde de la réserve', mot: 'Comment ça marche', media: () => el('div', { class: 'image-idee' }, points(n, reserve), el('p', {}, el('span', {}, 'faites'), el('span', {}, 'en réserve'))),
      contenu: () => el('p', { class: 'gros' }, `Arrête-toi quand tu pourrais encore en faire ${reserve} proprement. Jamais jusqu’à ne plus pouvoir.`),
      dire: `Arrête-toi quand tu pourrais encore en faire ${reserve} proprement. Jamais jusqu’à ne plus pouvoir.` },
    { titre: 'Repose-toi entre les séries', mot: 'Comment ça marche', media: () => el('div', { class: 'image-idee' }, el('div', { class: 'anneau' }, el('strong', {}, `${repos_s} s`))),
      contenu: () => el('p', { class: 'gros' }, 'Après « Série faite », le compte à rebours part tout seul. Un bip te dit quand reprendre.'),
      dire: 'Après « Série faite », le compte à rebours part tout seul. Un bip te dit quand reprendre.' },
    { titre: 'Effort oui, douleur non', mot: 'Comment ça marche', media: () => el('div', { class: 'image-idee alerte' }, icone('main', 120)),
      contenu: () => el('p', { class: 'gros' }, 'Un muscle qui chauffe, c’est normal. Une douleur vive, non : arrête et touche « Douleur vive », en bas de l’écran.'),
      dire: 'Un muscle qui chauffe, c’est normal. Une douleur vive, non : arrête et touche Douleur vive, en bas de l’écran.' },
  ];
}

let voix = null;

/** Conduit les pages une à une. `montrer(...elements)` les pose ; rend une fonction qui redessine la page courante. */
export function conduirePages({ pages, montrer, fini, texteFin = 'C’est parti', pied = () => null }) {
  let n = 0, finie = false;
  const parler = () => { if (voix) dire(pages[n].dire); };
  const taireVoix = () => globalThis.speechSynthesis?.cancel();
  const finir = () => { finie = true; taireVoix(); fini(); };
  const aller = vers => { n = vers; dessiner(); parler(); };
  function dessiner() {
    const p = pages[n], dernier = n === pages.length - 1;
    const son = bouton([], async () => { voix = !voix; if (voix) parler(); else taireVoix(); dessiner(); await base.regler('voix_explications', voix); }, { classe: 'lien rond', 'aria-label': voix ? 'Couper la voix' : 'Lire à voix haute', 'aria-pressed': String(!!voix), 'data-action': 'voix' });
    son.append(icone(voix ? 'son' : 'muet', 28));
    montrer(
      el('div', { class: 'avancee', role: 'img', 'aria-label': `Page ${n + 1} sur ${pages.length}` }, pages.map((_, i) => el('i', { class: i <= n ? 'vu' : '' }))),
      el('div', { class: 'ligne-titre' }, el('p', { class: 'mot-cle' }, p.mot), son),
      el('div', { class: 'scene' }, p.media()),
      el('h1', {}, p.titre), el('div', { class: 'pile' }, p.contenu()),
      el('div', { class: 'bas' }, pied(),
        el('div', { class: 'rangee egale' }, n > 0 && bouton('Retour', () => aller(n - 1), { 'data-action': 'explication-retour' }),
          bouton(dernier ? texteFin : 'Suivant', () => (dernier ? finir() : aller(n + 1)), { classe: 'principal large', 'data-action': dernier ? 'explication-finie' : 'explication-suivante' })),
        !dernier && bouton('Passer l’explication', finir, { classe: 'lien', 'data-action': 'explication-passer' })));
  }
  if (voix === null) base.reglage('voix_explications').then(v => { voix ??= !!v; if (voix && !finie) { dessiner(); parler(); } });
  dessiner();
  return dessiner;
}

/** Tout le geste sur une seule page : fiche d'exercice et rappel pendant une séance. */
export function ficheGeste(geste, { avecVideo = true, note = null } = {}) {
  const x = EXPLICATIONS[geste];
  return [
    avecVideo && el('div', { class: 'scene' }, demo(geste)),
    note && el('p', { class: 'gros' }, note),
    el('p', { class: 'muscles' }, el('i', {}), `Ce qui travaille : ${x.muscles.toLowerCase()}`),
    el('h3', {}, 'Place-toi'), etapes(x.depart), el('h3', {}, x.tenue ? 'Monte et tiens' : 'Fais le geste'), etapes(x.geste),
    el('ul', { class: 'signes' }, signe('souffle', '', x.souffle)), controles(x),
  ];
}
export const ouvrirGeste = (geste, nom, note) => feuille(nom, () => ficheGeste(geste, { note }));
