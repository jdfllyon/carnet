// Jours au format AAAA-MM-JJ. Les calculs passent par l'heure universelle :
// le passage à l'heure d'été ne fait jamais gagner ni perdre un jour.

const MS_JOUR = 86400000;

const versMs = jour => {
  const [a, m, j] = jour.split('-').map(Number);
  return Date.UTC(a, m - 1, j);
};

export const ecartJours = (a, b) => Math.round((versMs(b) - versMs(a)) / MS_JOUR);

export const ajouterJours = (jour, n) => new Date(versMs(jour) + n * MS_JOUR).toISOString().slice(0, 10);

export const jourLocal = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** 0 = lundi … 6 = dimanche */
export const rangDansSemaine = jour => (new Date(versMs(jour)).getUTCDay() + 6) % 7;

export const lundiDe = jour => ajouterJours(jour, -rangDansSemaine(jour));

const formats = {
  long: { weekday: 'long', day: 'numeric', month: 'long' },
  court: { weekday: 'short', day: 'numeric', month: 'short' },
  date: { day: 'numeric', month: 'long', year: 'numeric' },
};

export const ecrireJour = (jour, format = 'long') =>
  new Intl.DateTimeFormat('fr-FR', { ...formats[format], timeZone: 'UTC' }).format(new Date(versMs(jour)));
