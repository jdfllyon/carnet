// Point d'entrée : navigation, messages, reprise de la copie en attente.

import { el, bouton } from './modules/elements.js';
import { icone } from './modules/icones.js';
import { contenuActuel } from './modules/contenu.js';
import * as base from './modules/base.js';
import { installer } from './modules/maj.js';
import { aujourdhui, copie, copier } from './modules/carnet.js';
import { taire } from './modules/alarme.js';

const ECRANS = {   // plein : sans les onglets, pendant une séance
  aujourdhui: { charger: () => import('./ecrans/aujourdhui.js'), onglet: 'Aujourd’hui', icone: 'jour' },
  seances: { charger: () => import('./ecrans/seances.js'), onglet: 'Séances', icone: 'haltere' },
  repas: { charger: () => import('./ecrans/repas.js'), onglet: 'Repas', icone: 'assiette' },
  recette: { charger: () => import('./ecrans/recette.js'), sous: 'repas' },
  recettes: { charger: () => import('./ecrans/recettes.js'), sous: 'repas' },
  annee: { charger: () => import('./ecrans/annee.js'), sous: 'repas' },
  stock: { charger: () => import('./ecrans/stock.js'), sous: 'repas' },
  courses: { charger: () => import('./ecrans/courses.js'), sous: 'repas' },
  placard: { charger: () => import('./ecrans/placard.js'), sous: 'repas' },
  suivi: { charger: () => import('./ecrans/suivi.js'), onglet: 'Suivi', icone: 'courbe' },
  demain: { charger: () => import('./ecrans/demain.js'), sous: 'aujourdhui' },
  avant: { charger: () => import('./ecrans/avant.js'), plein: true },
  guide: { charger: () => import('./ecrans/guide.js'), plein: true },
  premier: { charger: () => import('./ecrans/premier.js'), plein: true },
  reglages: { charger: () => import('./ecrans/reglages.js'), sous: 'aujourdhui' },
  securite: { charger: () => import('./ecrans/securite.js'), sous: 'aujourdhui' },
  questionnaire: { charger: () => import('./ecrans/refaire-questionnaire.js'), sous: 'aujourdhui' },
  historique: { charger: () => import('./ecrans/historique.js'), sous: 'seances' },
  exercices: { charger: () => import('./ecrans/exercices.js'), sous: 'seances' },
  explication: { charger: () => import('./ecrans/explication.js'), sous: 'seances' },
  bibliotheque: { charger: () => import('./ecrans/bibliotheque.js'), sous: 'seances' },
  libre: { charger: () => import('./ecrans/libre.js'), sous: 'seances' },
  skiff: { charger: () => import('./ecrans/skiff.js'), sous: 'aujourdhui' },
  seance: { charger: () => import('./ecrans/seance.js'), plein: true },
};
const SAISONS = ['hiver', 'hiver', 'printemps', 'printemps', 'printemps', 'ete', 'ete', 'ete', 'automne', 'automne', 'automne', 'hiver'];

const racine = document.querySelector('#ecran');
const onglets = document.querySelector('#onglets');
const avis = document.querySelector('#avis');
let nettoyer = null, passage = 0, jourAffiche = null, efface = null;

function signaler(message) {
  avis.replaceChildren(el('p', {}, message), bouton('Compris', () => avis.replaceChildren(), { classe: 'lien' }));
  clearTimeout(efface);
  efface = setTimeout(() => avis.replaceChildren(), 15000);
}

function aller(chemin) {
  if (location.hash === `#/${chemin}`) return montrer();
  location.hash = `#/${chemin}`;
}

function dessinerOnglets(actif) {
  onglets.replaceChildren(...Object.entries(ECRANS).filter(([, e]) => e.onglet).map(([nom, e]) =>
    el('a', { href: `#/${nom}`, 'aria-current': nom === actif && 'page' }, icone(e.icone), e.onglet)));
}

async function montrer() {
  const ici = ++passage;
  const [demande, ...suite] = location.hash.replace(/^#\/?/, '').split('/');
  let nom = ECRANS[demande] && demande !== 'premier' ? demande : 'aujourdhui';
  try {
    // Sans contenu ou sans questionnaire : le premier lancement, quelle que soit l'adresse.
    if (!await contenuActuel() || !(await base.tout('evenements')).some(e => e.type === 'questionnaire')) nom = 'premier';
    // le guide, une seule fois, et jamais par-dessus une séance en cours
    else if (nom === 'aujourdhui' && !await base.reglage('guide_vu') && !(await base.tout('seances')).some(x => x.en_cours)) nom = 'guide';
    const ecran = ECRANS[nom];
    jourAffiche = aujourdhui();
    document.documentElement.dataset.saison = SAISONS[new Date(Date.now()).getMonth()];
    const { default: dessiner } = await ecran.charger();
    if (ici !== passage) return;
    nettoyer?.();
    nettoyer = null;
    taire();
    // Chaque passage a son propre cadre : un écran quitté ne peut plus rien changer à celui qui suit.
    const cadre = el('div', { class: `ecran ecran-${nom}` });
    document.body.classList.toggle('plein', !!ecran.plein);
    const fin = await dessiner({ racine: cadre, aller, signaler, suite, rafraichir: montrer });
    if (ici !== passage) return fin?.();
    nettoyer = fin ?? null;
    onglets.hidden = !!ecran.plein;
    dessinerOnglets(ecran.sous ?? nom);
    racine.replaceChildren(cadre);
    scrollTo(0, 0);
  } catch (e) {
    console.error(e);
    signaler(`Un problème est survenu : ${e.message}`);
  }
}

addEventListener('hashchange', montrer);
addEventListener('unhandledrejection', e => signaler(`Un problème est survenu : ${e.reason?.message ?? e.reason}`));
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && jourAffiche !== aujourdhui() && !document.body.classList.contains('plein')) montrer();
});

await montrer();
installer();
copie.etat().then(e => { if (e.en_attente && navigator.onLine) copier(() => {}); }).catch(() => {});
