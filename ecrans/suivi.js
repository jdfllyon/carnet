// L'onglet « Suivi » : le point de la semaine, le poids, le tour de taille, les séances et les apports.
// Ni rouge, ni reproche : une donnée qui manque est dite, rien n'est inventé.

import { bouton, carte, el } from '../modules/elements.js';
import { icone } from '../modules/icones.js';
import * as base from '../modules/base.js';
import { copier } from '../modules/carnet.js';
import { graphe, nombre } from '../modules/graphe.js';
import { accepterProposition, garderObjectif, noterMesure, pointDe, retirerMesure, situationSuivi } from '../modules/suivi.js';
import { ajouterJours, ecrireJour } from '../moteur/dates.js';
import { echelle } from '../moteur/programme.js';
import { positionsDe } from '../moteur/progression.js';
import { SIGNES } from '../moteur/objectif.js';
import { seriesExercices, seriesRameur, troisiemeLecture } from '../moteur/series.js';
import { apportMoyen, courbePoids, mediane, parJour, tendancePoids, tourDeTaille } from '../moteur/tendances.js';
import { nomExercice } from './commun.js';

const VUES = { poids: 'Poids', taille: 'Tour de taille', muscu: 'Muscu', rameur: 'Rameur', apports: 'Apports' };
const HISTOIRE = 182;   // jours montrés sur les courbes
const PLAGES = { poids: [30, 250], taille: [40, 200] };
const GESTE = [
  'Le matin, à jeun, après les toilettes, deux matins par semaine.',
  'Debout, pieds à la largeur des épaules, bras le long du corps.',
  'À mi-chemin entre la dernière côte et l’os de la hanche, toujours à la même hauteur.',
  'Ruban horizontal, sur la peau, sans serrer.',
  'Souffler normalement, sans rentrer le ventre, puis lire. Relire une seconde fois.',
];
const NUTRIMENTS = [['fibres', 'Fibres', 'g'], ['calcium', 'Calcium', 'mg'], ['fer', 'Fer', 'mg'], ['zinc', 'Zinc', 'mg'], ['iode', 'Iode', 'µg'], ['b12', 'Vitamine B12', 'µg'], ['omega3', 'Oméga-3 (ALA)', 'g']];

const virgule = (v, d = 1) => nombre(v, d);
const signe = (v, d) => `${v > 0 ? '+' : ''}${virgule(v, d)}`;
const texteObjectif = ecart => (ecart < 0 ? `${Math.round(-ecart * 100)} % de moins` : 'maintien');

export function textePoids(t) {
  if (!t || t.manque) return t?.manque ?? 'Pas encore assez de pesées pour une tendance : une par semaine suffit.';
  const sens = Math.abs(t.pct_par_semaine) < 0.25 ? 'stable' : `${signe(t.kg_par_semaine, 2)} kg par semaine`;
  return `Autour de ${virgule(t.valeur)} kg, ${sens}.`;
}

export function texteTaille(t) {
  if (t.manque) return t.manque;
  const n = `${virgule(Math.abs(t.delta_cm))} cm en 8 semaines`;
  return {
    baisse_confirmee: `Baisse confirmée : ${n}.`,
    baisse_probable: `Baisse probable : ${n}, à confirmer.`,
    trop_variable: 'Les mesures varient trop pour juger. Une variation de 1 à 2 cm est normale.',
    hausse: `En hausse : ${n}. La tendance se juge avec le poids.`,
    pas_de_baisse: 'Pas de baisse nette sur 8 semaines. Une variation de 1 à 2 cm est normale.',
  }[t.verdict];
}

