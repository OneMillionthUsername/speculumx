import { createHash } from 'crypto';
import { readdirSync, readFileSync } from 'fs';
import path from 'path';

// Third-party editor files: they only change with the package version, which is part of `version`
const VENDOR = /^assets\/js\/tinymce\/(?!modules\/|tinymce-editor\.js$)/;
const DIRECTORIES = ['assets/js', 'assets/css'];

const digest = (data) => createHash('sha256').update(data).digest('hex').slice(0, 10);

/**
 * Addresses of our own scripts and stylesheets that change with their content. The web server lets browsers
 * keep these files for weeks, so a file that changed must get a new address, or readers keep the old one.
 *
 * `importMap` does the same for the modules that scripts import from each other: the browser replaces
 * "/assets/js/common.js" by "/assets/js/common.js?v=…" wherever a module imports it. Browsers without import
 * maps ignore it and load the plain address.
 *
 * @param {string} publicDirectory
 * @param {string} [base] - Mixed into `version`, e.g. the package version.
 * @returns {{ version: string, url: (address: string) => string, importMap: string }}
 */
export function createAssetVersions(publicDirectory, base = '') {
  const versions = new Map();
  for (const directory of DIRECTORIES) {
    for (const entry of readdirSync(path.join(publicDirectory, directory), { recursive: true })) {
      const file = `${directory}/${String(entry).split(path.sep).join('/')}`;
      if (!/\.(js|css)$/.test(file) || VENDOR.test(file)) continue;
      versions.set(`/${file}`, digest(readFileSync(path.join(publicDirectory, file))));
    }
  }

  const url = (address) => (versions.has(address) ? `${address}?v=${versions.get(address)}` : address);
  const files = [...versions.keys()].sort();
  const imports = Object.fromEntries(files.filter(file => file.endsWith('.js')).map(file => [file, url(file)]));
  return {
    version: digest([base, ...files.map(url)].join('\n')),
    url,
    importMap: JSON.stringify({ imports }).replace(/</g, '\\u003c'),
  };
}
