/** @jest-environment node */
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { storeNumberedImage } from '../utils/mediaStorage.js';

describe('storeNumberedImage', () => {
  let root;
  let dir;
  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'media-'));
    dir = path.join(root, '2026', '12');
  });
  afterEach(() => fs.rm(root, { recursive: true, force: true }));

  it('gives images that arrive at the same moment different names and keeps every one of them', async () => {
    const names = await Promise.all(Array.from({ length: 8 }, (_, i) => storeNumberedImage(dir, 'dino', Buffer.from(`image ${i}`))));
    expect(new Set(names).size).toBe(8);
    for (const [i, name] of names.entries()) expect(await fs.readFile(path.join(dir, name), 'utf8')).toBe(`image ${i}`);
  });

  it('never replaces an existing image when an earlier one was deleted', async () => {
    for (const text of ['a', 'b', 'c']) await storeNumberedImage(dir, 'dino', Buffer.from(text));
    await fs.unlink(path.join(dir, 'dino-1.webp'));
    expect(await storeNumberedImage(dir, 'dino', Buffer.from('d'))).toBe('dino-4.webp');
    expect(await fs.readFile(path.join(dir, 'dino-3.webp'), 'utf8')).toBe('c');
  });

  it('counts each name on its own', async () => {
    await storeNumberedImage(dir, 'dino-crisis', Buffer.from('a'));
    expect(await storeNumberedImage(dir, 'dino', Buffer.from('b'))).toBe('dino-1.webp');
    expect(await storeNumberedImage(dir, 'a.b(c', Buffer.from('c'))).toBe('a.b(c-1.webp');
  });

  it('lets the web server read the image even with a strict umask', async () => {
    const before = process.umask(0o027);
    try {
      const name = await storeNumberedImage(dir, 'dino', Buffer.from('a'));
      expect((await fs.stat(path.join(dir, name))).mode & 0o004).toBe(0o004);
      expect((await fs.stat(dir)).mode & 0o005).toBe(0o005);
      expect((await fs.stat(path.dirname(dir))).mode & 0o005).toBe(0o005);
    } finally {
      process.umask(before);
    }
  });
});
