// Les gestes : la vidéo de chaque étape d'un exercice et son explication, du placement aux erreurs à éviter.

const PAR_EXERCICE = {
  pompes: ['pompes-plan', 'pompes-chaise', 'pompes-marche', 'pompes-sol', 'pompes-poignees', 'pompes-elastique'],
  pompes_pieds_sureleves: ['pompes-chaise', 'pompes-pieds', 'pompes-pieds-poignees'],
  developpe_debout: ['developpe-debout'], developpe_sol: ['developpe-sol'], developpe_incline: ['developpe-incline'],
  enroule_sac: ['enroule-sac', 'enroule-sac-haut'], planche_sac: ['planche-sac-genoux', 'planche-sac'], dead_bug: ['dead-bug', 'dead-bug-sac'],
  ecartes: ['ecartes'], ecartes_inverses: ['ecartes-inverses'],
  rowing_un_bras: ['rowing-un-bras'], rowing_assis: ['rowing-assis'], tractions: ['tractions-elastique', 'tractions'],
  fentes: ['fente-arriere', 'fente-bulgare'], pont_fessier: ['pont-deux-pieds', 'pont-une-jambe'], squats: ['squat'],
  releves_genoux: ['releves-genoux', 'releves-jambes', 'releves-suspendu'], gainage_creux: ['creux-genoux', 'creux-bras-corps', 'gainage-creux'],
  planche: ['planche', 'planche-avancee', 'roue'], roue: ['roue-repere', 'roue'], gainage_lateral: ['lateral-genoux', 'lateral-pieds', 'lateral-jambe'],
  rameur_facile: ['rameur'], rameur: ['rameur'], cercles_de_bras: ['cercles-bras'], pompes_contre_un_mur: ['pompes-mur'],
};

const CORPS_DROIT = 'Tends le corps : une ligne droite de la tête aux talons, ventre et fessiers serrés.';
const HANCHES = 'Le bassin qui tombe ou les fesses en l’air.';
const COUDES = 'Les coudes écartés à angle droit : garde-les à 45° du buste.';
const pompes = (depart, { cle = 'Corps droit, coudes à 45°', geste = [], eviter = [], facile = 'Pose les mains plus haut : plus tu es debout, plus c’est facile.', epaules = false } = {}) => ({
  muscles: `Poitrine${epaules ? ', épaules' : ''} et arrière des bras`, cle,
  depart: [...depart, CORPS_DROIT],
  geste: ['Descends lentement en pliant les coudes, jusqu’à frôler l’appui avec la poitrine.', 'Repousse jusqu’à avoir les bras tendus.', ...geste],
  souffle: 'Inspire en descendant, souffle en poussant.',
  eviter: [HANCHES, COUDES, ...eviter], sentir: 'La poitrine et l’arrière des bras.', facile,
});
const sol = 'Pose les mains à plat au sol, un peu plus larges que les épaules, sous la poitrine.';
const poignees = 'Attrape les poignées, poignets droits, un peu plus larges que les épaules.';
const chaise = 'Pose les pointes de pieds sur une chaise calée contre un mur.';
const TENIR = 'Respire calmement, sans bloquer.';
const DOS_COLLE = 'Appuie le bas du dos contre le sol et garde-le collé.';
const creux = (depart, geste, facile) => ({
  muscles: 'Ventre', cle: 'Bas du dos collé au sol', depart: ['Allonge-toi sur le dos.', DOS_COLLE, ...depart], geste, souffle: TENIR,
  eviter: ['Le bas du dos qui se creuse : arrête dès qu’il décolle.', 'Tirer sur la nuque.'], sentir: 'Tout le devant du ventre, jamais le bas du dos.', facile, tenue: true,
});
const planche = (depart, facile) => ({
  muscles: 'Ventre et épaules', cle: 'Corps droit, fessiers serrés', depart: [...depart, 'Tends les jambes, en appui sur la pointe des pieds.'],
  geste: ['Décolle le bassin jusqu’à former une ligne droite.', 'Serre les fessiers et le ventre, regarde le sol, et tiens.'], souffle: TENIR,
  eviter: ['Le bassin qui descend : arrête la série dès qu’il tombe.', 'Les fesses trop hautes.'], sentir: 'Le ventre, un peu les épaules, jamais le bas du dos.', facile, tenue: true,
});
const lateral = (appui, geste, facile, tenue = true) => ({
  muscles: 'Côtés du ventre', cle: 'Hanches hautes, corps droit', depart: ['Allonge-toi sur le côté, coude juste sous l’épaule, avant-bras au sol.', appui],
  geste, souffle: TENIR, eviter: ['Les hanches qui descendent ou partent en arrière.', 'L’épaule tassée vers l’oreille.'], sentir: 'Le côté du ventre qui est près du sol.', facile, tenue,
});
const fente = (depart, geste, facile) => ({
  muscles: 'Cuisses et fessiers', cle: 'Descends à la verticale', depart, geste, souffle: 'Inspire en descendant, souffle en remontant.',
  eviter: ['Le genou avant qui rentre vers l’intérieur : garde-le dans l’axe du pied.', 'Le buste qui plonge vers l’avant.', 'Cogner le genou arrière au sol.'], sentir: 'Le devant de la cuisse et la fesse de la jambe avant.', facile,
});
const pont = (depart, geste, facile) => ({
  muscles: 'Fessiers et arrière des cuisses', cle: 'Pousse dans le talon', depart: ['Allonge-toi sur le dos, bras le long du corps.', ...depart], geste, souffle: 'Souffle en montant, inspire en descendant.',
  eviter: ['Creuser le bas du dos en haut du mouvement.', 'Une hanche plus basse que l’autre.'], sentir: 'Les fessiers. Si l’arrière de la cuisse tire trop, rapproche le talon des fesses.', facile,
});
const traction = (depart, facile) => ({
  muscles: 'Dos et avant des bras', cle: 'Amène la poitrine vers la barre', depart: ['Attrape la barre, mains un peu plus larges que les épaules.', ...depart],
  geste: ['Baisse d’abord les épaules, loin des oreilles.', 'Tire les coudes vers le bas jusqu’à passer le menton au-dessus de la barre.', 'Redescends lentement, bras presque tendus.'], souffle: 'Souffle en montant, inspire en descendant.',
  eviter: ['Se balancer pour prendre de l’élan.', 'Se laisser tomber à la descente.'], sentir: 'Les côtés du dos, sous les aisselles.', facile,
});
const releves = (depart, geste, facile, eviter = 'Le bas du dos qui se décolle quand les jambes descendent.') => ({
  muscles: 'Ventre', cle: 'Enroule le bassin, sans élan', depart, geste, souffle: 'Souffle en montant, inspire en descendant.',
  eviter: [eviter, 'Lancer les jambes : le mouvement est lent.'], sentir: 'Le bas du ventre.', facile,
});

