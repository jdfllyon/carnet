// Muscu guidée : échauffement, tests éventuels, séries, repos, réserve, bilan.

import { bouton, carte, chaque, choix, compteur, dessin, el, feuille } from '../modules/elements.js';
import { evenement, proposition, situation } from '../modules/carnet.js';
import { debloquer, programmer, taire } from '../modules/alarme.js';
import { ajouterJours, ecrireJour } from '../moteur/dates.js';
import { rejouer } from '../moteur/etat.js';
import { ecrireDuree } from '../moteur/horloge.js';
import { construireMuscu, testsComplets } from '../moteur/muscu.js';
import { echelle } from '../moteur/programme.js';
import { enDebut, niveauxApresTest, positionsDe, preparer } from '../moteur/progression.js';
import * as S from '../moteur/suivi.js';
import { chargeProposee, reglageCharge } from './charge.js';
import { nomChoix, nomExercice, nomSimple, texteDuree, texteReps } from './commun.js';
import { boutonDouleur, ouvrirDouleur } from './douleur.js';

const DECOMPTE_S = 5;
const COTES = ['Côté gauche', 'Côté droit'];
const RESSENTIS = [['moins', 'Moins que prévu'], ['prevu', 'Comme prévu'], ['plus', 'Nettement plus']];

export default function conduireMuscu({ racine, s, session, finir, aller, signaler }) {
  const { contenu } = s;
  let battre = null, tenue = null, bilan = null;
  const c = () => session.seance.en_cours;
  const texteEtape = e => (e.mur ? 'contre un mur' : echelle(contenu.programme, e.ex)[e.position].texte);

  function poser(classe, ...enfants) {
    battre?.();
    battre = null;
    racine.replaceChildren(el('div', { class: `seance ${classe}` }, ...enfants));
  }
  const rythmer = f => { f(); battre = chaque(200, f); };

  const douleur = exercices => boutonDouleur(() => ouvrirDouleur(contenu, {
    exercices: [...new Set(exercices)],
    arreterExercice: ex => { tenue = null; taire(); session.changer(x => S.douleur(x, ex)); },
    terminer: finirIci,
  }));
  const finirIci = () => session.changer(x => { x.en_cours.phase = 'bilan'; x.en_cours.question = null; });

  function afficher() {
    if (bilan) return;
    const { phase } = c();
    if (phase === 'echauffement') echauffement();
    else if (phase === 'tests') tests();
    else if (phase === 'niveaux') niveaux();
    else if (phase === 'bilan') montrerBilan();
    else if (c().question) question();
    else serie();
  }

  // ——— Échauffement ———
  function echauffement() {
    const { echauffement: liste, echauffement_fin: fin } = c();
    const chrono = liste.find(x => x.duree_s);
    const temps = el('p', { class: 'grand-temps' }, chrono && ecrireDuree(chrono.duree_s));
    poser('',
      el('h1', {}, 'Échauffement'),
      temps,
      el('ul', { class: 'places' }, liste.map(x => el('li', {}, el('span', {}, nomSimple(x.ex)),
        el('small', {}, x.duree_s ? texteDuree(x.duree_s) : `${x.reps} fois${x.par === 'sens' ? ' dans chaque sens' : ''}`)))),
      el('div', { class: 'bas' },
        chrono && !fin && bouton('Lancer le chronomètre', () => { debloquer(); session.changer(x => { x.en_cours.echauffement_fin = Date.now() + chrono.duree_s * 1000; }); }, { 'data-action': 'chrono' }),
        bouton('Échauffement fini', () => session.changer(x => {
          x.en_cours.phase = x.en_cours.tests.length ? 'tests' : x.en_cours.etapes.length ? 'series' : 'bilan';
        }), { classe: 'principal large', 'data-action': 'echauffement-fini' }),
        el('div', { class: 'rangee egale' }, bouton('Quitter', () => aller('aujourdhui')), douleur([]))));
    if (!fin) return taire();
    programmer([{ a: fin, son: 'fin' }]);
    rythmer(() => { temps.textContent = ecrireDuree((fin - Date.now()) / 1000); });
  }

  // ——— Une série ———
  function serie() {
    const etat = c(), { rang } = etat, e = etat.etapes[rang];
    const exercices = [...new Set(etat.etapes.map(x => x.ex))];
    const derniere = session.seance.series.at(-1);
    if (tenue?.rang !== rang) tenue = null;
    const enTenue = !!tenue?.debut;
    const reserve = e.tenue ? 'arrête avant que la position se dégrade' : `garde ${e.reserve} répétitions en réserve`;

    let reglage = null;
    if (e.charge && !enTenue) {
      // un élastique retiré ou renommé depuis ne peut plus être choisi
      const connue = S.chargeDe(session.seance, e.ex);
      const valide = connue != null && (e.charge.type !== 'elastique' || s.elastiques.includes(connue));
      const valeur = valide ? connue : chargeProposee(contenu, e, s.elastiques);
      const poserCharge = v => session.changer(x => S.charger(x, e.ex, v), { montrer: e.charge.type !== 'sac' });
      reglage = reglageCharge(e, valeur, s.elastiques, poserCharge);
      if (!valide) poserCharge(valeur);
    }

    poser('',
      el('header', { class: 'tete-seance' },
        el('div', { class: 'ligne-titre' }, el('h1', {}, e.nom), el('span', { class: 'doux' }, `${exercices.indexOf(e.ex) + 1} / ${exercices.length}`)),
        el('p', {}, texteEtape(e))),
      !enTenue && el('div', { class: 'geste' }, dessin(contenu, e.ex, e.position), el('p', { class: 'doux' }, contenu.programme.exercices[e.ex].consigne)),
      reglage,
      el('div', { class: 'effort' },
        el('p', { class: 'numero' }, `Série ${e.serie} sur ${e.sur}`, el('span', { class: 'doux' }, texteReps(e))),
        e.tenue ? zoneTenue(e, rang) : [
          compteur('Répétitions', etat.valeur, n => session.changer(x => { if (x.en_cours.rang === rang) x.en_cours.valeur = n; }, { montrer: false }), { classe: 'geant' }),
          el('p', { class: 'doux centre' }, etat.avant[e.ex] && [`dernière fois : ${etat.avant[e.ex].join(', ')}`, el('br')], reserve),
          bouton('Série faite', () => { debloquer(); session.changer(x => S.valider(x, rang, x.en_cours.valeur, Date.now())); }, { classe: 'principal large', 'data-action': 'serie-faite' }),
        ]),
      !enTenue && el('div', { class: 'bas' },
        etat.repos_fin && barreRepos(derniere),
        el('div', { class: 'rangee egale' }, bouton('Passer', () => ouvrirPasser(e, rang), { 'data-action': 'passer' }), douleur([e.ex, ...(derniere ? [derniere.ex] : [])]))));
    if (!enTenue) suivreRepos();
  }

  function barreRepos(derniere) {
    return el('div', { class: 'repos' },
      el('div', { class: 'jauge' }, el('i', {})),
      el('div', { class: 'ligne-repos' }, el('span', { class: 'mot' }, 'Repos'), el('strong', { class: 'temps' }),
        bouton('−15 s', () => session.changer(x => S.reglerRepos(x, -15)), { classe: 'petit' }), bouton('+15 s', () => session.changer(x => S.reglerRepos(x, 15)), { classe: 'petit', 'data-action': 'plus-15' })),
      derniere && el('div', { class: 'charge' }, el('span', {}, `${nomExercice(contenu, derniere.ex)}, série ${derniere.serie}`),
        compteur('Corriger la série précédente', derniere.fait, n => session.changer(x => S.corriger(x, n - x.series.at(-1).fait), { montrer: false }), { lire: n => (derniere.tenue ? `${n} s` : String(n)), classe: 'petit' })));
  }

  function suivreRepos() {
    const { repos_fin: fin, repos_s } = c();
    if (!fin) return taire();
    programmer([{ a: fin, son: 'bip' }]);
    const barre = racine.querySelector('.repos'), temps = racine.querySelector('.repos .temps'), mot = racine.querySelector('.repos .mot'), jauge = racine.querySelector('.repos .jauge i');
    rythmer(() => {
      const reste = (fin - Date.now()) / 1000;
      barre.classList.toggle('fini', reste <= 0);
      mot.textContent = reste > 0 ? 'Repos' : 'Repos fini';
      temps.textContent = reste > 0 ? ecrireDuree(Math.ceil(reste)) : `+${ecrireDuree(-reste)}`;
      jauge.style.transform = `scaleX(${Math.max(0, Math.min(1, reste / repos_s))})`;
    });
  }

  // ——— Tenue : décompte, bip à la cible, double bip au haut de la fourchette, arrêt libre ———
  function zoneTenue(e, rang) {
    const cotes = e.par ? COTES : [null];
    if (!tenue?.debut) {
      const n = tenue?.temps.length ?? 0;
      return [
        cotes[n] && el('p', { class: 'cote' }, cotes[n]),
        el('p', { class: 'grand-temps' }, `${e.cible} s`),
        el('p', { class: 'doux centre' }, [n ? `gauche : ${tenue.temps[0]} s` : c().avant[e.ex] && `dernière fois : ${c().avant[e.ex].map(x => `${x} s`).join(', ')}`, 'arrête avant que la position se dégrade'].filter(Boolean).join(' · ')),
        bouton('Démarrer', () => {
          debloquer();
          tenue = { rang, temps: tenue?.temps ?? [], debut: Date.now() + DECOMPTE_S * 1000 };
          afficher();
        }, { classe: 'principal large', 'data-action': 'tenir' }),
      ];
    }
    return chronoTenue({ titre: cotes[tenue.temps.length], cible: e.cible, max: e.max, debut: tenue.debut, arreter: t => {
      const temps = [...tenue.temps, t];
      taire();
      tenue = temps.length < cotes.length ? { rang, temps } : null;
      if (tenue) afficher();
      else session.changer(x => S.valider(x, rang, Math.min(...temps), Date.now()));
    } });
  }

  /** Une fois posé, l'écran entier arrête le chronomètre. */
  function chronoTenue({ titre, cible = null, max = null, debut, arreter }) {
    const temps = el('strong', { class: 'temps-tenue' }), mot = el('span', {});
    const zone = el('button', { type: 'button', class: 'tenue', 'data-action': 'lacher', onclick: () => {
      const t = Math.floor((Date.now() - debut) / 1000);
      if (t < 0) { tenue = { ...tenue, debut: null }; taire(); afficher(); } else arreter(t);
    } }, titre && el('span', { class: 'cote' }, titre), temps, mot, el('span', { class: 'consigne' }, 'Toucher pour arrêter'));
    programmer([...[3, 2, 1].map(n => ({ a: debut - n * 1000, son: 'tic' })), { a: debut, son: 'bip' },
      ...(cible && cible < max ? [{ a: debut + cible * 1000, son: 'bip' }] : []), ...(max ? [{ a: debut + max * 1000, son: 'double' }] : [])]);
    queueMicrotask(() => rythmer(() => {
      const t = (Date.now() - debut) / 1000;
      temps.textContent = t < 0 ? String(Math.ceil(-t)) : String(Math.floor(t));
      zone.classList.toggle('prepare', t < 0);
      zone.classList.toggle('atteint', cible != null && t >= cible);
      mot.textContent = t < 0 ? 'en place' : cible == null ? 'secondes' : t >= max ? 'haut de la fourchette' : t >= cible ? 'cible atteinte' : `cible ${cible} s`;
    }));
    return zone;
  }

  function ouvrirPasser(e, rang) {
    feuille('Passer', fermer => el('div', { class: 'pile' },
      bouton('Cette série', () => { fermer(); tenue = null; session.changer(x => S.passer(x, rang)); }, { 'data-action': 'passer-serie' }),
      bouton(`Tout l’exercice : ${e.nom}`, () => { fermer(); tenue = null; session.changer(x => S.passerExercice(x, e.ex)); }, { 'data-action': 'passer-exercice' }),
      bouton('Terminer la séance', () => { fermer(); finirIci(); }, { 'data-action': 'finir-seance' })));
  }

  // ——— « Il t'en restait… » ———
  function question() {
    const { question: ex, etapes, semaine } = c();
    const derniere = session.seance.series.findLast(x => x.ex === ex);
    const prevue = etapes.find(x => x.ex === ex)?.reserve;
    const repondre = async v => {
      await session.changer(x => S.ressentir(x, ex, v));
      if (v === 'moins' && ex === 'pompes' && enDebut(semaine)) mainsPlusHaut(derniere.position);
    };
    poser('', el('h1', {}, nomExercice(contenu, ex)), el('p', { class: 'titre petit' }, 'Il t’en restait…'),
      el('p', { class: 'doux' }, `Prévu : ${prevue} répétitions en réserve.`),
      choix('Réserve', RESSENTIS, null, repondre, 'liste'),
      el('div', { class: 'bas' }, c().repos_fin && barreRepos(session.seance.series.at(-1)), douleur([ex])));
    suivreRepos();
  }

  function mainsPlusHaut(position) {
    const noms = echelle(contenu.programme, 'pompes');
    if (position > 0) {
      feuille('Mains plus haut ?', fermer => [
        el('p', {}, `La prochaine fois : ${noms[position - 1].texte}, pour garder plus de réserve.`),
        el('div', { class: 'rangee' }, bouton('Oui', async () => {
          fermer();
          try { await evenement('position', { ex: 'pompes', position: position - 1 }); } catch (e) { signaler(`Pas enregistré : ${e.message}`); }
        }, { classe: 'principal', 'data-action': 'plus-haut' }), bouton('Garder', fermer))]);
    } else {
      feuille('Mains plus haut', fermer => [el('p', {}, 'La prochaine fois, pose les mains sur un appui plus haut, ou contre un mur. Plus le corps est droit debout, plus c’est facile.'),
        bouton('Compris', fermer, { classe: 'principal' })]);
    }
  }

  // ——— Tests de force ———
  const etatDuJour = () => rejouer(contenu, s.journal, session.seance.jour);
  const args = x => ({
    semaine: x.en_cours.semaine, modele: x.modele, minutes: x.en_cours.minutes, jour: x.jour, materiel: x.materiel, courbatures: x.courbatures,
    reponses_douleur: x.reponses_douleur, changements: x.changements, lendemain: x.en_cours.lendemain,
  });

  /** resultats : null si les tests sont remis ou refusés. */
  const apresTests = (resultats, refuses = false) => session.changer(x => {
    tenue = null;
    const faits = Object.fromEntries(Object.entries(resultats ?? {}).filter(([, v]) => v != null));
    const fait = Object.keys(faits).length > 0;
    const etat = etatDuJour(), e = preparer(contenu, etat, args(x));
    const m = construireMuscu(contenu, etat, { ...args(x), tests: fait ? faits : false });
    if (fait) x.tests = faits;
    if (refuses) x.tests_refuses = true;
    const avant = positionsDe(contenu.programme, e);
    const nouveaux = fait && testsComplets(contenu, e, x.en_cours.semaine, x.jour) ? niveauxApresTest(contenu.programme, faits, x.materiel) : {};
    const changes = Object.entries(nouveaux).map(([ex, vers]) => ({ ex, de: avant[ex] ?? 0, vers })).filter(n => n.de !== n.vers);
    const dernieres = { ...x.en_cours.avant };
    for (const ex of Object.keys(nouveaux)) delete dernieres[ex];
    x.plan = m.plan;
    x.prevues = m.prevues;
    const suivi = S.debutSeries(m.etapes.filter(y => !x.douleurs.includes(y.ex)));
    // les charges acceptées avant la séance restent, sauf là où le test change l'étape
    const charges = Object.fromEntries(Object.entries(x.en_cours.charges).filter(([ex]) => !changes.some(n => n.ex === ex)));
    x.en_cours = { ...x.en_cours, ...suivi, charges, avant: dernieres, niveaux: changes, phase: changes.length ? 'niveaux' : suivi.phase };
  });

  function tests() {
    const { tests: liste, resultats } = c();
    if (!resultats) {
      const { gainage_creux_position: position } = contenu.programme.tests;
      poser('', el('h1', {}, liste.length > 1 ? 'Les tests' : 'Un test'),
        carte(null, el('ul', { class: 'places' }, liste.map(t => el('li', {}, el('span', {}, t.nom), el('small', {}, t.tenue ? 'tenir la position' : `s’arrêter à ${t.reserve} en réserve`)))),
          liste.some(t => t.tenue) && el('p', { class: 'doux' }, `Gainage creux : ${position}`)),
        el('div', { class: 'bas' },
          bouton('Faire les tests', () => session.changer(x => { x.en_cours.resultats = {}; x.en_cours.valeur_test = 0; }), { classe: 'principal large', 'data-action': 'tests' }),
          el('div', { class: 'rangee egale' }, bouton('Plus tard', () => apresTests(null), { 'data-action': 'tests-plus-tard' }), bouton('Ne pas les faire', () => apresTests(null, true), { 'data-action': 'tests-refuses' })),
          douleur([])));
      return;
    }
    const t = liste.find(x => !(x.type in resultats));
    const noter = v => (liste.filter(x => !(x.type in resultats)).length > 1
      ? session.changer(x => { x.en_cours.resultats[t.type] = v; x.en_cours.valeur_test = 0; })
      : apresTests({ ...resultats, [t.type]: v }));
    const etape = t.type === 'pompes_sol' ? echelle(contenu.programme, 'pompes').findIndex(x => x.niveau === 2) : 1;
    const enTenue = !!tenue?.debut;
    poser('', el('header', { class: 'tete-seance' }, el('h1', {}, `Test : ${t.nom.toLowerCase()}`), el('p', {}, t.tenue ? contenu.programme.tests.gainage_creux_position : t.ex === 'pompes' ? `Au sol. Arrête-toi quand il t’en reste ${t.reserve}, jamais au maximum.` : `Arrête-toi quand il t’en reste ${t.reserve}.`)),
      !enTenue && dessin(contenu, t.ex, etape),
      el('div', { class: 'effort' }, !t.tenue ? [
        compteur('Répétitions', c().valeur_test, n => session.changer(x => { x.en_cours.valeur_test = n; }, { montrer: false }), { classe: 'geant' }),
        bouton('Test fini', () => noter(c().valeur_test), { classe: 'principal large', 'data-action': 'test-fini' }),
      ] : enTenue ? chronoTenue({ debut: tenue.debut, arreter: v => { taire(); tenue = null; noter(v); } })
        : bouton('Démarrer', () => { debloquer(); tenue = { test: t.type, temps: [], debut: Date.now() + DECOMPTE_S * 1000 }; afficher(); }, { classe: 'principal large', 'data-action': 'tenir' })),
      !enTenue && el('div', { class: 'bas rangee egale' }, bouton('Sauter ce test', () => noter(null)), boutonDouleur(() => ouvrirDouleur(contenu, {
        exercices: [t.ex], terminer: finirIci,
        arreterExercice: async ex => { await session.changer(x => { x.douleurs = [...new Set([...x.douleurs, ex])]; }, { montrer: false }); noter(null); },
      }))));
  }

  function niveaux() {
    poser('', el('h1', {}, 'Tes nouveaux niveaux'), el('p', { class: 'doux' }, 'D’après les tests. Ils valent dès maintenant.'),
      c().niveaux.map(({ ex, de, vers }) => {
        const e = echelle(contenu.programme, ex);
        return carte(nomExercice(contenu, ex), el('p', { class: 'changement' }, el('span', {}, e[de].texte), el('strong', {}, e[vers].texte)));
      }),
      el('div', { class: 'bas' }, bouton('Continuer', () => session.changer(x => { x.en_cours.phase = x.en_cours.etapes.length ? 'series' : 'bilan'; }), { classe: 'principal large', 'data-action': 'niveaux-vus' })));
  }

  // ——— Bilan : la séance est close dès qu'il s'affiche ———
  async function montrerBilan() {
    bilan = true;
    taire();
    const x = session.seance, { avant } = x.en_cours;
    const mieux = Object.keys(x.plan).filter(ex => {
      const faits = x.series.filter(y => y.ex === ex).map(y => y.fait);
      return avant[ex] && faits.length >= avant[ex].length && faits.reduce((a, b) => a + b, 0) > avant[ex].reduce((a, b) => a + b, 0);
    });
    const duree = Math.max(1, Math.round((Date.now() - (x.instant ?? Date.parse(x.debut))) / 60000));
    try {
      const gardee = await finir(null);
      const jour = await situation(), suite = proposition(jour);
      const demain = await situation(ajouterJours(jour.jour, 1));
      const prochaine = proposition(demain, null, null).choix;
      const rameur = suite.choix.genre === 'rameur' && suite.choix;
      poser('bilan', el('h1', {}, gardee ? 'Séance finie' : 'Rien à enregistrer'),
        gardee && carte(null,
          el('p', { class: 'titre' }, `${x.series.length} série${x.series.length > 1 ? 's' : ''} sur ${x.prevues}, en ${duree} min`),
          mieux.length > 0 && el('p', {}, `Mieux que la dernière fois : ${mieux.map(ex => nomExercice(contenu, ex).toLowerCase()).join(', ')}.`),
          el('p', {}, !prochaine ? 'Demain, le questionnaire de santé sera à refaire.' : prochaine.place ? `Demain, au choix : ${nomChoix(prochaine)}.` : prochaine.ouverture ? `La semaine suivante s’ouvre ${ecrireJour(prochaine.ouverture)}.` : 'Demain : repos ou marche.')),
        rameur && gardee && carte('Pour enchaîner', el('p', {}, `${nomChoix(rameur)}, ${Math.round(rameur.duree_min)} min`), bouton('Commencer le rameur', () => aller(`avant/${rameur.place}`), { 'data-action': 'enchainer' })),
        el('div', { class: 'bas' }, bouton('Retour à aujourd’hui', () => aller('aujourdhui'), { classe: 'principal large', 'data-action': 'fini' })));
    } catch (e) {
      bilan = null;
      signaler(`Pas enregistré : ${e.message}`);
      poser('', el('h1', {}, 'Pas encore enregistré'), bouton('Réessayer', afficher, { classe: 'principal large' }));
    }
  }

  return { afficher, nettoyer: () => battre?.() };
}
