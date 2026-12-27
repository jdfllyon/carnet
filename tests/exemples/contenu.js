// Programme d'exemple pour les tests : même format que le vrai contenu, valeurs inventées et réduites.

const ligne = (ex, reste) => ({ ex, repos_s: 60, ...reste });

export const programme = {
  version: 2,
  duree_semaines: 13,
  semaines: [
    { de: 1, a: 2, phase: 1, muscus: 2, reserve_reps: 5, series: 2, rameur: ['endurance', 'endurance'] },
    { de: 3, a: 4, phase: 1, muscus: 2, reserve_reps: 5, series: 3, rameur: ['endurance', 'endurance'] },
    { de: 5, a: 5, phase: 2, muscus: 2, reserve_reps: 4, rameur: ['endurance', 'fractionne_court'], tests: true },
    { de: 6, a: 8, phase: 2, muscus: 3, reserve_reps: 3, rameur: ['endurance', 'fractionne_court'] },
    { de: 9, a: 12, phase: 3, muscus: 3, reserve_reps: 3, rameur: ['endurance', 'fractionne_long'] },
    { de: 13, a: 13, phase: 4, muscus: 2, reserve_reps: 4, series: 2, rameur: ['endurance', 'endurance'], tests: true },
  ],
  echauffement_muscu: [{ ex: 'marche_sur_place', duree_s: 300 }],
  muscu: {
    semaines_1_4: {
      A: [ligne('pompes', { reps: [6, 8] }), ligne('rowing_un_bras', { reps: [8, 10], par: 'bras' }), ligne('fentes', { reps: [8, 8], par: 'jambe' }), ligne('releves_genoux', { reps: [10, 10] })],
      B: [ligne('pompes', { reps: [6, 8] }), ligne('rowing_assis', { reps: [10, 12] }), ligne('fentes', { reps: [8, 8], par: 'jambe' }), ligne('gainage_creux', { tenue_s: [15, 20] })],
    },
    semaines_5_13: {
      A: [
        ligne('pompes', { series: 3, reps: [8, 10] }),
        ligne('rowing_assis', { series: 3, reps: [10, 12], alternative: { materiel: 'barre', ex: 'tractions', series: 3, reps: [3, 8] } }),
        ligne('fentes', { series: 3, reps: [8, 10], par: 'jambe' }),
        ligne('ecartes', { series: 2, reps: [10, 12], semaines: [9, 12] }),
        ligne('releves_genoux', { series: 3, reps: [8, 12] }),
      ],
      B: [
        ligne('pompes', { series: 3, reps: [8, 10] }),
        ligne('rowing_un_bras', { series: 3, reps: [8, 10], par: 'bras' }),
        ligne('fentes', { series: 3, reps: [8, 10], par: 'jambe' }),
        ligne('pompes_pieds_sureleves', { series: 2, reps: [6, 8], semaines: [11, 12] }),
        ligne('gainage_creux', { series: 3, tenue_s: [20, 40] }),
      ],
    },
  },
  versions_courtes: {
    semaines_3_4: { series: 2, minutes: 26 }, des_semaine: 5, echauffement_s: 120,
    duo: { tours: 3, groupes: ['pectoraux', 'dos'], repos_s: 60 },
    20: { jambes: 2, abdos: 2 }, 30: { seconde_pectoraux: 2, jambes: 3, abdos: 3 },
  },
  rameur: {
    premieres_seances: ['cran', 'test', 'E7', 'E7'],
    test: { echauffement_s: 300, test_s: 600, pause_debout_s: 120, retour_s: 480 },
    endurance: {
      duree_min: [{ semaines: [1, 4], min: 30 }, { semaines: [5, 8], min: 35 }, { semaines: [9, 12], min: 45 }, { semaines: [13, 13], min: 30 }],
      hausse_max_min: 10, sans_rameur_28_jours_min: 20, pause_debout: { des_min: 35, duree_s: 120 },
    },
    dos: { gene: 3, seances: 2, cran: -2 },
  },
  tests: {
    reserve_reps: 2, delai_min_jours: 21,
    niveau_selon_resultat: {
      gainage_creux_s: [{ jusqua: 19, niveau: 1 }, { jusqua: 45, niveau: 2 }, { niveau: 3 }],
      pompes_sol: [{ jusqua: 4, niveau: 1, etape: 2 }, { jusqua: 9, niveau: 1, etape: 3 }, { jusqua: 13, niveau: 2, etape: 1 }, { jusqua: 19, niveau: 2, etape: 2 }, { niveau: 3, etape: 1 }],
      tractions: [{ jusqua: 0, niveau: 1 }, { jusqua: 5, niveau: 2 }, { niveau: 3 }],
    },
  },
  reprise: {
    sans_effet_jusqua: 7,
    allegee: { jusqua: 14, series_en_moins: 1, reserve_en_plus: 2 },
    deux_semaines: { jusqua: 28, facteurs: [0.5, 0.7], reserve_min: 4, rameur_facteur: 0.75 },
    longue: { jusqua: 92, pompes_etapes_en_moins: 2, niveaux_en_moins: 1, facteur_premiere_semaine: 0.8 },
  },
  entretien: { muscus: [1, 2], series: 3, reserve_reps: 2, rameur_min: [20, 25] },
  exercices: {
    pompes: { nom: 'Pompes', groupe: 'pectoraux', niveaux: { 1: ['table', 'chaise', 'marche'], 2: ['sol', 'poignées'], 3: ['élastique'] }, charge: { 3: 'elastique' }, consigne: 'Corps droit.' },
    pompes_pieds_sureleves: { nom: 'Pompes pieds surélevés', groupe: 'pectoraux', niveaux: { 1: ['a'], 2: ['b'], 3: ['c'] }, consigne: 'Corps droit.' },
    ecartes: { nom: 'Écartés', groupe: 'pectoraux', niveaux: { 1: ['léger'], 2: ['moyen'] }, charge: 'elastique', consigne: 'Coudes fléchis.' },
    rowing_un_bras: { nom: 'Rowing à un bras', groupe: 'dos', niveaux: { 1: ['5 kg'], 2: ['8 kg'] }, charge: 'sac', consigne: 'Dos plat.' },
    rowing_assis: { nom: 'Rowing assis', groupe: 'dos', niveaux: { 1: ['léger'], 2: ['moyen'] }, charge: 'elastique', remplacant: 'rowing_un_bras', consigne: 'Dos droit.' },
    tractions: { nom: 'Tractions', groupe: 'dos', materiel: 'barre', niveaux: { 1: ['aidées'], 2: ['strictes'], 3: ['lestées'] }, consigne: 'Bras tendus.' },
    fentes: { nom: 'Fentes', groupe: 'jambes', niveaux: { 1: ['arrière'], 2: ['bulgares'] }, consigne: 'Genou dans l’axe.' },
    releves_genoux: { nom: 'Relevés de genoux', groupe: 'abdos', niveaux: { 1: ['fléchis'], 2: ['tendues'], 3: ['suspendu'] }, niveau_max_sans: { barre: 2 }, consigne: 'Sans élan.' },
    gainage_creux: { nom: 'Gainage creux', groupe: 'abdos', niveaux: { 1: ['fléchis'], 2: ['tendues'], 3: ['bras derrière'] }, consigne: 'Dos collé au sol.' },
  },
};

