// Où en est une séance de rameur, d'après ses segments et le temps écoulé.
// Un segment `geste` finit à l'appui, jamais seul. Le temps ramé total arrête la séance ; les pauses debout s'y ajoutent.

const INFIME = 1e-6;
export const dureeRamee = segs => segs.reduce((t, s) => t + (s.type === 'pause' ? 0 : s.duree_s), 0);

/** Début et fin de chaque segment ; `fin` est nulle pour une étape qui attend son appui. */
function bornes(segs, appuis) {
  const sortie = [], dernier = segs.findLastIndex(s => s.type !== 'pause');
  let t = 0, reste = dureeRamee(segs), rang = 0;
  for (const [i, s] of segs.entries()) {
    if (s.type === 'pause') {
      sortie.push({ i, debut: t, fin: t + s.duree_s, pause: true });
      t += s.duree_s;
      continue;
    }
    const limite = t + reste;
    const voulue = s.geste ? appuis[rang++] ?? null : i === dernier ? limite : t + s.duree_s;
    const fin = voulue == null || voulue >= limite - INFIME ? limite : Math.max(t, voulue);
    sortie.push({ i, debut: t, fin, ouvert: voulue == null });
    reste -= fin - t;
    t = fin;
    if (reste <= INFIME) break;
  }
  return sortie;
}

/** rang ; dans et reste_s : secondes dans le segment ; restant_s : jusqu'à la fin, pauses comprises ; rame_s : temps ramé. */
export function situer(segs, appuis, ecoule) {
  const b = bornes(segs, appuis), total = b.at(-1).fin;
  const fini = ecoule >= total - INFIME;
  const c = fini ? b.at(-1) : b.find(x => ecoule < x.fin - INFIME);
  const t = Math.min(ecoule, total);
  const rame_s = b.filter(x => !x.pause).reduce((somme, x) => somme + Math.max(0, Math.min(t, x.fin) - x.debut), 0);
  // Une étape ouverte peut encore être suivie de pauses : on compte celles qui restent prévues.
  const pauses = c.ouvert ? 0 : segs.slice(b.at(-1).i + 1).reduce((somme, s) => somme + (s.type === 'pause' ? s.duree_s : 0), 0);
  return { rang: c.i, dans: t - c.debut, reste_s: c.ouvert ? null : c.fin - t, restant_s: total - t + (fini ? 0 : pauses), rame_s, fini };
}

/** Changements connus d'avance après cet instant : {a_s, vers}, `vers` nul à la fin. */
export function changements(segs, appuis, ecoule) {
  const b = bornes(segs, appuis);
  return b.filter(x => x.fin > ecoule + INFIME).map(x => ({ a_s: x.fin, vers: x === b.at(-1) ? null : x.i + 1 }));
}

/** La pause en cours s'arrête maintenant. */
export const passerPause = (segs, rang, dans) => segs.map((s, i) => (i === rang && s.type === 'pause' ? { ...s, duree_s: dans } : s));
