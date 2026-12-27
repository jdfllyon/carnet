// La liste des fichiers gardés hors ligne et la version, tirée de leur contenu.
// Après toute modification de l'app : node tests/version.mjs
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const racine = fileURLToPath(new URL('../', import.meta.url));
const HORS_APP = /^(tests\/|package\.json$|sw\.js$|\.)|LICENSE|NOTICE|LISEZMOI/;

export const fichiersApp = () => readdirSync(racine, { recursive: true, withFileTypes: true })
  .filter(f => f.isFile()).map(f => `${f.parentPath}/${f.name}`.slice(racine.length).replaceAll('\\', '/').replace(/^\//, ''))
  .filter(f => !HORS_APP.test(f)).sort();

export function versionApp() {
  const h = createHash('sha256');
  // fins de ligne ramenées à \n : la même version sur tout poste
  for (const f of fichiersApp()) h.update(f).update(/\.(png|woff2)$/.test(f) ? readFileSync(racine + f) : readFileSync(racine + f, 'utf8').replaceAll('\r\n', '\n'));
  h.update(readFileSync(`${racine}sw.js`, 'utf8').replaceAll('\r\n', '\n').replace(/^const (VERSION|FICHIERS) = .*$/gm, ''));
  return h.digest('hex').slice(0, 10);
}

export const ecrireVersion = (texte, version = versionApp()) => texte
  .replace(/^const VERSION = .*;$/m, `const VERSION = '${version}';`)
  .replace(/^const FICHIERS = .*;$/m, `const FICHIERS = ${JSON.stringify(['./', ...fichiersApp()])};`);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const sw = `${racine}sw.js`;
  writeFileSync(sw, ecrireVersion(readFileSync(sw, 'utf8')));
}
