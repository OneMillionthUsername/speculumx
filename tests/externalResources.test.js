/** @jest-environment node */
import { describe, it, expect } from '@jest/globals';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

// Readers' browsers must not load scripts from a CDN: that would send their IP address to a third party.

const root = process.cwd();
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

describe('scripts and styles come from this server', () => {
  const files = [
    'app.js',
    ...['views', 'public/assets/js/ai-assistant', 'public/assets/js/tinymce/modules']
      .flatMap(dir => fs.readdirSync(path.join(root, dir), { recursive: true }).map(name => `${dir}/${name}`))
      .filter(name => /\.(ejs|js)$/.test(name)),
  ];

  it.each(files)('%s names no CDN', (file) => {
    expect(read(file)).not.toMatch(/cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com/);
  });
});

describe('Prism', () => {
  it('is copied with every file that the pages and the editor languages need', () => {
    execFileSync(process.execPath, ['scripts/copy-prism.mjs']);
    for (const view of ['views/readPost.ejs', 'views/createPost.ejs']) {
      const scripts = [...read(view).matchAll(/src="(\/vendor\/prismjs\/[^"]+)"/g)].map(match => match[1]);
      expect(scripts).toHaveLength(2);
      for (const src of scripts) expect(fs.existsSync(path.join(root, 'public', src))).toBe(true);
    }
    const languages = [...read('public/assets/js/tinymce/modules/config.js').matchAll(/\{ text: '[^']+', value: '([a-z]+)' \}/g)]
      .map(match => match[1])
      .filter(name => name !== 'plaintext'); // built into the core
    expect(languages.length).toBeGreaterThan(20);
    for (const name of languages) {
      expect(fs.existsSync(path.join(root, 'public/vendor/prismjs/components', `prism-${name}.min.js`))).toBe(true);
    }
  });
});
