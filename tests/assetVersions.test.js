/** @jest-environment node */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { createAssetVersions } from '../utils/assetVersions.js';
import { THEMES } from '../config/themes.js';

describe('createAssetVersions', () => {
  let dir;
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'assets-'));
    write('assets/js/a.js', 'a');
    write('assets/js/sub/b.js', 'b');
    write('assets/js/tinymce/tinymce.min.js', 'vendor');
    write('assets/js/tinymce/modules/config.js', 'ours');
    write('assets/css/x.css', 'x');
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('changes the address of a file with its content, and only that one', () => {
    const before = createAssetVersions(dir);
    write('assets/js/a.js', 'changed');
    const after = createAssetVersions(dir);
    expect(before.url('/assets/js/a.js')).toMatch(/^\/assets\/js\/a\.js\?v=[0-9a-f]{10}$/);
    expect(after.url('/assets/js/a.js')).not.toBe(before.url('/assets/js/a.js'));
    expect(after.url('/assets/css/x.css')).toBe(before.url('/assets/css/x.css'));
    expect(after.version).not.toBe(before.version);
    expect(createAssetVersions(dir).version).toBe(after.version);
  });

  it('maps every own module, so files that modules import are renewed too', () => {
    const { importMap, url } = createAssetVersions(dir);
    const { imports } = JSON.parse(importMap);
    expect(Object.keys(imports)).toEqual(['/assets/js/a.js', '/assets/js/sub/b.js', '/assets/js/tinymce/modules/config.js']);
    expect(imports['/assets/js/sub/b.js']).toBe(url('/assets/js/sub/b.js'));
  });

  it('leaves unknown addresses alone', () => {
    expect(createAssetVersions(dir).url('/assets/js/tinymce/tinymce.min.js')).toBe('/assets/js/tinymce/tinymce.min.js');
  });
});

it('covers every stylesheet and script of the themes', () => {
  const { url } = createAssetVersions(path.resolve('public'));
  for (const theme of Object.values(THEMES)) {
    for (const address of [...theme.stylesheets, ...theme.scripts]) expect(url(address)).toMatch(/\?v=[0-9a-f]{10}$/);
  }
});
