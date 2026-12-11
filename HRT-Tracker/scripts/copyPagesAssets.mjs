import { cp, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const trackerRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repositoryRoot = resolve(trackerRoot, '..');
const buildDirectory = resolve(trackerRoot, 'dist');
const pagesDirectory = resolve(repositoryRoot, 'pages-output');
const trackerPagesDirectory = resolve(pagesDirectory, 'hrt');
const blogAssets = [
  'index.html',
  'admin.html',
  'style.css',
  'base.css',
  'admin.css',
  'script.js',
  'admin.js',
  'sanitize.js',
  'avatar.jpg',
  '_headers',
  '_routes.json',
];

await rm(pagesDirectory, { recursive: true, force: true });
await cp(buildDirectory, trackerPagesDirectory, { recursive: true });
for (const asset of blogAssets) {
  await cp(resolve(repositoryRoot, asset), resolve(pagesDirectory, asset));
}
console.log(`Assembled the Pages site in ${pagesDirectory}`);
