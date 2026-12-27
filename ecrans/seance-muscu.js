// Muscu guidée : échauffement, tests éventuels, séries, repos, réserve, bilan.

import { bouton, carte, chaque, choix, compteur, el, feuille } from '../modules/elements.js';
import { scene, vignette } from '../modules/demo.js';
import { aExpliquer, EXPLICATIONS, gesteDe } from '../modules/gestes.js';
import { icone } from '../modules/icones.js';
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
import { majuscule, nomChoix, nomExercice, nomSimple, texteDuree, texteReps } from './commun.js';
import { conduirePages, ouvrirGeste, pagesGeste, pagesMots } from './expliquer.js';
import { boutonDouleur, ouvrirDouleur } from './douleur.js';

const DECOMPTE_S = 5;
const COTES = ['Côté gauche', 'Côté droit'];
const RESSENTIS = [['moins', 'Moins que prévu'], ['prevu', 'Comme prévu'], ['plus', 'Nettement plus']];

export default function conduireMuscu({ racine, s, session, finir, aller, signaler }) {
  const { contenu } = s;
  let battre = null, tenue = null, bilan = null, page = null;
  const c = () => session.seance.en_cours;
  const texteEtape = e => (e.mur ? 'contre un mur' : echelle(contenu.programme, e.ex)[e.position].texte);

  function poser(classe, ...enfants) {
    battre?.();
    battre = null;
    if (classe !== 'explique') page = null;
    racine.replaceChildren(el('div', { class: `seance ${classe}` }, ...enfants));
  }
  /** Sous la vidéo : la consigne à retenir, et l'explication complète. */
  const legende = (geste, nom, note) => (geste ? el('div', { class: 'legende' }, el('p', { class: 'cle' }, EXPLICATIONS[geste].cle),
    bouton([icone('question', 22), 'Explication'], () => ouvrirGeste(geste, nom, note), { classe: 'lien', 'data-action': 'explication' })) : null);

  // ——— Mode explication : avant un geste encore neuf, une page à la fois ———
  const vus = () => c().expliques ?? [];
  const neuf = cle => !vus().includes(cle);
  const vu = cle => session.changer(x => { x.en_cours.expliques = [...(x.en_cours.expliques ?? []), cle]; });
  const inconnu = geste => neuf(geste) && aExpliquer(geste, { seances: s.journal.seances, reglage: s.explications });

  /** `cle` : ce qui est expliqué. Un nouvel affichage garde la page où l'on en est. */
  function expliquer(cle, pages, texteFin) {
    if (page?.cle === cle) return page.dessiner();
    page = { cle };
    const derniere = session.seance.series.at(-1);
    page.dessiner = conduirePages({
      pages, texteFin, fini: () => { page = null; vu(cle); },
      montrer: (...enfants) => { poser('explique', ...enfants); suivreRepos(); },
      pied: () => c().repos_fin && c().phase === 'series' && barreRepos(derniere, { courte: true }),
    });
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
    const e = phase === 'series' && !c().question && c().etapes[c().rang];
    const geste = e && gesteDe(e.ex, e.position, e.mur);
    if (geste && !tenue?.debut && inconnu(geste)) return expliquer(geste, pagesGeste(geste, e.nom, majuscule(texteEtape(e)) + '.'), 'À toi');
    if (phase === 'echauffement') echauffement();
    else if (phase === 'tests') tests();
    else if (phase === 'niveaux') niveaux();
    else if (phase === 'bilan') montrerBilan();
    else if (c().question) question();
    else serie();
  }

  // ——— Échauffement ———
  function echauffement() {
    const { echauffement: liste, echauffement_fin: fin, etapes, repos_s } = c();
    const premiere = etapes[0], muscuNeuve = !s.journal.seances.some(x => x.fin && x.genre === 'muscu');
    if (premiere && neuf('mots') && s.explications !== 'jamais' && (muscuNeuve || s.explications === 'toujours')) {
      return expliquer('mots', pagesMots({ geste: gesteDe(premiere.ex, premiere.position, premiere.mur) ?? 'squat', reps: etapes.find(e => !e.tenue)?.min, reserve: etapes.find(e => e.reserve)?.reserve, repos_s: premiere.repos_s ?? repos_s ?? 90 }), 'Compris');
    }
    const n = Math.min(c().echauffement_rang ?? 0, liste.length - 1), x = liste[n], dernier = n >= liste.length - 1;
    const geste = gesteDe(x.ex);
    const aller_a = m => session.changer(y => { y.en_cours.echauffement_rang = m; y.en_cours.echauffement_fin = null; });
    const finirEchauffement = () => session.changer(y => {
      y.en_cours.phase = y.en_cours.tests.length ? 'tests' : y.en_cours.etapes.length ? 'series' : 'bilan';
    });
    const temps = el('p', { class: 'grand-temps' }, x.duree_s ? ecrireDuree(x.duree_s) : `${x.reps} fois`);
    poser('serie',
      el('div', { class: 'avancee', role: 'img', 'aria-label': `Mouvement ${n + 1} sur ${liste.length}` }, liste.map((_, i) => el('i', { class: i <= n ? 'vu' : '' }))),
      el('header', { class: 'tete-seance' }, el('p', { class: 'mot-cle' }, `Échauffement, ${n + 1} sur ${liste.length}`), el('h1', {}, nomSimple(x.ex))),
      geste && el('div', { class: 'scene' }, scene(contenu, x.ex, 0, geste), legende(geste, nomSimple(x.ex))),
      temps, x.par === 'sens' && el('p', { class: 'gros centre' }, 'dans chaque sens'),
      el('div', { class: 'bas' },
        x.duree_s && !fin && bouton('Lancer le chronomètre', () => { debloquer(); session.changer(y => { y.en_cours.echauffement_fin = Date.now() + x.duree_s * 1000; }); }, { classe: 'large', 'data-action': 'chrono' }),
        dernier ? bouton('Échauffement fini', finirEchauffement, { classe: 'principal large', 'data-action': 'echauffement-fini' })
          : [bouton('Mouvement suivant', () => aller_a(n + 1), { classe: 'principal large', 'data-action': 'echauffement-suivant' }),
            bouton('Passer l’échauffement', finirEchauffement, { classe: 'lien', 'data-action': 'echauffement-fini' })],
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

    const geste = gesteDe(e.ex, e.position, e.mur);
    const faites = session.seance.series.filter(x => x.ex === e.ex);
    poser(`serie${etat.repos_fin ? ' en-repos' : ''}`,
      el('div', { class: 'avancee', role: 'img', 'aria-label': `Exercice ${exercices.indexOf(e.ex) + 1} sur ${exercices.length}` }, exercices.map((_, i) => el('i', { class: i <= exercices.indexOf(e.ex) ? 'vu' : '' }))),
      el('header', { class: 'tete-seance' },
        el('div', { class: 'ligne-titre' }, el('h1', {}, e.nom), el('span', { class: 'doux' }, `${exercices.indexOf(e.ex) + 1} / ${exercices.length}`)),
        el('p', {}, majuscule(texteEtape(e)))),
      !enTenue && etat.repos_fin && barreRepos(derniere),
      !enTenue && el('div', { class: 'scene' }, scene(contenu, e.ex, e.position, geste), legende(geste, e.nom, majuscule(texteEtape(e)) + '.')),
      !enTenue && !geste && el('p', { class: 'doux' }, contenu.programme.exercices[e.ex].consigne),
      reglage,
      el('div', { class: 'effort' },
        !enTenue && el('div', { class: 'ronds', 'aria-hidden': 'true' }, Array.from({ length: e.sur }, (_, i) => el('i', { class: i + 1 < e.serie ? 'fait' : i + 1 === e.serie ? 'ici' : '' }, i + 1 < e.serie ? String(faites.find(x => x.serie === i + 1)?.fait ?? '–') : String(i + 1)))),
        el('p', { class: 'numero' }, `Série ${e.serie} sur ${e.sur}`, el('strong', {}, `${texteReps(e)}${e.tenue ? '' : ' fois'}`)),
        e.tenue ? zoneTenue(e, rang) : [
          el('p', { class: 'doux centre' }, `Arrête-toi quand il t’en reste ${e.reserve} en réserve.`),
          el('p', { class: 'gros centre' }, 'Combien en as-tu fait ?'),
          compteur('Répétitions faites', etat.valeur, n => session.changer(x => { if (x.en_cours.rang === rang) x.en_cours.valeur = n; }, { montrer: false }), { classe: 'geant' }),
          etat.avant[e.ex] && el('p', { class: 'doux centre' }, `Dernière fois : ${etat.avant[e.ex].join(', ')}`),
          bouton('Série faite', () => { debloquer(); session.changer(x => S.valider(x, rang, x.en_cours.valeur, Date.now())); }, { classe: 'principal large', 'data-action': 'serie-faite' }),
        ]),
      !enTenue && el('div', { class: 'bas' },
        el('div', { class: 'rangee egale' }, bouton('Passer', () => ouvrirPasser(e, rang), { 'data-action': 'passer' }), douleur([e.ex, ...(derniere ? [derniere.ex] : [])]))));
    if (!enTenue) suivreRepos();
  }

  function barreRepos(derniere, { courte = false } = {}) {
    return el('div', { class: 'repos' },
      el('div', { class: 'jauge' }, el('i', {})),
      el('div', { class: 'ligne-repos' }, el('span', { class: 'mot' }, 'Repos'), el('strong', { class: 'temps' }),
        bouton('−15 s', () => session.changer(x => S.reglerRepos(x, -15)), { classe: 'petit' }), bouton('+15 s', () => session.changer(x => S.reglerRepos(x, 15)), { classe: 'petit', 'data-action': 'plus-15' })),
      derniere && !courte && el('div', { class: 'charge' }, el('span', {}, `${nomExercice(contenu, derniere.ex)}, série ${derniere.serie}`),
        compteur('Corriger la série précédente', derniere.fait, n => session.changer(x => S.corriger(x, n - x.series.at(-1).fait), { montrer: false }), { lire: n => (derniere.tenue ? `${n} s` : String(n)), classe: 'petit' })));
  }

  function suivreRepos() {
    const { repos_fin: fin, repos_s } = c();
    if (!fin) return taire();
    programmer([{ a: fin, son: 'bip' }]);
    const barre = racine.querySelector('.repos');
    if (!barre) return;
    const temps = racine.querySelector('.repos .temps'), mot = racine.querySelector('.repos .mot'), jauge = racine.querySelector('.repos .jauge i');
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

  const etapeTest = t => (t.type === 'pompes_sol' ? echelle(contenu.programme, 'pompes').findIndex(x => x.niveau === 2) : 1);
  const gesteTest = t => gesteDe(t.ex, etapeTest(t));
  function tests() {
    const { tests: liste, resultats } = c();
    if (!resultats) {
      const { gainage_creux_position: position } = contenu.programme.tests;
      poser('', el('h1', {}, liste.length > 1 ? 'Les tests' : 'Un test'),
        el('p', { class: 'gros' }, `${liste.length > 1 ? 'Ils servent' : 'Il sert'} à régler le programme à ton niveau, et à voir tes progrès.`),
        el('ul', { class: 'vignettes' }, liste.map(t => el('li', {}, gesteTest(t) ? bouton([vignette(gesteTest(t)), el('strong', {}, t.nom), el('small', {}, t.tenue ? 'tenir la position' : `s’arrêter à ${t.reserve} en réserve`)], () => ouvrirGeste(gesteTest(t), t.nom), { classe: 'tuile' }) : el('strong', {}, t.nom)))),
        liste.some(t => t.tenue) && el('p', { class: 'doux' }, `Gainage creux : ${position}`),
        el('div', { class: 'bas' },
          bouton(liste.length > 1 ? 'Faire les tests' : 'Faire le test', () => session.changer(x => { x.en_cours.resultats = {}; x.en_cours.valeur_test = 0; }), { classe: 'principal large', 'data-action': 'tests' }),
          el('div', { class: 'rangee egale' }, bouton('Plus tard', () => apresTests(null), { 'data-action': 'tests-plus-tard' }), bouton(liste.length > 1 ? 'Ne pas les faire' : 'Ne pas le faire', () => apresTests(null, true), { 'data-action': 'tests-refuses' })),
          douleur([])));
      return;
    }
    const t = liste.find(x => !(x.type in resultats));
    const noter = v => (liste.filter(x => !(x.type in resultats)).length > 1
      ? session.changer(x => { x.en_cours.resultats[t.type] = v; x.en_cours.valeur_test = 0; })
      : apresTests({ ...resultats, [t.type]: v }));
    const enTenue = !!tenue?.debut, geste = gesteTest(t);
    if (!enTenue && inconnu(geste)) return expliquer(geste, pagesGeste(geste, t.nom), 'Au test');
    poser('serie', el('header', { class: 'tete-seance' }, el('h1', {}, `Test : ${t.nom.toLowerCase()}`), el('p', {}, t.tenue ? contenu.programme.tests.gainage_creux_position : t.ex === 'pompes' ? `Au sol. Arrête-toi quand il t’en reste ${t.reserve}, jamais au maximum.` : `Arrête-toi quand il t’en reste ${t.reserve}.`)),
      !enTenue && el('div', { class: 'scene' }, scene(contenu, t.ex, etapeTest(t), geste), legende(geste, t.nom)),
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
