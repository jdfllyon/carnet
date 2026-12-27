// Le temps d'une séance se calcule toujours depuis son départ, jamais en comptant des tics.
// horloge : {depart, pauses, arret}, en millisecondes ; `arret` : instant de la pause en cours, ou null.

export const nouvelle = maintenant => ({ depart: maintenant, pauses: 0, arret: null });
/** Prête, mais pas encore partie. */
export const arretee = maintenant => ({ depart: maintenant, pauses: 0, arret: maintenant });

export const ecoule = (h, maintenant) => Math.max(0, ((h.arret ?? maintenant) - h.depart - h.pauses) / 1000);
export const arreter = (h, maintenant) => (h.arret == null ? { ...h, arret: maintenant } : h);
export const repartir = (h, maintenant) => (h.arret == null ? h : { ...h, pauses: h.pauses + Math.max(0, maintenant - h.arret), arret: null });
/** Instant où `s` secondes se seront écoulées, si rien ne s'arrête. */
export const instant = (h, s) => h.depart + h.pauses + s * 1000;

export function ecrireDuree(s) {
  const n = Math.max(0, Math.round(s));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
}

const deux = n => String(n).padStart(2, '0');
export function heureLocale(ms) {
  const d = new Date(ms);
  return `${deux(d.getHours())}:${deux(d.getMinutes())}:${deux(d.getSeconds())}`;
}
export function dateLocale(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}T${heureLocale(ms)}`;
}