export default async function suivi({ racine, aller, signaler, suite: [vue], rafraichir }) {
  const s = await situationSuivi();
  const ici = VUES[vue] ? vue : null;
  racine.dataset.vue = ici ?? 'accueil';
  racine.append(el('header', { class: 'entete' }, ici && bouton('Retour', () => aller('suivi'), { classe: 'lien' }), el('h1', {}, ici ? VUES[ici] : 'Suivi')));
  const depuis = ajouterJours(s.jour, -HISTOIRE);
  const recents = liste => liste.filter(p => p.jour >= depuis && p.jour <= s.jour);
  const garde = async geste => { await geste; copier(signaler); await rafraichir(); };

  await { poids, taille, muscu, rameur, apports, accueil }[ici ?? 'accueil']();

  function accueil() {
    const derniere = (type, unite) => { const m = s.mesures.filter(x => x.type === type).sort((a, b) => b.jour.localeCompare(a.jour))[0]; return m ? `${virgule(m.valeur)} ${unite}` : 'à noter'; };
    const fini = genre => { const n = s.seances.filter(x => x.fin && x.genre === genre).length; return n ? `${n} séance${n > 1 ? 's' : ''}` : 'rien encore'; };
    const TUILES = { poids: ['poids', derniere('poids', 'kg')], taille: ['ruban', derniere('taille', 'cm')], muscu: ['haltere', fini('muscu')], rameur: ['rameur', fini('rameur')], apports: ['assiette', 'sur 7 jours'] };
    racine.append(el('ul', { class: 'vignettes trois' }, Object.entries(VUES).map(([cle, nom]) => el('li', {},
      bouton([icone(TUILES[cle][0], 34), el('strong', {}, nom), el('small', {}, TUILES[cle][1])], () => aller(`suivi/${cle}`), { classe: 'tuile', 'data-action': cle })))), point());
  }

  function point() {
    const bloc = (...enfants) => { const c = carte('Point de la semaine', ...enfants); c.dataset.point = ''; return c; };
    if (!s.complet) return bloc(el('p', {}, 'Le profil du fichier de contenu est incomplet : pas de point.'));
    const p = pointDe(s), chiffres = !s.reglages.sans_chiffres;
    const genres = Object.entries(p.seances).filter(([g]) => g !== 'total').map(([g, n]) => `${n} ${g}`).join(', ');
    const lignes = [
      ['Séances en 7 jours', p.seances.total ? `${p.seances.total} : ${genres}` : 'aucune notée'],
      p.places && ['Semaine de programme', `${p.places.faites} sur ${p.places.prevues}`],
      ['Apport moyen', p.apport.manque ?? (chiffres ? `${Math.round(p.apport.kcal / 10) * 10} kcal, ${Math.round(p.apport.proteines)} g de protéines` : `${p.apport.jours} journées complètes`)],
      ['Poids', textePoids(p.poids)],
      ['Tour de taille', texteTaille(p.taille)],
      chiffres && p.depense.kcal && ['Dépense mesurée', `environ ${Math.round(p.depense.kcal / 10) * 10} kcal par jour`],
      ['Objectif', `${texteObjectif(p.objectif.ecart)}${chiffres ? `, ${p.cible.kcal} kcal par jour` : ''}`],
    ].filter(Boolean);
    const vide = !p.seances.total && !s.mesures.some(m => ['poids', 'taille'].includes(m.type)) && p.apport.manque && !p.proposition;
    if (vide) return bloc(el('p', { class: 'gros' }, 'Ton suivi commence ici : ta première séance, ton premier poids.'),
      el('p', { class: 'doux' }, `Objectif : ${texteObjectif(p.objectif.ecart)}${chiffres ? `, ${p.cible.kcal} kcal par jour` : ''}.`),
      el('div', { class: 'rangee egale' }, bouton('Noter mon poids', () => aller('suivi/poids'), { classe: 'principal' }), bouton('Mon tour de taille', () => aller('suivi/taille'))), p.objectif.ecart < 0 && signes());
    return bloc(
      el('dl', { class: 'faits' }, lignes.map(([t, v]) => el('div', {}, el('dt', {}, t), el('dd', {}, v)))),
      p.cible.raison && el('p', { class: 'doux' }, p.cible.raison),
      p.conseils.length > 0 && el('ul', { class: 'conseils' }, p.conseils.map(x => el('li', {}, x.texte))),
      p.proposition ? proposition(p, chiffres) : el('p', { class: 'doux' }, 'Rien à changer cette semaine.'),
      p.objectif.ecart < 0 && signes());
  }

  function proposition(p, chiffres) {
    const x = p.proposition;
    const titre = { maintien: 'Revenir au maintien', hausse: 'Manger un peu plus', baisse: 'Manger un peu moins', deficit: texteObjectif(x.ecart) }[x.type];
    return el('div', { class: 'proposition pile', 'data-proposition': x.type },
      el('h3', {}, `Proposition : ${titre}`), el('p', {}, x.raison), chiffres && el('p', {}, `Cible : ${x.cible} kcal par jour.`),
      el('div', { class: 'rangee egale' },
        bouton('D’accord', () => garde(accepterProposition(x, s.jour)), { classe: 'principal', seul: true, 'data-action': 'accord-objectif' }),
        bouton('Garder', () => garde(garderObjectif(p.objectif, s.jour)), { seul: true, 'data-action': 'garder-objectif' })));
  }

  function signes() {
    const deja = s.mesures.find(m => m.id === `signes-${s.jour}`)?.signes;
    const coches = new Set(deja);
    return el('div', { class: 'pile', 'data-signes': '' }, el('h3', {}, 'Cette semaine, as-tu eu…'),
      el('ul', { class: 'cases' }, SIGNES.map(x => el('li', {}, el('label', {}, el('input', { type: 'checkbox', value: x.id, checked: coches.has(x.id), onchange: ev => coches[ev.target.checked ? 'add' : 'delete'](x.id) }), el('span', {}, x.nom))))),
      bouton(deja ? 'Corriger ma réponse' : 'Répondre', () => garde(noterMesure('signes', s.jour, { signes: [...coches] })), { 'data-action': 'signes' }),
      deja && el('p', { class: 'doux' }, 'Réponse du jour notée.'));
  }

  function champ(nom, texte, unite, ici = () => {}) {
    return el('label', { class: 'champ' }, el('span', {}, texte),
      el('input', { type: 'number', inputmode: 'decimal', step: '0.1', name: nom, oninput: ici }), el('small', {}, unite));
  }
  function lu(nom, type) {
    const v = racine.querySelector(`[name="${nom}"]`)?.valueAsNumber;
    return v >= PLAGES[type][0] && v <= PLAGES[type][1] ? Math.round(v * 10) / 10 : null;
  }
  function historique(type, unite) {
    const liste = s.mesures.filter(m => m.type === type).sort((a, b) => b.jour.localeCompare(a.jour)).slice(0, 8);
    return liste.length > 0 && carte('Dernières saisies', el('ul', { class: 'places' }, liste.map(m => el('li', { 'data-mesure': m.id },
      el('span', {}, `${ecrireJour(m.jour, 'court')} : ${virgule(m.valeur)} ${unite}`),
      bouton('Retirer', () => garde(retirerMesure(m.id)), { classe: 'lien' })))));
  }

  function poids() {
    const points = recents(parJour(s.mesures, 'poids'));
    const tendance = tendancePoids(s.mesures, s.jour, 56) ?? tendancePoids(s.mesures, s.jour, 28);
    racine.append(
      carte('Ce matin', champ('poids', 'Poids', 'kg'), bouton('Noter', async () => {
        const v = lu('poids', 'poids');
        if (v == null) return signaler('Ce poids n’est pas lisible.');
        await garde(noterMesure('poids', s.jour, { valeur: v }));
      }, { classe: 'principal', 'data-action': 'noter-poids' }), el('p', { class: 'doux' }, 'Une pesée par semaine suffit.')),
      carte('Tendance', el('p', {}, textePoids(tendance)),
        graphe('Poids', points, { unite: 'kg', trait: tendance ? recents(courbePoids(s.mesures)) : [], etendue: 3 }),
        points.length >= 3 && el('p', { class: 'doux' }, tendance ? 'Points : les pesées. Trait : la tendance.' : 'Points : les pesées.')),
      historique('poids', 'kg') || '');
  }

  function taille() {
    const points = recents(parJour(s.mesures, 'taille'));
    const verdict = tourDeTaille(s.mesures, s.jour, tendancePoids(s.mesures, s.jour, 56));
    const courbe = verdict.manque ? [] : recents(courbePoids(s.mesures.filter(m => m.type === 'taille').map(m => ({ ...m, type: 'poids' }))));
    const troisieme = el('div', { hidden: true }, champ('lecture-3', 'Troisième lecture', 'cm'));
    const voir = () => { troisieme.hidden = !troisiemeLecture(lu('lecture-1', 'taille'), lu('lecture-2', 'taille')); };
    racine.append(
      carte('Ce matin', champ('lecture-1', 'Première lecture', 'cm', voir), champ('lecture-2', 'Seconde lecture', 'cm', voir), troisieme,
        bouton('Noter', async () => {
          const a = lu('lecture-1', 'taille'), b = lu('lecture-2', 'taille'), c = lu('lecture-3', 'taille');
          if (a == null || b == null) return signaler('Il faut deux lectures.');
          if (troisiemeLecture(a, b) && c == null) return signaler('Plus de 1 cm d’écart : une troisième lecture.');
          await garde(noterMesure('taille', s.jour, { valeur: mediane(troisiemeLecture(a, b) ? [a, b, c] : [a, b]) }));
        }, { classe: 'principal', 'data-action': 'noter-taille' })),
      carte('Sur 8 semaines', el('p', {}, texteTaille(verdict)),
        graphe('Tour de taille', points, { unite: 'cm', etendue: 4, trait: courbe }),
        points.length >= 3 && el('p', { class: 'doux' }, courbe.length ? 'Points : les mesures. Trait : la tendance.' : 'Points : les mesures.')),
      carte('Comment mesurer', el('ol', { class: 'etapes' }, GESTE.map(t => el('li', {}, t)))),
      historique('taille', 'cm') || '');
  }

  function muscu() {
    const suites = seriesExercices(s.seances), { programme } = s.contenu, positions = positionsDe(programme, s.etat);
    const liste = Object.entries(suites);
    if (!liste.length) return void racine.append(carte(null, el('p', { class: 'graphe-vide doux' }, 'Tes progrès s’afficheront ici après ta première séance de muscu.'), bouton('Voir la séance du jour', () => aller('aujourdhui'), { classe: 'principal' })));
    for (const [ex, tous] of liste) {
      const points = recents(tous), etapes = programme.exercices[ex] ? echelle(programme, ex) : null;
      const etape = etapes?.[positions[ex] ?? 0], tenue = points.at(-1)?.tenue;
      const reperes = points.filter((p, i) => i && p.position !== points[i - 1].position).map(p => ({ jour: p.jour, texte: `niv. ${etapes?.[p.position]?.niveau ?? '?'}` }));
      racine.append(carte(nomExercice(s.contenu, ex),
        etape && el('p', { class: 'doux' }, `Niveau ${etape.niveau}, étape ${etape.etape}`),
        graphe(nomExercice(s.contenu, ex), points, { unite: tenue ? 's' : 'reps', reperes, etendue: 4, detail: p => `séries ${p.series.join(', ')}` })));
    }
  }

  function rameur() {
    const r = seriesRameur(s.seances), duree = p => `en ${Math.round(p.duree_s / 60)} min`;
    racine.append(
      carte('Distance des séances', graphe('Distance', recents(r.distance), { unite: 'm', decimales: 0, detail: duree })),
      carte('Watts moyens', graphe('Watts', recents(r.watts), { unite: 'W', decimales: 0, etendue: 20 })),
      carte('Test de 10 minutes', graphe('Test de 10 minutes', recents(r.test), { unite: 'm', decimales: 0, etendue: 100 })));
  }

  async function apports() {
    const a = apportMoyen(s.journees, s.jour), femme = s.profil.sexe === 'femme', chiffres = !s.reglages.sans_chiffres;
    if (a.manque) racine.append(carte('Sur 7 jours', el('p', {}, a.manque)));
    else {
      const kcal = s.complet ? pointDe(s).cible.kcal : a.kcal;
      const reperes = { fibres: 30, calcium: 950, fer: 11, zinc: femme ? 11 : 14, iode: 150, b12: 4, omega3: kcal * 0.005 / 9 };
      const lignes = NUTRIMENTS.map(([cle, nom, unite]) => [cle, nom, `${a.au_moins.includes(cle) ? 'au moins ' : ''}${virgule(a[cle], a[cle] < 20 ? 1 : 0)} ${unite}`, `repère ${virgule(reperes[cle], 1)} ${unite}`]);
      racine.append(carte(`Moyenne par jour, ${a.jours} journées complètes`,
        chiffres && el('p', { class: 'titre petit' }, `${Math.round(a.kcal / 10) * 10} kcal, ${Math.round(a.proteines)} g de protéines`),
        el('dl', { class: 'faits' }, lignes.map(([cle, nom, v, repere]) => el('div', { 'data-nutriment': cle }, el('dt', {}, nom), el('dd', {}, v, el('small', {}, repere))))),
        a.estimes > 0 && el('p', { class: 'doux' }, `Dont ${a.estimes} journées estimées.`)),
        el('p', { class: 'doux' }, 'Repères pour un adulte : Anses 2021 et EFSA 2017 ; fibres d’après l’Anses, relevé de seconde main.'));
    }
    if (!await base.reglage('b12_vu')) {
      racine.append(carte('Un conseil', el('p', {}, 'Sans viande ni poisson, un complément de vitamine B12 est conseillé : 25 µg par jour. Parles-en à ton médecin ou à ton pharmacien.'),
        el('p', { class: 'doux' }, 'Source : La Revue du praticien, janvier 2024.'),
        bouton('Compris', async () => { await base.regler('b12_vu', true); await rafraichir(); }, { 'data-action': 'b12-compris' })));
    }
  }
}
