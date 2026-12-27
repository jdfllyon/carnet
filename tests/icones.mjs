// Dessine les icônes : un carnet clair et sa coche, sur fond vert. Lancer : node tests/icones.mjs
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const VERT = [47, 125, 79], PAPIER = [251, 251, 246];
const distance = (x, y, [ax, ay], [bx, by]) => {
  const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
  return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay));
};
/** Coordonnées de -1 à 1 ; `echelle` réduit le dessin pour l'icône masquable. */
function couleur(x, y, echelle) {
  const u = x / echelle, v = y / echelle;
  const coche = Math.min(distance(u, v, [-0.26, 0.04], [-0.06, 0.24]), distance(u, v, [-0.06, 0.24], [0.3, -0.2])) < 0.09;
  const dx = Math.max(0, Math.abs(u) - 0.42), dy = Math.max(0, Math.abs(v) - 0.56);
  const feuille = Math.hypot(dx, dy) < 0.1;
  return feuille && !coche ? PAPIER : VERT;
}
function morceau(type, donnees) {
  const corps = Buffer.concat([Buffer.from(type), donnees]), taille = Buffer.alloc(4), somme = Buffer.alloc(4);
  taille.writeUInt32BE(donnees.length);
  somme.writeUInt32BE(crc32(corps));
  return Buffer.concat([taille, corps, somme]);
}
function png(cote, echelle) {
  const lignes = Buffer.alloc(cote * (cote * 3 + 1));
  for (let j = 0; j < cote; j++) for (let i = 0; i < cote; i++) {
    const total = [0, 0, 0];
    for (let k = 0; k < 9; k++) {   // adoucit les bords
      const c = couleur((i + (k % 3 + 0.5) / 3) / cote * 2 - 1, (j + (Math.floor(k / 3) + 0.5) / 3) / cote * 2 - 1, echelle);
      c.forEach((v, n) => { total[n] += v; });
    }
    lignes.set(total.map(v => Math.round(v / 9)), j * (cote * 3 + 1) + 1 + i * 3);
  }
  const entete = Buffer.alloc(13);
  entete.writeUInt32BE(cote, 0);
  entete.writeUInt32BE(cote, 4);
  entete.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), morceau('IHDR', entete), morceau('IDAT', deflateSync(lignes)), morceau('IEND', Buffer.alloc(0))]);
}
const dossier = new URL('../icones/', import.meta.url);
for (const [nom, cote, echelle] of [['icone-192', 192, 1.15], ['icone-512', 512, 1.15], ['icone-masquable-512', 512, 0.85]]) {
  writeFileSync(new URL(`${nom}.png`, dossier), png(cote, echelle));
}
