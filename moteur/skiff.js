// L'échange avec Skiff, l'app qui parle au rameur : la séance part dans un lien, le résultat revient dans un autre.
// Rien ne passe par un serveur. Un lien peut venir de n'importe où : tout ce qui revient est vérifié.
//
// Aller : {v, id, nom, d, p}. d : temps ramé en tout, qui arrête la séance. p : morceaux {n nom, s secondes, c [cadence basse, haute],
//   e effort sur 10, r cran à régler, m mètres qui finissent le morceau, x consigne, pause, test}. Sans r, le cran ne bouge pas.
// Retour : {v, id de la séance reçue, sid séance de Skiff, nom, t départ en ms, s secondes ramées, m mètres, w watts, c cadence,
//   test mètres du morceau « test », sol secondes d'exercices au sol}.

import { jourLocal } from './dates.js';
import { dureeRamee } from './deroule.js';
import { dateLocale, heureLocale } from './horloge.js';

const VERSION = 1, JOUR_MS = 86400e3, PREMIER_JOUR = Date.UTC(2026, 0, 1);
const LIMITES = { s: 6 * 3600, m: 60000, w: 1000, c: 60, test: 5000 };

export function encoder(objet) {
  const octets = new TextEncoder().encode(JSON.stringify(objet));
  return btoa(Array.from(octets, o => String.fromCharCode(o)).join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}
export const decoder = code => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))));

const milieu = v => (Array.isArray(v) ? (v[0] + v[1]) / 2 : v);

/** La séance en cours, telle que Skiff la reçoit. */
export function pourSkiff({ id, nom, cran: personnel, en_cours: { segs, cran_max } }) {
  let metres = 0;
  const p = segs.map(x => {
    if (x.type === 'pause') return { n: x.nom, s: x.duree_s, pause: 1 };
    const { cran } = x, ecart = cran?.ecart ?? 0;
    const r = cran?.absolu ?? (personnel != null && cran ? Math.min(cran_max, Math.max(1, personnel + ecart)) : null);
    const consignes = [
      x.type === 'echelle' ? `${x.coups} coups appuyés, ${x.coups} légers` : x.coups ? `${x.coups} coups` : null,
      r == null && cran && `Cran : ton cran${ecart ? ` ${ecart > 0 ? '+' : '−'} ${Math.abs(ecart)}` : ''}`,
    ].filter(Boolean);
    const m = x.distance_m ? x.distance_m - metres : null;
    metres = x.distance_m ?? metres;
    return {
      n: x.nom, s: x.duree_s, ...(x.cadence != null ? { c: Array.isArray(x.cadence) ? x.cadence : [x.cadence, x.cadence] } : {}),
      ...(x.effort != null ? { e: milieu(x.effort) } : {}), ...(r != null ? { r } : {}), ...(m ? { m } : {}),
      ...(consignes.length ? { x: consignes.join('. ') } : {}), ...(x.type === 'test' ? { test: 1 } : {}),
    };
  });
  return { v: VERSION, id, nom, d: dureeRamee(segs), p };
}

/** Le lien qui ouvre Skiff ; sans Skiff, Chrome revient à l'écran qui l'explique. */
export function lienSkiff(seance, adresse) {
  const repli = `${adresse.split('#')[0]}#/skiff/absent`;
  return `intent://seance?d=${encoder(pourSkiff(seance))}#Intent;scheme=skiff;package=fr.skiff.app;S.browser_fallback_url=${encodeURIComponent(repli)};end`;
}

const texte = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const nombre = (v, max) => (Number.isFinite(v) && Math.round(v) >= 1 && v <= max ? Math.round(v) : null);

/** Le résultat d'une adresse, d'un code ou d'un texte collé ; null s'il est illisible ou invraisemblable. */
export function lireRetour(recu, maintenant) {
  let o;
  try {
    const brut = String(recu ?? '').trim();
    o = decoder(brut.match(/#\/skiff\/([\w-]+)/)?.[1] ?? brut);
  } catch { return null; }
  if (o?.v !== VERSION) return null;
  const s = nombre(o.s, LIMITES.s), sid = texte(o.sid, 64);
  if (!s || !sid || !(o.t >= PREMIER_JOUR && o.t <= maintenant + JOUR_MS)) return null;
  return {
    id: texte(o.id, 64), sid, nom: texte(o.nom, 60), t: o.t, s, sol: nombre(o.sol, LIMITES.s),
    distance_m: nombre(o.m, LIMITES.m), watts: nombre(o.w, LIMITES.w), cadence: nombre(o.c, LIMITES.c), test_m: nombre(o.test, LIMITES.test),
  };
}

/** Pose le résultat dans la séance en cours ; reste à donner le ressenti. */
export function recevoir(seance, { sid = null, s, distance_m, watts, cadence, test_m }) {
  const c = seance.en_cours;
  c.skiff = { sid, faite_s: s };
  c.saisie = { ...c.saisie };
  for (const [cle, v] of Object.entries({ distance_m, watts, cadence, test_m })) if (v != null) c.saisie[cle] = v;
  c.phase = 'fin';
}

/** Les crans essayés dans le temps ramé. */
export function crans(segs, faite_s) {
  let debut = 0;
  const vus = [];
  for (const x of segs) {
    if (x.type === 'pause') continue;
    if (debut >= faite_s) break;
    if (x.cran?.absolu) vus.push(x.cran.absolu);
    debut += x.duree_s;
  }
  return vus;
}

/** Une séance choisie dans Skiff, à noter comme un rameur. `place` : nulle quand elle vient en plus. */
export function sortieLibre(r, { place, effort, dos }) {
  return {
    jour: jourLocal(new Date(r.t)), heure: heureLocale(r.t), instant: r.t, debut: dateLocale(r.t), fin: dateLocale(r.t + r.s * 1000),
    genre: 'rameur', place, modele: 'skiff', nom: r.nom ? `Skiff, ${r.nom}` : 'Skiff', famille: 'skiff', premiere: null, prevue_s: r.s, faite_s: r.s, skiff: r.sid,
    ...Object.fromEntries(Object.entries({ distance_m: r.distance_m, watts: r.watts, cadence: r.cadence, effort, dos }).filter(([, v]) => v != null)),
  };
}