const enroule = (depart, geste, facile) => ({
  muscles: 'Ventre', cle: 'Enroule le dos, ne tire pas sur la nuque', depart: ['Allonge-toi sur le dos, genoux pliés, pieds à plat.', ...depart], geste: [...geste, 'Redescends lentement, une vertèbre après l’autre.'], souffle: 'Souffle en montant, inspire en descendant.',
  eviter: ['T’asseoir complètement : le bas du dos reste au sol.', 'Pousser le menton contre la poitrine : regarde vers le plafond.'], sentir: 'Le haut et le milieu du ventre.', facile,
});
const glisse = (depart, facile) => ({
  muscles: 'Ventre et côtés du ventre', cle: 'Le bassin ne tourne pas', depart: ['Pose les mains au sol sous les épaules, bras tendus.', ...depart, 'Place le sac au sol, juste à côté de ta main gauche.'],
  geste: ['Passe la main droite sous le buste et attrape le sac.', 'Tire-le jusqu’à droite, puis repose la main.', 'Recommence avec la main gauche. Chaque passage du sac compte pour une fois.'], souffle: 'Souffle en tirant le sac, inspire en changeant de main.',
  eviter: ['Le bassin qui se tourne ou qui monte.', 'Le bas du dos qui se creuse.'], sentir: 'Tout le ventre, qui empêche le corps de tourner.', facile,
});
const insecte = (depart, geste, facile) => ({
  muscles: 'Ventre', cle: 'Bas du dos collé au sol', depart: ['Allonge-toi sur le dos.', ...depart, DOS_COLLE], geste, souffle: 'Souffle en allongeant, inspire en revenant.',
  eviter: ['Le bas du dos qui se décolle : allonge la jambe moins loin.', 'Aller vite : compte deux secondes pour descendre.'], sentir: 'Le ventre qui retient le bas du dos.', facile,
});
const rouler = (depart, geste, facile) => ({
  muscles: 'Ventre et épaules', cle: 'Ventre serré, dos jamais creusé', depart: ['À genoux sur un tapis, tiens la roue sous les épaules.', ...depart, 'Serre le ventre et les fessiers.'], geste, souffle: 'Inspire en partant, souffle en revenant.',
  eviter: ['Aller trop loin : quelques centimètres de plus suffisent d’une séance à l’autre.', 'Creuser le bas du dos.'], sentir: 'Le ventre, jamais le bas du dos.', facile,
});

