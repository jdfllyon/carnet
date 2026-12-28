// Les exercices en images : la galerie, puis pour chacun la démonstration, l'explication et toutes ses étapes.

import { bouton, carte, el } from '../modules/elements.js';
import { scene, vignette } from '../modules/demo.js';
import { EXPLICATIONS, gesteDe } from '../modules/gestes.js';
import { evenement, situation } from '../modules/carnet.js';
import { ecrireJour } from '../moteur/dates.js';
import { echelle, positionMax } from '../moteur/programme.js';
import { arrete, positionsDe } from '../moteur/progression.js';
import { ficheGeste } from './expliquer.js';
import { majuscule, nomGroupe } from './commun.js';

export default async function exercices({ racine, aller, suite: [ex, vue], rafraichir }) {
  const s = await situation();
  const { programme } = s.contenu, positions = positionsDe(programme, s.etat);
  const entete = (titre, retour, ...reste) => el('header', { class: 'entete' }, bouton('Retour', () => aller(retour), { classe: 'lien' }), el('h1', {}, titre), ...reste);
  if (!programme.exercices[ex]) {
    const groupes = Map.groupBy(Object.entries(programme.exercices).filter(([cle, x]) => !x.ancien || s.etat.exercices[cle]?.fait), ([, x]) => x.groupe ?? 'autres');
    const tuile = ([cle, x]) => {
      const geste = gesteDe(cle, positions[cle] ?? 0);
      return el('li', {}, el('button', { type: 'button', class: 'bouton tuile', 'data-ex': cle, onclick: () => aller(`exercices/${cle}`) }, geste && vignette(geste), el('strong', {}, x.nom),
        el('small', {}, arrete(s.etat.exercices[cle], s.jour) ? 'à l’arrêt' : `niveau ${echelle(programme, cle)[positions[cle] ?? 0].niveau}`)));
    };
    racine.append(entete('Exercices', 'seances', el('p', { class: 'doux' }, 'Touche un exercice pour voir la démonstration.')),
      ...[...groupes].map(([g, liste]) => el('section', { class: 'pile' }, el('h2', { class: 'etiquette' }, majuscule(nomGroupe(g))), el('ul', { class: 'vignettes' }, liste.map(tuile)))),
      el('section', { class: 'pile' }, el('h2', { class: 'etiquette' }, 'Rameur'), el('ul', { class: 'vignettes' }, el('li', {}, el('button', { type: 'button', class: 'bouton tuile', onclick: () => aller('explication/rameur') }, vignette('rameur'), el('strong', {}, 'Bien ramer'), el('small', {}, 'jambes, dos, bras'))))));
    return;
  }
  const fiche = programme.exercices[ex], etapes = echelle(programme, ex), x = s.etat.exercices[ex];
  const position = positions[ex] ?? 0, max = positionMax(programme, ex, s.materiel);
  const montree = etapes[vue] ? Number(vue) : position, etape = etapes[montree], geste = gesteDe(ex, montree);
  const changer = async vers => { await evenement('position', { ex, position: vers }); if (vue == null) await rafraichir(); else aller(`exercices/${ex}`); };
  racine.append(entete(fiche.nom, 'exercices'),
    el('div', { class: 'scene' }, scene(s.contenu, ex, montree, geste), EXPLICATIONS[geste] && el('div', { class: 'legende' }, el('p', { class: 'cle' }, EXPLICATIONS[geste].cle))),
    carte(null, el('p', { class: 'titre petit' }, `Niveau ${etape.niveau}, étape ${etape.etape}`), el('p', { class: 'gros' }, majuscule(etape.texte)),
      montree === position ? el('div', { class: 'rangee egale' },
        bouton('Plus facile', () => changer(position - 1), { disabled: position <= 0, 'data-action': 'plus-facile' }),
        bouton('Plus dur', () => changer(position + 1), { disabled: position >= max, 'data-action': 'plus-dur' }))
        : [el('p', { class: 'doux' }, montree > max ? 'Il te manque le matériel pour cette étape.' : `Ton étape actuelle : ${etapes[position].texte}.`),
          el('div', { class: 'rangee egale' }, bouton('Revenir à la mienne', () => aller(`exercices/${ex}`)), montree <= max && bouton('Choisir cette étape', () => changer(montree), { classe: 'principal', 'data-action': 'choisir-etape' }))]),
    etapes.length > 1 ? carte('Du plus facile au plus dur', el('ol', { class: 'echelle' }, etapes.map((e, i) => el('li', {},
      el('button', { type: 'button', class: `barreau${i === position ? ' ici' : ''}${i < position ? ' passe' : ''}`, 'aria-pressed': String(i === montree), 'data-etape': i, onclick: () => aller(`exercices/${ex}/${i}`) },
        gesteDe(ex, i) && vignette(gesteDe(ex, i)), el('span', {}, el('strong', {}, majuscule(e.texte)), el('small', {}, i === position ? 'tu en es là' : `niveau ${e.niveau}`))))))) : '',
    carte('Comment faire', EXPLICATIONS[geste] ? ficheGeste(geste, { avecVideo: false }) : el('p', {}, fiche.consigne ?? '')),
    carte('Dernières valeurs', el('p', {}, x?.derniers?.length ? `${x.derniers.join(', ')}${x.jour ? `, ${ecrireJour(x.jour)}` : ''}` : 'Pas encore faites.')),
    carte('Douleur', arrete(x, s.jour)
      ? [el('p', {}, x.bloque ? 'Exercice bloqué. Vois un médecin ou un kiné avant de le reprendre.' : 'Exercice retiré quelques jours après une douleur.'),
        bouton('Débloquer', async () => { await evenement('deblocage', { ex }); await rafraichir(); }, { classe: 'principal', 'data-action': 'debloquer' })]
      : [el('p', { class: 'doux' }, 'Aucun blocage.'),
        bouton('Bloquer cet exercice', async () => { await evenement('blocage', { ex }); await rafraichir(); }, { 'data-action': 'bloquer' })]));
}
