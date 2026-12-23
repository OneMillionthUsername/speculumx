/* Copy Prism from node_modules to public/vendor so readers load it from this server, not from a CDN.
   Usage: node scripts/copy-prism.mjs (runs after every npm install)
   The folder layout is kept: the autoloader derives the path of the language files from its own URL.
   The copy is not committed (see .gitignore); the Docker build creates it.
*/
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'node_modules', 'prismjs');
const dest = path.join(root, 'public', 'vendor', 'prismjs');

if (!fs.existsSync(src)) {
  console.error('Source Prism not found at', src);
  console.error('Make sure you ran `npm install` in the project root.');
  process.exit(2);
}

const files = [
  'LICENSE',
  'plugins/autoloader/prism-autoloader.min.js',
  ...fs.readdirSync(path.join(src, 'components'))
    .filter(name => name.endsWith('.min.js'))
    .map(name => `components/${name}`),
];

fs.rmSync(dest, { recursive: true, force: true });
for (const file of files) {
  const target = path.join(dest, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(src, file), target);
}
console.log(`Copied Prism (${files.length} files) to`, dest);
