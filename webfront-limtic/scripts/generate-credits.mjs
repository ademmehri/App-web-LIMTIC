// Met à jour la liste des logiciels libres de src/assets/credits.json à partir de package.json
// (licence lue dans node_modules) et du pom.xml du back. Les photos du fichier sont conservées.
// Usage : npm run credits
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root, 'src/assets/credits.json');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

/** Dépendances front affichées, avec leur rôle (les autres sont des dépendances internes d'Angular). */
const FRONT = {
  '@angular/core': ['Angular', 'Cadre applicatif du site', 'https://angular.dev'],
  '@angular/ssr': ['Angular SSR', 'Rendu côté serveur', 'https://angular.dev/guide/ssr'],
  rxjs: ['RxJS', 'Programmation réactive', 'https://rxjs.dev'],
  leaflet: ['Leaflet', 'Cartes interactives', 'https://leafletjs.com'],
  altcha: ['ALTCHA', 'Protection anti-robot sans cookie', 'https://altcha.org'],
  papaparse: ['Papa Parse', 'Lecture des fichiers CSV (import)', 'https://www.papaparse.com'],
  xlsx: ['SheetJS', 'Lecture des fichiers Excel (import)', 'https://sheetjs.com'],
  express: ['Express', 'Serveur du rendu côté serveur', 'https://expressjs.com'],
  '@fontsource-variable/plus-jakarta-sans': ['Plus Jakarta Sans', 'Police de caractères', 'https://fontsource.org/fonts/plus-jakarta-sans'],
};

/** Composants du back, repérés dans le pom.xml (artifactId → nom, rôle, licence, site). */
const BACK = {
  'spring-boot-starter-web': ['Spring Boot', 'Cadre applicatif de l’API', 'Apache-2.0', 'https://spring.io/projects/spring-boot'],
  'spring-boot-starter-security': ['Spring Security', 'Authentification et droits', 'Apache-2.0', 'https://spring.io/projects/spring-security'],
  'spring-ai-starter-model-ollama': ['Spring AI', 'Intégration du modèle de langage', 'Apache-2.0', 'https://spring.io/projects/spring-ai'],
  pdfbox: ['Apache PDFBox', 'Lecture des PDF des publications', 'Apache-2.0', 'https://pdfbox.apache.org'],
  postgresql: ['PostgreSQL (pilote JDBC)', 'Base de données', 'BSD-2-Clause', 'https://jdbc.postgresql.org'],
  'spring-ai-starter-vector-store-pgvector': ['pgvector', 'Recherche sémantique dans PostgreSQL', 'PostgreSQL', 'https://github.com/pgvector/pgvector'],
  'jjwt-api': ['JJWT', 'Jetons de connexion', 'Apache-2.0', 'https://github.com/jwtk/jjwt'],
};

/** Intelligence artificielle exécutée sur le serveur du laboratoire (application.properties). */
const AI = [
  { nom: 'Ollama', role: 'Exécution locale des modèles', licence: 'MIT', url: 'https://ollama.com' },
  { nom: 'Llama 3.2', role: 'Modèle de langage (assistant, analyse des publications)', licence: 'Llama 3.2 Community License', url: 'https://www.llama.com/llama3_2/license/' },
  { nom: 'nomic-embed-text', role: 'Représentation des textes pour la recherche sémantique', licence: 'Apache-2.0', url: 'https://ollama.com/library/nomic-embed-text' },
];

const front = Object.entries(FRONT)
  .filter(([dep]) => pkg.dependencies?.[dep])
  .map(([dep, [nom, role, url]]) => {
    const file = join(root, 'node_modules', dep, 'package.json');
    const meta = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
    return { nom, role, version: meta.version ?? pkg.dependencies[dep].replace(/^[^\d]*/, ''), licence: meta.license ?? 'voir le projet', url };
  });

const pomPath = join(root, '../backendweb-limtic/pom.xml');
const pom = existsSync(pomPath) ? readFileSync(pomPath, 'utf8') : '';
const back = Object.entries(BACK)
  .filter(([artifact]) => pom.includes(`<artifactId>${artifact}</artifactId>`))
  .map(([, [nom, role, licence, url]]) => ({ nom, role, licence, url }));

const current = existsSync(target) ? JSON.parse(readFileSync(target, 'utf8')) : { photos: [] };
const next = { ...current, logiciels: { front, back, ia: AI }, genereLe: new Date().toISOString().slice(0, 10) };
writeFileSync(target, JSON.stringify(next, null, 2) + '\n');
console.log(`credits.json : ${front.length} bibliothèques front, ${back.length} composants back, ${AI.length} pour l’IA.`);