export const EXPLICATIONS = {
  'developpe-debout': {
    muscles: 'Poitrine et arrière des bras', cle: 'Pousse droit devant toi', depart: ['Passe l’élastique dans le haut du dos et sous les bras.', 'Prends une extrémité dans chaque main, mains à côté de la poitrine.', 'Avance un pied : tu ne dois pas être tiré en arrière.'],
    geste: ['Pousse les mains droit devant toi, en les rapprochant.', 'Serre la poitrine une seconde, bras presque tendus.', 'Reviens lentement, sans laisser l’élastique te ramener.'], souffle: 'Souffle en poussant, inspire en revenant.',
    eviter: ['Les coudes qui passent loin derrière le buste : l’avant de l’épaule ne doit pas tirer.', 'Hausser les épaules.', 'Un élastique fissuré ou entaillé : jette-le.'], sentir: 'La poitrine, puis l’arrière des bras.', facile: 'Prends l’élastique plus léger, ou laisse-lui un peu plus de longueur.',
  },
  'developpe-sol': {
    muscles: 'Poitrine et arrière des bras', cle: 'Le sac au-dessus de la poitrine', depart: ['Ferme bien le sac, puis allonge-toi, genoux pliés, le sac posé sur toi.', 'Prends-le par les côtés, une main de chaque côté.', 'Garde les coudes à 45° du buste, omoplates serrées contre le sol.'],
    geste: ['Pousse le sac vers le plafond, jusqu’à avoir les bras tendus.', 'Redescends lentement, jusqu’à poser les coudes au sol.', 'Marque un petit arrêt, puis repousse.'], souffle: 'Souffle en poussant, inspire en descendant.',
    eviter: ['Le sac au-dessus du visage.', 'Laisser tomber les coudes au sol.', 'Une charge qui bouge dans le sac : cale-la.'], sentir: 'La poitrine et l’arrière des bras.', facile: 'Enlève du poids dans le sac.',
  },
  'developpe-incline': {
    muscles: 'Haut de la poitrine, épaules et arrière des bras', cle: 'Pousse vers le haut et l’avant', depart: ['Garde tes chaussures, un pied devant l’autre.', 'Coince l’élastique sous le milieu du pied arrière.', 'Amène les mains devant le haut de la poitrine, le visage hors de l’axe de l’élastique.'],
    geste: ['Pousse les mains vers le haut et l’avant, comme vers le haut d’un mur.', 'Reviens lentement jusqu’à la poitrine.'], souffle: 'Souffle en poussant, inspire en revenant.',
    eviter: ['Cambrer le bas du dos : serre le ventre et les fessiers.', 'Lever le talon arrière : l’élastique peut glisser et te frapper.'], sentir: 'Le haut de la poitrine et l’avant des épaules.', facile: 'Prends l’élastique plus léger.',
  },
  'enroule-sac': enroule(['Pose le sac sur le haut de la poitrine et tiens-le à deux mains.'], ['Décolle la tête, puis les épaules, en enroulant le haut du dos.', 'Serre le ventre une seconde en haut.'], 'Enlève du poids, ou garde les bras croisés sans sac.'),
  'enroule-sac-haut': enroule(['Tiens le sac bras tendus, au-dessus de la poitrine.'], ['Pousse le sac vers le plafond en décollant les épaules.', 'Serre le ventre une seconde en haut, bras toujours tendus.'], 'Ramène le sac sur la poitrine.'),
  'planche-sac-genoux': glisse(['Pose les genoux au sol, un peu en arrière : corps droit de la tête aux genoux.'], 'Prends un sac plus léger, ou écarte les genoux.'),
  'planche-sac': glisse(['Tends les jambes, pieds plus larges que les hanches.'], 'Pose les genoux au sol.'),
  'dead-bug': insecte(['Tends les bras vers le plafond.', 'Monte les genoux au-dessus des hanches, pliés à angle droit.'], ['Allonge en même temps un bras derrière la tête et la jambe opposée, jusqu’à frôler le sol.', 'Reviens au départ, puis change de côté.'], 'Allonge seulement la jambe.'),
  'dead-bug-sac': insecte(['Tiens le sac bras tendus au-dessus de la poitrine.', 'Monte les genoux au-dessus des hanches, pliés à angle droit.'], ['Garde le sac immobile et allonge une jambe jusqu’à frôler le sol.', 'Reviens au départ, puis change de jambe.'], 'Repose le sac et reprends la version bras et jambe opposés.'),
  'pompes-mur': pompes(['Mets-toi face à un mur, à une longueur de bras, mains à hauteur de poitrine.']),
  'pompes-plan': pompes(['Pose les mains au bord d’un plan de travail stable, un peu plus larges que les épaules.', 'Recule les pieds.']),
  'pompes-chaise': pompes(['Cale une chaise contre un mur : elle ne doit pas pouvoir glisser.', 'Pose les mains à plat sur l’assise et recule les pieds.']),
  'pompes-marche': pompes(['Pose les mains sur un support stable d’environ 30 cm : une marche ou un gros pavé.']),
  'pompes-sol': pompes([sol], { facile: 'Pose les mains sur une marche ou une chaise calée.' }),
  'pompes-poignees': pompes([poignees], { geste: ['Ne descends pas plus bas que ce qui reste confortable à l’avant de l’épaule.'], facile: 'Reviens aux mains à plat au sol.' }),
  'pompes-elastique': pompes(['Passe l’élastique dans le haut du dos, une extrémité sous chaque main.', sol], { eviter: ['Un élastique abîmé : vérifie-le avant chaque séance.'], facile: 'Retire l’élastique.' }),
  'pompes-pieds': pompes([sol, chaise], { epaules: true, facile: 'Remets les pieds au sol.' }),
  'pompes-pieds-poignees': pompes([poignees, chaise], { epaules: true, facile: 'Retire les poignées, ou remets les pieds au sol.' }),
  ecartes: {
    muscles: 'Poitrine', cle: 'Coudes un peu fléchis', depart: ['Debout, passe l’élastique dans le haut du dos.', 'Prends une extrémité dans chaque main, bras ouverts, coudes un peu fléchis.'],
    geste: ['Rapproche les mains devant toi, comme pour serrer un gros arbre.', 'Reviens lentement, bras ouverts à hauteur de poitrine.'], souffle: 'Souffle en fermant les bras, inspire en les ouvrant.',
    eviter: ['Les mains qui passent derrière le buste : l’avant de l’épaule ne doit pas tirer.', 'Plier et tendre les coudes : l’angle ne change pas.'], sentir: 'La poitrine, au milieu.', facile: 'Prends l’élastique plus léger, ou ouvre moins les bras.',
  },
  'ecartes-inverses': {
    muscles: 'Arrière des épaules et haut du dos', cle: 'Serre les omoplates', depart: ['Debout, tiens l’élastique devant toi, à hauteur d’épaules.', 'Bras presque tendus, épaules basses.'],
    geste: ['Écarte les mains sur les côtés, en serrant les omoplates.', 'Reviens lentement devant toi, sans laisser l’élastique te tirer.'], souffle: 'Souffle en ouvrant, inspire en revenant.',
    eviter: ['Hausser les épaules.', 'Creuser le bas du dos.'], sentir: 'Entre les omoplates et l’arrière des épaules.', facile: 'Prends l’élastique plus léger, ou écarte moins les mains au départ.',
  },
  'rowing-un-bras': {
    muscles: 'Dos et avant du bras', cle: 'Dos plat, tire vers la hanche', depart: ['Pose une main sur l’assise d’une chaise stable.', 'Recule un pied et penche-toi, dos bien plat.', 'Tiens le sac de l’autre main, bras tendu.'],
    geste: ['Tire le sac vers la hanche, le coude près du corps.', 'Redescends lentement, jusqu’à avoir le bras tendu.'], souffle: 'Souffle en tirant, inspire en descendant.',
    eviter: ['Arrondir le dos.', 'Tourner le buste pour lancer le sac.'], sentir: 'Le côté du dos, sous l’omoplate.', facile: 'Allège le sac.',
  },
  'rowing-assis': {
    muscles: 'Dos et avant des bras', cle: 'Tire jusqu’au nombril', depart: ['Garde tes chaussures et assieds-toi, jambes presque tendues.', 'Fais un tour complet d’élastique autour de chaque pied.', 'Redresse le dos, bras tendus devant toi.'],
    geste: ['Tire les mains jusqu’au nombril, les coudes près du corps.', 'Serre les omoplates une seconde.', 'Reviens lentement, sans arrondir le dos.'], souffle: 'Souffle en tirant, inspire en revenant.',
    eviter: ['Se balancer d’avant en arrière.', 'Un élastique mal enroulé : il peut glisser et revenir vers toi.'], sentir: 'Le milieu du dos.', facile: 'Prends l’élastique plus léger.',
  },
  'tractions-elastique': traction(['Passe l’élastique autour de la barre et glisse un genou dedans : il t’aide à monter.'], 'Prends un élastique plus fort : il aide davantage.'),
  tractions: traction(['Pends-toi bras tendus, ventre serré.'], 'Reprends l’élastique sous le genou.'),
  'fente-arriere': fente(['Debout, pieds à la largeur des hanches, mains sur les hanches.'], ['Fais un grand pas en arrière.', 'Descends à la verticale jusqu’à ce que le genou arrière frôle le sol.', 'Pousse dans le pied avant pour revenir debout.'], 'Descends moins bas, ou tiens-toi à un mur.'),
  'fente-bulgare': fente(['Place une chaise stable derrière toi.', 'Pose le dessus du pied arrière sur l’assise.', 'Avance l’autre pied d’un grand pas.'], ['Descends à la verticale en pliant la jambe avant.', 'Remonte en poussant dans le pied avant.'], 'Descends moins bas, ou reviens aux fentes arrière.'),
  squat: {
    muscles: 'Cuisses et fessiers', cle: 'Talons au sol, dos droit', depart: ['Debout, pieds à la largeur des épaules, pointes un peu ouvertes.'],
    geste: ['Recule les fesses comme pour t’asseoir, bras devant toi.', 'Descends tant que les talons restent au sol et le dos droit.', 'Pousse dans les talons pour remonter.'], souffle: 'Inspire en descendant, souffle en remontant.',
    eviter: ['Les genoux qui rentrent vers l’intérieur.', 'Les talons qui se décollent.'], sentir: 'Les cuisses et les fessiers.', facile: 'Descends moins bas, ou assieds-toi sur une chaise puis relève-toi.',
  },
  'pont-deux-pieds': pont(['Plie les genoux, pieds à plat, talons assez près des fesses.'], ['Pousse dans les talons et monte les hanches.', 'En haut : une ligne droite des épaules aux genoux. Serre les fessiers.', 'Redescends lentement.'], 'Monte moins haut.'),
  'pont-une-jambe': pont(['Plie un genou, pied à plat, et tends l’autre jambe devant toi.'], ['Pousse dans le talon au sol et monte les hanches.', 'Garde les deux hanches à la même hauteur.', 'Redescends lentement.'], 'Repose le second pied au sol.'),
  'releves-genoux': releves(['Allonge-toi sur le dos, genoux pliés, bras le long du corps.', DOS_COLLE], ['Ramène les genoux vers la poitrine.', 'Enroule le bassin vers le haut : les fesses décollent un peu.', 'Redescends lentement les pieds.'], 'Garde les fesses au sol, ramène seulement les genoux.'),
  'releves-jambes': releves(['Allonge-toi sur le dos, jambes tendues, bras le long du corps.', DOS_COLLE], ['Monte les jambes tendues jusqu’à la verticale.', 'Enroule le bassin vers le haut.', 'Redescends lentement, et arrête-toi avant que le dos décolle.'], 'Plie les genoux.'),
  'releves-suspendu': releves(['Pends-toi à la barre, bras tendus, épaules basses.'], ['Monte les genoux vers la poitrine en enroulant le bassin.', 'Redescends lentement, sans te balancer.'], 'Reprends la version allongée.', 'Se balancer.'),
  'creux-genoux': creux(['Genoux pliés, bras le long du corps.'], ['Décolle la tête, les épaules et les pieds.', 'Tiens, genoux pliés.'], 'Rapproche les genoux de la poitrine.'),
  'creux-bras-corps': creux(['Jambes tendues, bras le long du corps.'], ['Décolle la tête, les épaules et les jambes.', 'Tiens : ton corps forme une coque de bateau.'], 'Plie les genoux.'),
  'gainage-creux': creux(['Jambes tendues, bras tendus derrière la tête.'], ['Décolle les bras, les épaules et les jambes.', 'Tiens : ton corps forme une coque de bateau.'], 'Ramène les bras le long du corps.'),
  planche: planche(['Pose les avant-bras au sol, coudes sous les épaules.'], 'Pose les genoux au sol.'),
  'planche-avancee': planche(['Pose les avant-bras au sol, coudes un peu en avant des épaules.'], 'Ramène les coudes sous les épaules.'),
  'roue-repere': rouler(['Pose un repère bas devant toi, par exemple un livre, à une main de la roue pour commencer.'], ['Fais rouler la roue lentement jusqu’au repère.', 'Reviens en tirant avec le ventre.', 'Éloigne le repère petit à petit, d’une séance à l’autre.'], 'Rapproche le repère.'),
  roue: rouler([], ['Fais rouler la roue devant toi, lentement.', 'Arrête-toi avant que le bas du dos se creuse.', 'Reviens en tirant avec le ventre.'], 'Remets un repère au sol pour aller moins loin.'),
  'lateral-genoux': lateral('Plie les genoux, pieds derrière toi.', ['Monte les hanches jusqu’à former une ligne droite de la tête aux genoux.', 'Tiens.'], 'Tiens moins longtemps.'),
  'lateral-pieds': lateral('Tends les jambes, pieds l’un sur l’autre.', ['Monte les hanches jusqu’à former une ligne droite de la tête aux pieds.', 'Tiens.'], 'Pose les genoux au sol.'),
  'lateral-jambe': lateral('Tends les jambes et monte les hanches.', ['Lève la jambe du haut, tendue.', 'Tiens, sans laisser descendre les hanches.'], 'Repose la jambe du haut.'),
  'cercles-bras': {
    muscles: 'Épaules', cle: 'Épaules basses, sans forcer', depart: ['Debout, bras tendus sur les côtés.'], geste: ['Dessine de grands cercles avec les bras, lentement.', 'Fais tous les cercles dans un sens, puis dans l’autre.'],
    souffle: 'Respire normalement.', eviter: ['Hausser les épaules.'], sentir: 'Les épaules qui se réchauffent.', facile: 'Fais des cercles plus petits.',
  },
  rameur: {
    muscles: 'Cuisses, dos, puis bras', cle: 'Jambes, dos, bras', depart: ['Serre les sangles sur le milieu des pieds.', 'Avance, genoux pliés, bras tendus, dos droit, épaules basses.'],
    geste: ['Pousse d’abord avec les jambes, bras tendus.', 'Quand les jambes sont presque tendues, bascule le buste un peu en arrière.', 'Finis avec les bras : la poignée arrive sous la poitrine.', 'Reviens dans l’ordre inverse, deux fois plus lentement : bras, buste, jambes.'],
    souffle: 'Souffle en poussant, inspire en revenant.', eviter: ['Tirer avec les bras avant d’avoir poussé.', 'Arrondir le dos.', 'Se presser au retour.'], sentir: 'Les jambes font presque tout le travail.', facile: 'Rame plus lentement, ou baisse le cran.',
  },
};

/** Le nom du geste d'un exercice à une étape ; null si l'app n'en a pas la vidéo. */
export function gesteDe(ex, position = 0, mur = false) {
  if (mur) return 'pompes-mur';
  const noms = PAR_EXERCICE[ex];
  return noms ? noms[position] ?? noms.at(-1) : null;
}

export const SEANCES_EXPLIQUEES = 2;

/** Faut-il expliquer ce geste ? Tant qu'il n'a pas été fait dans deux séances finies, sauf choix contraire. */
export function aExpliquer(geste, { seances, reglage = 'auto', genre = 'muscu' }) {
  if (!geste || !EXPLICATIONS[geste] || reglage === 'jamais') return false;
  if (reglage === 'toujours') return true;
  const faites = seances.filter(s => s.fin && s.genre === genre && (genre === 'rameur' || s.series?.some(x => gesteDe(x.ex, x.position) === geste)));
  return faites.length < SEANCES_EXPLIQUEES;
}