const facile = (duree_s, cadence = 18) => ({ type: 'facile', duree_s, cadence });
export const rameur = {
  cran_max: 24,
  par_defaut: {
    endurance: { cadence: [18, 22], effort: [3, 4], cran: 0 }, facile: { cadence: [18, 20], effort: [2, 3], cran: -2 },
    lent: { cadence: [16, 20], effort: [2, 3], cran: 0 }, vite: { cadence: [26, 30], effort: [7, 8], cran: 0 },
    fort: { cadence: [24, 28], effort: [7, 8], cran: 0 }, test: { cadence: null, effort: [6, 7], cran: 0 },
  },
  noms: { endurance: 'Régulier', facile: 'Facile', lent: 'Lent', vite: 'Vite', fort: 'Fort', test: 'Test', pause: 'Debout', etape: 'Étape', echelle: 'Échelle' },
  echauffements: { progressif: [facile(300), facile(180, 20)], vagues: [facile(120), { repeter: 3, segments: [facile(60, 20), facile(60, 22)] }] },
  retour: [facile(300)],
  premieres: [
    { id: 'cran', nom: 'Trouver son cran', famille: 'crans', segments: [{ type: 'facile', duree_s: 480, cran_absolu: 4 }, { type: 'pause', duree_s: 120 }, { type: 'endurance', duree_s: 480, cran_absolu: 6 }, { type: 'pause', duree_s: 120 }, { type: 'endurance', duree_s: 480, cran_absolu: 10 }] },
    { id: 'test', nom: 'Test de 10 minutes', famille: 'test', segments: [facile(300), { type: 'test', duree_s: 600 }, { type: 'pause', duree_s: 120 }, facile(480)] },
    { id: 'E7' }, { id: 'E7' },
  ],
  seances: [
    { id: 'E1', genre: 'endurance', nom: 'Allures', famille: 'cadence', debut_s: 0, tour: [{ duree_s: 300, cadence: 18 }, { duree_s: 300, cadence: 22 }] },
    { id: 'E2', genre: 'endurance', nom: 'Vagues', famille: 'cadence', debut_s: 300, tour: [{ duree_s: 120, cadence: 18 }, { duree_s: 60, cadence: 22 }] },
    { id: 'E4', genre: 'endurance', nom: 'Construire', famille: 'technique', debut_s: 300, tour: [{ duree_s: 240, cadence: 20 }] },
    { id: 'E7', genre: 'endurance', nom: 'Deux blocs', famille: 'coupures', cadences: [18, 20, 22], pause_debout_s: 120 },
    { id: 'E8', genre: 'endurance', nom: 'Colline', famille: 'pyramide', paliers: { mini: [[240, 22], [480, 20], [240, 22]], petite: [[300, 22], [900, 18], [300, 22]], grande: [[360, 22], [1440, 18], [360, 22]] } },
    { id: 'E11', genre: 'endurance', nom: 'Crans', famille: 'crans', palier_s: 300, cadence: 20, crans: { 1200: [-1, 0, 0, -1], 1500: [-1, 0, 0, 0, -1], 1800: [-1, 0, 0, 0, 0, -1], 2100: [-1, 0, 1, 1, 1, 0, -1], 2400: [-1, 0, 1, 1, 1, 1, 0, -1], 2700: [-1, 0, 1, 1, 1, 1, 1, 0, -1] } },
    { id: 'E12', genre: 'endurance', nom: 'Étapes', famille: 'distance', avec_test: true, etapes: true, cadences: [18, 20, 22, 20] },
    { id: 'E13', genre: 'endurance', nom: 'Échelle', famille: 'comptage', des_semaine: 5, debut_s: 300, echelle_coups: { 1200: 16, 1500: 18, 1800: 21, 2100: 23, 2400: 25, 2700: 27 }, cadence: 20 },
    { id: 'C1', genre: 'fractionne_court', nom: 'Minutes', famille: 'regulier', des_semaine: 5, bloc: [{ repeter: 8, segments: [{ type: 'vite', duree_s: 60 }, { type: 'lent', duree_s: 60 }] }] },
    { id: 'C4', genre: 'fractionne_court', nom: 'Marches', famille: 'cadence', des_semaine: 5, cadences_par_repetition: [26, 26, 28, 28, 30, 30, 28, 26], bloc: [{ repeter: 8, segments: [{ type: 'vite', duree_s: 60 }, { type: 'lent', duree_s: 60 }] }] },
    { id: 'L1', genre: 'fractionne_long', nom: 'Quatre blocs', famille: 'regulier', des_semaine: 9, bloc: [{ repeter: 4, segments: [{ type: 'fort', duree_s: 240 }, { type: 'lent', duree_s: 180 }] }] },
    { id: 'L3', genre: 'fractionne_long', nom: 'Huit blocs', famille: 'pyramide', des_semaine: 9, bloc: [{ repeter: 8, segments: [{ type: 'fort', duree_s: 120 }, { type: 'lent', duree_s: 90 }] }] },
  ],
  ordre: { endurance: ['E4', 'E2', 'E12', 'E1', 'E11', 'E13', 'E8', 'E7'], fractionne_court: ['C1', 'C4'], fractionne_long: ['L3', 'L1'] },
  technique_courte: 'E4',
};

export const cindy = {
  nom: 'Cindy', condition: { pompes_sol: 10 }, echauffement_s: 300, reserve_reps: 2,
  semaines: [
    { de: 1, a: 2, minutes: 10, tours: [4, 5], pompes: 'plus_facile' }, { de: 3, a: 4, minutes: 15, tours: [6, 8], pompes: 'niveau' },
    { de: 5, a: 6, minutes: 15, tours: [7, 9], pompes: 'sol' }, { de: 7, a: 8, minutes: 20, tours: [8, 10], pompes: 'sol' },
  ],
  mouvements: {
    tirage: { sans_barre: { ex: 'rowing_assis', nom: 'Tirages', reps: 8 }, avec_barre: { ex: 'tractions', nom: 'Tractions', reps: 5 } },
    pompes: { ex: 'pompes', nom: 'Pompes', reps: 10 }, squats: { nom: 'Squats', reps: 15 },
  },
};

export const contenu = { format: 1, version: 'exemple', programme, rameur, cindy };
