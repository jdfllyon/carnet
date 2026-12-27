// Rameur guidé : lisible à deux mètres, la couleur de l'écran dit l'allure.

import { bouton, carte, chaque, choix, compteur, el } from '../modules/elements.js';
import { debloquer, dire, programmer, taire } from '../modules/alarme.js';
import { changements, passerPause, situer } from '../moteur/deroule.js';
import { crans, lireRetour, recevoir } from '../moteur/skiff.js';
import { surAndroid, ouvrirSkiff } from '../modules/skiff.js';
import * as base from '../modules/base.js';
import { arreter, ecoule, ecrireDuree, instant, repartir } from '../moteur/horloge.js';
import { aExpliquer } from '../modules/gestes.js';
import { conduirePages, ouvrirGeste, pagesGeste } from './expliquer.js';
import { estRapide, profil, teinte, texteCadence, texteCran, texteDuree, texteEffort } from './commun.js';
import { boutonDouleur, ouvrirDouleur } from './douleur.js';

const SIGNE_DE_VIE_MS = 5000;

export default function conduireRameur({ racine, s, session, finir, aller, signaler }) {
  const { contenu } = s;
  let battre = null, vie = null, rangMontre = null, explication = null;
  const c = () => session.seance.en_cours;
  const personnel = session.seance.cran;
  const cranDe = x => texteCran(x.cran, personnel, c().cran_max);
  const ou = () => situer(c().segs, c().appuis, ecoule(c().horloge, Date.now()));
  const arrete = () => c().horloge.arret != null;

  // App fermée en pleine séance : le temps s'est arrêté au dernier signe de vie.
  const perdu = c().phase === 'rame' && !arrete() && Date.now() - c().vu > 2 * SIGNE_DE_VIE_MS;
  if (perdu) {
    c().horloge = arreter(c().horloge, c().vu);
    session.changer(() => {}, { montrer: false });
  }

  const phrase = x => (x.type === 'pause' ? `debout, ${texteDuree(x.duree_s)}`
    : [x.geste ? null : texteDuree(x.duree_s), x.type !== 'endurance' && x.nom.toLowerCase(), x.cadence != null && `à ${texteCadence(x.cadence)}`].filter(Boolean).join(' '));

  function afficher() {
    battre?.(); vie?.();
    battre = vie = null;
    if (c().phase === 'fin') { taire(); return fiche(); }
    if (c().phase === 'skiff') { taire(); return attendre(); }
    const p = ou();
    if (p.fini) return void session.changer(x => { x.en_cours.phase = 'fin'; x.en_cours.horloge = arreter(x.en_cours.horloge, Date.now()); });
    rangMontre = p.rang;
    dessiner(p);
    poserBips();
    battre = chaque(200, tic);
    if (!arrete()) vie = chaque(SIGNE_DE_VIE_MS, () => session.changer(() => {}, { montrer: false }));
  }

  function poserBips() {
    if (arrete()) return taire();
    const { segs, appuis, horloge } = c();
    programmer(changements(segs, appuis, ecoule(horloge, Date.now())).map(({ a_s, vers }) => {
      const suivant = vers == null ? null : segs[vers];
      return { a: Math.round(instant(horloge, a_s)), son: !suivant ? 'fin' : suivant.type === 'pause' ? 'double' : estRapide(suivant) ? 'vite' : 'lent' };
    }));
  }

  function tic() {
    if (arrete()) return;
    const p = ou();
    if (p.fini || p.rang !== rangMontre) {
      const suivant = c().segs[p.rang];
      if (c().voix) dire(p.fini ? 'C’est fini' : [phrase(suivant), cranDe(suivant)].filter(Boolean).join(', '));
      return afficher();
    }
    ecrireTemps(p);
  }

  const poserTexte = (selecteur, texte) => { const e = racine.querySelector(selecteur); if (e && e.textContent !== texte) e.textContent = texte; };
  function ecrireTemps(p) {
    poserTexte('.total', `${ecrireDuree(p.rame_s)} / ${ecrireDuree(session.seance.prevue_s)}`);
    poserTexte('.geant-temps', ecrireDuree(p.reste_s == null ? p.dans : Math.ceil(p.reste_s)));
  }

  function dessiner(p) {
    const { segs, horloge, appuis } = c(), x = segs[p.rang], suivant = segs[p.rang + 1];
    const neuf = arrete() && p.rame_s === 0;
    if (neuf && !c().explique && aExpliquer('rameur', { seances: s.journal.seances, reglage: s.explications, genre: 'rameur' })) {
      if (explication) return explication();
      explication = conduirePages({
        pages: pagesGeste('rameur', 'Bien ramer'), texteFin: 'À toi', montrer: (...enfants) => racine.replaceChildren(el('div', { class: 'seance explique' }, ...enfants)),
        fini: () => { explication = null; session.changer(y => { y.en_cours.explique = true; }); },
      });
      return;
    }
    const milieu = Array.isArray(x.cadence) ? (x.cadence[0] + x.cadence[1]) / 2 : x.cadence;
    const pauser = () => session.changer(y => { y.en_cours.horloge = arreter(y.en_cours.horloge, Date.now()); });
    const relancer = () => { debloquer(); return session.changer(y => { y.en_cours.horloge = repartir(y.en_cours.horloge, Date.now()); }); };
    const consigne = x.type === 'echelle' ? `${x.coups} coups appuyés, ${x.coups} légers`
      : x.distance_m ? `jusqu’à ${x.distance_m.toLocaleString('fr-FR')} m au compteur` : x.coups ? `${x.coups} coups` : null;
    racine.replaceChildren(el('div', { class: `seance rame ${teinte(x)}${arrete() ? ' arret' : ''}`, 'data-rang': p.rang },
      el('header', { class: 'ligne-titre' }, el('h1', {}, session.seance.nom), el('span', { class: 'total' })),
      el('div', { class: 'coeur' },
        el('p', { class: 'allure' }, x.nom),
        el('p', { class: 'geant-temps' }),
        x.geste && el('p', { class: 'doux' }, 'temps de l’étape'),
        x.type === 'pause' ? el('p', { class: 'cadence' }, 'Lève-toi, marche, bois.') : [
          el('p', { class: 'cadence' }, x.cadence == null ? (x.type === 'test' ? 'À ton rythme, régulier' : 'Geste lent') : [el('b', {}, texteCadence(x.cadence)), ' coups par minute']),
          milieu && !arrete() && el('div', { class: 'metronome', 'aria-hidden': 'true' }, el('i', { style: { 'animation-duration': `${60 / milieu}s` } })),
          el('p', { class: 'reglage' }, [cranDe(x), texteEffort(x.effort)].filter(Boolean).join(' · ')),
        ],
        consigne && el('p', { class: 'reglage' }, consigne),
        neuf && bouton('Revoir le geste', () => ouvrirGeste('rameur', 'Bien ramer'), { classe: 'lien', 'data-action': 'geste' })),
      el('p', { class: 'ensuite' }, suivant ? ['ensuite : ', el('b', {}, phrase(suivant))] : 'dernier morceau'),
      profil(segs, p.rang),
      el('div', { class: 'bas' },
        arrete() ? bouton(neuf ? 'Démarrer' : 'Reprendre', relancer, { classe: 'principal large', 'data-action': 'relancer' })
          : x.geste ? bouton('Étape finie', () => { const n = appuis.length, t = ecoule(horloge, Date.now()); session.changer(y => (y.en_cours.appuis.length === n ? void y.en_cours.appuis.push(t) : false)); }, { classe: 'principal large', 'data-action': 'etape' })
            : x.refusable ? bouton('Repartir maintenant', () => { const q = ou(); session.changer(y => { y.en_cours.segs = passerPause(y.en_cours.segs, q.rang, q.dans); }); }, { classe: 'large', 'data-action': 'repartir' }) : null,
        el('div', { class: 'rangee egale' },
          arrete() ? bouton('Terminer', terminerIci, { 'data-action': 'terminer' }) : bouton('Pause', pauser, { 'data-action': 'pause' }),
          boutonDouleur(async () => {
            await pauser();
            ouvrirDouleur(contenu, { terminer: terminerIci });
          })))));
    ecrireTemps(p);
  }

  const terminerIci = () => session.changer(x => { x.en_cours.phase = 'fin'; x.en_cours.horloge = arreter(x.en_cours.horloge, Date.now()); });

  // ——— Skiff conduit la séance : le résultat revient par un lien, ou à la main ———
  function attendre() {
    let minutes = Math.round(session.seance.prevue_s / 60);
    const noter = r => session.changer(x => { recevoir(x, r); });
    const coller = texte => {
      const r = lireRetour(texte, Date.now());
      if (!r) return signaler('Ce texte n’est pas un résultat de Skiff.');
      if (r.id !== session.seance.id) return aller(`skiff/${texte.match(/#\/skiff\/([\w-]+)/)?.[1] ?? texte.trim()}`);
      noter(r);
    };
    const manuel = carte('Noter à la main', compteur('Minutes ramées', minutes, v => { minutes = v; }, { min: 1, max: 180, classe: 'petit' }),
      bouton('J’ai fini', () => noter({ s: minutes * 60 }), { 'data-action': 'skiff-manuel' }));
    racine.replaceChildren(el('div', { class: 'seance' },
      el('h1', {}, session.seance.nom),
      carte('Skiff conduit la séance', el('p', {}, 'À la fin, appuie dans Skiff sur « Envoyer dans Carnet » : le résultat arrive ici.'),
        surAndroid() && bouton('Ouvrir Skiff', () => ouvrirSkiff(session.seance), { classe: 'principal', 'data-action': 'skiff-ouvrir' })),
      carte('Rien n’est arrivé ?', el('label', { class: 'champ' }, el('span', {}, 'Coller le résultat'),
        el('input', { type: 'text', name: 'resultat', autocomplete: 'off', onchange: ev => { if (ev.target.value.trim()) coller(ev.target.value); } }))),
      manuel,
      el('div', { class: 'bas' },
        bouton('Continuer sans Skiff', () => session.changer(x => { x.en_cours.phase = 'rame'; }), { classe: 'large', 'data-action': 'sans-skiff' }),
        el('div', { class: 'rangee egale' },
          bouton('Abandonner', () => finir('aujourdhui').catch(e => signaler(`Pas enregistré : ${e.message}`)), { 'data-action': 'abandonner' }),
          boutonDouleur(() => ouvrirDouleur(contenu, { terminer: () => manuel.scrollIntoView() }))))));
  }

  /** Le résultat a pu arriver dans un autre onglet pendant que celui-ci attendait. */
  const revenir = async () => {
    if (document.hidden || c()?.phase !== 'skiff') return;
    const x = await base.lire('seances', session.seance.id);
    if (!x || x.en_cours?.phase !== 'skiff') aller('seance');
  };
  document.addEventListener('visibilitychange', revenir);

  // ——— Fin : ce que la console affiche encore ———
  function fiche() {
    const x = session.seance, { test, segs, appuis } = c();
    const recu = c().skiff, saisie = c().saisie ?? {};
    const p = recu ? { rame_s: recu.faite_s, fini: recu.faite_s >= x.prevue_s - 1 } : ou();
    const testFini = test && (recu ? p.fini || saisie.test_m != null : segs.findIndex(y => y.type === 'test') < p.rang + (p.fini ? 1 : 0));
    const premierCran = x.premiere === 0;
    const vus = recu ? crans(segs, recu.faite_s) : segs.slice(0, p.rang + 1).map(y => y.cran?.absolu).filter(Boolean);
    const garder = (cle, v, montrer = true) => session.changer(y => { y.en_cours.saisie = { ...y.en_cours.saisie, [cle]: v }; }, { montrer });
    const nombre = (cle, texte, unite, max, ici = () => {}) => el('label', { class: 'champ' }, el('span', {}, texte),
      el('input', { type: 'number', inputmode: 'numeric', min: 0, max, name: cle, value: saisie[cle], oninput: ev => {
        // rien n'est redessiné pendant la frappe : le toucher suivant ne se perd pas
        const v = ev.target.valueAsNumber;
        saisie[cle] = Number.isFinite(v) && v > 0 && v <= max ? Math.round(v) : null;
        garder(cle, saisie[cle], false);
        ici();
      } }), el('small', {}, unite));
    const notes = (cle, titre, de) => [el('h3', {}, titre), choix(titre, Array.from({ length: 11 - de }, (_, i) => [i + de, String(i + de)]), saisie[cle], v => garder(cle, v), 'notes')];
    const manque = () => (testFini && !saisie.test_m && !saisie.sans_test) || (premierCran && vus.length > 0 && !saisie.cran_retenu)
      // tant que le dos est sensible, sa note décide de la suite
      || (c().dos_a_noter && saisie.dos == null);
    const valider = bouton('Enregistrer', enregistrer, { classe: 'principal large', disabled: manque(), 'data-action': 'enregistrer' });

    racine.replaceChildren(el('div', { class: 'seance' },
      el('h1', {}, p.fini ? 'Séance finie' : 'Fin de séance'), el('p', { class: 'titre petit' }, `${ecrireDuree(p.rame_s)} de rameur`),
      premierCran && vus.length > 0 && carte('Ton cran', el('p', {}, 'Le dernier cran où tu parlais en phrases complètes, dos à l’aise.'),
        choix('Cran retenu', [...new Set(vus)].map(n => [n, String(n)]), saisie.cran_retenu, v => garder('cran_retenu', v)),
        saisie.cran_retenu && compteur('Ajuster le cran', saisie.cran_retenu, v => garder('cran_retenu', v), { min: 1, max: c().cran_max, classe: 'petit' })),
      testFini && carte('Test', nombre('test_m', 'Distance des 10 minutes', 'm', 5000, () => { valider.disabled = manque(); }),
        choix('Test sans mesure', [['plus_tard', 'Pas de mesure : le refaire plus tard'], ['refuse', 'Pas de mesure : ne plus le demander']], saisie.sans_test, v => garder('sans_test', v), 'liste')),
      carte(recu?.sid ? 'Mesuré par Skiff' : 'Sur la console, si tu veux', nombre('distance_m', 'Distance', 'm', 60000), nombre('watts', 'Watts moyens', 'W', 1000), nombre('cadence', 'Cadence moyenne', 'coups/min', 60)),
      carte('Ressenti, sur 10', c().dos_a_noter && el('p', {}, 'Note ton dos : la prochaine séance en dépend.'), ...notes('effort', 'Effort', 1).flat(), ...notes('dos', 'Gêne au dos', 0).flat()),
      carte('Cette séance', choix('Avis', [['refaire', 'À refaire'], ['eviter', 'À éviter']], saisie.avis, v => garder('avis', saisie.avis === v ? null : v))),
      el('div', { class: 'bas' }, valider)));
  }

  async function enregistrer() {
    try {
      await finir('aujourdhui');
    } catch (e) { signaler(`Pas enregistré : ${e.message}`); }
  }

  return { afficher, nettoyer: () => { battre?.(); vie?.(); document.removeEventListener('visibilitychange', revenir); } };
}
