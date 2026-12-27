// Les pictogrammes, dessinés ici : ils ne dépendent ni du réseau ni des polices du téléphone.

const TRAITS = {
  jour: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
  haltere: '<path d="M8 12h8M6 7.5v9M18 7.5v9M3.5 10v4M20.5 10v4"/>',
  assiette: '<circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="2.6"/><path d="M3 5v5M3 14v5M21 5v14"/>',
  courbe: '<path d="M4 4v16h16M7.5 15l3.5-4 3 2.5L19 8"/>',
  roue: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" stroke-width="3"/>',
  rameur: '<path d="M3 18h18M6 18l2-3h4M12 15l-1-5M11 10l6 1.5"/><circle cx="10" cy="6" r="2"/><circle cx="18.5" cy="14" r="2.5"/>',
  marche: '<circle cx="13" cy="4.5" r="2"/><path d="m12 9-1 5 3 3 1 4M11 14l-3 6M12 9l-3.5 2L7.5 14M12.5 9l2 2.5 3 1"/>',
  question: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.3c-.8.4-1.1.9-1.1 1.7M12 17h.01"/>',
  son: '<path d="M4 9.5v5h3.5L12 18V6L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
  muet: '<path d="M4 9.5v5h3.5L12 18V6L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5"/>',
  oui: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', non: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  souffle: '<path d="M3 9h11a2.5 2.5 0 1 0-2.4-3.2M3 13h15a2.5 2.5 0 1 1-2.4 3.2M3 17h7"/>',
  cible: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/>',
  alerte: '<path d="M12 4 2.8 19.5h18.4zM12 10v4M12 16.8h.01"/>', coeur: '<path d="M12 20S3.5 15 3.5 9.2A4.4 4.4 0 0 1 12 7.5a4.4 4.4 0 0 1 8.5 1.7C20.5 15 12 20 12 20zM6 12h3l1.5-2.5L13 14l1-2h4"/>',
  main: '<path d="M8 12V6.5a1.3 1.3 0 0 1 2.6 0V11V5a1.3 1.3 0 0 1 2.6 0v6V6.2a1.3 1.3 0 0 1 2.6 0V12 9a1.3 1.3 0 0 1 2.6 0v5.5a6 6 0 0 1-6 6c-3 0-4.3-1.4-5.6-3.8L4.7 13a1.3 1.3 0 0 1 2.2-1.3z"/>',
  chrono: '<circle cx="12" cy="13.5" r="7"/><path d="M12 9.5v4l2.5 1.5M9.5 3h5"/>', lune: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
  tasse: '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10.5h1.5a2.3 2.3 0 0 1 0 4.6H16M8.5 3v2.5M12.5 3v2.5"/>', pomme: '<path d="M12 8c-2-1.8-6.5-1.2-6.5 4 0 4 2.5 8 4.5 8 .8 0 1.2-.5 2-.5s1.2.5 2 .5c2 0 4.5-4 4.5-8 0-5.2-4.5-5.8-6.5-4zM12 8c0-2 1-3.8 3-4.5"/>',
  panier: '<path d="M4 9h16l-1.5 10h-13zM8 9l3-5M16 9l-3-5"/>', boite: '<path d="M4 8h16v11H4zM4 8l2-3h12l2 3M9.5 12h5"/>', placard: '<path d="M5 3.5h14v17H5zM12 3.5v17M9.5 11v2M14.5 11v2"/>',
  livre: '<path d="M5 4.5h10a3 3 0 0 1 3 3v12H8a3 3 0 0 1-3-3zM5 16.5a3 3 0 0 1 3-3h10M8.5 8h6"/>', agenda: '<path d="M4 6h16v14H4zM4 10.5h16M8.5 3.5V7M15.5 3.5V7"/>',
  poids: '<path d="M5 7h14l1.5 13h-17zM9 11a3 3 0 0 1 6 0z"/><circle cx="12" cy="4.5" r="1.5"/>', ruban: '<path d="M3 9h18v6H3zM7 9v3M11 9v3M15 9v3M19 9v3"/>',
};

export function icone(nom, taille = 24) {
  const e = document.createElement('span');
  e.className = 'icone';
  e.setAttribute('aria-hidden', 'true');
  e.innerHTML = `<svg viewBox="0 0 24 24" width="${taille}" height="${taille}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${TRAITS[nom] ?? ''}</svg>`;
  return e;
}
